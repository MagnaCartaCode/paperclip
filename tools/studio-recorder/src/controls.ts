import { isAudioStarted, startAudio } from "./audio.js";
import { isBusy, runStep, runStepIfIdle } from "./busy.js";
import { openChosenDevices, renderCameraDetails, swapCameras } from "./camera-panels.js";
import { firstOpenCamera } from "./cameras.js";
import { ui } from "./dom.js";
import { RECORDING_NAMES, VIDEO_FORMATS, type RecordingKind, type Scene, type ShareKind } from "./formats.js";
import { restartFrameCount } from "./frame-loop.js";
import { showMessage, showProblem } from "./messages.js";
import {
  findCodecs,
  isFinishing,
  isRecording,
  onRecordingFailure,
  recordSound,
  startRecording,
  stopRecording,
} from "./recording.js";
import { askToSave, isSaveDialogOpen } from "./save-dialog.js";
import { saveSettings, settings } from "./settings.js";
import { currentScene, getShare, onShareEnd, setCurrentScene, shareKindFor, startShare } from "./shares.js";
import type { ShortcutAction } from "./shortcut-keys.js";
import { actionForKeyPress, isShortcutsDialogOpen } from "./shortcuts.js";
import { survivesCrash } from "./take-store.js";

const COUNTDOWN_SECONDS = 3;
const RECORD_LABEL = "Record";
const FLOATING_WINDOW = { width: 760, height: 110 };
const SHARE_HINTS: Record<ShareKind, string> = {
  ipad: "Pick the window that shows your iPad (QuickTime Player or AirPlay).",
  screen: "Pick the slides, window or screen to show.",
};

let countdownTimer: number | null = null;
let floatingWindow: Window | null = null;

function isTurnedOn(): boolean {
  return isAudioStarted() && firstOpenCamera() !== undefined;
}

function checkTurnedOn(): boolean {
  if (!isTurnedOn()) showMessage("Turn on the camera and mic first.");
  return isTurnedOn();
}

async function turnOn(): Promise<void> {
  await startAudio(recordSound);
  await openChosenDevices();
  ui.start.hidden = true;
  ui.record.disabled = false;
  // Only a head start. Recording asks again and reports a problem.
  findCodecs().catch(() => {});
  showMessage(
    survivesCrash()
      ? "Drag a picture to move yourself in its frame."
      : "Ready. Chrome cannot keep takes safe here, so save each take before closing this tab.",
  );
}

function renderFormats(): void {
  const formats = VIDEO_FORMATS.filter((format) => settings[format].on).join("");
  for (const button of ui.formatButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.formats === formats));
  }
  document.body.classList.toggle("only-youtube", formats === "h");
  document.body.classList.toggle("only-instagram", formats === "v");
}

function chooseFormats(formats: string): void {
  for (const format of VIDEO_FORMATS) settings[format].on = formats.includes(format);
  saveSettings();
  renderFormats();
  renderCameraDetails();
}

function showScene(scene: Scene): void {
  setCurrentScene(scene);
  for (const button of ui.sceneButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.scene === scene));
  }
  ui.changeShare.hidden = scene === "cam";
  ui.changeShare.textContent = scene === "ipad" ? "Change iPad" : "Change screen";
  renderCameraDetails();
}

function chooseScene(scene: Scene): Promise<void> {
  return runStepIfIdle(async () => {
    if (!checkTurnedOn()) return;
    const kind = shareKindFor(scene);
    if (kind && !getShare(kind)) {
      showMessage(SHARE_HINTS[kind]);
      await startShare(kind);
      showMessage(isRecording() ? "Still recording." : "");
    }
    showScene(scene);
  });
}

function renderRecording(): void {
  document.body.classList.toggle("recording", isRecording());
  floatingWindow?.document.body.classList.toggle("recording", isRecording());
  for (const button of ui.formatButtons) button.disabled = isRecording();
}

function describeRecording(kinds: RecordingKind[]): string {
  if (kinds.length > 2) return "Recording YouTube, Instagram and the screen.";
  const names = kinds.map((kind) => (kind === "s" ? "the screen" : RECORDING_NAMES[kind]));
  return `Recording ${names.join(" and ")}.`;
}

async function beginRecording(): Promise<void> {
  ui.recordLabel.textContent = "Starting…";
  ui.record.disabled = true;
  await runStep(
    async () => {
      const kinds = await startRecording();
      restartFrameCount();
      renderRecording();
      showMessage(describeRecording(kinds));
    },
    () => (ui.recordLabel.textContent = RECORD_LABEL),
  );
  ui.record.disabled = false;
}

async function finishRecording(reason?: string): Promise<void> {
  if (!isRecording() || isFinishing()) return;
  ui.recordLabel.textContent = "Finishing…";
  ui.record.disabled = true;
  const { take, note } = await stopRecording();
  renderRecording();
  ui.recordLabel.textContent = RECORD_LABEL;
  ui.record.disabled = false;
  showMessage("");
  window.focus();
  await askToSave(take, { note: reason ?? note });
}

function renderCountdown(secondsLeft: number): void {
  ui.countdown.textContent = String(secondsLeft);
  ui.recordLabel.textContent = `Starting ${secondsLeft}`;
}

function endCountdown(): void {
  if (countdownTimer !== null) window.clearInterval(countdownTimer);
  countdownTimer = null;
  ui.countdown.textContent = "";
}

function startCountdown(): void {
  let secondsLeft = COUNTDOWN_SECONDS;
  renderCountdown(secondsLeft);
  countdownTimer = window.setInterval(() => {
    secondsLeft -= 1;
    if (secondsLeft > 0) return renderCountdown(secondsLeft);
    endCountdown();
    void beginRecording();
  }, 1000);
}

async function toggleRecording(): Promise<void> {
  if (isRecording()) return finishRecording();
  if (countdownTimer !== null) {
    endCountdown();
    ui.recordLabel.textContent = RECORD_LABEL;
    return showMessage("Countdown cancelled.");
  }
  if (isBusy() || isSaveDialogOpen() || !checkTurnedOn()) return;
  if (settings.cd) startCountdown();
  else await beginRecording();
}

function runAction(action: ShortcutAction): void {
  if (action === "rec") {
    if (!ui.record.disabled) void toggleRecording();
  } else if (action === "swap") {
    if (checkTurnedOn()) swapCameras();
  } else {
    void chooseScene(action);
  }
}

function handleKeyPress(event: KeyboardEvent): void {
  if (isSaveDialogOpen() || isShortcutsDialogOpen()) return;
  const action = actionForKeyPress(event);
  if (!action) return;
  event.preventDefault();
  runAction(action);
}

/** Moves the controls into a small window that stays above the slides. */
async function floatControls(): Promise<void> {
  if (!window.documentPictureInPicture) return showMessage("Floating controls need Chrome on a computer.");
  const opened = await window.documentPictureInPicture.requestWindow(FLOATING_WINDOW);
  floatingWindow = opened;
  for (const stylesheet of document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
    const link = opened.document.createElement("link");
    link.rel = "stylesheet";
    link.href = stylesheet.href;
    opened.document.head.append(link);
  }
  opened.document.body.className = "floating";
  opened.document.body.append(ui.icons.cloneNode(true), ui.controls, ui.message);
  renderRecording();
  opened.addEventListener("keydown", handleKeyPress);
  opened.addEventListener("pagehide", () => {
    ui.controlsHome.append(ui.controls);
    document.body.append(ui.message);
    floatingWindow = null;
  });
}

export function initControls(): void {
  ui.turnOn.onclick = () => runStepIfIdle(turnOn);
  ui.record.onclick = () => runAction("rec");
  ui.swapCameras.onclick = () => runAction("swap");
  ui.floatControls.onclick = () => runStepIfIdle(floatControls);
  ui.changeShare.onclick = () =>
    runStepIfIdle(async () => {
      if (checkTurnedOn()) await startShare(currentScene() === "ipad" ? "ipad" : "screen");
    });
  for (const button of ui.sceneButtons) button.onclick = () => chooseScene(button.dataset.scene as Scene);
  for (const button of ui.formatButtons) button.onclick = () => chooseFormats(button.dataset.formats ?? "");
  window.addEventListener("keydown", handleKeyPress);

  onRecordingFailure((note) => void finishRecording(note));
  onShareEnd((kind) => {
    if (shareKindFor(currentScene()) !== kind) return;
    showScene("cam");
    showProblem("Sharing stopped, so you are back on camera.");
  });
  renderFormats();
}
