/** "h" is the horizontal YouTube video and "v" the vertical Instagram video. */
export type VideoFormat = "h" | "v";
/** "s" is the screen by itself, for cutting into the Instagram video. These letters are part of stored file names. */
export type RecordingKind = VideoFormat | "s";
export type ShareKind = "screen" | "ipad";
export type Scene = "cam" | "present" | "screen" | "ipad";

export interface Size {
  width: number;
  height: number;
}

export const VIDEO_FORMATS: readonly VideoFormat[] = ["h", "v"];
export const RECORDING_KINDS: readonly RecordingKind[] = ["h", "v", "s"];
export const FRAME_RATE = 30;
export const SAMPLE_RATE = 48_000;

export const FRAME_SIZES: Record<VideoFormat, Size> = {
  h: { width: 1920, height: 1080 },
  v: { width: 1080, height: 1920 },
};

export const RECORDING_NAMES: Record<RecordingKind, string> = {
  h: "YouTube",
  v: "Instagram",
  s: "Screen",
};

export function formatClock(totalSeconds: number): string {
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const seconds = String(Math.floor(totalSeconds % 60)).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes > 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  return `${Math.max(0.1, bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`;
}
