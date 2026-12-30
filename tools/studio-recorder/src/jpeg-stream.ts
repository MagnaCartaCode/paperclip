const HEADER_END = "\r\n\r\n";
const MAX_HEADER_BYTES = 200;

/** Reads the pictures out of ffmpeg's "mpjpeg" stream, where each JPEG follows a short text header with its length. */
export class JpegStreamParser {
  private buffered: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private readonly decoder = new TextDecoder("latin1");

  /** Returns the newest complete picture in the data so far, or null. Older complete pictures are skipped. */
  push(chunk: Uint8Array): Uint8Array<ArrayBuffer> | null {
    const joined = new Uint8Array(this.buffered.length + chunk.length);
    joined.set(this.buffered);
    joined.set(chunk, this.buffered.length);
    this.buffered = joined;

    let newest: Uint8Array<ArrayBuffer> | null = null;
    for (;;) {
      const header = this.decoder.decode(this.buffered.subarray(0, MAX_HEADER_BYTES));
      const headerEnd = header.indexOf(HEADER_END);
      const length = Number(/content-length:\s*(\d+)/i.exec(header)?.[1]);
      const start = headerEnd + HEADER_END.length;
      if (headerEnd < 0 || !length || this.buffered.length < start + length) return newest;
      newest = this.buffered.slice(start, start + length);
      this.buffered = this.buffered.slice(start + length);
    }
  }
}
