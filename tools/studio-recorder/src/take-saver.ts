import { ALL_FORMATS, BlobSource, Conversion, Input, Mp4OutputFormat, Output, StreamTarget } from "mediabunny";
import { RECORDING_NAMES } from "./formats.js";
import { mayUseFolder } from "./main-folder.js";
import { EDITED_FOLDER, findTakeLocation, takeFileName, type TakeLocation } from "./take-location.js";
import { readTakeFile, type Take } from "./take-store.js";

export interface SavedTake {
  location: TakeLocation;
  recordingNames: string[];
}

/** Rewrites the crash-safe file as a standard MP4 that editors open. Picture and sound are copied, not encoded again. */
export async function writeStandardMp4(
  file: File,
  target: FileSystemFileHandle,
  onProgress: (progress: number) => void,
): Promise<void> {
  const stream = await target.createWritable();
  try {
    const conversion = await Conversion.init({
      input: new Input({ source: new BlobSource(file), formats: ALL_FORMATS }),
      output: new Output({
        format: new Mp4OutputFormat({ fastStart: false }),
        target: new StreamTarget(stream, { chunked: true }),
      }),
      showWarnings: false,
    });
    if (!conversion.isValid || conversion.discardedTracks.length) throw new Error("The take cannot be rewritten");
    conversion.onProgress = onProgress;
    await conversion.execute();
  } catch (error) {
    console.warn("Copying the take as it was recorded instead", error);
    await stream.abort().catch(() => {});
    const copy = await target.createWritable();
    await copy.write(file);
    await copy.close();
  }
}

async function readRecordings(take: Take): Promise<{ name: string; file: File }[]> {
  const recordings: { name: string; file: File }[] = [];
  for (const { k, f } of take.files) {
    const file = await readTakeFile(f).catch(() => null);
    if (file?.size) recordings.push({ name: RECORDING_NAMES[k], file });
  }
  return recordings;
}

/** Saves all files of a take, or none: if one fails, everything that this save created is removed again. */
export async function saveTakeTo(
  mainFolder: FileSystemDirectoryHandle,
  take: Take,
  typedTitle: string,
  highestTakeNumbers: Record<string, number>,
  onProgress: (progress: number) => void,
): Promise<SavedTake> {
  if (!(await mayUseFolder(mainFolder, true))) {
    throw new Error(
      "Chrome was not allowed to use the main folder. Press Save again and allow it, or choose another folder",
    );
  }
  const recordings = await readRecordings(take);
  if (!recordings.length) throw new Error("there is no video in this take");

  const location = await findTakeLocation(mainFolder, typedTitle, Number(take.id), highestTakeNumbers);
  const undo: (() => Promise<void>)[] = [];
  try {
    const videoFolder = await mainFolder.getDirectoryHandle(location.videoFolder, { create: true });
    if (location.isNewVideo) undo.push(() => mainFolder.removeEntry(location.videoFolder));
    const takeFolder = await videoFolder.getDirectoryHandle(location.takeFolder, { create: true });
    undo.push(() => videoFolder.removeEntry(location.takeFolder));

    for (const [index, { name, file }] of recordings.entries()) {
      const fileName = takeFileName(location, name);
      const target = await takeFolder.getFileHandle(fileName, { create: true });
      undo.push(() => takeFolder.removeEntry(fileName));
      await writeStandardMp4(file, target, (progress) => onProgress((index + progress) / recordings.length));
      if (!(await target.getFile()).size) throw new Error("the saved file is empty");
    }
    if (location.isNewVideo) await videoFolder.getDirectoryHandle(EDITED_FOLDER, { create: true }).catch(() => {});
  } catch (error) {
    // removeEntry refuses a folder that is not empty, so this never removes a file that was there before.
    for (const step of undo.reverse()) await step().catch(() => {});
    throw error;
  }
  return { location, recordingNames: recordings.map(({ name }) => name) };
}
