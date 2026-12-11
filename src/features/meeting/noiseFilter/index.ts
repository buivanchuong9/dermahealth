// The portal's one noise filter, wired to LiveKit microphone tracks.

import type { LocalAudioTrack } from "livekit-client";
import { createNoiseFilter } from "./controller";
import { createNoiseProcessor, noiseFilterSupported, type NoiseProcessor } from "./processor";

export type { NoiseFilterStatus } from "./controller";

/** A device preference, not personal data. */
const KEY = "meeting.noiseFilter";

export const noiseFilter = createNoiseFilter<NoiseProcessor>({
  supported: noiseFilterSupported,
  createProcessor: createNoiseProcessor,
  discard: (processor) => void processor.destroy().catch(() => undefined),
  preference: {
    read: () => {
      try {
        return localStorage.getItem(KEY) !== "off";
      } catch {
        return true;
      }
    },
    write: (enabled) => {
      try {
        localStorage.setItem(KEY, enabled ? "on" : "off");
      } catch {
        // Storage refused: the choice still holds for this visit.
      }
    },
  },
});

export function filterMicrophone(track: LocalAudioTrack): Promise<void> {
  return noiseFilter.attach({
    setProcessor: async (processor: NoiseProcessor) => {
      await track.setAudioContext(processor.context);
      await track.setProcessor(processor);
    },
    stopProcessor: () => track.stopProcessor(),
  });
}
