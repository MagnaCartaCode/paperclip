import { isAudioStarted, setSoundDelay } from "./audio.js";
import { isBusy, runStepIfIdle } from "./busy.js";
import {
  cameraFor,
  cameraPictureSize,
  closeUnusedCameras,
  firstOpenCamera,
  isCameraOpen,
  onCameraDisconnect,
  openCamera,
} from "./cameras.js";
import { cameraOverflow } from "./compositor.js";
import { formatUi, ui } from "./dom.js";
import { FRAME_SIZES, VIDEO_FORMATS, type VideoFormat } from "./formats.js";
import { findMacCameras, listMacCameras, macCamerasCheckedAt } from "./mac-cameras.js";
import { describeError, showMessage, showProblem } from "./messages.js";
import { isMicrophoneOpen, openMicrophone } from "./microphone.js";
import { isRecording } from "./recording.js";
import { cameraSettings, saveSettings, settings } from "./settings.js";

const DEVICE_CHECK_MS = 3000;
const MAC_CAMERA_CHECK_MS = 12_000;
/** Below this share of the video's width, the camera picture looks soft. */
const SOFT_PICTURE_SHARE = 0.8;
/** Chrome adds the USB vendor and product to a camera's name. */
const DEVICE_CODE = / \([0-9a-f:]+\)$/i;

interface Device {
  kind: string;
  id: string;
  label: string;
}

async function listDevices(): Promise<Device[]> {
  const devices = (await navigator.mediaDevices.enumerateDevices()).map(({ kind, deviceId, label }) => ({
    kind: kind as string,
    id: deviceId,
    label,
  }));
  // A camera that Chrome lists itself is not offered twice.
  const missing = listMacCameras().filter(
    ({ label }) => !devices.some((device) => device.kind === "videoinput" && device.label.startsWith(label)),
  );
  return [...devices, ...missing.map((camera) => ({ kind: "videoinput", ...camera }))];
}

export async function renderDeviceLists(): Promise<void> {
  const devices = await listDevices();
  const fill = (select: HTMLSelectElement, kind: string, selectedId: string | undefined) => {
    const options = devices
      .filter((device) => device.kind === kind)
      .map(({ id, label }) => new Option(label || kind, id, false, id === selectedId));
    select.replaceChildren(...options);
  };
  for (const format of VIDEO_FORMATS) fill(formatUi[format].camera, "videoinput", cameraFor(format)?.id);
  fill(ui.microphone, "audioinput", settings.mic);
}

export function renderCameraDetails(): void {
  for (const format of VIDEO_FORMATS) {
    const elements = formatUi[format];
    const camera = cameraFor(format);
    const delay = camera ? cameraSettings(camera.id).delay : 0;
    elements.soundDelay.value = String(delay);
    elements.soundDelayValue.textContent = `${delay} ms`;
    setSoundDelay(format, delay);
    elements.position.value = String(settings[format].pos);
    elements.cameraName.textContent = camera ? camera.label.replace(DEVICE_CODE, "") : "Choose a camera";

    const overflow = cameraOverflow(format);
    elements.picture.classList.toggle("draggable", overflow !== null && (overflow.x > 1 || overflow.y > 1));

    const picture = camera && cameraPictureSize(camera);
    if (!picture) {
      elements.detail.textContent = "";
      elements.warning.hidden = true;
      continue;
    }
    const frame = FRAME_SIZES[format];
    const usedWidth = Math.round(Math.min(picture.width, (picture.height * frame.width) / frame.height));
    const isSoft = usedWidth < frame.width * SOFT_PICTURE_SHARE;
    elements.detail.textContent = describePicture(format, `${picture.width}×${picture.height}`, usedWidth, isSoft);
    elements.detail.classList.toggle("soft", isSoft);
    elements.warning.hidden = !isSoft;
    elements.warning.title = "Low detail: open for more";
  }
}

function describePicture(format: VideoFormat, size: string, usedWidth: number, isSoft: boolean): string {
  if (!isSoft) return `Camera ${size}`;
  if (format === "v") return `Uses ${usedWidth} px of ${size}: turn the camera upright for more detail`;
  return `Uses only ${usedWidth} px of ${size}, so it will look soft`;
}

/** Turns on the cameras and the microphone from last time, or the first ones available. */
export async function openChosenDevices(): Promise<void> {
  await findMacCameras();
  for (const format of VIDEO_FORMATS) {
    const chosen = settings[format].cam;
    const camera = await openCamera(chosen).catch((error: unknown) => {
      if (!chosen) throw error;
      return firstOpenCamera() ?? openCamera();
    });
    settings[format].cam ||= camera.id;
  }
  await openMicrophone(settings.mic).catch((error: unknown) => {
    if (!settings.mic) throw error;
    return openMicrophone();
  });
  saveSettings();
  await renderDeviceLists();
  renderCameraDetails();
}

export function swapCameras(): void {
  if (cameraFor("h") === cameraFor("v")) {
    return showMessage("Both videos use the same camera. Pick a second camera first.");
  }
  [settings.h.cam, settings.v.cam] = [settings.v.cam, settings.h.cam];
  saveSettings();
  void renderDeviceLists();
  renderCameraDetails();
}

export function initCameraPanels(): void {
  for (const format of VIDEO_FORMATS) {
    initPanel(format);
    initDragging(format);
  }
  ui.microphone.onchange = () => runStepIfIdle(() => openMicrophone(ui.microphone.value));

  onCameraDisconnect(({ label }) => {
    renderCameraDetails();
    void renderDeviceLists();
    showProblem(
      firstOpenCamera()
        ? `${label} disconnected. Its video now uses the other camera.`
        : `${label} disconnected. Plug it back in or pick another camera.`,
    );
  });

  // Phones used as cameras come and go without Chrome always announcing it, so the lists are also re-read regularly.
  navigator.mediaDevices?.addEventListener("devicechange", () => void refreshDevices());
  setInterval(() => void refreshDevices(), DEVICE_CHECK_MS);
}

function initPanel(format: VideoFormat): void {
  const { camera: cameraSelect, position, soundDelay, rotate } = formatUi[format];
  cameraSelect.onchange = () =>
    runStepIfIdle(async () => {
      const id = cameraSelect.value;
      try {
        await openCamera(id);
        settings[format].cam = id;
        closeUnusedCameras();
        saveSettings();
      } finally {
        await renderDeviceLists();
        renderCameraDetails();
      }
    });
  position.oninput = () => {
    settings[format].pos = Number(position.value);
    saveSettings();
  };
  soundDelay.oninput = () => {
    const camera = cameraFor(format);
    if (!camera) return;
    cameraSettings(camera.id).delay = Number(soundDelay.value);
    saveSettings();
    renderCameraDetails();
  };
  rotate.onclick = () => {
    const camera = cameraFor(format);
    if (!camera) return;
    const current = cameraSettings(camera.id);
    current.rot = (current.rot + 1) % 4;
    saveSettings();
    renderCameraDetails();
  };
}

/** Lets the person drag the camera picture inside its frame. A double click centers it. */
function initDragging(format: VideoFormat): void {
  const { picture, position } = formatUi[format];
  let last: PointerEvent | null = null;

  picture.onpointerdown = (event) => {
    if (!cameraOverflow(format)) return;
    last = event;
    picture.setPointerCapture(event.pointerId);
  };
  picture.onpointermove = (event) => {
    const overflow = last && cameraOverflow(format);
    if (!last || !overflow) return;
    const scale = FRAME_SIZES[format].width / picture.clientWidth;
    let moved = 0;
    if (overflow.x < overflow.y) moved = ((event.clientY - last.clientY) * scale) / overflow.y;
    else if (overflow.x > 1) moved = ((event.clientX - last.clientX) * scale) / overflow.x;
    last = event;
    settings[format].pos = Math.max(0, Math.min(100, settings[format].pos - moved * 100));
    position.value = String(settings[format].pos);
  };
  picture.onpointerup = picture.onpointercancel = () => {
    last = null;
    saveSettings();
  };
  picture.ondblclick = () => {
    settings[format].pos = 50;
    saveSettings();
    renderCameraDetails();
  };
}

let seenDevices: Device[] | null = null;
let refreshing = false;

async function refreshDevices(): Promise<void> {
  if (!isAudioStarted() || !isMicrophoneOpen() || isBusy() || refreshing) return;
  refreshing = true;
  try {
    const macCheckIsDue = Date.now() - macCamerasCheckedAt() > MAC_CAMERA_CHECK_MS;
    if (macCheckIsDue && !isRecording() && !document.hidden) await findMacCameras();

    const devices = await listDevices();
    const previous = seenDevices;
    if (JSON.stringify(devices) === JSON.stringify(previous)) return;
    seenDevices = devices;

    // An unplugged camera comes back by itself.
    for (const format of VIDEO_FORMATS) {
      const chosen = settings[format].cam;
      if (!isCameraOpen(chosen) && devices.some(({ id }) => id === chosen)) await openCamera(chosen);
    }
    await renderDeviceLists();
    renderCameraDetails();

    const added = devices.filter(
      ({ kind, id }) => kind === "videoinput" && previous && !previous.some((device) => device.id === id),
    );
    if (added.length && !isRecording()) {
      showMessage(`New camera found: ${added.map(({ label }) => label).join(", ")}.`);
    }
  } catch (error) {
    showProblem(describeError(error));
  } finally {
    refreshing = false;
  }
}
