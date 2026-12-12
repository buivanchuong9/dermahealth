import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, Button, Popconfirm, Space, Tag, Tooltip, Typography } from "antd";
import { AudioLines, LogOut, Maximize, UserMinus, UserPlus, Mic, MicOff, Minimize, MonitorUp, MonitorX, PhoneOff, Video, VideoOff, Volume2 } from "lucide-react";
import { planGrid, planPresentation } from "../../features/meeting/layout";
import { nameOf, type Participant, type ParticipantRole } from "../../features/meeting/logic";
import { playJoinCue, playLeaveCue } from "../../features/meeting/cues";
import { presenceChanges } from "../../features/meeting/presence";
import { canShareScreen, SCREEN_SHARE_SILENT_TEXT } from "../../features/meeting/screenShare";
import type { useCallRoom } from "../../features/meeting/useCallRoom";
import { VideoTrack } from "./MediaTrack";
import { ParticipantTile, type TileModel } from "./ParticipantTile";
import { useElementSize } from "./useElementSize";

const { Text } = Typography;
const SETTLE_MS = 2_500;
const NOTICE_MS = 5_000;
const UNKNOWN_NAME = nameOf("", []);
const NOISE_HINT: Record<ReturnType<typeof useCallRoom>["noiseStatus"], string> = {
  idle: "Lọc tiếng gõ phím, quạt và tiếng ồn xung quanh",
  off: "Lọc tiếng gõ phím, quạt và tiếng ồn xung quanh",
  starting: "Đang bật lọc ồn…",
  on: "Đang lọc tiếng gõ phím, quạt và tiếng ồn xung quanh",
  unavailable: "Không chạy được bộ lọc nâng cao trên máy này. Trình duyệt vẫn lọc ồn cơ bản.",
};

interface Notice {
  key: string;
  kind: "joined" | "left";
  identity: string;
  /** The name known when it happened, for someone the roster has already dropped. */
  known?: string;
}

const GAP = 14; // keep equal to the gap in meeting.css

export default function CallView({
  call,
  roster,
  fallbackRoster,
  role,
  waitingFor,
  busy,
  onLeave,
  onEnd,
  headline,
  children,
}: {
  call: ReturnType<typeof useCallRoom>;
  /** Who has a seat now, and who had one when this person connected. */
  roster: Participant[];
  fallbackRoster: Participant[];
  role: ParticipantRole;
  /** Who is awaited, when it is not simply the other side of an appointment. */
  waitingFor?: string;
  /** Back link and title, shown small in the top bar. */
  headline?: ReactNode;
  busy: boolean;
  onLeave: () => void;
  onEnd: () => void;
  children?: ReactNode;
}) {
  const names = (identity: string) => nameOf(identity, roster, fallbackRoster);
  const expectedRole = role === "patient" ? "host" : "patient";
  const expected =
    waitingFor ??
    [...roster, ...fallbackRoster].find((p) => p.role === expectedRole)?.displayName ??
    (expectedRole === "host" ? "Bác sĩ" : "Người bệnh");
  const reconnecting = call.phase === "reconnecting";
  const [areaRef, area] = useElementSize<HTMLDivElement>();

  // Full screen: the meeting covers the whole viewport so a shared screen can be read.
  // The browser's Fullscreen API is used when there is one; the overlay is the same view
  // for browsers without it (iOS Safari on a div), and Esc leaves either.
  const rootRef = useRef<HTMLDivElement>(null);
  const [immersive, setImmersive] = useState(false);
  const enterImmersive = useCallback(() => {
    setImmersive(true);
    void rootRef.current?.requestFullscreen?.().catch(() => undefined);
  }, []);
  const leaveImmersive = useCallback(() => {
    setImmersive(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!immersive) return;
    const onChange = () => {
      // Left through the browser's own Esc / controls.
      if (!document.fullscreenElement) setImmersive(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") leaveImmersive();
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("keydown", onKey);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [immersive, leaveImmersive]);

  // A short notice, and a soft sound, when someone comes into or leaves the call. The first
  // look after connecting (and after a reconnection) only records who is already here.
  const lastSeen = useRef<string[] | null>(null);
  const seenFrom = useRef(0);
  const knownNames = useRef(new Map<string, string>());
  const [notices, setNotices] = useState<Notice[]>([]);
  const remoteKey = call.remotes.map((r) => r.identity).join(",");
  useEffect(() => {
    for (const r of call.remotes) {
      const name = nameOf(r.identity, roster, fallbackRoster);
      if (name !== UNKNOWN_NAME) knownNames.current.set(r.identity, name);
    }
  }, [call.remotes, roster, fallbackRoster]);
  useEffect(() => {
    if (call.phase !== "connected") {
      lastSeen.current = null;
      return;
    }
    const now = Date.now();
    const current = remoteKey ? remoteKey.split(",") : [];
    if (lastSeen.current === null) {
      lastSeen.current = current;
      seenFrom.current = now + SETTLE_MS;
      return;
    }
    const { joined, left } = presenceChanges(lastSeen.current, current);
    lastSeen.current = current;
    if (now < seenFrom.current || (!joined.length && !left.length)) return;
    const fresh: Notice[] = [
      ...joined.map((identity) => ({ key: `j-${identity}-${now}`, kind: "joined" as const, identity, known: knownNames.current.get(identity) })),
      ...left.map((identity) => ({ key: `l-${identity}-${now}`, kind: "left" as const, identity, known: knownNames.current.get(identity) })),
    ];
    setNotices((existing) => [...existing, ...fresh].slice(-3));
    if (joined.length) playJoinCue();
    else playLeaveCue();
    const keys = new Set(fresh.map((n) => n.key));
    const timer = window.setTimeout(() => setNotices((existing) => existing.filter((n) => !keys.has(n.key))), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [remoteKey, call.phase]);

  // Remote people keep the order they joined in, then this person: nobody jumps around
  // when someone else turns a camera on or starts talking.
  const tiles = useMemo<TileModel[]>(() => {
    const speaking = new Set(call.speaking);
    const remote = call.remotes.map<TileModel>((r) => ({
      id: r.identity,
      name: nameOf(r.identity, roster, fallbackRoster),
      local: false,
      video: r.video,
      microphoneOn: r.microphoneOn,
      speaking: speaking.has(r.identity),
      sharingScreen: !!r.screen,
      reconnecting: false,
    }));
    const self: TileModel = {
      id: "local",
      name: "Bạn",
      local: true,
      video: call.cameraOn ? call.localVideo : null,
      microphoneOn: call.microphoneOn,
      speaking: call.localSpeaking && call.microphoneOn,
      sharingScreen: !!call.localScreen,
      reconnecting,
    };
    return [...remote, self];
  }, [call.remotes, call.speaking, call.localSpeaking, call.cameraOn, call.localVideo, call.microphoneOn, call.localScreen, reconnecting, roster, fallbackRoster]);

  const presenter = call.remotes.find((r) => r.screen);
  const presenting = !!presenter || !!call.localScreen;
  const grid = useMemo(() => planGrid(tiles.length, area, GAP), [tiles.length, area]);
  const stage = useMemo(() => planPresentation(tiles.length, area, GAP), [tiles.length, area]);

  const people = call.remotes.length + 1;
  const sharerName = presenter ? names(presenter.identity) : call.localScreen ? "Bạn" : null;
  const status = reconnecting
    ? { color: "warning", text: "Đang kết nối lại…" }
    : call.phase === "connecting"
      ? { color: "processing", text: "Đang kết nối…" }
      : call.remotes.length > 0
        ? { color: "success", text: `${people} người trong cuộc gọi` }
        : { color: "default", text: `Đang chờ ${expected} vào` };
  const errors = [call.deviceErrors.microphone, call.deviceErrors.camera].filter(Boolean);
  const connected = call.phase === "connected";
  const sharing = !!call.localScreen;
  const canShare = canShareScreen(typeof navigator === "undefined" ? undefined : navigator.mediaDevices);

  const gridRows = grid.perRow.map((count, index) => {
    const start = grid.perRow.slice(0, index).reduce((sum, n) => sum + n, 0);
    const row = tiles.slice(start, start + count);
    return (
      <div className="meeting-row" key={row[0].id}>
        {row.map((tile) => (
          <ParticipantTile key={tile.id} tile={tile} size={grid.tile} />
        ))}
      </div>
    );
  });

  return (
    <div className={`meeting-call${immersive ? " meeting-call-immersive" : ""}`} ref={rootRef}>
      <div className="meeting-topbar">
        {headline && <div className="meeting-headline">{headline}</div>}
      <div role="status" aria-live="polite" className="meeting-status">
        <Space size={6} wrap>
          <Tag color={status.color}>{status.text}</Tag>
          {sharerName && (
            <Tag color="blue" icon={<MonitorUp size={12} aria-hidden="true" />}>
              {sharerName === "Bạn" ? "Bạn đang chia sẻ màn hình" : `${sharerName} đang chia sẻ màn hình`}
              {(presenter ? presenter.screenAudio : call.localScreenAudio) ? " · có tiếng" : ""}
            </Tag>
          )}
        </Space>
      </div>
      </div>

      <div className="meeting-notices" role="status" aria-live="polite">
        {notices.map((notice) => {
          const resolved = nameOf(notice.identity, roster, fallbackRoster);
          const name = resolved === UNKNOWN_NAME ? (notice.known ?? resolved) : resolved;
          return (
            <div key={notice.key} className="meeting-notice">
              {notice.kind === "joined" ? <UserPlus size={16} aria-hidden="true" /> : <UserMinus size={16} aria-hidden="true" />}
              <span>
                <b>{name}</b> {notice.kind === "joined" ? "đã tham gia cuộc gọi" : "đã rời cuộc gọi"}
              </span>
            </div>
          );
        })}
      </div>

      {errors.map((text) => (
        <Alert key={text} type="warning" showIcon title={text} />
      ))}
      {call.screenError && (
        <Alert type="warning" showIcon closable title={call.screenError} onClose={call.clearScreenError} />
      )}
      {sharing && !call.localScreenAudio && <Alert type="info" showIcon closable title={SCREEN_SHARE_SILENT_TEXT} />}
      {call.audioBlocked && (
        <Alert
          type="info"
          showIcon
          title="Trình duyệt chưa cho phát âm thanh."
          action={
            <Button size="small" icon={<Volume2 size={14} />} onClick={() => void call.startAudio()}>
              Bật âm thanh
            </Button>
          }
        />
      )}

      <div className="meeting-stage-area" ref={areaRef} data-mode={presenting ? "presenting" : "grid"}>
        {presenting ? (
          <div
            className={`meeting-presentation meeting-presentation-${stage.strip}`}
            style={{ width: area.width, height: area.height }}
          >
            <div
              className="meeting-screen"
              style={{ width: stage.main.width, height: stage.main.height }}
              onDoubleClick={immersive ? leaveImmersive : enterImmersive}
            >
              {presenter?.screen ? (
                <VideoTrack track={presenter.screen} label={`Màn hình do ${sharerName} chia sẻ`} fit="contain" />
              ) : (
                <div className="meeting-screen-self">
                  <MonitorUp size={32} aria-hidden="true" />
                  <Text className="meeting-placeholder">Bạn đang chia sẻ màn hình</Text>
                  <Button icon={<MonitorX size={16} />} onClick={() => void call.toggleScreenShare()}>
                    Dừng chia sẻ
                  </Button>
                </div>
              )}
              <span className="meeting-screen-label">{sharerName} đang trình chiếu</span>
            </div>
            <div className="meeting-strip" style={{ width: stage.stripSize.width, height: stage.stripSize.height }}>
              {tiles.map((tile) => (
                <ParticipantTile key={tile.id} tile={tile} size={stage.tile} />
              ))}
            </div>
          </div>
        ) : (
          <div className="meeting-grid" data-count={tiles.length}>
            {gridRows}
          </div>
        )}
      </div>
      {call.remotes.length === 0 && connected && (
        <Text type="secondary" className="meeting-waiting">
          Chưa có {expected}. Cuộc gọi sẽ hiện hình ngay khi người đó vào.
        </Text>
      )}

      <div className="meeting-controls" role="toolbar" aria-label="Điều khiển cuộc gọi">
        <Button
          size="large"
          icon={call.microphoneOn ? <Mic size={18} /> : <MicOff size={18} />}
          aria-pressed={call.microphoneOn}
          disabled={!connected}
          onClick={() => void call.setDevice("microphone", !call.microphoneOn)}
        >
          {call.microphoneOn ? "Tắt micrô" : "Bật micrô"}
        </Button>
        <Tooltip title={NOISE_HINT[call.noiseStatus]}>
          <Button
            size="large"
            type={call.noiseStatus === "on" ? "primary" : "default"}
            icon={<AudioLines size={18} />}
            aria-pressed={call.noiseStatus === "on"}
            loading={call.noiseStatus === "starting"}
            disabled={!connected || call.noiseStatus === "unavailable"}
            onClick={() => void call.setNoiseFilter(call.noiseStatus === "off")}
          >
            {call.noiseStatus === "off" ? "Bật lọc ồn" : call.noiseStatus === "unavailable" ? "Lọc ồn cơ bản" : "Tắt lọc ồn"}
          </Button>
        </Tooltip>
        <Button
          size="large"
          icon={call.cameraOn ? <Video size={18} /> : <VideoOff size={18} />}
          aria-pressed={call.cameraOn}
          disabled={!connected}
          onClick={() => void call.setDevice("camera", !call.cameraOn)}
        >
          {call.cameraOn ? "Tắt camera" : "Bật camera"}
        </Button>
        <Tooltip title={canShare ? undefined : "Trình duyệt này không hỗ trợ chia sẻ màn hình"}>
          <Button
            size="large"
            type={sharing ? "primary" : "default"}
            icon={sharing ? <MonitorX size={18} /> : <MonitorUp size={18} />}
            aria-pressed={sharing}
            disabled={!connected || !canShare}
            onClick={() => void call.toggleScreenShare()}
          >
            {sharing ? "Dừng chia sẻ" : "Chia sẻ màn hình"}
          </Button>
        </Tooltip>
        <Button
          size="large"
          icon={immersive ? <Minimize size={18} /> : <Maximize size={18} />}
          aria-pressed={immersive}
          onClick={immersive ? leaveImmersive : enterImmersive}
        >
          {immersive ? "Thoát toàn màn hình" : "Toàn màn hình"}
        </Button>
        <Button size="large" icon={<LogOut size={18} />} onClick={onLeave}>
          Rời cuộc gọi
        </Button>
        {role === "host" && (
          <Popconfirm
            title={`Kết thúc cuộc gọi cho ${roster.length > 2 ? "mọi người" : "cả hai"}?`}
            okText="Kết thúc"
            cancelText="Quay lại"
            okButtonProps={{ danger: true }}
            onConfirm={onEnd}
          >
            <Button size="large" danger type="primary" loading={busy} icon={<PhoneOff size={18} />}>
              Kết thúc cuộc gọi
            </Button>
          </Popconfirm>
        )}
      </div>

      <div className="meeting-extra">{children}</div>
    </div>
  );
}
