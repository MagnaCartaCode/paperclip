import type { VideoFormat } from "./formats.js";

function byId<T extends HTMLElement>(id: string, type: abstract new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`The page has no ${type.name} with the id "${id}"`);
  return element;
}

function formatElements(name: "youtube" | "instagram") {
  return {
    picture: byId(`${name}-picture`, HTMLCanvasElement),
    warning: byId(`${name}-warning`, HTMLElement),
    cameraName: byId(`${name}-camera-name`, HTMLElement),
    settings: byId(`${name}-settings`, HTMLElement),
    camera: byId(`${name}-camera`, HTMLSelectElement),
    position: byId(`${name}-position`, HTMLInputElement),
    soundDelay: byId(`${name}-sound-delay`, HTMLInputElement),
    soundDelayValue: byId(`${name}-sound-delay-value`, HTMLElement),
    rotate: byId(`${name}-rotate`, HTMLButtonElement),
    detail: byId(`${name}-detail`, HTMLElement),
  };
}

export const formatUi: Record<VideoFormat, ReturnType<typeof formatElements>> = {
  h: formatElements("youtube"),
  v: formatElements("instagram"),
};

/** Looked up once, because the controls and the message move into the floating window and back. */
export const ui = {
  start: byId("start", HTMLElement),
  turnOn: byId("turn-on", HTMLButtonElement),
  message: byId("message", HTMLElement),
  countdown: byId("countdown", HTMLElement),
  icons: document.querySelector<SVGElement>("#icons")!,

  formatButtons: [...document.querySelectorAll<HTMLButtonElement>("[data-formats]")],
  sceneButtons: [...document.querySelectorAll<HTMLButtonElement>("[data-scene]")],
  controls: byId("controls", HTMLElement),
  controlsHome: byId("controls-home", HTMLElement),
  record: byId("record", HTMLButtonElement),
  recordLabel: byId("record-label", HTMLElement),
  changeShare: byId("change-share", HTMLButtonElement),
  swapCameras: byId("swap-cameras", HTMLButtonElement),
  floatControls: byId("float-controls", HTMLButtonElement),
  soundLevel: byId("sound-level-bar", HTMLElement),

  microphone: byId("microphone", HTMLSelectElement),
  settings: byId("settings", HTMLElement),
  screenLayout: byId("screen-layout", HTMLSelectElement),
  ipadLayout: byId("ipad-layout", HTMLSelectElement),
  instagramLayout: byId("instagram-layout", HTMLSelectElement),
  countdownEnabled: byId("countdown-enabled", HTMLInputElement),
  editShortcuts: byId("edit-shortcuts", HTMLButtonElement),

  saveDialog: byId("save-dialog", HTMLDialogElement),
  takeHeading: byId("take-heading", HTMLElement),
  takeSummary: byId("take-summary", HTMLElement),
  takeVideos: byId("take-videos", HTMLElement),
  videoTitle: byId("video-title", HTMLInputElement),
  earlierTitles: byId("earlier-titles", HTMLDataListElement),
  saveLocation: byId("save-location", HTMLElement),
  saveError: byId("save-error", HTMLElement),
  saveProgress: byId("save-progress", HTMLProgressElement),
  saveTake: byId("save-take", HTMLButtonElement),
  changeFolder: byId("change-folder", HTMLButtonElement),
  discardTake: byId("discard-take", HTMLButtonElement),

  shortcutsDialog: byId("shortcuts-dialog", HTMLDialogElement),
  shortcutList: byId("shortcut-list", HTMLElement),
  shortcutMessage: byId("shortcut-message", HTMLElement),
  shortcutsDone: byId("shortcuts-done", HTMLButtonElement),
  shortcutsReset: byId("shortcuts-reset", HTMLButtonElement),
};
