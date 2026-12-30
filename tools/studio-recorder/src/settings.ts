import type { InstagramLayout, YouTubeLayout } from "./geometry.js";
import { defaultShortcuts, type Shortcuts } from "./shortcut-keys.js";

export interface FormatSettings {
  /** Horizontal or vertical place of the camera picture in its frame, from 0 to 100. */
  pos: number;
  on: boolean;
  cam?: string;
}

export interface CameraSettings {
  /** Quarter turns. */
  rot: number;
  /** Milliseconds by which the sound is held back to match this camera. */
  delay: number;
}

/** Saved in the browser. Rename a field only together with a migration, or people lose their settings. */
export interface Settings {
  h: FormatSettings;
  v: FormatSettings;
  mic: string;
  /** Three-second countdown before recording. */
  cd: boolean;
  layout: YouTubeLayout;
  ipadLayout: YouTubeLayout;
  /** Instagram layout. */
  ig: InstagramLayout;
  cams: Record<string, CameraSettings>;
  keys: Shortcuts;
  /** Highest take number used in each video folder, so that a deleted take's number is not used again. */
  nums: Record<string, number>;
  title: string;
  titleAt: number;
}

const STORAGE_KEY = "prefs";

export function parseSettings(stored: string | null): Settings {
  const saved = JSON.parse(stored || "{}") as Partial<Settings>;
  const parsed: Settings = {
    h: { pos: 50, on: true },
    v: { pos: 50, on: true },
    mic: "",
    cd: true,
    layout: "corner",
    ipadLayout: "side",
    ig: "me",
    cams: {},
    nums: {},
    title: "",
    titleAt: 0,
    ...saved,
    keys: { ...defaultShortcuts(), ...saved.keys },
  };
  if (!parsed.h.on && !parsed.v.on) {
    parsed.h.on = true;
    parsed.v.on = true;
  }
  return parsed;
}

export const settings = parseSettings(globalThis.localStorage?.getItem(STORAGE_KEY) ?? null);

export function saveSettings(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export function cameraSettings(cameraId: string): CameraSettings {
  return (settings.cams[cameraId] ??= { rot: 0, delay: 0 });
}
