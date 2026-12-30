import { ui } from "./dom.js";

const MESSAGE_MS = 5000;
let hideTimer: number | undefined;

export function showMessage(text: string): void {
  setMessage(text, false);
  hideTimer = window.setTimeout(() => (ui.message.textContent = ""), MESSAGE_MS);
}

/** A problem stays on screen until another message replaces it. */
export function showProblem(text: string): void {
  setMessage(text, true);
}

function setMessage(text: string, isProblem: boolean): void {
  window.clearTimeout(hideTimer);
  ui.message.textContent = text;
  ui.message.classList.toggle("problem", isProblem);
}

export function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

export function describeError(thrown: unknown): string {
  const error = toError(thrown);
  switch (error.name) {
    case "NotAllowedError":
      return "Permission was blocked or cancelled. On a Mac, check System Settings > Privacy & Security for Chrome.";
    case "NotFoundError":
      return "No camera or microphone was found.";
    case "NotReadableError":
      return "Another app is using that device. Close it and try again.";
    default:
      return error.message;
  }
}
