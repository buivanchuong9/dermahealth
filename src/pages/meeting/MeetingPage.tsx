import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Checkbox, Result, Space, Spin, Typography } from "antd";
import { ArrowLeft, Video } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../../api/apiErrors";
import { grantPatientConsent } from "../../api/clinical";
import {
  endMeeting,
  admitMeeting,
  getMeetingAccess,
  getMeetingContext,
  leaveMeeting,
  startMeeting,
} from "../../api/meetings";
import { CallOver, callPath, type CallRef } from "../../features/meeting/activeCall";
import { canRejoin, lobbyOf, UNAVAILABLE_TEXT, type CallExit } from "../../features/meeting/logic";
import { useMeetingSession } from "../../features/meeting/sessionContext";
import { errorText, usePolled } from "../visits/shared";
import CallView from "./CallView";
import ParticipantsPanel from "./ParticipantsPanel";
import "./meeting.css";

const { Title, Text, Paragraph } = Typography;

/** Recorded with the consent, so the wording agreed to can be traced. */
const TELEMEDICINE_POLICY_VERSION = "telemedicine-v2";

const EXIT_TEXT: Record<CallExit, string> = {
  left: "Bạn đã rời cuộc gọi.",
  ended: "Cuộc gọi đã kết thúc.",
  replaced: "Bạn đã vào cuộc gọi này từ một tab hoặc thiết bị khác.",
  lost: "Mất kết nối với cuộc gọi. Kiểm tra mạng rồi vào lại.",
};

export default function MeetingPage() {
  const { appointmentId = "" } = useParams();
  // The call belongs to the portal (MeetingSession), not to this screen: leaving the
  // screen leaves the call running, and coming back attaches to it again.
  const session = useMeetingSession();
  const { call, release } = session;
  const page: CallRef = { kind: "appointment", id: appointmentId };
  const claim = session.claim(page);
  const mine = session.active?.kind === "appointment" && session.active.id === appointmentId;
  const access = mine ? session.access : null;
  /** The server no longer knows this person as part of the call. */
  const [removed, setRemoved] = useState(false);
  const load = useCallback(
    () =>
      getMeetingContext(appointmentId).then(
        (value) => {
          setRemoved(false);
          return value;
        },
        (reason: unknown) => {
          if (reason instanceof ApiError && reason.status === 404) {
            setRemoved(true);
            if (claim !== "other") void release();
          }
          throw reason;
        },
      ),
    [appointmentId, release, claim],
  );
  // Polling also renews the access token as usual, and notices a call that was ended.
  // Slowly once refused: the server records every refusal.
  const { data: context, error, loading, reload } = usePolled(load, removed ? 60_000 : 5_000);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [agreed, setAgreed] = useState(false);

  const inCall = claim === "this";
  const meeting = context?.meeting;

  // The server's word wins: a call it has closed is left even if media still flows.
  useEffect(() => {
    if (inCall && access && meeting?.id === access.meetingId && meeting.status !== "in_progress") {
      void release();
    }
  }, [inCall, access, meeting, release]);

  // The room is replaced when a guest is taken out; MeetingSession rejoins from any page.
  const rejoining = session.rejoining;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setFailure(undefined);
    try {
      await action();
    } catch (reason) {
      setFailure(errorText(reason));
    } finally {
      setBusy(false);
      void reload();
    }
  };

  // The whole way in is handed to the call, so leaving during any part of it counts.
  const enter = async (meetingIdOf: () => Promise<string>) => {
    let reachedServer = false;
    let meetingId = "";
    const registered = session.begin({
      ...page,
      title: "Khám trực tuyến",
      serverLeave: () => (meetingId ? leaveMeeting(meetingId) : Promise.resolve()),
      admit: () => admitMeeting(meetingId),
      resume: async () => {
        const fresh = await getMeetingContext(appointmentId);
        if (!canRejoin(fresh, meetingId)) throw new CallOver();
        const credentials = await getMeetingAccess(meetingId);
        session.setAccess({ ...credentials, meetingId });
        return credentials;
      },
    });
    if (!registered) throw new Error("Bạn đang ở trong một cuộc gọi khác. Hãy rời cuộc gọi đó trước.");
    try {
      await call.join(async () => {
        meetingId = await meetingIdOf();
        const credentials = await getMeetingAccess(meetingId);
        reachedServer = true;
        session.setAccess({ ...credentials, meetingId });
        return credentials;
      }, { admit: () => admitMeeting(meetingId) });
    } catch (reason) {
      if (!reachedServer) throw reason;
      throw new Error("Không kết nối được tới máy chủ cuộc gọi. Kiểm tra mạng rồi thử lại.", {
        cause: reason,
      });
    }
  };

  const join = (meetingId: string) => run(() => enter(async () => meetingId));

  const start = () => run(() => enter(async () => (await startMeeting(appointmentId)).id));

  const leave = () => run(() => session.hangUp());

  const end = () =>
    run(async () => {
      if (!access) return;
      await endMeeting(access.meetingId);
      await release();
    });

  const consent = () =>
    run(async () => {
      if (!context?.patientId) return;
      await grantPatientConsent(context.patientId, {
        type: "telemedicine",
        policyVersion: TELEMEDICINE_POLICY_VERSION,
        grantedAt: new Date().toISOString(),
      });
    });

  const guest = context?.role === "clinician";
  const back = (
    <Link to={guest ? "/app/dashboard" : `/app/visits/${appointmentId}`} className="meeting-back-link">
      <ArrowLeft size={14} /> {guest ? "Về trang Tổng quan" : "Quay lại tiến trình khám"}
    </Link>
  );

  if (loading) return <Spin size="large" className="meeting-loading" />;
  if (!context) {
    return (
      <Result
        status="warning"
        title="Không mở được phòng gọi"
        subTitle={error}
        extra={
          <Space wrap>
            <Button type="primary" onClick={() => void reload()}>
              Thử lại
            </Button>
            {back}
          </Space>
        }
      />
    );
  }

  const lobby = lobbyOf(context);
  const exit =
    call.phase === "exited" && mine
      ? meeting && meeting.id === access?.meetingId && meeting.status !== "in_progress"
        ? "ended"
        : call.exit
      : null;

  return (
    <div className="meeting-page">
      {!inCall && back}
      {!inCall && <Title level={3}>Khám trực tuyến</Title>}
      {error && !removed && <Alert type="warning" showIcon title={`Chưa cập nhật được trạng thái cuộc gọi: ${error}`} />}
      {failure && <Alert type="error" showIcon title={failure} />}
      {mine && session.rejoinFailure && <Alert type="error" showIcon title={session.rejoinFailure} />}

      {context.role === "patient" &&
        context.groupConsentMissing &&
        !context.consentRequired &&
        lobby.kind !== "unavailable" && (
        <Alert
          type="info"
          showIcon
          title="Bác sĩ chưa thể mời thêm người vào cuộc gọi"
          description="Nếu bạn đồng ý, bác sĩ có thể mời thêm bác sĩ hoặc điều dưỡng đang chăm sóc bạn, tổng cộng tối đa 5 người. Bạn luôn thấy tên từng người. Không đồng ý thì cuộc gọi vẫn chỉ có bạn và bác sĩ."
          action={
            <Button loading={busy} onClick={() => void consent()}>
              Tôi đồng ý
            </Button>
          }
        />
      )}

      {inCall ? (
        <CallView
          call={call}
          roster={context.participants}
          fallbackRoster={access?.participants ?? []}
          role={context.role}
          busy={busy}
          onLeave={() => void leave()}
          onEnd={() => void end()}
          headline={
            <>
              {back}
              <Text strong className="meeting-headline-title">
                Khám trực tuyến
              </Text>
            </>
          }
        >
          {access && (context.role === "host" || context.participants.length > 2) && (
            <ParticipantsPanel
              context={context}
              meetingId={access.meetingId}
              own={access.identity}
              remotes={call.remotes.map((remote) => remote.identity)}
              onChanged={reload}
            />
          )}
        </CallView>
      ) : claim === "other" && session.active ? (
        <Result
          status="info"
          title="Bạn đang ở trong một cuộc gọi khác"
          subTitle={`${session.active.title} vẫn đang chạy. Cuộc gọi này không thay thế nó trừ khi bạn tự rời.`}
          extra={
            <Space wrap>
              <Link to={callPath(session.active)}>
                <Button type="primary">Quay lại cuộc gọi đang chạy</Button>
              </Link>
              <Button danger loading={busy} onClick={() => void leave()}>
                Rời cuộc gọi đó
              </Button>
            </Space>
          }
        />
      ) : removed ? (
        <Result status="info" title="Bạn không còn trong cuộc gọi này." />
      ) : rejoining ? (
        <Card>
          <div role="status">
            <Result
              icon={<Spin size="large" />}
              title="Đang kết nối lại vào cuộc gọi…"
              extra={
                <Button
                  onClick={() => {
                    void leave();
                  }}
                >
                  Rời cuộc gọi
                </Button>
              }
            />
          </div>
        </Card>
      ) : (
        <Card>
          {exit && (
            <Alert
              className="meeting-exit"
              type={exit === "lost" ? "warning" : "info"}
              showIcon
              title={EXIT_TEXT[exit]}
            />
          )}

          {lobby.kind === "unavailable" && (
            <Result status="info" title={UNAVAILABLE_TEXT[lobby.reason]} />
          )}

          {lobby.kind === "consent" && (
            <Space orientation="vertical" size="middle">
              <Title level={5}>Đồng ý khám từ xa</Title>
              <Paragraph>
                Cuộc gọi truyền trực tiếp hình ảnh và âm thanh giữa bạn và bác sĩ. Bác sĩ có thể mời
                thêm bác sĩ hoặc điều dưỡng đang chăm sóc bạn, tổng cộng tối đa 5 người; bạn luôn
                thấy tên từng người trong cuộc gọi. Hệ thống không ghi hình, không ghi âm. Khám từ xa không thay thế việc cấp cứu; bác sĩ có thể đề
                nghị bạn đến khám trực tiếp. Bạn có thể rút lại đồng ý trong phần Cài đặt.
              </Paragraph>
              <Checkbox checked={agreed} onChange={(event) => setAgreed(event.target.checked)}>
                Tôi đã đọc và đồng ý khám từ xa
              </Checkbox>
              <Button type="primary" disabled={!agreed} loading={busy} onClick={() => void consent()}>
                Đồng ý và tiếp tục
              </Button>
            </Space>
          )}

          {lobby.kind === "wait" && guest && (
            <Result status="info" title="Cuộc gọi bạn được mời đã kết thúc." />
          )}

          {lobby.kind === "wait" && !guest && (
            <div role="status">
              {!exit && meeting && meeting.status !== "in_progress" && (
                <Alert
                  className="meeting-exit"
                  type="info"
                  showIcon
                  title="Cuộc gọi trước của lịch hẹn này đã kết thúc."
                />
              )}
              <Result
                icon={<Spin size="large" />}
                title="Đang chờ bác sĩ bắt đầu cuộc gọi"
                subTitle="Giữ trang này mở. Nút vào cuộc gọi sẽ hiện ngay khi bác sĩ bắt đầu."
              />
            </div>
          )}

          {(lobby.kind === "start" || lobby.kind === "join") && (
            <Space orientation="vertical" size="middle">
              <Text>
                Trình duyệt sẽ hỏi quyền dùng camera và micrô. Hãy chọn cho phép, và nên đeo tai
                nghe ở nơi riêng tư.
              </Text>
              <Button
                type="primary"
                size="large"
                icon={<Video size={16} />}
                loading={busy}
                onClick={() => void (lobby.kind === "join" ? join(lobby.meetingId) : start())}
              >
                {lobby.kind === "start" ? "Bắt đầu cuộc gọi" : "Vào cuộc gọi"}
              </Button>
            </Space>
          )}
        </Card>
      )}
    </div>
  );
}
