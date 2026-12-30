import { usePluginAction, usePluginToast, type PluginHostContext } from "@paperclipai/plugin-sdk/ui";
import { OPEN_RECORDER_ACTION, RECORDER_URL, serverRecorderUrl, type RecorderStatus } from "../recorder.js";

const TAB_NAME = "studio-recorder";
/** The look of the other links in Paperclip's sidebar. */
const LINK_CLASSES =
  "design-sidebar-item flex items-center gap-2.5 mx-2 rounded-lg px-2 py-1.5 text-left text-(length:--text-compact) font-medium transition-colors text-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-ring";

/** Returns to the recorder's tab if there is one. Loading it again would interrupt a recording. */
function openRecorderTab(url: string): void {
  const tab = window.open("", TAB_NAME);
  if (!tab) throw new Error(`Chrome blocked the new tab. Allow pop-ups for this page, or open ${url}`);
  let isNewTab = false;
  try {
    isNewTab = tab.location.href === "about:blank";
  } catch {
    // The recorder is another site, so its address cannot be read. That means it is already open.
  }
  if (isNewTab) tab.location.href = url;
  tab.focus();
}

/** Opens in its own tab, because Paperclip's pages may not use the camera or share the screen. */
export function StudioRecorderLink({ context }: { context: PluginHostContext }) {
  const openRecorder = usePluginAction(OPEN_RECORDER_ACTION);
  const showToast = usePluginToast();

  async function handleClick() {
    try {
      const serverUrl = serverRecorderUrl(window.location.hostname);
      if (serverUrl) return openRecorderTab(serverUrl);
      const { status } = (await openRecorder({ companyId: context.companyId })) as { status: RecorderStatus };
      if (status === "running") return openRecorderTab(RECORDER_URL);
      if (status === "starting") {
        showToast({ title: "Starting Studio Recorder", body: "It opens in Chrome in a few seconds." });
        return;
      }
      showToast({ title: "Studio Recorder is not installed on this computer", tone: "error" });
    } catch (error) {
      const body = error instanceof Error ? error.message : String(error);
      showToast({ title: "Studio Recorder did not open", body, tone: "error" });
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={LINK_CLASSES}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-4 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 10.5" />
        <rect x="2" y="6" width="14" height="12" rx="2" />
      </svg>
      <span className="min-w-0 flex-1 truncate">Studio Recorder</span>
    </button>
  );
}
