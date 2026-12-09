import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, Button, Popconfirm, Space, Tag, Tooltip, Typography } from "antd";
import { LogOut, Maximize, Mic, MicOff, Minimize, MonitorUp, MonitorX, PhoneOff, Video, VideoOff, Volume2 } from "lucide-react";
import { planGrid, planPresentation } from "../../features/meeting/layout";
import { nameOf, type Participant, type ParticipantRole } from "../../features/meeting/logic";
import { canShareScreen } from "../../features/meeting/screenShare";
import type { useCallRoom } from "../../features/meeting/useCallRoom";
import { VideoTrack } from "./MediaTrack";
import { ParticipantTile, type TileModel } from "./ParticipantTile";
import { useElementSize } from "./useElementSize";

const { Text } = Typography;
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
            </Tag>
          )}
        </Space>
      </div>
      </div>

      {errors.map((text) => (
        <Alert key={text} type="warning" showIcon title={text} />
      ))}
      {call.screenError && (
        <Alert type="warning" showIcon closable title={call.screenError} onClose={call.clearScreenError} />
      )}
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
