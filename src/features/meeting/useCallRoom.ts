// React side of one call: a LiveKit room behind the cancellable session in callSession.ts.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AudioPresets, createLocalTracks, DisconnectReason, LocalAudioTrack, Room, RoomEvent, ScreenSharePresets, Track, type LocalTrack } from "livekit-client";
import { createCallSession, type CallPhase, type RoomSignals } from "./callSession";
import { callExitOf, deviceErrorText, type CallExit, type DeviceKind } from "./logic";
import { filterMicrophone, noiseFilter } from "./noiseFilter";
import { canShareScreen, screenCaptureOptions, screenShareFailureOf, SCREEN_SHARE_TEXT } from "./screenShare";

export interface CallState {
  phase: CallPhase;
  exit: CallExit | null;
  remotes: RemoteMedia[];
  localVideo: Track | null;
  cameraOn: boolean;
  microphoneOn: boolean;
  audioBlocked: boolean;
  /** This person's own shared screen, while they share. */
  localScreen: Track | null;
  /** Their shared screen goes out with its sound. */
  localScreenAudio: boolean;
  /** The server's word on who is speaking now (LiveKit active speakers), by identity. */
  speaking: string[];
  /** The server hears this person speaking (their own identity is not among `remotes`). */
  localSpeaking: boolean;
}

export interface RemoteMedia {
  identity: string;
  video: Track | null;
  audio: Track | null;
  microphoneOn: boolean;
  /** What this person is sharing, if anything. */
  screen: Track | null;
  /** The sound of what they share. */
  screenAudio: Track | null;
}

const IDLE: CallState = {
  phase: "idle",
  exit: null,
  remotes: [],
  localVideo: null,
  cameraOn: false,
  microphoneOn: false,
  audioBlocked: false,
  localScreen: null,
  localScreenAudio: false,
  speaking: [],
  localSpeaking: false,
};

function snapshot(room: Room): Partial<CallState> {
  const local = room.localParticipant;
  return {
    remotes: Array.from(room.remoteParticipants.values(), (remote) => {
      const camera = remote.getTrackPublication(Track.Source.Camera);
      const microphone = remote.getTrackPublication(Track.Source.Microphone);
      const screen = remote.getTrackPublication(Track.Source.ScreenShare);
      const screenAudio = remote.getTrackPublication(Track.Source.ScreenShareAudio);
      return {
        identity: remote.identity,
        video: camera?.isMuted ? null : (camera?.track ?? null),
        audio: microphone?.track ?? null,
        microphoneOn: !!microphone && !microphone.isMuted,
        screen: screen?.isMuted ? null : (screen?.track ?? null),
        screenAudio: screenAudio?.track ?? null,
      };
    }),
    localVideo: local.getTrackPublication(Track.Source.Camera)?.track ?? null,
    cameraOn: local.isCameraEnabled,
    microphoneOn: local.isMicrophoneEnabled,
    audioBlocked: !room.canPlaybackAudio,
    localScreen: local.getTrackPublication(Track.Source.ScreenShare)?.track ?? null,
    localScreenAudio: !!local.getTrackPublication(Track.Source.ScreenShareAudio),
    speaking: room.activeSpeakers.map((speaker) => speaker.identity),
    localSpeaking: local.isSpeaking,
  };
}

function createRoom(signals: RoomSignals) {
  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
    // Slides and records are read, not watched: sharp text at a modest frame rate.
    publishDefaults: { screenShareEncoding: ScreenSharePresets.h1080fps15.encoding },
  });
  for (const event of [
    RoomEvent.ParticipantConnected,
    RoomEvent.ParticipantDisconnected,
    RoomEvent.TrackSubscribed,
    RoomEvent.TrackUnsubscribed,
    RoomEvent.TrackPublished,
    RoomEvent.TrackUnpublished,
    RoomEvent.TrackMuted,
    RoomEvent.TrackUnmuted,
    RoomEvent.LocalTrackPublished,
    RoomEvent.LocalTrackUnpublished,
    RoomEvent.AudioPlaybackStatusChanged,
    RoomEvent.ActiveSpeakersChanged,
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
  // Before it is published, so that not even the first word goes out unfiltered.
  if (track instanceof LocalAudioTrack) await filterMicrophone(track);
  return track;
}

export function useCallRoom() {
  const [state, setState] = useState<CallState>(IDLE);
  const [deviceErrors, setDeviceErrors] = useState<Partial<Record<DeviceKind, string>>>({});
  const [screenError, setScreenError] = useState<string | null>(null);
  const noiseStatus = useSyncExternalStore(noiseFilter.subscribe, noiseFilter.status);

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
    (credentials: () => Promise<{ url: string; token: string }>, options?: { keepDevices?: boolean; admit?: () => Promise<unknown> }) => {
      setDeviceErrors({});
      setScreenError(null);
      return session.join(credentials, options);
    },
    [session],
  );

  /** Starts or stops this person's screen share. Reports a failure; never pretends to share. */
  const toggleScreenShare = useCallback(async () => {
    const room = session.room()?.media;
    if (!room) return;
    const sharing = room.localParticipant.isScreenShareEnabled;
    if (!sharing && !canShareScreen(typeof navigator === "undefined" ? undefined : navigator.mediaDevices)) {
      setScreenError(SCREEN_SHARE_TEXT.unsupported);
      return;
    }
    setScreenError(null);
    try {
      // Camera and microphone are untouched. The publish options apply to the sound.
      await room.localParticipant.setScreenShareEnabled(
        !sharing,
        screenCaptureOptions(navigator.mediaDevices.getSupportedConstraints?.()),
        { audioPreset: AudioPresets.musicHighQualityStereo, dtx: false, forceStereo: true },
      );
    } catch (error) {
      setScreenError(SCREEN_SHARE_TEXT[screenShareFailureOf(error)]);
    }
    setState((previous) => ({ ...previous, ...snapshot(room) }));
  }, [session]);

  const startAudio = useCallback(async () => {
    await session.room()?.media.startAudio();
  }, [session]);

  // The filter belongs to the track of one call; forget it once the call is gone.
  useEffect(() => {
    if (state.phase === "idle" || state.phase === "exited") noiseFilter.detach();
  }, [state.phase]);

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
    toggleScreenShare,
    screenError,
    clearScreenError: useCallback(() => setScreenError(null), []),
    startAudio,
    noiseStatus,
    setNoiseFilter: noiseFilter.setEnabled,
  };
}
