import { memo } from "react";
import type { Track } from "livekit-client";
import { CameraOff, Mic, MicOff, Monitor } from "lucide-react";
import { initialsOf, type Size } from "../../features/meeting/layout";
import { VideoTrack } from "./MediaTrack";

export interface TileModel {
  /** The seat's identity: stable for the whole call, so a tile is never rebuilt on reorder. */
  id: string;
  name: string;
  local: boolean;
  video: Track | null;
  microphoneOn: boolean;
  speaking: boolean;
  sharingScreen: boolean;
  /** Only this person's own connection is known to us; remote links are the server's business. */
  reconnecting: boolean;
}

function ParticipantTileView({ tile, size }: { tile: TileModel; size?: Size }) {
  const { name, local, video, microphoneOn, speaking, sharingScreen, reconnecting } = tile;
  const label = local ? `${name} (bạn)` : name;
  const state = [
    microphoneOn ? "micrô bật" : "micrô tắt",
    video ? "camera bật" : "camera tắt",
    speaking ? "đang nói" : null,
    sharingScreen ? "đang chia sẻ màn hình" : null,
    reconnecting ? "đang kết nối lại" : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div
      role="group"
      aria-label={`${label}: ${state}`}
      className={`meeting-tile${local ? " meeting-tile-local" : " meeting-tile-remote"}${speaking ? " meeting-tile-speaking" : ""}`}
      style={size ? { width: size.width, height: size.height } : undefined}
      data-identity={tile.id}
    >
      {video ? (
        <VideoTrack track={video} label={`Hình ảnh của ${label}`} mirrored={local} />
      ) : (
        <div className="meeting-avatar" aria-hidden="true">
          <span>{initialsOf(name)}</span>
        </div>
      )}
      {reconnecting && (
        <div className="meeting-tile-overlay" role="status">
          Đang kết nối lại…
        </div>
      )}
      <div className="meeting-name">
        {microphoneOn ? (
          <Mic size={13} aria-hidden="true" />
        ) : (
          <MicOff size={13} className="meeting-off" aria-hidden="true" />
        )}
        <span className="meeting-name-text">{label}</span>
        {!video && <CameraOff size={13} className="meeting-off" aria-hidden="true" />}
        {sharingScreen && <Monitor size={13} aria-hidden="true" />}
      </div>
    </div>
  );
}

/** Rebuilt only when what it shows changes, so a track is not re-attached for nothing. */
export const ParticipantTile = memo(
  ParticipantTileView,
  (a, b) =>
    a.size?.width === b.size?.width &&
    a.size?.height === b.size?.height &&
    a.tile.id === b.tile.id &&
    a.tile.name === b.tile.name &&
    a.tile.local === b.tile.local &&
    a.tile.video === b.tile.video &&
    a.tile.microphoneOn === b.tile.microphoneOn &&
    a.tile.speaking === b.tile.speaking &&
    a.tile.sharingScreen === b.tile.sharingScreen &&
    a.tile.reconnecting === b.tile.reconnecting,
);
