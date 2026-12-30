import { describe, expect, it } from "vitest";
import { serverRecorderUrl } from "./recorder.js";

describe("serverRecorderUrl", () => {
  it.each(["localhost", "127.0.0.1", "[::1]"])("uses the recorder on this computer for %s", (hostname) => {
    expect(serverRecorderUrl(hostname)).toBeNull();
  });

  it("uses the recorder beside Paperclip on a server", () => {
    expect(serverRecorderUrl("paperclip.example.ts.net")).toBe("https://paperclip.example.ts.net:8444/");
  });
});
