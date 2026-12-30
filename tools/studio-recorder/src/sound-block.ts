/** Audio frames that the sound tap collects before it passes them on. */
export const SOUND_BLOCK_FRAMES = 2048;

export interface SoundBlock {
  /** Position of the first frame on the audio clock. */
  firstFrame: number;
  channels: [Float32Array, Float32Array];
}
