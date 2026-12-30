/** Chrome ties the recorder's settings and unsaved takes to this address, so it must match server.py. */
export const RECORDER_URL = "http://localhost:47811/";
/**
 * On a server the recorder has an address of its own beside Paperclip's: the same name with this port.
 * Tailscale Funnel cannot open this port to the internet, so the recorder stays private there.
 */
const SERVER_PORT = 8444;
export const OPEN_RECORDER_ACTION = "open-recorder";

/**
 * - running: the recorder answers, so the page can be opened.
 * - starting: the recorder was started and opens itself in Chrome.
 * - missing: the recorder is not installed on this computer.
 */
export type RecorderStatus = "running" | "starting" | "missing";

/**
 * The address of the recorder on Paperclip's server, or null when Paperclip runs on this computer.
 * Both ways the camera is used, and the videos are saved, on the computer that shows the page.
 */
export function serverRecorderUrl(hostname: string): string | null {
  const isThisComputer = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  return isThisComputer ? null : `https://${hostname}:${SERVER_PORT}/`;
}
