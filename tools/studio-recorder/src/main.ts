import { initCameraPanels, renderCameraDetails } from "./camera-panels.js";
import { initControls } from "./controls.js";
import { ui } from "./dom.js";
import { startFrameLoop } from "./frame-loop.js";
import { showProblem } from "./messages.js";
import { isRecording } from "./recording.js";
import { askAboutUnsavedTakes, initSaveDialog, wouldLoseTake } from "./save-dialog.js";
import { initSettingsPanels } from "./settings-panels.js";
import { initShortcuts } from "./shortcuts.js";
import { openTakeStore, recoverUnlistedTakes } from "./take-store.js";

/** Do not rename: tabs with an older version of the recorder hold the same lock. */
const TAB_LOCK = "studio-recorder";

function isSupported(): boolean {
  return (
    "MediaStreamTrackProcessor" in window &&
    "VideoEncoder" in window &&
    navigator.mediaDevices?.getDisplayMedia !== undefined
  );
}

/** Two tabs would write to the same takes, so only one may run. The lock is held until the tab closes. */
function claimTab(): Promise<boolean> {
  return new Promise((resolve) => {
    navigator.locks
      .request(TAB_LOCK, { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        return lock ? new Promise<void>(() => {}) : undefined;
      })
      .catch(() => resolve(true));
  });
}

function refuse(reason: string): void {
  ui.turnOn.disabled = true;
  showProblem(reason);
}

async function main(): Promise<void> {
  if (!isSupported()) {
    return refuse("Open this page in Chrome on your Mac. Phones, Safari and Firefox cannot run it.");
  }
  if (!(await claimTab())) {
    return refuse("Studio Recorder is already open in another tab. Use that one, or close it and reload.");
  }
  startFrameLoop();
  renderCameraDetails();
  await openTakeStore();
  await recoverUnlistedTakes();
  await askAboutUnsavedTakes();
}

initCameraPanels();
initSettingsPanels();
initShortcuts();
initSaveDialog();
initControls();
window.addEventListener("beforeunload", (event) => {
  if (isRecording() || wouldLoseTake()) event.preventDefault();
});
void main();
