import { useEffect, useState } from "react";
import { Button, Modal, Space, Typography } from "antd";
import { Phone, PhoneOff } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { answerChatCall, declineChatCall, getIncomingCalls, type IncomingCall } from "../../api/calls";
import { playNewMessageSound } from "../../components/chat/sound";
import { useAppState } from "../../state/useAppState";
import { useMeetingSession } from "../../features/meeting/sessionContext";

const EVERY_MS = 4_000;
/** When the server has calls switched off, look again only now and then. */
const OFF_MS = 5 * 60_000;
const CALL_ROLES = ["patient", "doctor", "nurse", "medical_administrator", "super_administrator"];

/** Rings when somebody calls, on whatever screen the person is on. */
export default function IncomingCalls() {
  const { currentUser } = useAppState();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const session = useMeetingSession();
  const [ringing, setRinging] = useState<IncomingCall>();
  const listening = CALL_ROLES.includes(currentUser.role) && !pathname.startsWith("/app/calls/");

  useEffect(() => {
    if (!listening) return;
    let timer = 0;
    let active = true;
    const look = async () => {
      let wait = EVERY_MS;
      try {
        const found = await getIncomingCalls();
        if (!active) return;
        setRinging(found.calls[0]);
        if (!found.enabled) wait = OFF_MS;
      } catch {
        // A server without calls, or a session being renewed.
        wait = OFF_MS / 5;
      }
      if (active) timer = window.setTimeout(() => void look(), wait);
    };
    void look();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [listening, currentUser.id]);

  const callId = listening ? ringing?.callId : undefined;
  useEffect(() => {
    if (!callId) return;
    playNewMessageSound();
    const timer = window.setInterval(playNewMessageSound, 2_000);
    return () => window.clearInterval(timer);
  }, [callId]);

  if (!callId || !ringing) return null;
  // Answering from inside another call is an explicit choice to leave it: the running
  // call is never replaced silently.
  const busyElsewhere = session.inCall;
  const answer = async () => {
    if (busyElsewhere) await session.hangUp().catch(() => undefined);
    setRinging(undefined);
    void answerChatCall(callId).catch(() => undefined);
    navigate(`/app/calls/${callId}`);
  };
  const decline = () => {
    setRinging(undefined);
    void declineChatCall(callId).catch(() => undefined);
  };

  return (
    <Modal open title="Cuộc gọi video đến" footer={null} closable={false} mask={{ closable: false }} centered>
      <Typography.Title level={4}>{ringing.callerName}</Typography.Title>
      {ringing.groupName && <Typography.Paragraph>Gọi nhóm “{ringing.groupName}”</Typography.Paragraph>}
      <Space>
        <Button type="primary" size="large" icon={<Phone size={18} />} onClick={() => void answer()}>
          {busyElsewhere ? "Rời cuộc gọi hiện tại và trả lời" : "Trả lời"}
        </Button>
        <Button danger size="large" icon={<PhoneOff size={18} />} onClick={decline}>
          Từ chối
        </Button>
      </Space>
    </Modal>
  );
}
