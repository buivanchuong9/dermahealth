import type { CameraView } from "./logic";

export type CameraPose = Pick<CameraView, "position" | "target" | "up" | "zoom">;

/** Lets two viewers follow each other's camera while synchronisation is on. */
export function createViewerLink() {
  const listeners = new Map<string, (pose: CameraPose) => void>();
  return {
    join(name: string, listener: (pose: CameraPose) => void) {
      listeners.set(name, listener);
      return () => {
        listeners.delete(name);
      };
    },
    publish(from: string, pose: CameraPose) {
      for (const [name, listener] of listeners) if (name !== from) listener(pose);
    },
  };
}

export type ViewerLink = ReturnType<typeof createViewerLink>;
