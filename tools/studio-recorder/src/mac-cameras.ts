import { JpegStreamParser } from "./jpeg-stream.js";
import { replaceFrame, type VideoSource } from "./video-source.js";

/** Cameras that macOS has but Chrome leaves out, such as an iPhone. server.py passes their pictures on. */
const ID_PREFIX = "mac:";
let names: string[] = [];
let checkedAt = 0;

export async function findMacCameras(): Promise<void> {
  checkedAt = Date.now();
  try {
    const response = await fetch("cameras");
    names = response.ok ? ((await response.json()) as string[]) : [];
  } catch {
    names = [];
  }
}

export function macCamerasCheckedAt(): number {
  return checkedAt;
}

export function listMacCameras(): { id: string; label: string }[] {
  return names.map((label) => ({ id: ID_PREFIX + label, label }));
}

export function isMacCamera(id: string): boolean {
  return id.startsWith(ID_PREFIX);
}

export function macCameraLabel(id: string): string {
  return id.slice(ID_PREFIX.length);
}

/** Starts a camera and returns its pictures as a stream that ends when the signal is aborted. */
export async function openMacCamera(id: string, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  const label = macCameraLabel(id);
  const response = await fetch(`camera?name=${encodeURIComponent(label)}`, { signal });
  if (!response.ok || !response.body) {
    throw new Error(
      `${label} did not start: ${await response.text()}. Keep the iPhone locked and near the Mac. ` +
        "Also check System Settings > Privacy & Security > Camera > Terminal.",
    );
  }
  return response.body;
}

/** Keeps the newest picture of the stream in the source. Resolves when the stream ends. */
export async function followJpegStream(source: VideoSource, stream: ReadableStream<Uint8Array>): Promise<void> {
  const parser = new JpegStreamParser();
  const reader = stream.getReader();
  let newest: Uint8Array<ArrayBuffer> | null = null;
  let decoding = false;

  const decode = async () => {
    if (decoding) return;
    decoding = true;
    while (newest && !source.closed) {
      const jpeg = newest;
      newest = null;
      try {
        const bitmap = await createImageBitmap(new Blob([jpeg], { type: "image/jpeg" }));
        replaceFrame(source, new VideoFrame(bitmap, { timestamp: Math.round(performance.now() * 1000) }));
        bitmap.close();
      } catch {
        // A damaged picture is skipped. The next one follows within a moment.
      }
    }
    decoding = false;
    if (source.closed) replaceFrame(source, null);
  };

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const jpeg = parser.push(value);
      if (jpeg) {
        newest = jpeg;
        void decode();
      }
    }
  } catch {
    // The camera went away or was turned off.
  }
}
