// Tiến trình khám của bệnh nhân: chạy theo trạng thái phiếu khám, tự chuyển bước, không cần tải lại trang.
import { useCallback, useEffect, useState } from "react";
import { Alert, App, Button, Card, Modal, Spin, Tabs, Tag, Typography } from "antd";
import { Check, Download, FileText, Minus, PhoneCall, QrCode } from "lucide-react";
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
import MeetingEntryButton from "../meeting/MeetingEntryButton";
import VisitActions from "../visits/VisitActions";
import VisitProductsCard from "../visits/VisitProductsCard";
import VisitQrCard from "../visits/VisitQrCard";
import "./PatientJourney.css";

const GROUPS: { key: string; label: string; statuses: Appointment["status"][] }[] = [
  { key: "upcoming", label: "Sắp tới", statuses: ["upcoming"] },
  { key: "done", label: "Đã khám", statuses: ["done"] },
  { key: "cancelled", label: "Đã hủy / vắng", statuses: ["cancelled", "missed"] },
];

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
  const scrollToRow = useCallback((node: HTMLButtonElement | null) => {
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

  // Tab đi theo lượt đang chọn. Lịch sắp tới xếp gần nhất lên đầu, các nhóm còn lại mới nhất lên đầu.
  const groups = GROUPS.map((group) => {
    const items = appointments.filter((item) => group.statuses.includes(item.status));
    return { ...group, items: group.key === "upcoming" ? items.reverse() : items };
  });
  const activeGroup = groups.find((group) => group.statuses.includes(selected.status)) ?? groups[0];
  const select = (id: string) => setParams({ visit: id }, { replace: true });

  return (
    <div className="pj">
      <Typography.Title level={3} className="pj-title">Tiến trình khám bệnh</Typography.Title>

      <nav aria-label="Chọn lượt khám">
        <Tabs
          activeKey={activeGroup.key}
          onChange={(key) => {
            const next = pickDefaultVisit(groups.find((group) => group.key === key)?.items ?? [], openedAt);
            if (next) select(next.id);
          }}
          items={groups.map((group) => ({
            key: group.key,
            label: `${group.label} (${group.items.length})`,
            disabled: group.items.length === 0,
          }))}
        />
        <div className="pj-visits">
          {activeGroup.items.map((item) => {
            const doctor = users.find((user) => user.id === item.doctorId)?.name;
            const active = item.id === selected.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`pj-visit${active ? " is-active" : ""}`}
                aria-current={active}
                onClick={() => select(item.id)}
                ref={active ? scrollToRow : undefined}
              >
                <strong>{item.time}</strong>
                <span>{item.startAt ? `${weekday(item.startAt)}, ${item.date}` : item.date}</span>
                <span>{doctor ?? item.department}</span>
                {item.status === "missed" && <span>Vắng mặt</span>}
              </button>
            );
          })}
        </div>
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
  const [showQr, setShowQr] = useState(false);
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
        action={<Link to="/app/appointments">Về lịch hẹn</Link>}
      />
    );
  }

  const headline = STATUS_HEADLINE[visit.status] ?? { title: visit.status, message: "" };
  const stopped = visit.status === "cancelled" || visit.status === "no_show";
  const steps = buildVisitSheet(visit);
  const finished = steps.filter((step) => step.state === "done" || step.state === "skipped").length;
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
      <section className="pj-status">
        <h2>{headline.title}</h2>
        <p>{headline.message}</p>
        {queued && (
          <p className="pj-queue">
            {visit.queuePosition === 1 ? "Bạn là người kế tiếp" : `Thứ tự của bạn trong hàng đợi: ${visit.queuePosition}`}
          </p>
        )}
        <p className="pj-facts">
          {[
            formatDateTime(visit.startAt),
            visit.doctorName,
            visit.roomName,
            visit.lateMinutes ? `Đến muộn ${visit.lateMinutes} phút` : null,
          ].filter(Boolean).join(" · ")}
        </p>
        {visit.reason && <p className="pj-facts">Lý do: {visit.reason}</p>}
        <div className="pj-actions">
          {visit.qrCode && (
            <Button icon={<QrCode size={15} />} onClick={() => setShowQr(true)}>Mã QR</Button>
          )}
          <MeetingEntryButton appointmentId={visit.appointmentId} />
          <Link to={`/app/visits/${visit.appointmentId}`}>
            <Button icon={<FileText size={15} />}>Xem và in phiếu khám</Button>
          </Link>
          <Button icon={<PhoneCall size={15} />} href="tel:19006363">Gọi 1900 6363</Button>
          <VisitActions visit={visit} onDone={setData} onFailed={() => void reload()} />
        </div>
      </section>

      {visit.qrCode && (
        <Modal open={showQr} title="Mã QR phiếu khám" footer={null} width={340} onCancel={() => setShowQr(false)}>
          <VisitQrCard code={visit.qrCode} appointmentId={visit.appointmentId} plain />
        </Modal>
      )}

      <div className="pj-detail">
        {error && <Alert type="warning" showIcon message={error} />}

        {!stopped && (
          <section className="pj-section">
            <h3>Các bước khám <small>{finished}/{steps.length}</small></h3>
            <ol className="pj-steps">
              {steps.map((step) => (
                <Step key={step.key} step={step} visit={visit} />
              ))}
            </ol>
          </section>
        )}

        {visit.addenda.length > 0 && (
          <section className="pj-section">
            <h3>Bác sĩ bổ sung</h3>
            {visit.addenda.map((item) => (
              <Typography.Paragraph key={item.at}>
                {item.text}
                <br />
                <Typography.Text type="secondary">{item.by} · {formatDateTime(item.at)}</Typography.Text>
              </Typography.Paragraph>
            ))}
          </section>
        )}

        {visit.attachments.length > 0 && (
          <section className="pj-section">
            <h3>Tệp đính kèm</h3>
            {visit.attachments.map((item) => (
              <Button key={item.id} type="text" block className="pj-file" icon={<Download size={15} />} onClick={() => void download(item)}>
                {ATTACHMENT_LABEL[item.kind]} · {item.fileName}
              </Button>
            ))}
          </section>
        )}

        <VisitProductsCard visit={visit} onChanged={() => void reload()} />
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

function Step({ step, visit }: { step: SheetStep; visit: VisitDetail }) {
  const current = step.state === "current";
  return (
    <li className={`pj-step is-${step.state}`} aria-current={current ? "step" : undefined}>
      <span className="pj-dot">
        {step.state === "done" ? <Check size={16} /> : step.state === "skipped" ? <Minus size={16} /> : null}
      </span>
      <div className="pj-step-content">
        <div className="pj-step-head">
          <strong>{step.title}</strong>
          {current && <span className="pj-now">Đang diễn ra</span>}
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
              {test.flag && FLAG[test.flag] && <Tag color={FLAG[test.flag].color} bordered={false} className="pj-flag">{FLAG[test.flag].label}</Tag>}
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
