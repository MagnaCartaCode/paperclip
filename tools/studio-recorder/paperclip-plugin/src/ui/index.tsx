import { usePluginAction, usePluginToast, type PluginHostContext } from "@paperclipai/plugin-sdk/ui";
import { OPEN_RECORDER_ACTION, RECORDER_URL, type RecorderStatus } from "../recorder.js";

const TAB_NAME = "studio-recorder";

/** Returns to the recorder's tab if there is one. Loading it again would interrupt a recording. */
function openRecorderTab(): void {
  const tab = window.open("", TAB_NAME);
  if (!tab) throw new Error(`Chrome blocked the new tab. Allow pop-ups for this page, or open ${RECORDER_URL}`);
  let isNewTab = false;
  try {
    isNewTab = tab.location.href === "about:blank";
  } catch {
    // The recorder is another site, so its address cannot be read. That means it is already open.
  }
  if (isNewTab) tab.location.href = RECORDER_URL;
  tab.focus();
}

/** Opens in its own tab, because Paperclip's pages may not use the camera or share the screen. */
export function StudioRecorderButton({ context }: { context: PluginHostContext }) {
  const openRecorder = usePluginAction(OPEN_RECORDER_ACTION);
  const showToast = usePluginToast();

  async function handleClick() {
    try {
      const { status } = (await openRecorder({ companyId: context.companyId })) as { status: RecorderStatus };
      if (status === "running") return openRecorderTab();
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
      className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium outline-none focus-visible:border-ring border bg-background hover:bg-accent hover:text-accent-foreground h-9 gap-1.5 px-3 shrink-0"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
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
      Studio Recorder
    </button>
  );
}
