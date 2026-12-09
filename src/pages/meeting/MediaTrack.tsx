import { useEffect, useRef } from "react";
import type { Track } from "livekit-client";

export function VideoTrack({
  track,
  mirrored,
  label,
  fit = "cover",
}: {
  track: Track;
  mirrored?: boolean;
  label: string;
  /** Faces fill their tile; a shared screen is never cropped. */
  fit?: "cover" | "contain";
}) {
  const element = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = element.current;
    if (!video) return;
    track.attach(video);
    return () => {
      track.detach(video);
    };
  }, [track]);
  return (
    <video
      ref={element}
      className={`meeting-video meeting-video-${fit}${mirrored ? " meeting-video-mirrored" : ""}`}
      aria-label={label}
      autoPlay
      playsInline
      muted
    />
  );
}

export function AudioTrack({ track }: { track: Track }) {
  const element = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const audio = element.current;
    if (!audio) return;
    track.attach(audio);
    return () => {
      track.detach(audio);
    };
  }, [track]);
  return <audio ref={element} autoPlay />;
}
