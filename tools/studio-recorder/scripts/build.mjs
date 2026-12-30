import { copyFile, cp, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputRoot = path.join(packageRoot, "app");

await mkdir(outputRoot, { recursive: true });
await cp(path.join(packageRoot, "public"), outputRoot, { recursive: true });
// Mediabunny is bundled into recorder.js. Its MPL-2.0 license has to travel with it.
await copyFile(
  path.join(packageRoot, "node_modules/mediabunny/LICENSE"),
  path.join(outputRoot, "mediabunny-LICENSE.txt"),
);
await esbuild.build({
  // The workers and the sound worklet run outside the page, so each one is a file of its own.
  entryPoints: {
    recorder: path.join(packageRoot, "src/main.ts"),
    "frame-clock.worker": path.join(packageRoot, "src/frame-clock.worker.ts"),
    "take-writer.worker": path.join(packageRoot, "src/take-writer.worker.ts"),
    "sound-tap.worklet": path.join(packageRoot, "src/sound-tap.worklet.ts"),
  },
  outdir: outputRoot,
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2022"],
  legalComments: "inline",
  logLevel: "info",
});
