// Tiến trình khám của bệnh nhân: chạy theo trạng thái phiếu khám, tự chuyển bước, không cần tải lại trang.
import { useCallback, useEffect, useState } from "react";
import { Alert, App, Button, Card, Spin, Tag, Typography } from "antd";
import { Check, Download, FileText, MapPin, Minus, PhoneCall, Stethoscope, Users } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { listAppointments } from "../../api/appointments";
import {
  downloadVisitAttachment,
  getVisit,
  openVisitEvents,
  type VisitAttachment,
  type VisitDetail,
} from "../../api/visit";
import { followSignals } from "../../components/chat/stream";
import { ProfessionalEmpty } from "../../components/feedback/ProfessionalEmpty";
import type { Appointment } from "../../domain/core/entities";
import { userRepository } from "../../domain/repositories";
import { pickDefaultVisit, refreshInterval, STATUS_HEADLINE, STEP_TODO } from "../../domain/visitJourney";
import { buildVisitSheet, type SheetStep } from "../../domain/visitSheet";
import { useAppState } from "../../state/useAppState";
import { useStore } from "../../state/useStore";
import { errorText, formatDateTime, usePolled } from "../visits/shared";
import VisitActions from "../visits/VisitActions";
import VisitProductsCard from "../visits/VisitProductsCard";
import VisitQrCard from "../visits/VisitQrCard";
import "./PatientJourney.css";

const APPOINTMENT_STATUS: Record<Appointment["status"], { label: string; color: string }> = {
  upcoming: { label: "Sắp tới", color: "blue" },
  done: { label: "Đã xong", color: "green" },
  cancelled: { label: "Đã hủy", color: "default" },
  missed: { label: "Vắng mặt", color: "orange" },
};

const FLAG: Record<string, { label: string; color: string }> = {
  normal: { label: "Bình thường", color: "success" },
  negative: { label: "Âm tính", color: "success" },
  low: { label: "Thấp", color: "warning" },
  high: { label: "Cao", color: "warning" },
  positive: { label: "Dương tính", color: "error" },
  critical: { label: "Nguy cấp", color: "error" },
};

const ATTACHMENT_LABEL: Record<VisitAttachment["kind"], string> = {
  photo: "Ảnh bệnh",
  lab_result: "Phiếu xét nghiệm",
  signed_scan: "Bản đã ký",
};

const weekday = (iso: string) => new Intl.DateTimeFormat("vi-VN", { weekday: "short" }).format(new Date(iso));

export default function PatientJourney() {
  const { currentPatient } = useAppState();
  const users = useStore(userRepository);
  const [params, setParams] = useSearchParams();
  const [openedAt] = useState(() => Date.now());
  const { data, error, loading } = usePolled(listAppointments, 300_000);
  // Giữ lượt đã mở: khám xong thì lịch đổi trạng thái nhưng trang không được nhảy sang lịch khác.
  const [pinned, setPinned] = useState<string>();
  // Hàm ref cố định nên chỉ cuộn khi đổi lượt, không cuộn lại mỗi lần làm mới.
  const scrollToChip = useCallback((node: HTMLButtonElement | null) => {
    node?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, []);

  if (loading) return <Spin />;
  if (!data) return <Alert type="warning" showIcon message={error ?? "Không tải được lịch hẹn."} />;

  const appointments = data
    .filter((item) => item.patientId === currentPatient?.id)
    .sort((a, b) => (b.startAt ?? "").localeCompare(a.startAt ?? ""));
  const wanted = params.get("visit") ?? pinned;
  const selected = appointments.find((item) => item.id === wanted) ?? pickDefaultVisit(appointments, openedAt);
  if (selected && selected.id !== pinned) setPinned(selected.id);

  if (!selected) {
    return (
      <Card>
        <ProfessionalEmpty
          title="Chưa có lượt khám"
          description="Tiến trình sẽ xuất hiện ngay sau khi bạn đặt lịch khám."
          primaryLabel="Đặt lịch khám"
          primaryHref="/app/appointments"
        />
      </Card>
    );
  }

  return (
    <div className="pj">
      <Typography.Title level={3} className="pj-title">Tiến trình khám bệnh</Typography.Title>

      <nav className="pj-strip" aria-label="Chọn lượt khám">
        {appointments.map((item) => {
          const status = APPOINTMENT_STATUS[item.status];
          const doctor = users.find((user) => user.id === item.doctorId)?.name;
          const active = item.id === selected.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`pj-chip${active ? " is-active" : ""}`}
              aria-current={active}
              onClick={() => setParams({ visit: item.id }, { replace: true })}
              ref={active ? scrollToChip : undefined}
            >
              <span className="pj-chip-date">{item.startAt ? `${weekday(item.startAt)}, ${item.date}` : item.date}</span>
              <span className="pj-chip-time">{item.time}</span>
              <span className="pj-chip-doctor">{doctor ?? item.department}</span>
              <Tag color={status?.color}>{status?.label ?? item.status}</Tag>
            </button>
          );
        })}
      </nav>

      <VisitJourney key={selected.id} appointmentId={selected.id} />
    </div>
  );
}

function VisitJourney({ appointmentId }: { appointmentId: string }) {
  const { message } = App.useApp();
  const load = useCallback(() => getVisit(appointmentId), [appointmentId]);
  const [interval, setRefresh] = useState(5_000);
  const [openedAt] = useState(() => Date.now());
  const [live, setLive] = useState(false);
  // Đang có kết nối trực tiếp thì chỉ gọi dự phòng 5 phút một lần.
  const { data: visit, error, loading, reload, setData } = usePolled(load, live ? 300_000 : interval);
  useVisitSignals(appointmentId, reload, setLive);
  const nextInterval = visit ? refreshInterval(visit, openedAt) : interval;
  if (nextInterval !== interval) setRefresh(nextInterval);

  if (loading) return <Spin />;
  if (!visit) {
    return (
      <Alert
        type="warning"
        showIcon
        message="Chưa mở được phiếu khám của lịch hẹn này"
        description={error}
        action={<Link to={`/app/appointments/${appointmentId}`}>Xem lịch hẹn</Link>}
      />
    );
  }

  const headline = STATUS_HEADLINE[visit.status] ?? { title: visit.status, message: "", tone: "info" as const };
  const stopped = visit.status === "cancelled" || visit.status === "no_show";
  const steps = buildVisitSheet(visit);
  const finished = steps.filter((step) => step.state === "done" || step.state === "skipped").length;
  const percent = visit.status === "closed" ? 100 : Math.round((finished / steps.length) * 100);
  const queued = (visit.status === "waiting" || visit.status === "results_ready") && visit.queuePosition !== null;

  const download = async (attachment: VisitAttachment) => {
    try {
      const href = URL.createObjectURL(await downloadVisitAttachment(attachment.url));
      const link = document.createElement("a");
      link.href = href;
      link.download = attachment.fileName;
      link.click();
      URL.revokeObjectURL(href);
    } catch (reason) {
      void message.error(errorText(reason));
    }
  };

  return (
    <>
      <section className={`pj-hero is-${headline.tone}`}>
        <div className="pj-hero-main">
          <span className="pj-hero-time">{formatDateTime(visit.startAt)}</span>
          <h2>{headline.title}</h2>
          <p>{headline.message}</p>
          {visit.reason && <p>Lý do: {visit.reason}</p>}
          <div className="pj-hero-facts">
            <span><Stethoscope size={16} /> {visit.doctorName}</span>
            {visit.roomName && <span><MapPin size={16} /> {visit.roomName}</span>}
            {Boolean(visit.lateMinutes) && <span>Đến muộn {visit.lateMinutes} phút</span>}
          </div>
        </div>
        {queued && (
          <div className="pj-queue">
            <Users size={18} />
            <strong>{visit.queuePosition}</strong>
            <span>{visit.queuePosition === 1 ? "Bạn là người kế tiếp" : "Thứ tự trong hàng đợi"}</span>
          </div>
        )}
        {!stopped && (
          <div className="pj-progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${percent}%` }} />
          </div>
        )}
      </section>

      {error && <Alert type="warning" showIcon message={error} />}

      <div className="pj-body">
        <div className="pj-main">
          {!stopped && (
            <Card title="Các bước khám" extra={`${finished}/${steps.length}`}>
              <ol className="pj-steps">
                {steps.map((step, index) => (
                  <Step key={step.key} step={step} index={index} visit={visit} />
                ))}
              </ol>
            </Card>
          )}
          {visit.addenda.length > 0 && (
            <Card title="Bác sĩ bổ sung">
              {visit.addenda.map((item) => (
                <Typography.Paragraph key={item.at}>
                  {item.text}
                  <br />
                  <Typography.Text type="secondary">{item.by} · {formatDateTime(item.at)}</Typography.Text>
                </Typography.Paragraph>
              ))}
            </Card>
          )}
          <VisitProductsCard visit={visit} onChanged={() => void reload()} />
        </div>

        <aside className="pj-side">
          {visit.qrCode && (
            <VisitQrCard code={visit.qrCode} appointmentId={visit.appointmentId} />
          )}

          {visit.attachments.length > 0 && (
            <Card title="Tệp đính kèm">
              {visit.attachments.map((item) => (
                <Button key={item.id} type="text" block className="pj-file" icon={<Download size={15} />} onClick={() => void download(item)}>
                  {ATTACHMENT_LABEL[item.kind]} · {item.fileName}
                </Button>
              ))}
            </Card>
          )}

          <Card>
            <div className="pj-actions">
              <Link to={`/app/visits/${visit.appointmentId}`}>
                <Button block icon={<FileText size={15} />}>Xem và in phiếu khám</Button>
              </Link>
              <Button block icon={<PhoneCall size={15} />} href="tel:19006363">Gọi tổng đài 1900 6363</Button>
              <VisitActions visit={visit} onDone={setData} onFailed={() => void reload()} />
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}

/** Máy chủ báo `changed` thì tải lại phiếu. Máy chủ chưa có luồng này thì vẫn làm mới định kỳ. */
function useVisitSignals(appointmentId: string, reload: () => Promise<void>, setLive: (live: boolean) => void) {
  useEffect(() => {
    let stop: (() => void) | undefined;
    // Tab bị ẩn thì đóng kết nối, quay lại thì mở lại.
    const follow = () => {
      if (document.visibilityState !== "visible") {
        stop?.();
        stop = undefined;
        return;
      }
      stop ??= followSignals(
        (signal) => openVisitEvents(appointmentId, signal),
        (event) => {
          if (event.type === "changed") void reload();
        },
        setLive,
      );
    };
    follow();
    document.addEventListener("visibilitychange", follow);
    return () => {
      document.removeEventListener("visibilitychange", follow);
      stop?.();
    };
  }, [appointmentId, reload, setLive]);
}

function Step({ step, index, visit }: { step: SheetStep; index: number; visit: VisitDetail }) {
  const current = step.state === "current";
  return (
    <li className={`pj-step is-${step.state}`} aria-current={current ? "step" : undefined}>
      <span className="pj-dot">
        {step.state === "done" ? <Check size={16} /> : step.state === "skipped" ? <Minus size={16} /> : index + 1}
      </span>
      <div className="pj-step-content">
        <div className="pj-step-head">
          <strong>{step.title}</strong>
          {current && <Tag color="processing">Đang diễn ra</Tag>}
          {step.at && <span className="pj-step-at">{formatDateTime(step.at)}{step.by ? ` · ${step.by}` : ""}</span>}
        </div>

        <StepData step={step} visit={visit} />

        {current && (
          <div className="pj-todo">
            <span>Bạn cần làm</span>
            <ul>
              {STEP_TODO[step.key].map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        )}
      </div>
    </li>
  );
}

/** Kết quả của bước; xét nghiệm và đơn thuốc trình bày chi tiết hơn các bước còn lại. */
function StepData({ step, visit }: { step: SheetStep; visit: VisitDetail }) {
  if (step.key === "result" && visit.tests.some((test) => test.result)) {
    return (
      <div className="pj-items">
        {visit.tests.filter((test) => test.result).map((test) => (
          <div key={test.id} className="pj-item">
            <div>
              <strong>{test.name}</strong>: {test.result} {test.unit}
              {test.flag && FLAG[test.flag] && <Tag color={FLAG[test.flag].color} className="pj-flag">{FLAG[test.flag].label}</Tag>}
            </div>
            {test.referenceRange && <small>Khoảng tham chiếu: {test.referenceRange}</small>}
            {test.resultNote && <small>{test.resultNote}</small>}
          </div>
        ))}
      </div>
    );
  }
  if (step.key === "prescription" && visit.medications.length > 0) {
    return (
      <div className="pj-items">
        {visit.medications.map((item, index) => (
          <div key={index} className="pj-item">
            <strong>{item.name} {item.dose}</strong>
            <small>{item.frequency} · {item.durationDays} ngày</small>
            {item.instructions && <small>{item.instructions}</small>}
          </div>
        ))}
      </div>
    );
  }
  return step.lines.map((line, index) => <p key={index} className="pj-line">{line}</p>);
}
