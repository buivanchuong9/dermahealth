import type { ReactNode } from "react";
import { Alert, Button, Popconfirm, Space, Tag, Typography } from "antd";
import { Mic, MicOff, PhoneOff, Video, VideoOff, Volume2 } from "lucide-react";
import { nameOf, type Participant, type ParticipantRole } from "../../features/meeting/logic";
import type { useCallRoom } from "../../features/meeting/useCallRoom";
import { AudioTrack, VideoTrack } from "./MediaTrack";

const { Text } = Typography;

export default function CallView({
  call,
  roster,
  fallbackRoster,
  role,
  waitingFor,
  busy,
  onLeave,
  onEnd,
  children,
}: {
  call: ReturnType<typeof useCallRoom>;
  /** Who has a seat now, and who had one when this person connected. */
  roster: Participant[];
  fallbackRoster: Participant[];
  role: ParticipantRole;
  /** Who is awaited, when it is not simply the other side of an appointment. */
  waitingFor?: string;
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
  const group = call.remotes.length > 1;
  const only = call.remotes[0];
  const onlyName = only ? names(only.identity) : expected;

  const status =
    call.phase === "reconnecting"
      ? { color: "warning", text: "Đang kết nối lại…" }
      : call.phase === "connecting"
        ? { color: "processing", text: "Đang kết nối…" }
        : group
          ? { color: "success", text: `${call.remotes.length + 1} người trong cuộc gọi` }
          : only
            ? { color: "success", text: `${onlyName} đang trong cuộc gọi` }
            : { color: "default", text: `Đang chờ ${expected} vào` };
  const errors = [call.deviceErrors.microphone, call.deviceErrors.camera].filter(Boolean);

  const local = (
    <div className="meeting-tile meeting-tile-local">
      {call.cameraOn && call.localVideo ? (
        <VideoTrack track={call.localVideo} label="Hình ảnh của bạn" mirrored />
      ) : (
        <Text className="meeting-placeholder">Camera đang tắt</Text>
      )}
      <span className="meeting-name">Bạn</span>
    </div>
  );

  return (
    <div className="meeting-call">
      <div role="status" aria-live="polite">
        <Space wrap>
          <Tag color={status.color}>{status.text}</Tag>
          {!group && only && !only.microphoneOn && <Tag>{onlyName} đã tắt micrô</Tag>}
        </Space>
      </div>

      {errors.map((text) => (
        <Alert key={text} type="warning" showIcon title={text} />
      ))}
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

      <div className={group ? "meeting-grid" : "meeting-stage"}>
        {call.remotes.length === 0 ? (
          <div className="meeting-tile meeting-tile-remote">
            <Text className="meeting-placeholder">Chưa có {expected}</Text>
            <span className="meeting-name">{expected}</span>
          </div>
        ) : (
          call.remotes.map((remote) => {
            const name = names(remote.identity);
            return (
              <div key={remote.identity} className="meeting-tile meeting-tile-remote">
                {remote.video ? (
                  <VideoTrack track={remote.video} label={`Hình ảnh của ${name}`} />
                ) : (
                  <Text className="meeting-placeholder">{name} đã tắt camera</Text>
                )}
                <span className="meeting-name">
                  {name}
                  {group && !remote.microphoneOn && (
                    <MicOff size={12} role="img" aria-label={`${name} đã tắt micrô`} />
                  )}
                </span>
              </div>
            );
          })
        )}
        {local}
      </div>
      {call.remotes.map(
        (remote) => remote.audio && <AudioTrack key={remote.identity} track={remote.audio} />,
      )}

      <Space wrap className="meeting-controls">
        <Button
          icon={call.microphoneOn ? <Mic size={16} /> : <MicOff size={16} />}
          aria-pressed={call.microphoneOn}
          disabled={call.phase !== "connected"}
          onClick={() => void call.setDevice("microphone", !call.microphoneOn)}
        >
          {call.microphoneOn ? "Tắt micrô" : "Bật micrô"}
        </Button>
        <Button
          icon={call.cameraOn ? <Video size={16} /> : <VideoOff size={16} />}
          aria-pressed={call.cameraOn}
          disabled={call.phase !== "connected"}
          onClick={() => void call.setDevice("camera", !call.cameraOn)}
        >
          {call.cameraOn ? "Tắt camera" : "Bật camera"}
        </Button>
        <Button icon={<PhoneOff size={16} />} onClick={onLeave}>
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
            <Button danger type="primary" loading={busy}>
              Kết thúc cuộc gọi
            </Button>
          </Popconfirm>
        )}
      </Space>

      {children}
    </div>
  );
}
