/** Chrome features that TypeScript's DOM types do not describe yet. */

declare class MediaStreamTrackProcessor {
  constructor(options: { track: MediaStreamTrack; maxBufferSize?: number });
  readonly readable: ReadableStream<VideoFrame>;
}

declare class CaptureController {
  setFocusBehavior(behavior: "no-focus-change"): void;
}

interface DisplayMediaStreamOptions {
  controller?: CaptureController;
}

interface FileSystemHandle {
  queryPermission?(descriptor: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission?(descriptor: { mode: "readwrite" }): Promise<PermissionState>;
}

interface Window {
  showDirectoryPicker?(options: {
    mode: "readwrite";
    id: string;
    startIn: "videos";
  }): Promise<FileSystemDirectoryHandle>;
  documentPictureInPicture?: {
    requestWindow(options: { width: number; height: number }): Promise<Window>;
  };
}
