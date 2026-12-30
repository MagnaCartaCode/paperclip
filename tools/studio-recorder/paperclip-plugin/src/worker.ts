import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { definePlugin, runWorker } from "@paperclipai/plugin-sdk";
import { OPEN_RECORDER_ACTION, RECORDER_URL, type RecorderStatus } from "./recorder.js";

const LAUNCHER = path.join(homedir(), "Movies", "Studio Recorder", "Studio Recorder.command");
const PAGE_TITLE = "<title>Studio Recorder</title>";
const CHECK_TIMEOUT_MS = 1500;

async function isRecorderRunning(): Promise<boolean> {
  try {
    const response = await fetch(RECORDER_URL, { signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
    return (await response.text()).includes(PAGE_TITLE);
  } catch {
    return false;
  }
}

async function ensureRecorder(): Promise<RecorderStatus> {
  if (await isRecorderRunning()) return "running";
  if (!existsSync(LAUNCHER)) return "missing";
  // Opened the way a double-click does, because macOS gives the camera permission to Terminal.
  await promisify(execFile)("/usr/bin/open", [LAUNCHER]);
  return "starting";
}

const plugin = definePlugin({
  async setup(ctx) {
    ctx.actions.register(OPEN_RECORDER_ACTION, async () => ({ status: await ensureRecorder() }));
  },
  async onHealth() {
    return { status: "ok" };
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
