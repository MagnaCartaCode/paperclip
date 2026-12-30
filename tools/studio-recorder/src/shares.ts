import { addToMix } from "./audio.js";
import type { Scene, ShareKind } from "./formats.js";
import { followTrack, type VideoSource } from "./video-source.js";

interface Share extends VideoSource {
  stream: MediaStream;
  sound: AudioNode | null;
}

const shares: Record<ShareKind, Share | null> = { screen: null, ipad: null };
let scene: Scene = "cam";
let handleShareEnd: (kind: ShareKind) => void = () => {};

export function onShareEnd(handler: (kind: ShareKind) => void): void {
  handleShareEnd = handler;
}

export function currentScene(): Scene {
  return scene;
}

export function setCurrentScene(next: Scene): void {
  scene = next;
}

/** The share that a scene needs, or null when it shows only the person. */
export function shareKindFor(forScene: Scene): ShareKind | null {
  if (forScene === "cam") return null;
  return forScene === "ipad" ? "ipad" : "screen";
}

export function getShare(kind: ShareKind): VideoSource | null {
  return shares[kind];
}

/** The screen or iPad in the current scene. */
export function visibleShare(): VideoSource | null {
  const kind = shareKindFor(scene);
  return kind && shares[kind];
}

export async function startShare(kind: ShareKind): Promise<void> {
  const options: DisplayMediaStreamOptions = {
    video: { frameRate: 30, width: { max: 3840 }, height: { max: 2160 } },
    audio: kind === "screen",
  };
  if ("CaptureController" in window) options.controller = new CaptureController();
  const stream = await navigator.mediaDevices.getDisplayMedia(options);
  try {
    options.controller?.setFocusBehavior("no-focus-change");
  } catch {
    // Chrome allows this only for a tab or window, not for the whole screen.
  }

  const previous = shares[kind];
  if (previous) {
    previous.closed = true;
    previous.stream.getTracks().forEach((track) => track.stop());
    previous.sound?.disconnect();
  }

  const soundTracks = stream.getAudioTracks();
  const share: Share = {
    stream,
    frame: null,
    closed: false,
    sound: soundTracks.length ? addToMix(new MediaStream(soundTracks)) : null,
  };
  shares[kind] = share;
  const track = stream.getVideoTracks()[0]!;
  void followTrack(share, track);
  track.onended = () => {
    if (shares[kind] !== share) return;
    share.sound?.disconnect();
    shares[kind] = null;
    handleShareEnd(kind);
  };
}
