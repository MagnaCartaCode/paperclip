import { ui } from "./dom.js";
import { RECORDING_NAMES, formatClock, formatFileSize } from "./formats.js";
import { canChooseFolder, chooseMainFolder, getMainFolder, loadMainFolder, mayUseFolder } from "./main-folder.js";
import { describeError, showMessage, toError } from "./messages.js";
import { saveSettings, settings } from "./settings.js";
import { UNTITLED, cleanTitle, findTakeLocation, folderKey, listVideoTitles } from "./take-location.js";
import { saveTakeTo } from "./take-saver.js";
import { listTakes, readTakeFile, removeTake, survivesCrash, type Take } from "./take-store.js";

/** The last title is offered again for this long, because takes of one video are usually filmed together. */
const TITLE_REUSE_MS = 12 * 60 * 60 * 1000;
const MAX_SUGGESTED_TITLES = 30;
/** A file up to this size holds no picture. */
const EMPTY_FILE_BYTES = 2000;
const DISCARD_LABEL = "Discard";
const NOT_SAVED = "Your take is still here.";

let currentTake: Take | null = null;
let previewUrls: string[] = [];
let locationRequest = 0;

export function isSaveDialogOpen(): boolean {
  return ui.saveDialog.open;
}

/** True while closing the page would lose a take. */
export function wouldLoseTake(): boolean {
  return currentTake !== null && !survivesCrash();
}

export async function askToSave(take: Take, options: { note?: string; recovered?: boolean } = {}): Promise<void> {
  currentTake = take;
  const size = await renderPreviews(take);
  const length = take.secs ? `${formatClock(take.secs)} long, ` : "";
  const safety = survivesCrash()
    ? "It is kept safe here until you save or discard it."
    : "Save it before closing this tab.";
  ui.takeHeading.textContent = options.recovered ? "This take was never saved" : "Take ready";
  ui.takeSummary.textContent = `${length}${formatFileSize(size)} in total. ${safety}`;
  const isSameSession = Date.now() - settings.titleAt < TITLE_REUSE_MS;
  ui.videoTitle.value = isSameSession && !options.recovered ? settings.title : "";
  ui.saveError.textContent = options.note ?? "";
  ui.discardTake.textContent = DISCARD_LABEL;
  setSaving(false);

  await loadMainFolder();
  await renderLocation();
  if (!ui.saveDialog.open) ui.saveDialog.showModal();
  ui.videoTitle.focus();
  ui.videoTitle.select();
}

/** Asks about the next take that was recorded but not saved, for example after a crash. */
export async function askAboutUnsavedTakes(): Promise<void> {
  for (const take of listTakes()) {
    const files = await Promise.all(take.files.map(({ f }) => readTakeFile(f).catch(() => null)));
    if (files.some((file) => file && file.size > EMPTY_FILE_BYTES)) return askToSave(take, { recovered: true });
    await removeTake(take);
  }
}

function clearPreviews(): void {
  previewUrls.forEach((url) => URL.revokeObjectURL(url));
  previewUrls = [];
  ui.takeVideos.replaceChildren();
}

/** Shows the videos of a take and returns their total size in bytes. */
async function renderPreviews(take: Take): Promise<number> {
  clearPreviews();
  let totalSize = 0;
  for (const { k, f } of take.files) {
    const file = await readTakeFile(f).catch(() => null);
    if (!file) continue;
    totalSize += file.size;
    const url = URL.createObjectURL(file);
    previewUrls.push(url);

    const video = document.createElement("video");
    video.controls = true;
    video.preload = "metadata";
    video.src = url;
    const caption = document.createElement("figcaption");
    caption.textContent = `${RECORDING_NAMES[k]}, ${formatFileSize(file.size)}`;
    const figure = document.createElement("figure");
    figure.append(video, caption);
    ui.takeVideos.append(figure);
  }
  ui.takeVideos.classList.toggle("compact", take.files.length > 2);
  return totalSize;
}

function setSaving(isSaving: boolean): void {
  for (const control of [ui.saveTake, ui.changeFolder, ui.discardTake, ui.videoTitle]) control.disabled = isSaving;
  ui.saveProgress.hidden = !isSaving;
}

/** Shows where the take will go while the person types the title. */
async function renderLocation(): Promise<void> {
  const request = ++locationRequest;
  const folder = getMainFolder();
  let text: string;
  let titles: string[] | null = null;

  if (!canChooseFolder()) {
    text = "The files go to your Downloads folder.";
  } else if (!folder || !currentTake) {
    text = "Choose your main folder once. Every video then gets its own folder inside it.";
  } else {
    text = `${folder.name} / … ${cleanTitle(ui.videoTitle.value)}`;
    try {
      if (await mayUseFolder(folder, false)) {
        const recordedAt = Number(currentTake.id);
        const location = await findTakeLocation(folder, ui.videoTitle.value, recordedAt, settings.nums);
        text = `${folder.name} / ${location.videoFolder} / ${location.takeFolder}`;
        titles = await listVideoTitles(folder);
      }
    } catch (error) {
      if (toError(error).name === "NotFoundError") {
        text = `The main folder “${folder.name}” is missing. Connect its drive or choose another folder.`;
      }
    }
  }

  // The person typed on while the folder was being read, so a newer answer is on its way.
  if (request !== locationRequest) return;
  ui.saveLocation.textContent = text;
  ui.saveTake.textContent = folder ? "Save" : "Choose main folder and save";
  ui.changeFolder.hidden = !folder;
  if (titles) {
    const options = titles.slice(0, MAX_SUGGESTED_TITLES).map((title) => new Option("", title));
    ui.earlierTitles.replaceChildren(...options);
  }
}

function describeSaveError(thrown: unknown, folder: FileSystemDirectoryHandle): string {
  const error = toError(thrown);
  if (error.name === "QuotaExceededError") return "the disk is full";
  if (error.name === "NotFoundError") return `the main folder “${folder.name}” is missing`;
  return error.message;
}

async function saveCurrentTake(take: Take, folder: FileSystemDirectoryHandle): Promise<void> {
  setSaving(true);
  ui.saveError.textContent = "";
  try {
    const { location, recordingNames } = await saveTakeTo(
      folder,
      take,
      ui.videoTitle.value,
      settings.nums,
      (progress) => (ui.saveProgress.value = progress),
    );
    settings.nums[folderKey(location.videoFolder)] = location.takeNumber;
    settings.title = location.title === UNTITLED ? "" : location.title;
    settings.titleAt = Date.now();
    saveSettings();
    await closeTake(take);
    showMessage(`Saved in ${location.videoFolder} / ${location.takeFolder}: ${recordingNames.join(", ")}`);
    void askAboutUnsavedTakes();
  } catch (error) {
    setSaving(false);
    await renderLocation();
    ui.saveError.textContent = `Not saved: ${describeSaveError(error, folder)}. ${NOT_SAVED}`;
  }
}

async function changeFolder(): Promise<boolean> {
  try {
    await chooseMainFolder();
    ui.saveError.textContent = "";
    await renderLocation();
    return true;
  } catch (error) {
    const isCancelled = toError(error).name === "AbortError";
    ui.saveError.textContent = isCancelled ? `No folder chosen. ${NOT_SAVED}` : describeError(error);
    return false;
  }
}

/** For browsers that cannot write to a chosen folder. */
async function downloadTake(take: Take): Promise<void> {
  for (const { k, f } of take.files) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await readTakeFile(f));
    link.download = `${cleanTitle(ui.videoTitle.value)} - ${RECORDING_NAMES[k]}.mp4`;
    link.click();
  }
}

/** Removes the take from Chrome's storage after it was saved or discarded. */
async function closeTake(take: Take): Promise<void> {
  clearPreviews();
  await removeTake(take);
  currentTake = null;
  ui.saveDialog.close();
}

export function initSaveDialog(): void {
  ui.videoTitle.oninput = () => void renderLocation();
  ui.videoTitle.onkeydown = (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    ui.saveTake.click();
  };
  ui.changeFolder.onclick = () => void changeFolder();
  ui.saveTake.onclick = async () => {
    if (!currentTake) return;
    if (!canChooseFolder()) return downloadTake(currentTake);
    if (!getMainFolder() && !(await changeFolder())) return;
    const folder = getMainFolder();
    if (folder) await saveCurrentTake(currentTake, folder);
  };
  ui.discardTake.onclick = async () => {
    if (!currentTake) return;
    if (ui.discardTake.textContent === DISCARD_LABEL) {
      ui.discardTake.textContent = "Delete this take for good?";
      return;
    }
    await closeTake(currentTake);
    showMessage("Take discarded.");
    void askAboutUnsavedTakes();
  };

  // Esc must never lose sight of an unsaved take. Chrome ignores preventDefault on a second Esc, so it also reopens.
  ui.saveDialog.addEventListener("cancel", (event) => event.preventDefault());
  ui.saveDialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") event.preventDefault();
  });
  ui.saveDialog.addEventListener("close", () => {
    if (currentTake) ui.saveDialog.showModal();
  });
}
