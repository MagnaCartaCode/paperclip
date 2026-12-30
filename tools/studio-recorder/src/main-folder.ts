/** The one folder that the person chooses. Chrome remembers it in this database. */
const DATABASE = "studio";
const STORE = "kv";
const FOLDER_KEY = "root";

let folder: FileSystemDirectoryHandle | null = null;

function useStore<T>(use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const request = use(opening.result.transaction(STORE, "readwrite").objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    };
  });
}

export function getMainFolder(): FileSystemDirectoryHandle | null {
  return folder;
}

export async function loadMainFolder(): Promise<void> {
  const stored = await useStore((store) => store.get(FOLDER_KEY)).catch(() => null);
  folder = (stored as FileSystemDirectoryHandle | undefined) ?? null;
}

export function canChooseFolder(): boolean {
  return window.showDirectoryPicker !== undefined;
}

export async function chooseMainFolder(): Promise<void> {
  if (!window.showDirectoryPicker) return;
  const chosen = await window.showDirectoryPicker({ mode: "readwrite", id: "main", startIn: "videos" });
  folder = chosen;
  // If Chrome cannot remember the folder, it is asked for again next time.
  await useStore((store) => store.put(chosen, FOLDER_KEY)).catch(() => {});
}

/** Chrome may ask the person again after a restart. It shows its question only after a click. */
export async function mayUseFolder(handle: FileSystemDirectoryHandle, askPerson: boolean): Promise<boolean> {
  const access = { mode: "readwrite" } as const;
  if (!handle.queryPermission) return true;
  if ((await handle.queryPermission(access)) === "granted") return true;
  return askPerson && (await handle.requestPermission?.(access)) === "granted";
}
