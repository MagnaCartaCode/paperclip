import { describe, expect, it } from "vitest";
import { JpegStreamParser } from "./jpeg-stream.js";

function part(...picture: number[]): Uint8Array {
  const header = `--ffmpeg\r\nContent-type: image/jpeg\r\nContent-length: ${picture.length}\r\n\r\n`;
  return new Uint8Array([...new TextEncoder().encode(header), ...picture, 13, 10]);
}

describe("JpegStreamParser", () => {
  it("puts a picture together from pieces of any size", () => {
    const parser = new JpegStreamParser();
    const pictures = [...part(1, 2, 3)].map((byte) => parser.push(new Uint8Array([byte]))).filter(Boolean);
    expect(pictures).toEqual([new Uint8Array([1, 2, 3])]);
  });

  it("skips to the newest picture when several arrive at once", () => {
    const parser = new JpegStreamParser();
    expect(parser.push(new Uint8Array([...part(1), ...part(2), ...part(3).slice(0, -3)]))).toEqual(new Uint8Array([2]));
    expect(parser.push(new Uint8Array([3, 13, 10]))).toEqual(new Uint8Array([3]));
  });
});
