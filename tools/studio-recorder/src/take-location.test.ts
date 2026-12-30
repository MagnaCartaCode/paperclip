import { describe, expect, it } from "vitest";
import { cleanTitle, findTakeLocation, listVideoTitles, takeFileName } from "./take-location.js";

const recordedAt = new Date(2026, 11, 31, 0, 42).getTime();

function folder(name: string, contents: Record<string, string[] | null>): FileSystemDirectoryHandle {
  const entries = Object.entries(contents).map(([child, grandchildren]) => [
    child,
    grandchildren
      ? folder(child, Object.fromEntries(grandchildren.map((grandchild) => [grandchild, []])))
      : { kind: "file", name: child },
  ]);
  return {
    kind: "directory",
    name,
    async *entries() {
      yield* entries;
    },
    async *keys() {
      yield* Object.keys(contents);
    },
  } as unknown as FileSystemDirectoryHandle;
}

describe("cleanTitle", () => {
  it.each([
    ["Physics: Force/Motion", "Physics- Force-Motion"],
    ["  ..hidden  name. ", "hidden name"],
    ["पाइथागोरस", "पाइथागोरस"],
    ["   ", "Untitled"],
  ])("turns %j into %j", (typed, title) => {
    expect(cleanTitle(typed)).toBe(title);
  });

  it("shortens long titles", () => {
    expect(Array.from(cleanTitle("क".repeat(200)))).toHaveLength(60);
  });
});

describe("findTakeLocation", () => {
  it("starts a dated folder for a new title", async () => {
    const location = await findTakeLocation(folder("Main", {}), "Pythagoras", recordedAt, {});
    expect(location).toMatchObject({ videoFolder: "2026-12-31 Pythagoras", takeFolder: "Take 1", isNewVideo: true });
    expect(takeFileName(location, "Screen")).toBe("Pythagoras - T1 - Screen.mp4");
  });

  it("continues the same title from another day, whatever its capitals", async () => {
    const main = folder("Main", { "2026-12-29 Pythagoras": ["Take 1", "Take 2 best", "Edited"] });
    const location = await findTakeLocation(main, "pythagoras", recordedAt, {});
    expect(location).toMatchObject({ videoFolder: "2026-12-29 Pythagoras", takeFolder: "Take 3", isNewVideo: false });
  });

  it("does not reuse the number of a deleted take", async () => {
    const main = folder("Main", { "2026-12-31 Pythagoras": ["Edited"] });
    const location = await findTakeLocation(main, "Pythagoras", recordedAt, { "2026-12-31 pythagoras": 2 });
    expect(location.takeNumber).toBe(3);
  });

  it("starts again at 1 when the whole video folder was deleted", async () => {
    const location = await findTakeLocation(folder("Main", {}), "Pythagoras", recordedAt, {
      "2026-12-31 pythagoras": 2,
    });
    expect(location.takeNumber).toBe(1);
  });

  it("keeps untitled takes of different days apart", async () => {
    const main = folder("Main", { "2026-12-30 Untitled": ["Take 1"] });
    const location = await findTakeLocation(main, "", recordedAt, {});
    expect(location).toMatchObject({ videoFolder: "2026-12-31 Untitled", isNewVideo: true });
  });

  it("ignores a file with the title as its name", async () => {
    const location = await findTakeLocation(folder("Main", { Pythagoras: null }), "Pythagoras", recordedAt, {});
    expect(location.isNewVideo).toBe(true);
  });
});

describe("listVideoTitles", () => {
  it("lists each title once, newest first, without untitled ones", async () => {
    const main = folder("Main", {
      "2026-12-01 Old": [],
      "2026-12-30 New": [],
      "2026-12-29 Old": [],
      "2026-12-31 Untitled": [],
      Photos: [],
    });
    expect(await listVideoTitles(main)).toEqual(["New", "Old"]);
  });
});
