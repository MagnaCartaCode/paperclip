import { describe, expect, it } from "vitest";
import { parseSettings } from "./settings.js";
import { defaultShortcuts } from "./shortcut-keys.js";

describe("parseSettings", () => {
  it("starts with both videos on", () => {
    const settings = parseSettings(null);
    expect([settings.h.on, settings.v.on, settings.ig]).toEqual([true, true, "me"]);
  });

  it("keeps settings saved before shortcuts and take numbers existed", () => {
    const settings = parseSettings(
      JSON.stringify({ h: { pos: 20, on: true, cam: "a" }, v: { pos: 50, on: false }, take: 4 }),
    );
    expect(settings.h).toEqual({ pos: 20, on: true, cam: "a" });
    expect(settings.v.on).toBe(false);
    expect(settings.keys).toEqual(defaultShortcuts());
    expect(settings.nums).toEqual({});
  });

  it("fills in shortcuts added after the person changed some", () => {
    const settings = parseSettings(JSON.stringify({ keys: { rec: "F6" } }));
    expect(settings.keys).toEqual({ ...defaultShortcuts(), rec: "F6" });
  });

  it("never leaves both videos off", () => {
    const settings = parseSettings(JSON.stringify({ h: { pos: 50, on: false }, v: { pos: 50, on: false } }));
    expect(settings.h.on && settings.v.on).toBe(true);
  });
});
