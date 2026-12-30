import { describeError, showProblem } from "./messages.js";

let busy = false;

export function isBusy(): boolean {
  return busy;
}

/** Runs a step that must not overlap with another one, and shows its error to the person. */
export async function runStep(step: () => unknown, onError?: () => void): Promise<void> {
  busy = true;
  try {
    await step();
  } catch (error) {
    onError?.();
    showProblem(describeError(error));
  } finally {
    busy = false;
  }
}

/** Like runStep, but ignores the click when another step is still running. */
export async function runStepIfIdle(step: () => unknown): Promise<void> {
  if (!busy) await runStep(step);
}
