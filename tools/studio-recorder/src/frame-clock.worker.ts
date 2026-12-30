/** A worker's timer keeps full speed while the recorder's tab is hidden behind slides. */
const TICKS_PER_SECOND = 90;

setInterval(() => self.postMessage(null), 1000 / TICKS_PER_SECOND);

export {};
