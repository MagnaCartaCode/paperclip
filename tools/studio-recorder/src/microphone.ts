import { addToMix } from "./audio.js";
import { showProblem } from "./messages.js";
import { saveSettings, settings } from "./settings.js";

let microphone: { track: MediaStreamTrack; node: AudioNode } | null = null;

export function isMicrophoneOpen(): boolean {
  return microphone !== null;
}

export async function openMicrophone(id?: string): Promise<void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: id ? { exact: id } : undefined,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });
  microphone?.track.stop();
  microphone?.node.disconnect();

  const track = stream.getAudioTracks()[0]!;
  microphone = { track, node: addToMix(stream) };
  settings.mic = track.getSettings().deviceId ?? "";
  saveSettings();
  track.onended = () => showProblem("The microphone disconnected, so there is no sound. Pick another one at the top.");
}
