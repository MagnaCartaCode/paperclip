export type ShortcutAction = "rec" | "cam" | "present" | "screen" | "ipad" | "swap";
/** An empty string means that the action has no shortcut. */
export type Shortcuts = Record<ShortcutAction, string>;

export interface KeyPress {
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export const SHORTCUT_ACTIONS: readonly { id: ShortcutAction; name: string; defaultShortcut: string }[] = [
  { id: "rec", name: "Record or stop", defaultShortcut: "KeyR" },
  { id: "cam", name: "Me", defaultShortcut: "Digit1" },
  { id: "present", name: "Screen + me", defaultShortcut: "Digit2" },
  { id: "screen", name: "Screen", defaultShortcut: "Digit3" },
  { id: "ipad", name: "iPad + me", defaultShortcut: "Digit4" },
  { id: "swap", name: "Swap cameras", defaultShortcut: "KeyS" },
];

const KEY_SYMBOLS: Record<string, string> = {
  Alt: "Option",
  Ctrl: "Control",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backquote: "`",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};

export function defaultShortcuts(): Shortcuts {
  return Object.fromEntries(SHORTCUT_ACTIONS.map((action) => [action.id, action.defaultShortcut])) as Shortcuts;
}

export function shortcutActionName(id: ShortcutAction): string {
  return SHORTCUT_ACTIONS.find((action) => action.id === id)?.name ?? id;
}

/** Keys are stored by their place on the keyboard, so they also work while the keyboard is set to Hindi. */
export function toShortcut(press: KeyPress): string {
  const key = press.code.replace(/^Numpad(?=\d)/, "Digit");
  return `${press.ctrlKey ? "Ctrl+" : ""}${press.altKey ? "Alt+" : ""}${press.shiftKey ? "Shift+" : ""}${key}`;
}

export function describeShortcut(shortcut: string): string {
  if (!shortcut) return "None";
  return shortcut
    .split("+")
    .map((part) => KEY_SYMBOLS[part] ?? part.replace(/^(Key|Digit)/, "").replace(/^Numpad/, "Numpad "))
    .join(" + ");
}

export function findShortcutAction(shortcuts: Shortcuts, shortcut: string): ShortcutAction | null {
  return SHORTCUT_ACTIONS.find((action) => shortcuts[action.id] === shortcut)?.id ?? null;
}

/** Gives an action a new key. If another action used that key, the two exchange keys. */
export function assignShortcut(
  shortcuts: Shortcuts,
  id: ShortcutAction,
  shortcut: string,
): { shortcuts: Shortcuts; exchangedWith: ShortcutAction | null } {
  const owner = shortcut ? findShortcutAction(shortcuts, shortcut) : null;
  const exchangedWith = owner === id ? null : owner;
  const next = { ...shortcuts, [id]: shortcut };
  if (exchangedWith) next[exchangedWith] = shortcuts[id];
  return { shortcuts: next, exchangedWith };
}
