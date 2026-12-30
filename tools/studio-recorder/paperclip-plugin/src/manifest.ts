import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

const manifest: PaperclipPluginManifestV1 = {
  id: "studio-recorder",
  apiVersion: 1,
  version: "0.1.0",
  displayName: "Studio Recorder",
  description: "Opens Studio Recorder, which films one take for YouTube and Instagram, from every page.",
  author: "Studio Recorder",
  categories: ["ui"],
  capabilities: ["ui.action.register"],
  entrypoints: { worker: "./dist/worker.js", ui: "./dist/ui" },
  ui: {
    slots: [
      {
        // The top bar shows in every Paperclip layout. The new sidebar has no place for plugins.
        type: "globalToolbarButton",
        id: "studio-recorder-button",
        displayName: "Studio Recorder",
        exportName: "StudioRecorderButton",
      },
    ],
  },
};

export default manifest;
