import { useEffect, useRef } from "react";
import type { Track } from "livekit-client";

export function VideoTrack({ track, mirrored, label }: { track: Track; mirrored?: boolean; label: string }) {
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
      className={mirrored ? "meeting-video meeting-video-mirrored" : "meeting-video"}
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
