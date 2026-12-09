// The life of one call, free of React and of the media SDK so node --test can run it.
//
// Connecting waits on the server, on the media server and on a permission prompt, and
// the person can leave during any of those waits. Every wait is therefore followed by
// "is this still the call the person is in?", and whatever arrived late is shut.

import type { DeviceKind } from "./logic";

export interface LocalMedia {
  mute(): Promise<unknown>;
  unmute(): Promise<unknown>;
  /** Releases the camera or microphone. */
  stop(): void;
}

export interface CallRoom<T extends LocalMedia> {
  connect(url: string, token: string): Promise<unknown>;
  disconnect(): Promise<unknown>;
  publish(track: T): Promise<unknown>;
}

export interface RoomSignals {
  changed(): void;
  reconnecting(): void;
  reconnected(): void;
  /** `reason` is the name of a livekit-client DisconnectReason. */
  disconnected(reason: string | undefined): void;
}

export type CallPhase = "idle" | "connecting" | "connected" | "reconnecting" | "exited";

export interface CallOptions<T extends LocalMedia, R extends CallRoom<T>> {
  createRoom(signals: RoomSignals): R;
  /** Asks the browser for the device; may stay pending on a permission prompt. */
  createTrack(device: DeviceKind): Promise<T>;
  onPhase(phase: CallPhase, reason?: string): void;
  onChange(room: R): void;
  /** `error` is null once the device works. */
  onDeviceError(device: DeviceKind, error: unknown): void;
}

interface Call<T, R> {
  /** Asks the server for media rights for this connection; see `join`. */
  admit?: () => Promise<unknown>;
  room: R | null;
  tracks: Map<DeviceKind, T>;
  /** Device changes run one after another, so one device is never asked for twice. */
  queue: Partial<Record<DeviceKind, Promise<void>>>;
}

export function createCallSession<T extends LocalMedia, R extends CallRoom<T>>(
  options: CallOptions<T, R>,
) {
  let current: Call<T, R> | null = null;
  /** What the person last chose, kept so a reconnection does not switch a device back on. */
  const wanted: Record<DeviceKind, boolean> = { microphone: true, camera: true };

  const release = async (call: Call<T, R>) => {
    // Synchronously first: the light goes out now, not when the server has answered.
    for (const track of call.tracks.values()) track.stop();
    call.tracks.clear();
    await call.room?.disconnect();
  };

  /** Ends the current call, including one that is still being set up. */
  const leave = async (): Promise<void> => {
    const call = current;
    if (!call) return;
    current = null;
    if (call.room) options.onPhase("exited", "CLIENT_INITIATED");
    await release(call);
  };

  const applyDevice = async (call: Call<T, R>, device: DeviceKind, enabled: boolean) => {
    const room = call.room;
    if (current !== call || !room) return;
    let track = call.tracks.get(device);
    try {
      if (!track) {
        if (!enabled) return;
        track = await options.createTrack(device);
        if (current !== call) return track.stop();
        call.tracks.set(device, track);
        try {
          await room.publish(track);
        } catch (error) {
          call.tracks.delete(device);
          track.stop();
          throw error;
        }
      } else if (enabled) {
        // Turning a camera back on opens the device again.
        await track.unmute();
      } else {
        await track.mute();
      }
      if (current !== call) return track.stop();
      options.onDeviceError(device, null);
    } catch (error) {
      if (current !== call) return track?.stop();
      options.onDeviceError(device, error);
    }
    options.onChange(room);
  };

  const queueDevice = (call: Call<T, R>, device: DeviceKind, enabled: boolean) => {
    const next = (call.queue[device] ?? Promise.resolve()).then(() =>
      applyDevice(call, device, enabled),
    );
    call.queue[device] = next;
    return next;
  };

  return {
    leave,
    /** The room of the current call, if it has one yet. */
    room: (): R | null => current?.room ?? null,

    /**
     * Gets a credential and connects. Resolves quietly if the person left meanwhile;
     * throws only for a failure of the call they are still waiting for.
     * `keepDevices` rejoins with the camera and microphone as the person last set them.
     */
    async join(
      credentials: () => Promise<{ url: string; token: string }>,
      { keepDevices = false, admit }: { keepDevices?: boolean; admit?: () => Promise<unknown> } = {},
    ): Promise<void> {
      void leave();
      if (!keepDevices) wanted.microphone = wanted.camera = true;
      const call: Call<T, R> = { admit, room: null, tracks: new Map(), queue: {} };
      current = call;
      try {
        const access = await credentials();
        if (current !== call) return;

        const guarded =
          <A extends unknown[]>(run: (...args: A) => void) =>
          (...args: A) => {
            if (current === call) run(...args);
          };
        const room: R = options.createRoom({
          changed: guarded(() => options.onChange(room)),
          reconnecting: guarded(() => options.onPhase("reconnecting")),
          reconnected: guarded(() => {
            options.onPhase("connected");
            options.onChange(room);
            // A new connection starts without media rights, whatever the last one had.
            void call.admit?.().catch(() => undefined);
          }),
          // Closed from outside: nothing still pending may bring the media back.
          disconnected: guarded((reason?: string) => {
            current = null;
            options.onPhase("exited", reason);
            void release(call);
          }),
        });
        call.room = room;
        options.onPhase("connecting");

        await room.connect(access.url, access.token);
        if (current !== call) return void (await release(call));
        // The credential opens no media by itself: the server checks the seat again and
        // only then lets this connection publish and subscribe. Nothing is published before.
        await call.admit?.();
        if (current !== call) return void (await release(call));
        options.onPhase("connected");
        options.onChange(room);
      } catch (error) {
        if (current !== call) return;
        current = null;
        if (call.room) options.onPhase("idle");
        await release(call);
        throw error;
      }
      // Each device on its own, so a refused camera still leaves a working voice call.
      await queueDevice(call, "microphone", wanted.microphone);
      await queueDevice(call, "camera", wanted.camera);
    },

    async setDevice(device: DeviceKind, enabled: boolean): Promise<void> {
      if (!current) return;
      wanted[device] = enabled;
      await queueDevice(current, device, enabled);
    },
  };
}
