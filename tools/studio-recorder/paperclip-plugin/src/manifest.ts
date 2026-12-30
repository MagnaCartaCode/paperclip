import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

const manifest: PaperclipPluginManifestV1 = {
  id: "studio-recorder",
  apiVersion: 1,
  version: "0.2.0",
  displayName: "Studio Recorder",
  description: "Opens Studio Recorder, which films one take for YouTube and Instagram, from the sidebar.",
  author: "Studio Recorder",
  categories: ["ui"],
  capabilities: ["ui.sidebar.register"],
  entrypoints: { worker: "./dist/worker.js", ui: "./dist/ui" },
  ui: {
    slots: [
      {
        type: "sidebar",
        id: "studio-recorder-link",
        displayName: "Studio Recorder",
        exportName: "StudioRecorderLink",
      },
    ],
  },
};

export default manifest;
