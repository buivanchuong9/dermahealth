// React side of one call: a LiveKit room behind the cancellable session in callSession.ts.
import { useCallback, useEffect, useState } from "react";
import { createLocalTracks, DisconnectReason, Room, RoomEvent, Track, type LocalTrack } from "livekit-client";
import { createCallSession, type CallPhase, type RoomSignals } from "./callSession";
import { callExitOf, deviceErrorText, type CallExit, type DeviceKind } from "./logic";

export interface CallState {
  phase: CallPhase;
  exit: CallExit | null;
  remotes: RemoteMedia[];
  localVideo: Track | null;
  cameraOn: boolean;
  microphoneOn: boolean;
  audioBlocked: boolean;
}

export interface RemoteMedia {
  identity: string;
  video: Track | null;
  audio: Track | null;
  microphoneOn: boolean;
}

const IDLE: CallState = {
  phase: "idle",
  exit: null,
  remotes: [],
  localVideo: null,
  cameraOn: false,
  microphoneOn: false,
  audioBlocked: false,
};

function snapshot(room: Room): Partial<CallState> {
  const local = room.localParticipant;
  return {
    remotes: Array.from(room.remoteParticipants.values(), (remote) => {
      const camera = remote.getTrackPublication(Track.Source.Camera);
      const microphone = remote.getTrackPublication(Track.Source.Microphone);
      return {
        identity: remote.identity,
        video: camera?.isMuted ? null : (camera?.track ?? null),
        audio: microphone?.track ?? null,
        microphoneOn: !!microphone && !microphone.isMuted,
      };
    }),
    localVideo: local.getTrackPublication(Track.Source.Camera)?.track ?? null,
    cameraOn: local.isCameraEnabled,
    microphoneOn: local.isMicrophoneEnabled,
    audioBlocked: !room.canPlaybackAudio,
  };
}

function createRoom(signals: RoomSignals) {
  const room = new Room({ adaptiveStream: true, dynacast: true });
  for (const event of [
    RoomEvent.ParticipantConnected,
    RoomEvent.ParticipantDisconnected,
    RoomEvent.TrackSubscribed,
    RoomEvent.TrackUnsubscribed,
    RoomEvent.TrackMuted,
    RoomEvent.TrackUnmuted,
    RoomEvent.LocalTrackPublished,
    RoomEvent.LocalTrackUnpublished,
    RoomEvent.AudioPlaybackStatusChanged,
  ] as const) {
    room.on(event, signals.changed);
  }
  room.on(RoomEvent.Reconnecting, signals.reconnecting);
  room.on(RoomEvent.Reconnected, signals.reconnected);
  room.on(RoomEvent.Disconnected, (reason) =>
    signals.disconnected(reason === undefined ? undefined : DisconnectReason[reason]),
  );
  return {
    media: room,
    connect: (url: string, token: string) => room.connect(url, token),
    disconnect: () => room.disconnect(),
    publish: (track: LocalTrack) => room.localParticipant.publishTrack(track),
  };
}

// Tracks are created here, not by the room, so the session holds every one and can stop it.
async function createTrack(device: DeviceKind): Promise<LocalTrack> {
  const [track] = await createLocalTracks({ audio: device === "microphone", video: device === "camera" });
  return track;
}

export function useCallRoom() {
  const [state, setState] = useState<CallState>(IDLE);
  const [deviceErrors, setDeviceErrors] = useState<Partial<Record<DeviceKind, string>>>({});

  const [session] = useState(() =>
    createCallSession<LocalTrack, ReturnType<typeof createRoom>>({
      createRoom,
      createTrack,
      onPhase: (phase, reason) => {
        if (phase === "exited") setState({ ...IDLE, phase, exit: callExitOf(reason) });
        else if (phase === "idle" || phase === "connecting") setState({ ...IDLE, phase });
        else setState((previous) => ({ ...previous, phase }));
      },
      onChange: ({ media }) => {
        setState((previous) => ({ ...previous, ...snapshot(media) }));
      },
      onDeviceError: (device, error) =>
        setDeviceErrors((errors) => ({
          ...errors,
          [device]: error === null ? undefined : deviceErrorText(device, error),
        })),
    }),
  );

  /** Throws when the connection cannot be made; silent if the person left meanwhile. */
  const join = useCallback(
    (credentials: () => Promise<{ url: string; token: string }>, options?: { keepDevices?: boolean }) => {
      setDeviceErrors({});
      return session.join(credentials, options);
    },
    [session],
  );

  const startAudio = useCallback(async () => {
    await session.room()?.media.startAudio();
  }, [session]);

  // Leaving the screen releases the camera and microphone, connected or still on the way.
  useEffect(
    () => () => {
      void session.leave();
    },
    [session],
  );

  return {
    ...state,
    deviceErrors,
    join,
    disconnect: session.leave,
    setDevice: session.setDevice,
    startAudio,
  };
}
