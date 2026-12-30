import { describe, expect, it } from "vitest";
import { addUnlistedFiles } from "./take-store.js";

describe("addUnlistedFiles", () => {
  it("rebuilds a take that Chrome forgot, with its files in a fixed order", () => {
    expect(addUnlistedFiles([], ["17-s.mp4", "17-v.mp4", "17-h.mp4"])).toEqual([
      {
        id: "17",
        files: [
          { k: "h", f: "17-h.mp4" },
          { k: "v", f: "17-v.mp4" },
          { k: "s", f: "17-s.mp4" },
        ],
      },
    ]);
  });

  it("adds a missing file to a take that is still listed and ignores other files", () => {
    const take = { id: "17", secs: 4, files: [{ k: "h" as const, f: "17-h.mp4" }] };
    const [recovered, ...others] = addUnlistedFiles([take], ["17-h.mp4", "17-s.mp4", "notes.txt"]);
    expect(recovered).toEqual({ ...take, files: [...take.files, { k: "s", f: "17-s.mp4" }] });
    expect(others).toEqual([]);
    expect(take.files).toHaveLength(1);
  });
});
