/** Chrome ties the recorder's settings and unsaved takes to this address, so it must match server.py. */
export const RECORDER_URL = "http://localhost:47811/";
export const OPEN_RECORDER_ACTION = "open-recorder";

/**
 * - running: the recorder answers, so the page can be opened.
 * - starting: the recorder was started and opens itself in Chrome.
 * - missing: the recorder is not installed on this computer.
 */
export type RecorderStatus = "running" | "starting" | "missing";
