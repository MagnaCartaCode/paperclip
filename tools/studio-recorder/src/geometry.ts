import { FRAME_SIZES, type Scene, type Size, type VideoFormat } from "./formats.js";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type YouTubeLayout = "corner" | "bl" | "tr" | "tl" | "side";
export type InstagramLayout = "me" | "stack";

export interface FrameArrangement {
  screen: Rect;
  person: Rect;
  /** The person sits on top of the screen instead of beside it. */
  overlay: boolean;
}

const FALLBACK_ASPECT_RATIO = 16 / 9;
const OVERLAY_SIZE = 380;
const OVERLAY_POSITIONS: Record<Exclude<YouTubeLayout, "side">, { x: number; y: number }> = {
  corner: { x: 1500, y: 660 },
  bl: { x: 40, y: 660 },
  tr: { x: 1500, y: 40 },
  tl: { x: 40, y: 40 },
};
const SIDE_MARGIN = 30;
const SIDE_GAP = 24;
const SIDE_SCREEN_MAX: Size = { width: 1400, height: 1020 };
/** Instagram covers this strip at the top with its own buttons. */
const INSTAGRAM_TOP_STRIP = 150;
const STACKED_SCREEN_MAX: Size = { width: 1080, height: 900 };

export function isCameraOnly(scene: Scene, format: VideoFormat, instagramLayout: InstagramLayout): boolean {
  return scene === "cam" || (format === "v" && instagramLayout === "me");
}

function fitAspectRatio(aspectRatio: number, max: Size): Size {
  const width = Math.round(Math.min(max.width, max.height * aspectRatio));
  return { width, height: Math.round(width / aspectRatio) };
}

/** Places the screen and the person when both show. Without an overlay, the person gets all the room the screen leaves. */
export function arrangeFrame(format: VideoFormat, layout: YouTubeLayout, screenSize: Size | null): FrameArrangement {
  const frame = FRAME_SIZES[format];
  const aspectRatio = screenSize ? screenSize.width / screenSize.height : FALLBACK_ASPECT_RATIO;

  if (format === "v") {
    const size = fitAspectRatio(aspectRatio, STACKED_SCREEN_MAX);
    const personTop = INSTAGRAM_TOP_STRIP + size.height;
    return {
      screen: { x: Math.round((frame.width - size.width) / 2), y: INSTAGRAM_TOP_STRIP, ...size },
      person: { x: 0, y: personTop, width: frame.width, height: frame.height - personTop },
      overlay: false,
    };
  }

  if (layout !== "side") {
    return {
      screen: { x: 0, y: 0, ...frame },
      person: { ...OVERLAY_POSITIONS[layout], width: OVERLAY_SIZE, height: OVERLAY_SIZE },
      overlay: true,
    };
  }

  const size = fitAspectRatio(aspectRatio, SIDE_SCREEN_MAX);
  const y = Math.round((frame.height - size.height) / 2);
  const personLeft = SIDE_MARGIN + size.width + SIDE_GAP;
  return {
    screen: { x: SIDE_MARGIN, y, ...size },
    person: { x: personLeft, y, width: frame.width - SIDE_MARGIN - personLeft, height: size.height },
    overlay: false,
  };
}

export function rotateSize(size: Size, quarterTurns: number): Size {
  return quarterTurns % 2 ? { width: size.height, height: size.width } : size;
}

/** How far a picture that fills `area` spills out of it, which is how far the person can drag it. */
export function measureOverflow(picture: Size, area: Size): { x: number; y: number } {
  const scale = Math.max(area.width / picture.width, area.height / picture.height);
  return { x: picture.width * scale - area.width, y: picture.height * scale - area.height };
}

/** Largest size within `max` that keeps the proportions. Video encoders need even numbers. */
export function fitEvenSize(size: Size, max: Size): Size {
  const scale = Math.min(1, max.width / size.width, max.height / size.height);
  const toEven = (value: number) => Math.max(2, Math.round((value * scale) / 2) * 2);
  return { width: toEven(size.width), height: toEven(size.height) };
}
