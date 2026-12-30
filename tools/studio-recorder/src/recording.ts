import { getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, type AudioCodec, type VideoCodec } from "mediabunny";
import { audioTime } from "./audio.js";
import { prepareScreenCanvas, screenCanvas } from "./compositor.js";
import { formatUi } from "./dom.js";
import { FRAME_RATE, FRAME_SIZES, SAMPLE_RATE, VIDEO_FORMATS, type RecordingKind, type Size } from "./formats.js";
import { toError } from "./messages.js";
import { AUDIO_BITRATE, RecordingOutput, VIDEO_BITRATES } from "./recording-output.js";
import { settings } from "./settings.js";
import { visibleShare } from "./shares.js";
import type { SoundBlock } from "./sound-block.js";
import { addTake, removeTakeFile, takeFileId, updateTake, type Take } from "./take-store.js";

interface Recording {
  take: Take;
  outputs: RecordingOutput[];
  /** Position on the audio clock where the take starts, in audio frames. */
  startFrame: number;
  finishing: boolean;
}

interface Codecs {
  audio: AudioCodec | null;
  video: Record<RecordingKind, VideoCodec | null>;
  maxScreenSize: Size;
}

const VIDEO_CODECS: VideoCodec[] = ["avc", "vp9", "av1", "vp8"];
const AUDIO_CODECS: AudioCodec[] = ["aac", "opus"];
const LARGE_SCREEN: Size = { width: 2560, height: 1600 };
const START_DELAY_SECONDS = 0.05;
/** Losing a few frames is not visible, so the person hears about it only above this. */
const NOTICEABLE_LOST_FRAMES = 5;

let recording: Recording | null = null;
let codecs: Promise<Codecs> | null = null;
let handleFailure: (note: string) => void = () => {};

export function onRecordingFailure(handler: (note: string) => void): void {
  handleFailure = handler;
}

export function isRecording(): boolean {
  return recording !== null;
}

export function isFinishing(): boolean {
  return recording?.finishing ?? false;
}

export function isRecordingKind(kind: RecordingKind): boolean {
  return recording?.outputs.some((output) => output.kind === kind) ?? false;
}

/** Seconds since the take started. Negative for a moment, because a take starts slightly in the future. */
export function recordingTime(): number {
  return recording ? audioTime() - recording.startFrame / SAMPLE_RATE : 0;
}

/** Asking the browser what it can encode is slow, so it is asked once, when the camera turns on. */
export function findCodecs(): Promise<Codecs> {
  codecs ??= detectCodecs().catch((error: unknown) => {
    codecs = null;
    throw error;
  });
  return codecs;
}

async function detectCodecs(): Promise<Codecs> {
  const findVideoCodec = (kind: RecordingKind, size: Size) =>
    getFirstEncodableVideoCodec(VIDEO_CODECS, { ...size, bitrate: VIDEO_BITRATES[kind] });
  const audio = await getFirstEncodableAudioCodec(AUDIO_CODECS, {
    numberOfChannels: 2,
    sampleRate: SAMPLE_RATE,
    bitrate: AUDIO_BITRATE,
  });
  const h = await findVideoCodec("h", FRAME_SIZES.h);
  const v = await findVideoCodec("v", FRAME_SIZES.v);
  const largeScreen = await findVideoCodec("s", LARGE_SCREEN);
  return { audio, video: { h, v, s: largeScreen ?? h }, maxScreenSize: largeScreen ? LARGE_SCREEN : FRAME_SIZES.h };
}

export async function startRecording(): Promise<RecordingKind[]> {
  const kinds: RecordingKind[] = VIDEO_FORMATS.filter((format) => settings[format].on);
  if (!kinds.length) throw new Error("Turn on YouTube, Instagram or both first.");
  const { audio, video, maxScreenSize } = await findCodecs();
  if (settings.v.on && settings.ig === "me") {
    kinds.push("s");
    prepareScreenCanvas(maxScreenSize);
  }

  const take: Take = { id: String(Date.now()), screen: false, files: [] };
  const outputs: RecordingOutput[] = [];
  for (const kind of kinds) {
    const videoCodec = video[kind];
    if (!videoCodec || !audio) throw new Error("This browser cannot encode video. Update Chrome and try again.");
    const file = takeFileId(take.id, kind);
    const canvas = kind === "s" ? screenCanvas : formatUi[kind].picture;
    outputs.push(
      await RecordingOutput.create({ kind, file, canvas, videoCodec, audioCodec: audio, onError: reportFailure }),
    );
    take.files.push({ k: kind, f: file });
  }
  addTake(take);
  const startFrame = Math.ceil((audioTime() + START_DELAY_SECONDS) * SAMPLE_RATE);
  recording = { take, outputs, startFrame, finishing: false };
  return kinds;
}

function reportFailure(error: unknown): void {
  if (!recording || recording.finishing) return;
  console.error(error);
  handleFailure(`Recording stopped early: ${toError(error).message}. What was recorded so far is below.`);
}

export function recordFramesUntil(frame: number): void {
  recording?.outputs.forEach((output) => output.addFramesUntil(frame));
}

export function recordSound(kind: RecordingKind, block: SoundBlock): void {
  const output = recording?.outputs.find((candidate) => candidate.kind === kind);
  if (recording) output?.addSound(block, recording.startFrame);
}

/** Remembers that the take shows a screen, so that its screen file is kept. */
export function noteVisibleScreen(): void {
  if (!recording || recording.take.screen || !visibleShare()) return;
  recording.take.screen = true;
  updateTake(recording.take.id, { screen: true });
}

/** Ends the take. All its files get the same length. */
export async function stopRecording(): Promise<{ take: Take; note?: string }> {
  if (!recording || recording.finishing) throw new Error("Nothing is being recorded.");
  const { take, outputs, startFrame } = recording;
  recording.finishing = true;
  const frames = Math.max(1, Math.min(...outputs.map((output) => output.frameCount)));
  const endFrame = startFrame + Math.round((frames / FRAME_RATE) * SAMPLE_RATE);
  let note: string | undefined;

  await Promise.all(outputs.map((output) => output.waitForSound(startFrame, endFrame)));
  const lostFrames = Math.max(...outputs.map((output) => output.lostFrames));
  await Promise.all(
    outputs.map(async (output) => {
      try {
        await output.finish();
      } catch (error) {
        console.error(error);
        note ??= `The end of this take may be missing: ${toError(error).message}`;
      }
    }),
  );

  const screenFile = take.files.find(({ k }) => k === "s");
  if (screenFile && !take.screen) {
    take.files = take.files.filter((file) => file !== screenFile);
    await removeTakeFile(screenFile.f);
  }
  take.secs = frames / FRAME_RATE;
  updateTake(take.id, { secs: take.secs, files: take.files });
  recording = null;

  if (lostFrames > NOTICEABLE_LOST_FRAMES) {
    note ??= `This Mac fell behind and ${lostFrames} frames were lost. Close other apps, or record only YouTube or only Instagram.`;
  }
  return { take, note };
}
