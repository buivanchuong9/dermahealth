import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Card, Checkbox, Result, Space, Spin, Typography } from "antd";
import { ArrowLeft } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { endChatCall, getChatCall, getChatCallAccess, leaveChatCall } from "../../api/calls";
import { grantPatientConsent } from "../../api/clinical";
import type { MeetingAccess } from "../../features/meeting/logic";
import { useCallRoom } from "../../features/meeting/useCallRoom";
import CallView from "../meeting/CallView";
import { errorText, usePolled } from "../visits/shared";
import "../meeting/meeting.css";

const { Title, Paragraph } = Typography;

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
  const call = useCallRoom();
  const { disconnect, join } = call;
  const load = useCallback(() => getChatCall(callId), [callId]);
  const { data: context, error, loading, reload } = usePolled(load, 3_000);
  const [access, setAccess] = useState<MeetingAccess>();
  const [failure, setFailure] = useState<string>();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const joined = useRef(false);

  const ready = !!context && !context.ended && !context.consentRequired;
  const enter = useCallback(() => {
    join(async () => {
      const credentials = await getChatCallAccess(callId);
      joined.current = true;
      setAccess(credentials);
      return credentials;
    }).catch((reason: unknown) => {
      setFailure(errorText(reason));
      void reload();
    });
  }, [callId, join, reload]);

  useEffect(() => {
    if (ready) enter();
  }, [ready, enter]);

  useEffect(() => {
    if (context?.ended) void disconnect();
  }, [context?.ended, disconnect]);

  // Walking away from the screen is hanging up. The delay lets a mere re-mount keep the call.
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      window.setTimeout(() => {
        if (!here.current && joined.current) void leaveChatCall(callId).catch(() => undefined);
      }, 0);
    };
  }, [callId]);

  const back = () => navigate(-1);
  const hangUp = async (end: boolean) => {
    joined.current = false;
    await disconnect();
    await (end ? endChatCall(callId) : leaveChatCall(callId)).catch(() => undefined);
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

  const inCall = call.phase !== "idle" && call.phase !== "exited";
  const direct = context.kind === "conversation";

  return (
    <div className="meeting-page">
      {backButton}
      <Title level={3}>{context.title}</Title>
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
