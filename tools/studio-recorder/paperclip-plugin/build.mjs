import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import { createPluginBundlerPresets } from "../../../packages/plugins/sdk/dist/bundlers.js";

const pluginRoot = path.dirname(fileURLToPath(import.meta.url));
const { worker, manifest, ui } = createPluginBundlerPresets({ uiEntry: "src/ui/index.tsx" }).esbuild;

// The plugin is not a pnpm workspace package, so the SDK comes from this checkout by path.
const shared = {
  absWorkingDir: pluginRoot,
  alias: { "@paperclipai/plugin-sdk": path.join(pluginRoot, "../../../packages/plugins/sdk/dist/index.js") },
};
await Promise.all([
  esbuild.build({ ...worker, ...shared }),
  esbuild.build({ ...manifest, absWorkingDir: pluginRoot }),
  esbuild.build({ ...ui, absWorkingDir: pluginRoot, jsx: "automatic" }),
]);
