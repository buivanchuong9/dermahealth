import { Button, Space, Tag, Typography } from "antd";
import { Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { callPath, miniVisible } from "../../features/meeting/activeCall";
import { useMeetingSession } from "../../features/meeting/sessionContext";
import { AudioTrack } from "./MediaTrack";
import "./meeting.css";

/**
 * Always mounted with the portal. It plays everyone's voice wherever the person is, and,
 * when the call's own screen is not on display, shows a small panel to get back to it.
 */
export default function MeetingDock() {
  const session = useMeetingSession();
  const { call, active, inCall, rejoining } = session;
  const { pathname } = useLocation();
  const showing = !!active && (inCall || rejoining) && (rejoining || miniVisible(active, inCall, pathname));

  return (
    <>
      {call.remotes.map((remote) => remote.audio && <AudioTrack key={remote.identity} track={remote.audio} />)}
      {call.remotes.map((remote) => remote.screenAudio && <AudioTrack key={`screen-${remote.identity}`} track={remote.screenAudio} />)}
      {showing && active && (
        <div className="meeting-dock" role="region" aria-label="Cuộc gọi đang diễn ra">
          <Space orientation="vertical" size={6} style={{ width: "100%" }}>
            <Typography.Text strong ellipsis>
              {active.title}
            </Typography.Text>
            <Tag color={call.phase === "connected" ? "success" : "warning"}>
              {rejoining || call.phase === "reconnecting"
                ? "Đang kết nối lại…"
                : call.phase === "connecting"
                  ? "Đang kết nối…"
                  : `${call.remotes.length + 1} người trong cuộc gọi`}
            </Tag>
            {call.localScreen && <Tag color="blue">Bạn đang chia sẻ màn hình</Tag>}
            <Space wrap>
              <Button
                size="small"
                icon={call.microphoneOn ? <Mic size={14} /> : <MicOff size={14} />}
                aria-label={call.microphoneOn ? "Tắt micrô" : "Bật micrô"}
                aria-pressed={call.microphoneOn}
                disabled={call.phase !== "connected"}
                onClick={() => void call.setDevice("microphone", !call.microphoneOn)}
              />
              <Button
                size="small"
                icon={call.cameraOn ? <Video size={14} /> : <VideoOff size={14} />}
                aria-label={call.cameraOn ? "Tắt camera" : "Bật camera"}
                aria-pressed={call.cameraOn}
                disabled={call.phase !== "connected"}
                onClick={() => void call.setDevice("camera", !call.cameraOn)}
              />
              <Link to={callPath(active)}>
                <Button size="small" type="primary">
                  Quay lại cuộc gọi
                </Button>
              </Link>
              <Button
                size="small"
                danger
                icon={<PhoneOff size={14} />}
                aria-label="Rời cuộc gọi"
                onClick={() => void session.hangUp().catch(() => undefined)}
              />
            </Space>
          </Space>
        </div>
      )}
    </>
  );
}
