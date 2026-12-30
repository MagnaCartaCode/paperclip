import { renderCameraDetails } from "./camera-panels.js";
import { formatUi, ui } from "./dom.js";
import type { InstagramLayout, YouTubeLayout } from "./geometry.js";
import { saveSettings, settings } from "./settings.js";

const WINDOW_MARGIN = 16;
const PANEL_GAP = 8;

export function initSettingsPanels(): void {
  ui.screenLayout.value = settings.layout;
  ui.ipadLayout.value = settings.ipadLayout;
  ui.instagramLayout.value = settings.ig;
  ui.countdownEnabled.checked = settings.cd;

  const update = () => {
    settings.layout = ui.screenLayout.value as YouTubeLayout;
    settings.ipadLayout = ui.ipadLayout.value as YouTubeLayout;
    settings.ig = ui.instagramLayout.value as InstagramLayout;
    settings.cd = ui.countdownEnabled.checked;
    saveSettings();
    renderCameraDetails();
  };
  for (const control of [ui.screenLayout, ui.ipadLayout, ui.instagramLayout, ui.countdownEnabled]) {
    control.onchange = update;
  }

  document.querySelectorAll<HTMLButtonElement>("[popovertarget]").forEach(initPanelButton);
}

/** Opens a panel beside its button and keeps it inside the window. */
function initPanelButton(button: HTMLButtonElement): void {
  const panel = button.popoverTargetElement as HTMLElement;
  button.setAttribute("aria-expanded", "false");
  panel.addEventListener("toggle", (event) => {
    const isOpen = event.newState === "open";
    button.setAttribute("aria-expanded", String(isOpen));
    if (!isOpen) return;

    const buttonArea = button.getBoundingClientRect();
    // A camera's panel opens next to its picture, so that the picture stays visible while it is adjusted.
    const picture = button.parentElement?.querySelector("canvas")?.getBoundingClientRect();
    let left = buttonArea.left + (buttonArea.width - panel.offsetWidth) / 2;
    if (picture) {
      const isLeftPicture = panel === formatUi.h.settings;
      left = isLeftPicture ? picture.right + WINDOW_MARGIN : picture.left - WINDOW_MARGIN - panel.offsetWidth;
    }
    const maxLeft = window.innerWidth - panel.offsetWidth - WINDOW_MARGIN;
    const bottom = picture ? picture.bottom : buttonArea.top - PANEL_GAP;
    panel.style.left = `${Math.max(WINDOW_MARGIN, Math.min(maxLeft, left))}px`;
    panel.style.top = `${Math.max(WINDOW_MARGIN, bottom - panel.offsetHeight)}px`;
  });
}
