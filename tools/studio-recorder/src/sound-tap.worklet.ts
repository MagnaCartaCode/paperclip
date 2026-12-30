import { SOUND_BLOCK_FRAMES, type SoundBlock } from "./sound-block.js";

declare const currentFrame: number;
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

const QUANTUM_FRAMES = 128;

class SoundTap extends AudioWorkletProcessor {
  private filled = 0;
  private readonly channels: SoundBlock["channels"] = [
    new Float32Array(SOUND_BLOCK_FRAMES),
    new Float32Array(SOUND_BLOCK_FRAMES),
  ];

  process([input]: Float32Array[][]): boolean {
    this.channels.forEach((channel, index) => {
      const samples = input?.[index] ?? input?.[0];
      if (samples) channel.set(samples, this.filled);
      else channel.fill(0, this.filled, this.filled + QUANTUM_FRAMES);
    });
    this.filled += QUANTUM_FRAMES;
    if (this.filled === SOUND_BLOCK_FRAMES) {
      const block: SoundBlock = {
        firstFrame: currentFrame + QUANTUM_FRAMES - SOUND_BLOCK_FRAMES,
        channels: this.channels,
      };
      this.port.postMessage(block);
      this.filled = 0;
    }
    return true;
  }
}

registerProcessor("sound-tap", SoundTap);
