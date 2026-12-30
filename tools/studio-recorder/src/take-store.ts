import { RECORDING_KINDS, type RecordingKind } from "./formats.js";

export interface TakeFile {
  k: RecordingKind;
  /** File name in Chrome's private storage. */
  f: string;
}

/** The list of takes is saved in the browser. Rename a field only together with a migration, or unsaved takes are lost. */
export interface Take {
  /** Time when the recording started, in milliseconds. */
  id: string;
  /** False until a screen was shown during the take. After a crash it may be out of date. */
  screen?: boolean;
  secs?: number;
  files: TakeFile[];
}

export type WriterRequest =
  | { type: "open"; file: string }
  | { type: "write"; file: string; data: Uint8Array; position: number }
  | { type: "close"; file: string };

export interface WriterResponse {
  id: number;
  error?: string;
}

export interface WrittenChunk {
  data: Uint8Array;
  position: number;
}

const STORAGE_KEY = "takes";
const TAKE_FILE = /^(\d+)-([hvs])\.mp4$/;

let directory: FileSystemDirectoryHandle | null = null;
let sendToWriter: ((request: WriterRequest) => Promise<void>) | null = null;
/** Used only when Chrome's private storage is unavailable. */
const filesInMemory = new Map<string, BlobPart[]>();

/** Takes are written to Chrome's private storage while recording, so a crash does not lose them. */
export async function openTakeStore(): Promise<void> {
  try {
    directory = await navigator.storage.getDirectory();
    sendToWriter = startWriter();
    void navigator.storage.persist?.();
  } catch {
    directory = null;
    sendToWriter = null;
  }
}

function startWriter(): (request: WriterRequest) => Promise<void> {
  const worker = new Worker("take-writer.worker.js");
  const waiting = new Map<number, { resolve: () => void; reject: (error: Error) => void }>();
  let lastId = 0;
  worker.onmessage = ({ data }: MessageEvent<WriterResponse>) => {
    const request = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) request?.reject(new Error(data.error));
    else request?.resolve();
  };
  return (request) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, request });
    });
}

export function survivesCrash(): boolean {
  return directory !== null;
}

export function takeFileId(takeId: string, kind: RecordingKind): string {
  return `${takeId}-${kind}.mp4`;
}

export async function createTakeFile(file: string): Promise<WritableStream<WrittenChunk>> {
  const send = sendToWriter;
  if (send) {
    await send({ type: "open", file });
    return new WritableStream({
      write: ({ data, position }) => send({ type: "write", file, data, position }),
      close: () => send({ type: "close", file }),
    });
  }
  const parts: BlobPart[] = [];
  filesInMemory.set(file, parts);
  return new WritableStream({
    write: ({ data }) => {
      parts.push(data.slice());
    },
  });
}

/** Lets go of a file whose recording could not be finished, so that it can still be read. */
export async function releaseTakeFile(file: string): Promise<void> {
  await sendToWriter?.({ type: "close", file }).catch(() => {});
}

export async function readTakeFile(file: string): Promise<File> {
  if (directory) return (await directory.getFileHandle(file)).getFile();
  return new File(filesInMemory.get(file) ?? [], file);
}

export async function removeTakeFile(file: string): Promise<void> {
  await directory?.removeEntry(file).catch(() => {});
  filesInMemory.delete(file);
}

export function listTakes(): Take[] {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") as Take[];
}

function saveTakes(takes: Take[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(takes));
}

export function addTake(take: Take): void {
  saveTakes([...listTakes(), take]);
}

export function updateTake(id: string, changes: Partial<Take>): void {
  saveTakes(listTakes().map((take) => (take.id === id ? { ...take, ...changes } : take)));
}

export async function removeTake(take: Take): Promise<void> {
  for (const { f } of take.files) await removeTakeFile(f);
  saveTakes(listTakes().filter(({ id }) => id !== take.id));
}

/** Adds files that no take in the list knows about. */
export function addUnlistedFiles(takes: Take[], storedFiles: string[]): Take[] {
  const complete = takes.map((take) => ({ ...take, files: [...take.files] }));
  const listed = new Set(complete.flatMap((take) => take.files.map(({ f }) => f)));
  for (const file of storedFiles) {
    const [, id, kind] = TAKE_FILE.exec(file) ?? [];
    if (!id || !kind || listed.has(file)) continue;
    let take = complete.find((candidate) => candidate.id === id);
    if (!take) {
      take = { id, files: [] };
      complete.push(take);
    }
    take.files.push({ k: kind as RecordingKind, f: file });
    take.files.sort((a, b) => RECORDING_KINDS.indexOf(a.k) - RECORDING_KINDS.indexOf(b.k));
  }
  return complete;
}

/** After a crash Chrome may have lost the list of takes while the videos are still there. */
export async function recoverUnlistedTakes(): Promise<void> {
  if (!directory) return;
  const storedFiles: string[] = [];
  for await (const file of directory.keys()) storedFiles.push(file);
  saveTakes(addUnlistedFiles(listTakes(), storedFiles));
}
