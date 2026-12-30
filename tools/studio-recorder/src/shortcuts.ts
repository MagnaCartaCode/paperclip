import { ui } from "./dom.js";
import { saveSettings, settings } from "./settings.js";
import {
  SHORTCUT_ACTIONS,
  assignShortcut,
  defaultShortcuts,
  describeShortcut,
  findShortcutAction,
  shortcutActionName,
  toShortcut,
  type ShortcutAction,
} from "./shortcut-keys.js";

const MODIFIER_KEYS = /^(Shift|Control|Alt|Meta|CapsLock|Fn)/;
/** These keys already press buttons and move between them. */
const RESERVED_CODES = ["", "Tab", "Enter", "NumpadEnter", "Space"];

/** The action that waits for its new key. */
let editedAction: ShortcutAction | null = null;

function showShortcutMessage(text: string, isProblem = false): void {
  ui.shortcutMessage.textContent = text;
  ui.shortcutMessage.classList.toggle("problem", isProblem);
}

function buttonFor(action: ShortcutAction): HTMLButtonElement | undefined {
  if (action === "rec") return ui.record;
  if (action === "swap") return ui.swapCameras;
  return ui.sceneButtons.find((button) => button.dataset.scene === action);
}

function renderShortcuts(): void {
  const focusedAction = (document.activeElement as HTMLElement | null)?.dataset.action;
  const rows = SHORTCUT_ACTIONS.map(({ id, name }) => {
    const shortcut = settings.keys[id];
    const button = buttonFor(id);
    if (button) button.title = shortcut ? `${name} (${describeShortcut(shortcut)})` : name;

    const isEdited = editedAction === id;
    const label = document.createElement("span");
    label.textContent = name;
    const key = document.createElement("button");
    key.className = "key";
    key.classList.toggle("waiting", isEdited);
    key.classList.toggle("unset", !isEdited && !shortcut);
    key.dataset.action = id;
    key.textContent = isEdited ? "Press a key" : describeShortcut(shortcut);
    key.setAttribute("aria-label", `${name}: ${key.textContent}`);
    key.onclick = () => {
      editedAction = isEdited ? null : id;
      showShortcutMessage(editedAction ? "Esc to cancel, Delete for no shortcut." : "");
      renderShortcuts();
    };
    const row = document.createElement("div");
    row.append(label, key);
    return row;
  });
  ui.shortcutList.replaceChildren(...rows);
  if (focusedAction) ui.shortcutList.querySelector<HTMLElement>(`[data-action="${focusedAction}"]`)?.focus();
}

function stopEditing(message = ""): void {
  editedAction = null;
  showShortcutMessage(message);
  renderShortcuts();
}

function editShortcut(event: KeyboardEvent): void {
  if (!editedAction) return;
  event.preventDefault();
  event.stopPropagation();
  // A modifier alone is not a shortcut, so wait for the key that goes with it.
  if (event.repeat || MODIFIER_KEYS.test(event.key)) return;
  if (event.key === "Escape") return stopEditing();
  if (event.metaKey) {
    return showShortcutMessage("Chrome and macOS use Command shortcuts. Try another key.", true);
  }
  if (RESERVED_CODES.includes(event.code)) {
    return showShortcutMessage("That key already presses buttons on the page. Try another one.", true);
  }

  const name = shortcutActionName(editedAction);
  const isCleared = event.key === "Backspace" || event.key === "Delete";
  const shortcut = isCleared ? "" : toShortcut(event);
  const { shortcuts, exchangedWith } = assignShortcut(settings.keys, editedAction, shortcut);
  settings.keys = shortcuts;
  saveSettings();
  if (isCleared) return stopEditing(`${name} has no shortcut now.`);
  if (!exchangedWith) return stopEditing(`${name} is now ${describeShortcut(shortcut)}.`);
  const exchanged = shortcuts[exchangedWith];
  stopEditing(
    `${shortcutActionName(exchangedWith)} used ${describeShortcut(shortcut)}, ` +
      `so it now has ${exchanged ? describeShortcut(exchanged) : "no shortcut"}.`,
  );
}

export function isShortcutsDialogOpen(): boolean {
  return ui.shortcutsDialog.open;
}

/** The action for a key press, or null when the person is typing or adjusting a control. */
export function actionForKeyPress(event: KeyboardEvent): ShortcutAction | null {
  if (event.metaKey || event.repeat) return null;
  const target = event.target as HTMLElement;
  const type = (target as HTMLInputElement).type;
  if (target.tagName === "SELECT" || type === "range" || type === "text") return null;
  return findShortcutAction(settings.keys, toShortcut(event));
}

export function initShortcuts(): void {
  ui.shortcutsDialog.addEventListener("keydown", editShortcut);
  ui.shortcutsDialog.addEventListener("close", () => {
    editedAction = null;
    showShortcutMessage("");
  });
  ui.editShortcuts.onclick = () => {
    ui.settings.hidePopover();
    stopEditing();
    ui.shortcutsDialog.showModal();
  };
  ui.shortcutsDone.onclick = () => ui.shortcutsDialog.close();
  ui.shortcutsReset.onclick = () => {
    settings.keys = defaultShortcuts();
    saveSettings();
    stopEditing("Default shortcuts are back.");
  };
  renderShortcuts();
}
