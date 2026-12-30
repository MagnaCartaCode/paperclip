import { isAudioStarted, readSoundLevel } from "./audio.js";
import { renderCameraDetails } from "./camera-panels.js";
import { drawScreenOnly, drawVideo } from "./compositor.js";
import { ui } from "./dom.js";
import { FRAME_RATE, VIDEO_FORMATS, formatClock } from "./formats.js";
import {
  isFinishing,
  isRecording,
  isRecordingKind,
  noteVisibleScreen,
  recordFramesUntil,
  recordingTime,
} from "./recording.js";
import { settings } from "./settings.js";

const SLOW_DRAWING_MS = 20;
const FRAMES_PER_LEVEL_UPDATE = 3;
const FRAMES_PER_DETAILS_UPDATE = 30;

let lastFrame = -1;
let updates = 0;
let restUntil = 0;

/** Draws and records 30 pictures a second. */
export function startFrameLoop(): void {
  new Worker("frame-clock.worker.js").onmessage = updateFrame;
}

/** Call when a take starts, because its frames count from 0. */
export function restartFrameCount(): void {
  lastFrame = -1;
}

function updateFrame(): void {
  // While a take is being finished, all the computer's power goes to the encoder.
  if (!isAudioStarted() || isFinishing()) return;
  const frame = Math.floor((isRecording() ? recordingTime() : performance.now() / 1000) * FRAME_RATE);
  if (frame === lastFrame || (isRecording() && frame < 0)) return;
  lastFrame = frame;

  drawPictures();
  recordFramesUntil(frame);

  updates += 1;
  if (updates % FRAMES_PER_LEVEL_UPDATE === 0) ui.soundLevel.style.transform = `scaleX(${readSoundLevel()})`;
  if (updates % FRAMES_PER_DETAILS_UPDATE === 0 && !isRecording()) renderCameraDetails();
  if (isRecording()) ui.recordLabel.textContent = formatClock(frame / FRAME_RATE);
}

/** If drawing is slow, it rests in between. The video then repeats a picture, but sound and buttons keep working. */
function drawPictures(): void {
  const startedAt = performance.now();
  if (startedAt < restUntil) return;
  for (const format of VIDEO_FORMATS) {
    if (settings[format].on || isRecordingKind(format)) drawVideo(format);
  }
  if (isRecordingKind("s")) {
    noteVisibleScreen();
    drawScreenOnly();
  }
  const duration = performance.now() - startedAt;
  restUntil = duration > SLOW_DRAWING_MS ? performance.now() + duration : 0;
}
