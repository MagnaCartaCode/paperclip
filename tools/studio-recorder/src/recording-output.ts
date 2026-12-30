import {
  AudioSample,
  AudioSampleSource,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  StreamTarget,
  type AudioCodec,
  type VideoCodec,
} from "mediabunny";
import { FRAME_RATE, SAMPLE_RATE, type RecordingKind } from "./formats.js";
import { SOUND_BLOCK_FRAMES, type SoundBlock } from "./sound-block.js";
import { createTakeFile, releaseTakeFile } from "./take-store.js";

export const AUDIO_BITRATE = 192_000;
export const VIDEO_BITRATES: Record<RecordingKind, number> = { h: 16_000_000, v: 16_000_000, s: 12_000_000 };

/** With more frames than this still being encoded, new ones are dropped so that memory does not fill up. */
const MAX_PENDING_FRAMES = 30;
const LAST_SOUND_TIMEOUT_MS = 4000;

export interface OutputOptions {
  kind: RecordingKind;
  file: string;
  canvas: HTMLCanvasElement;
  videoCodec: VideoCodec;
  audioCodec: AudioCodec;
  onError: (error: unknown) => void;
}

/** One video file of a take, written while it is being recorded. */
export class RecordingOutput {
  readonly kind: RecordingKind;
  /** Video frames so far, including lost ones. */
  frameCount = 0;
  lostFrames = 0;

  private pendingFrames = 0;
  private soundFrames = 0;
  private lastSoundFrame = Infinity;
  private onLastSound: (() => void) | null = null;
  private closed = false;

  private constructor(
    private readonly options: OutputOptions,
    private readonly output: Output,
    private readonly video: CanvasSource,
    private readonly audio: AudioSampleSource,
  ) {
    this.kind = options.kind;
  }

  static async create(options: OutputOptions): Promise<RecordingOutput> {
    const bitrate = VIDEO_BITRATES[options.kind];
    const video = new CanvasSource(options.canvas, { codec: options.videoCodec, bitrate, keyFrameInterval: 1 });
    const audio = new AudioSampleSource({ codec: options.audioCodec, bitrate: AUDIO_BITRATE });
    const output = new Output({
      // A fragmented file can be read even if Chrome crashes in the middle of the take.
      format: new Mp4OutputFormat({ fastStart: "fragmented" }),
      target: new StreamTarget(await createTakeFile(options.file)),
    });
    output.addVideoTrack(video, { frameRate: FRAME_RATE });
    output.addAudioTrack(audio);
    await output.start();
    return new RecordingOutput(options, output, video, audio);
  }

  /** Adds the canvas up to and including this frame. A late call repeats the picture instead of leaving a gap. */
  addFramesUntil(frame: number): void {
    while (this.frameCount <= frame) {
      const time = this.frameCount / FRAME_RATE;
      this.frameCount += 1;
      if (this.pendingFrames > MAX_PENDING_FRAMES) {
        this.lostFrames += 1;
        continue;
      }
      this.pendingFrames += 1;
      this.video.add(time, 1 / FRAME_RATE).then(() => (this.pendingFrames -= 1), this.options.onError);
    }
  }

  /** Adds the part of a block that lies inside the take, which starts at `startFrame` on the audio clock. */
  addSound({ firstFrame, channels }: SoundBlock, startFrame: number): void {
    if (this.closed) return;
    const from = Math.max(0, startFrame - firstFrame);
    const to = Math.min(SOUND_BLOCK_FRAMES, this.lastSoundFrame - firstFrame);
    if (to > from) {
      const length = to - from;
      const data = new Float32Array(length * 2);
      data.set(channels[0].subarray(from, to));
      data.set(channels[1].subarray(from, to), length);
      const sample = new AudioSample({
        data,
        format: "f32-planar",
        numberOfChannels: 2,
        sampleRate: SAMPLE_RATE,
        timestamp: (firstFrame + from - startFrame) / SAMPLE_RATE,
      });
      this.audio
        .add(sample)
        .catch(this.options.onError)
        .finally(() => sample.close());
      this.soundFrames = firstFrame + to - startFrame;
    }
    if (firstFrame + SOUND_BLOCK_FRAMES >= this.lastSoundFrame) this.onLastSound?.();
  }

  /** Waits until the sound up to `endFrame` arrived, or gives up when it does not come. */
  async waitForSound(startFrame: number, endFrame: number): Promise<void> {
    this.lastSoundFrame = endFrame;
    if (this.soundFrames >= endFrame - startFrame) return;
    await new Promise<void>((resolve) => {
      this.onLastSound = resolve;
      setTimeout(resolve, LAST_SOUND_TIMEOUT_MS);
    });
  }

  async finish(): Promise<void> {
    this.closed = true;
    try {
      await this.output.finalize();
    } catch (error) {
      await releaseTakeFile(this.options.file);
      throw error;
    }
  }
}
