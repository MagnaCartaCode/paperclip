import { VIDEO_FORMATS, type Size, type VideoFormat } from "./formats.js";
import { rotateSize } from "./geometry.js";
import { followJpegStream, isMacCamera, macCameraLabel, openMacCamera } from "./mac-cameras.js";
import { showMessage, showProblem } from "./messages.js";
import { cameraSettings, settings } from "./settings.js";
import { followTrack, replaceFrame, type VideoSource } from "./video-source.js";

export interface Camera extends VideoSource {
  id: string;
  label: string;
  turnOff(): void;
}

const NO_PICTURE_MS = 6000;
const openCameras = new Map<string, Camera>();
let handleDisconnect: (camera: Camera) => void = () => {};

export function onCameraDisconnect(handler: (camera: Camera) => void): void {
  handleDisconnect = handler;
}

export function firstOpenCamera(): Camera | undefined {
  return openCameras.values().next().value;
}

export function isCameraOpen(id: string | undefined): boolean {
  return id !== undefined && openCameras.has(id);
}

/** The camera chosen for a video. If it is not available, the video uses the other camera. */
export function cameraFor(format: VideoFormat): Camera | undefined {
  return openCameras.get(settings[format].cam ?? "") ?? firstOpenCamera();
}

/** Size of the camera's picture after the person's rotation. */
export function cameraPictureSize(camera: Camera): Size | null {
  if (!camera.frame) return null;
  const { displayWidth: width, displayHeight: height } = camera.frame;
  return rotateSize({ width, height }, cameraSettings(camera.id).rot);
}

export async function openCamera(id?: string): Promise<Camera> {
  const open = id ? openCameras.get(id) : undefined;
  if (open) return open;
  return id && isMacCamera(id) ? openCameraThroughServer(id) : openChromeCamera(id);
}

async function openCameraThroughServer(id: string): Promise<Camera> {
  const label = macCameraLabel(id);
  const abort = new AbortController();
  showMessage(`Starting ${label}. If macOS asks about the camera, choose Allow.`);
  const stream = await openMacCamera(id, abort.signal);
  const camera: Camera = { id, label, frame: null, closed: false, turnOff: () => abort.abort() };
  openCameras.set(id, camera);
  void followJpegStream(camera, stream).then(() => {
    if (!camera.closed) disconnect(camera);
    replaceFrame(camera, null);
  });
  showMessage("");
  return camera;
}

async function openChromeCamera(id?: string): Promise<Camera> {
  const stream = await requestCamera(id);
  const track = stream.getVideoTracks()[0]!;
  const cameraId = track.getSettings().deviceId || id || "cam";
  const open = openCameras.get(cameraId);
  if (open) {
    track.stop();
    return open;
  }

  const camera: Camera = { id: cameraId, label: track.label, frame: null, closed: false, turnOff: () => track.stop() };
  openCameras.set(cameraId, camera);
  void followTrack(camera, track);
  track.onended = () => disconnect(camera);
  setTimeout(() => {
    if (openCameras.get(cameraId) !== camera || camera.frame) return;
    showProblem(
      `${camera.label} is connected but sends no picture. If it is an iPhone, lock it and keep it still near the Mac, or connect it by cable.`,
    );
  }, NO_PICTURE_MS);
  return camera;
}

async function requestCamera(id?: string): Promise<MediaStream> {
  const deviceId = id ? { exact: id } : undefined;
  try {
    // 4K first, because the vertical crop of a 1080p camera is only 608 pixels wide.
    return await navigator.mediaDevices.getUserMedia({
      video: { deviceId, frameRate: { ideal: 30, min: 24 }, width: { ideal: 3840 }, height: { ideal: 2160 } },
    });
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "OverconstrainedError") throw error;
    return navigator.mediaDevices.getUserMedia({ video: { deviceId } });
  }
}

function disconnect(camera: Camera): void {
  if (openCameras.get(camera.id) !== camera) return;
  openCameras.delete(camera.id);
  camera.closed = true;
  handleDisconnect(camera);
}

export function closeUnusedCameras(): void {
  const used = new Set(VIDEO_FORMATS.map(cameraFor));
  for (const camera of [...openCameras.values()]) {
    if (used.has(camera)) continue;
    openCameras.delete(camera.id);
    camera.closed = true;
    camera.turnOff();
  }
}
