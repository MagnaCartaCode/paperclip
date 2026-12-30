import { describe, expect, it } from "vitest";
import { assignShortcut, defaultShortcuts, describeShortcut, findShortcutAction, toShortcut } from "./shortcut-keys.js";

const plain = { ctrlKey: false, altKey: false, shiftKey: false };

describe("toShortcut", () => {
  it("treats the number pad like the number row", () => {
    expect(toShortcut({ ...plain, code: "Numpad2" })).toBe("Digit2");
  });

  it("includes the modifiers in a fixed order", () => {
    expect(toShortcut({ code: "KeyM", ctrlKey: true, altKey: true, shiftKey: false })).toBe("Ctrl+Alt+KeyM");
  });
});

describe("describeShortcut", () => {
  it.each([
    ["KeyR", "R"],
    ["Ctrl+Alt+KeyM", "Control + Option + M"],
    ["Slash", "/"],
    ["NumpadAdd", "Numpad Add"],
    ["", "None"],
  ])("shows %s as %s", (shortcut, label) => {
    expect(describeShortcut(shortcut)).toBe(label);
  });
});

describe("assignShortcut", () => {
  it("exchanges keys when another action already uses the key", () => {
    const { shortcuts, exchangedWith } = assignShortcut(defaultShortcuts(), "rec", "KeyS");
    expect(exchangedWith).toBe("swap");
    expect(shortcuts.rec).toBe("KeyS");
    expect(shortcuts.swap).toBe("KeyR");
  });

  it("keeps everything when an action gets the key it already has", () => {
    const result = assignShortcut(defaultShortcuts(), "rec", "KeyR");
    expect(result).toEqual({ shortcuts: defaultShortcuts(), exchangedWith: null });
  });

  it("clears several shortcuts without exchanging the empty value", () => {
    const first = assignShortcut(defaultShortcuts(), "cam", "").shortcuts;
    const { shortcuts, exchangedWith } = assignShortcut(first, "ipad", "");
    expect(exchangedWith).toBeNull();
    expect([shortcuts.cam, shortcuts.ipad]).toEqual(["", ""]);
    expect(findShortcutAction(shortcuts, "Digit1")).toBeNull();
  });
});
