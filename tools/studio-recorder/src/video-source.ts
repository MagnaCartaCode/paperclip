/** A camera or a shared screen. Only its newest picture is held. */
export interface VideoSource {
  frame: VideoFrame | null;
  closed: boolean;
}

/** Keeps the newest picture of a track in the source until the track ends or the source is closed. */
export async function followTrack(source: VideoSource, track: MediaStreamTrack): Promise<void> {
  const reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 2 }).readable.getReader();
  try {
    while (!source.closed) {
      const { value, done } = await reader.read();
      if (done) break;
      replaceFrame(source, value);
    }
  } catch {
    // The track ended while a picture was being read.
  }
  replaceFrame(source, null);
}

export function replaceFrame(source: VideoSource, frame: VideoFrame | null): void {
  source.frame?.close();
  source.frame = frame;
}
