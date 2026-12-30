import { cameraFor, cameraPictureSize } from "./cameras.js";
import { formatUi } from "./dom.js";
import { FRAME_SIZES, type ShareKind, type Size, type VideoFormat } from "./formats.js";
import { arrangeFrame, fitEvenSize, isCameraOnly, measureOverflow, rotateSize, type Rect } from "./geometry.js";
import { cameraSettings, settings } from "./settings.js";
import { currentScene, getShare, shareKindFor, visibleShare } from "./shares.js";

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const FRAME_BACKGROUND = "#15191a";
const SCREEN_BACKGROUND = "#000";
const OVERLAY_SHADOW = "#0009";
const CORNER_RADIUS = 18;
const CENTER = 50;

function getContext(canvas: HTMLCanvasElement, options: CanvasRenderingContext2DSettings): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", options);
  if (!context) throw new Error("This browser cannot draw video.");
  return context;
}

const contexts: Record<VideoFormat, CanvasRenderingContext2D> = {
  h: getContext(formatUi.h.picture, { alpha: false, desynchronized: false }),
  v: getContext(formatUi.v.picture, { alpha: false, desynchronized: false }),
};

interface PictureOptions {
  /** Fill the area and cut off what spills out, instead of showing the whole picture. */
  fill: boolean;
  /** Which part stays visible when it is cut, from 0 to 100. */
  position?: number;
  quarterTurns?: number;
}

function drawPicture(context: Context, frame: VideoFrame, area: Rect, options: PictureOptions): void {
  const { fill, position = CENTER, quarterTurns = 0 } = options;
  const picture = rotateSize({ width: frame.displayWidth, height: frame.displayHeight }, quarterTurns);
  const scales = [area.width / picture.width, area.height / picture.height] as const;
  const scale = fill ? Math.max(...scales) : Math.min(...scales);
  const width = picture.width * scale;
  const height = picture.height * scale;
  const share = (fill ? position : CENTER) / 100;

  context.save();
  context.beginPath();
  const isInset = fill && area.width < context.canvas.width;
  context.roundRect(area.x, area.y, area.width, area.height, isInset ? CORNER_RADIUS : 0);
  context.clip();
  context.translate(
    area.x + (area.width - width) * share + width / 2,
    area.y + (area.height - height) * share + height / 2,
  );
  context.rotate((quarterTurns * Math.PI) / 2);
  const drawn = rotateSize({ width, height }, quarterTurns);
  context.drawImage(frame, -drawn.width / 2, -drawn.height / 2, drawn.width, drawn.height);
  context.restore();
}

interface ScaledScreen {
  canvas: OffscreenCanvas;
  frame: VideoFrame;
  size: string;
  ready: boolean;
}
const scaledScreens: Partial<Record<VideoFormat, ScaledScreen>> = {};

/** Slides stay the same for long stretches, so an unchanged screen is scaled once and then reused. */
function drawScreen(format: VideoFormat, frame: VideoFrame, area: Rect): void {
  const context = contexts[format];
  const size = `${area.width}x${area.height}`;
  const cached = scaledScreens[format];
  if (cached?.frame !== frame || cached.size !== size) {
    scaledScreens[format] = { canvas: cached?.canvas ?? new OffscreenCanvas(1, 1), frame, size, ready: false };
    drawPicture(context, frame, area, { fill: false });
    return;
  }
  if (!cached.ready) {
    cached.canvas.width = area.width;
    cached.canvas.height = area.height;
    const scaled = cached.canvas.getContext("2d", { alpha: false })!;
    scaled.fillStyle = FRAME_BACKGROUND;
    scaled.fillRect(0, 0, area.width, area.height);
    drawPicture(scaled, frame, { ...area, x: 0, y: 0 }, { fill: false });
    cached.ready = true;
  }
  context.drawImage(cached.canvas, area.x, area.y);
}

function drawOverlayShadow(context: Context, area: Rect): void {
  context.save();
  context.shadowColor = OVERLAY_SHADOW;
  context.shadowBlur = 36;
  context.shadowOffsetY = 8;
  context.fillStyle = FRAME_BACKGROUND;
  context.beginPath();
  context.roundRect(area.x, area.y, area.width, area.height, CORNER_RADIUS);
  context.fill();
  context.restore();
}

function currentArrangement(format: VideoFormat) {
  const frame = visibleShare()?.frame;
  const layout = currentScene() === "ipad" ? settings.ipadLayout : settings.layout;
  return arrangeFrame(format, layout, frame ? { width: frame.displayWidth, height: frame.displayHeight } : null);
}

export function drawVideo(format: VideoFormat): void {
  const context = contexts[format];
  const wholeFrame = { x: 0, y: 0, ...FRAME_SIZES[format] };
  context.fillStyle = FRAME_BACKGROUND;
  context.fillRect(0, 0, wholeFrame.width, wholeFrame.height);

  const screen = visibleShare()?.frame;
  const drawPerson = (area: Rect) => {
    const camera = cameraFor(format);
    if (!camera?.frame) return;
    const quarterTurns = cameraSettings(camera.id).rot;
    drawPicture(context, camera.frame, area, { fill: true, position: settings[format].pos, quarterTurns });
  };

  if (isCameraOnly(currentScene(), format, settings.ig)) return drawPerson(wholeFrame);
  if (currentScene() === "screen") {
    if (screen) drawScreen(format, screen, wholeFrame);
    return;
  }
  const arrangement = currentArrangement(format);
  if (screen) drawScreen(format, screen, arrangement.screen);
  if (arrangement.overlay) drawOverlayShadow(context, arrangement.person);
  drawPerson(arrangement.person);
}

/** How far the camera picture spills out of its place, or null when the camera does not show. */
export function cameraOverflow(format: VideoFormat): { x: number; y: number } | null {
  const camera = cameraFor(format);
  const picture = camera && cameraPictureSize(camera);
  if (!picture) return null;
  if (isCameraOnly(currentScene(), format, settings.ig)) return measureOverflow(picture, FRAME_SIZES[format]);
  return currentScene() === "screen" ? null : measureOverflow(picture, currentArrangement(format).person);
}

/** The screen by itself, without the person. It keeps the last shared picture while only the person shows. */
export const screenCanvas = document.createElement("canvas");
const screenContext = getContext(screenCanvas, { alpha: false });
let lastShareKind: ShareKind | null = null;
/** Undefined until something was drawn, because null stands for "no screen", which is drawn as black. */
let drawnScreenFrame: VideoFrame | null | undefined;

/** Fixes the size of the screen recording for one take. */
export function prepareScreenCanvas(max: Size): void {
  const previousKinds = [lastShareKind, "screen", "ipad"] as const;
  lastShareKind = shareKindFor(currentScene()) ?? previousKinds.find((kind) => kind && getShare(kind)) ?? null;
  const frame = lastShareKind && getShare(lastShareKind)?.frame;
  const size = frame ? fitEvenSize({ width: frame.displayWidth, height: frame.displayHeight }, max) : FRAME_SIZES.h;
  screenCanvas.width = size.width;
  screenCanvas.height = size.height;
  drawnScreenFrame = undefined;
}

export function drawScreenOnly(): void {
  if (visibleShare()) lastShareKind = shareKindFor(currentScene());
  const frame = (lastShareKind && getShare(lastShareKind)?.frame) ?? null;
  if (frame === drawnScreenFrame) return;
  drawnScreenFrame = frame;
  const { width, height } = screenCanvas;
  screenContext.fillStyle = SCREEN_BACKGROUND;
  screenContext.fillRect(0, 0, width, height);
  if (frame) drawPicture(screenContext, frame, { x: 0, y: 0, width, height }, { fill: false });
}
