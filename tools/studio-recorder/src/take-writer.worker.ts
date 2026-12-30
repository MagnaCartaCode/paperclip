import type { WriterRequest, WriterResponse } from "./take-store.js";

interface SyncAccessHandle {
  write(data: Uint8Array, options: { at: number }): number;
  flush(): void;
  close(): void;
}

const openFiles = new Map<string, SyncAccessHandle>();
let queue = Promise.resolve();

async function handle(request: WriterRequest): Promise<void> {
  if (request.type === "open") {
    const directory = await navigator.storage.getDirectory();
    const file = await directory.getFileHandle(request.file, { create: true });
    const access = await (
      file as unknown as { createSyncAccessHandle(): Promise<SyncAccessHandle> }
    ).createSyncAccessHandle();
    openFiles.set(request.file, access);
    return;
  }

  const access = openFiles.get(request.file);
  if (request.type === "close") {
    access?.close();
    openFiles.delete(request.file);
    return;
  }

  if (!access) throw new Error(`${request.file} is not open`);
  let written = 0;
  while (written < request.data.length) {
    written += access.write(request.data.subarray(written), { at: request.position + written });
  }
  access.flush();
}

self.onmessage = ({ data }: MessageEvent<{ id: number; request: WriterRequest }>) => {
  queue = queue.then(async () => {
    const response: WriterResponse = { id: data.id };
    try {
      await handle(data.request);
    } catch (error) {
      response.error = String(error);
    }
    self.postMessage(response);
  });
};
