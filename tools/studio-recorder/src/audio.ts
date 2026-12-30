import { SAMPLE_RATE, VIDEO_FORMATS, type RecordingKind, type VideoFormat } from "./formats.js";
import type { SoundBlock } from "./sound-block.js";

interface Audio {
  context: AudioContext;
  mix: GainNode;
  analyser: AnalyserNode;
  delays: Record<VideoFormat, DelayNode>;
}

const MAX_DELAY_SECONDS = 1;
let audio: Audio | null = null;

function startedAudio(): Audio {
  if (!audio) throw new Error("Turn on the camera and mic first.");
  return audio;
}

/** Mixes the microphone with shared sound. Each video hears the mix through its own delay, to match its camera. */
export async function startAudio(onSound: (kind: RecordingKind, block: SoundBlock) => void): Promise<void> {
  if (audio) return audio.context.resume();
  const context = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: "interactive" });
  await context.resume();
  await context.audioWorklet.addModule("sound-tap.worklet.js");

  const mix = new GainNode(context, { channelCount: 2, channelCountMode: "explicit" });
  const analyser = context.createAnalyser();
  mix.connect(analyser);

  const tap = (kind: RecordingKind, source: AudioNode) => {
    const node = new AudioWorkletNode(context, "sound-tap", { numberOfOutputs: 0 });
    source.connect(node);
    node.port.onmessage = ({ data }: MessageEvent<SoundBlock>) => onSound(kind, data);
  };
  const delays = {
    h: new DelayNode(context, { maxDelayTime: MAX_DELAY_SECONDS }),
    v: new DelayNode(context, { maxDelayTime: MAX_DELAY_SECONDS }),
  };
  for (const format of VIDEO_FORMATS) {
    mix.connect(delays[format]);
    tap(format, delays[format]);
  }
  tap("s", mix);

  context.onstatechange = () => {
    if (context.state !== "running") void context.resume();
  };
  audio = { context, mix, analyser, delays };
}

export function isAudioStarted(): boolean {
  return audio !== null;
}

/** Seconds on the clock that sound and picture share, so that long takes stay in sync. */
export function audioTime(): number {
  return startedAudio().context.currentTime;
}

/** Adds the sound of a stream to the mix. Disconnect the returned node to remove it. */
export function addToMix(stream: MediaStream): AudioNode {
  const { context, mix } = startedAudio();
  const node = context.createMediaStreamSource(stream);
  node.connect(mix);
  return node;
}

export function setSoundDelay(format: VideoFormat, milliseconds: number): void {
  if (audio) audio.delays[format].delayTime.value = milliseconds / 1000;
}

/** Loudness from 0 to 1 for the level bar. */
export function readSoundLevel(): number {
  const LOUD = 90;
  const SILENCE = 128;
  const { analyser } = startedAudio();
  const samples = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(samples);
  const peak = samples.reduce((highest, sample) => Math.max(highest, Math.abs(sample - SILENCE)), 0);
  return Math.min(1, peak / LOUD);
}
