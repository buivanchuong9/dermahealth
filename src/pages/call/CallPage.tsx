import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Card, Checkbox, Result, Space, Spin, Typography } from "antd";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { endChatCall, getChatCall, getChatCallAccess, leaveChatCall } from "../../api/calls";
import { grantPatientConsent } from "../../api/clinical";
import { callPath, type CallRef } from "../../features/meeting/activeCall";
import { useMeetingSession } from "../../features/meeting/sessionContext";
import CallView from "../meeting/CallView";
import { errorText, usePolled } from "../visits/shared";
import "../meeting/meeting.css";

const { Title, Paragraph, Text } = Typography;

const ENDED_TEXT: Record<string, string> = {
  declined: "Người nhận đã từ chối cuộc gọi.",
  no_answer: "Không có ai trả lời.",
  consent_withdrawn: "Người bệnh đã rút đồng ý khám từ xa.",
  access_revoked: "Cuộc gọi đóng vì quyền tham gia đã thay đổi.",
  max_duration: "Cuộc gọi đã đạt thời gian tối đa.",
};

/** One chat call: opening this screen is the wish to be in it. */
export default function CallPage() {
  const { callId = "" } = useParams();
  const navigate = useNavigate();
  // The call belongs to the portal (MeetingSession): leaving this screen keeps it running
  // behind the mini panel. Only "leave" or "end" hangs up.
  const session = useMeetingSession();
  const { call, release } = session;
  const { join } = call;
  const page: CallRef = { kind: "chat", id: callId };
  const claim = session.claim(page);
  const mine = session.active?.kind === "chat" && session.active.id === callId;
  const access = mine ? session.access : null;
  const load = useCallback(() => getChatCall(callId), [callId]);
  const { data: context, error, loading, reload } = usePolled(load, 3_000);
  const [failure, setFailure] = useState<string>();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const autoEntered = useRef(false);

  const ready = !!context && !context.ended && !context.consentRequired;
  const enter = useCallback(() => {
    const registered = session.begin({
      ...page,
      title: context?.title ?? "Cuộc gọi",
      serverLeave: () => leaveChatCall(callId).catch(() => undefined),
    });
    if (!registered) {
      setFailure("Bạn đang ở trong một cuộc gọi khác. Hãy rời cuộc gọi đó trước.");
      return;
    }
    join(async () => {
      const credentials = await getChatCallAccess(callId);
      session.setAccess({ ...credentials, meetingId: callId });
      return credentials;
    }).catch((reason: unknown) => {
      setFailure(errorText(reason));
      void reload();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, join, reload, session.begin, session.setAccess, context?.title]);

  // Opening this screen is the wish to be in the call, once. A call already running here
  // is simply attached to; a different running call is never replaced.
  useEffect(() => {
    autoEntered.current = false;
  }, [callId]);
  useEffect(() => {
    if (ready && claim === "free" && !autoEntered.current) {
      autoEntered.current = true;
      enter();
    }
  }, [ready, claim, enter]);

  const ended = !!context?.ended;
  useEffect(() => {
    if (ended && claim === "this") void release();
  }, [ended, claim, release]);

  const back = () => navigate(-1);
  const hangUp = async (end: boolean) => {
    if (end) {
      await release();
      await endChatCall(callId).catch(() => undefined);
    } else {
      await session.hangUp();
    }
    back();
  };

  const consent = async () => {
    if (!context?.patientId) return;
    setBusy(true);
    try {
      await grantPatientConsent(context.patientId, {
        type: "telemedicine",
        policyVersion: "telemedicine-v2",
        grantedAt: new Date().toISOString(),
      });
      await reload();
    } catch (reason) {
      setFailure(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const backButton = (
    <Button type="link" icon={<ArrowLeft size={14} />} onClick={back} style={{ width: "fit-content" }}>
      Quay lại
    </Button>
  );
  if (loading) return <Spin size="large" className="meeting-loading" />;
  if (!context) return <Result status="warning" title="Không mở được cuộc gọi" subTitle={error} extra={backButton} />;

  const inCall = claim === "this";
  const direct = context.kind === "conversation";

  return (
    <div className="meeting-page">
      {!inCall && backButton}
      {!inCall && <Title level={3}>{context.title}</Title>}
      {failure && <Alert type="error" showIcon title={failure} />}
      {context.ended ? (
        <Result status="info" title={ENDED_TEXT[context.endReason ?? ""] ?? "Cuộc gọi đã kết thúc."} />
      ) : context.consentRequired ? (
        <Card>
          <Space orientation="vertical" size="middle">
            <Title level={5}>Đồng ý khám từ xa</Title>
            <Paragraph>
              Cuộc gọi truyền trực tiếp hình ảnh và âm thanh giữa bạn và nhân viên y tế đang phụ
              trách. Hệ thống không ghi hình, không ghi âm. Khám từ xa không thay thế việc cấp cứu.
              Bạn có thể rút lại đồng ý trong phần Cài đặt.
            </Paragraph>
            <Checkbox checked={agreed} onChange={(event) => setAgreed(event.target.checked)}>
              Tôi đã đọc và đồng ý khám từ xa
            </Checkbox>
            <Button type="primary" disabled={!agreed} loading={busy} onClick={() => void consent()}>
              Đồng ý và vào cuộc gọi
            </Button>
          </Space>
        </Card>
      ) : inCall ? (
        <CallView
          call={call}
          roster={context.participants}
          fallbackRoster={access?.participants ?? []}
          // Hanging up already ends a two-person call, so only a group gets "end for all".
          role={direct && context.role === "host" ? "clinician" : context.role}
          waitingFor={direct ? context.title : "mọi người"}
          busy={false}
          onLeave={() => void hangUp(false)}
          onEnd={() => void hangUp(true)}
          headline={
            <>
              <Button type="link" size="small" icon={<ArrowLeft size={14} />} onClick={back} style={{ padding: 0 }}>
                Quay lại
              </Button>
              <Text strong className="meeting-headline-title">
                {context.title}
              </Text>
            </>
          }
        />
      ) : claim === "other" && session.active ? (
        <Result
          status="info"
          title="Bạn đang ở trong một cuộc gọi khác"
          subTitle={`${session.active.title} vẫn đang chạy. Cuộc gọi này không thay thế nó trừ khi bạn tự rời.`}
          extra={
            <Link to={callPath(session.active)}>
              <Button type="primary">Quay lại cuộc gọi đang chạy</Button>
            </Link>
          }
        />
      ) : (
        <Result
          icon={failure ? undefined : <Spin size="large" />}
          title={call.phase === "exited" ? "Bạn đã ra khỏi cuộc gọi" : "Đang vào cuộc gọi…"}
          extra={
            (failure || call.phase === "exited") && (
              <Button
                type="primary"
                onClick={() => {
                  setFailure(undefined);
                  enter();
                }}
              >
                Vào lại
              </Button>
            )
          }
        />
      )}
    </div>
  );
}
