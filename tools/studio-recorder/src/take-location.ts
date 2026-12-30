export const UNTITLED = "Untitled";
export const EDITED_FOLDER = "Edited";

const MAX_TITLE_CHARACTERS = 60;
const VIDEO_FOLDER = /^\d{4}-\d\d-\d\d (.+)$/;
const TAKE_FOLDER = /^take (\d+)/i;

export interface TakeLocation {
  title: string;
  videoFolder: string;
  takeFolder: string;
  takeNumber: number;
  isNewVideo: boolean;
}

/** Makes names that macOS treats as the same folder compare as equal. */
export function folderKey(name: string): string {
  return name.normalize("NFC").toLowerCase();
}

/** Turns what the person typed into a name that is safe for a folder. */
export function cleanTitle(typed: string): string {
  const safe = typed
    .normalize("NFC")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
  const short = Array.from(safe).slice(0, MAX_TITLE_CHARACTERS).join("");
  return short.replace(/[. ]+$/, "").trim() || UNTITLED;
}

export function formatDay(time: number): string {
  const date = new Date(time);
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

export function takeFileName(location: TakeLocation, recordingName: string): string {
  return `${location.title} - T${location.takeNumber} - ${recordingName}.mp4`;
}

/**
 * Decides where a take goes: main folder / date and title / Take 1, 2, 3...
 * The same title continues in its own folder, also on another day. Untitled takes stay together for one day only.
 */
export async function findTakeLocation(
  mainFolder: FileSystemDirectoryHandle,
  typedTitle: string,
  recordedAt: number,
  highestTakeNumbers: Record<string, number>,
): Promise<TakeLocation> {
  const title = cleanTitle(typedTitle);
  const newFolder = `${formatDay(recordedAt)} ${title}`;
  let existing: FileSystemDirectoryHandle | null = null;
  for await (const [name, handle] of mainFolder.entries()) {
    if (handle.kind !== "directory") continue;
    const matches =
      title === UNTITLED
        ? folderKey(name) === folderKey(newFolder)
        : folderKey(VIDEO_FOLDER.exec(name)?.[1] ?? name) === folderKey(title);
    if (matches && (!existing || name > existing.name)) existing = handle as FileSystemDirectoryHandle;
  }

  let highest = 0;
  if (existing) {
    highest = highestTakeNumbers[folderKey(existing.name)] ?? 0;
    for await (const name of existing.keys()) highest = Math.max(highest, Number(TAKE_FOLDER.exec(name)?.[1] ?? 0));
  }
  return {
    title,
    videoFolder: existing?.name ?? newFolder,
    takeFolder: `Take ${highest + 1}`,
    takeNumber: highest + 1,
    isNewVideo: !existing,
  };
}

/** Titles used before, newest first. */
export async function listVideoTitles(mainFolder: FileSystemDirectoryHandle): Promise<string[]> {
  const folders: string[] = [];
  for await (const [name, handle] of mainFolder.entries()) {
    if (handle.kind === "directory" && VIDEO_FOLDER.test(name)) folders.push(name);
  }
  const titles = folders
    .sort()
    .reverse()
    .map((name) => VIDEO_FOLDER.exec(name)?.[1] ?? name);
  return [...new Set(titles)].filter((title) => title !== UNTITLED);
}
