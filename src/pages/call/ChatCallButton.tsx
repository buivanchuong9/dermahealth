import { useCallback, useState } from "react";
import { App, Button, Tooltip } from "antd";
import { Video } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getChatCallState, startChatCall } from "../../api/calls";
import { BUILD_PORTAL } from "../../security/buildPortal";
import { errorText, usePolled } from "../visits/shared";

/** The camera in a chat header. Staff place calls; anyone entitled can join a running one. */
export default function ChatCallButton({ kind, id }: { kind: "conversation" | "group"; id: string }) {
  const load = useCallback(() => getChatCallState({ kind, id }), [kind, id]);
  const { data } = usePolled(load, 10_000);
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);

  if (!data?.enabled) return null;
  const open = (callId: string) => navigate(`/app/calls/${callId}`);
  if (data.callId) {
    const callId = data.callId;
    return (
      <Button type="primary" icon={<Video size={18} />} onClick={() => open(callId)}>
        Vào cuộc gọi
      </Button>
    );
  }
  if (data.visitAppointmentId) {
    const appointmentId = data.visitAppointmentId;
    return (
      <Button
        type="primary"
        icon={<Video size={18} />}
        onClick={() => navigate(`/app/appointments/${appointmentId}/meeting`)}
      >
        Vào cuộc gọi khám
      </Button>
    );
  }
  if (BUILD_PORTAL !== "admin") return null;

  const start = async () => {
    setBusy(true);
    try {
      open((await startChatCall({ kind, id })).callId);
    } catch (reason) {
      void message.error(errorText(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Tooltip title={data.reason ?? "Gọi video"}>
      <Button
        icon={<Video size={18} />}
        aria-label="Gọi video"
        disabled={!data.canStart}
        loading={busy}
        onClick={() => void start()}
      />
    </Tooltip>
  );
}
