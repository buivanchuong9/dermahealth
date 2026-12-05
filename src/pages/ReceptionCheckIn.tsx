import { useCallback, useEffect, useMemo, useState } from "react";
import {
  App,
  Button,
  Card,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  BellRing,
  CalendarCheck,
  Check,
  LogIn,
  QrCode,
  Search,
  SkipForward,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { Appointment, QueueTicket } from "../domain/core/entities";
import { useFriendlyError } from "../components/feedback/useFriendlyError";
import { checkIn, createKioskDevice } from "../api/reception";
import { issueCheckInToken, listAppointments, revokeCheckInToken } from "../api/appointments";
import { listEncounters } from "../api/encounters";
import {
  acknowledgeQueueTicket,
  callNextQueueTicket,
  listQueueTickets,
  mergeQueueTicketSnapshot,
  skipQueueTicket,
  startQueueTicketService,
} from "../api/queue";
import { ApiError } from "../api/http";
import {
  appointmentRepository,
  encounterRepository,
  patientRepository,
  queueRepository,
} from "../domain/repositories";
import { useStore } from "../state/useStore";
import { QueueResult } from "../components/queue/QueueResult";
import VisitScanPanel from "./visits/VisitScanPanel";

const { Title, Text } = Typography;
const MIN_CALLS_BEFORE_SKIP = 3;
const QUEUE_PAGE_SIZE = 6;
const localDayRange = (value = new Date()) => {
  const start = new Date(value);
  start.setHours(0, 0, 0, 0);
  const end = new Date(value);
  end.setHours(23, 59, 59, 999);
  return { start: start.getTime(), end: end.getTime() };
};

let receptionDeviceCredential: { id: string; secret: string } | undefined;

const storedReceptionDevice = () => receptionDeviceCredential;

const storeReceptionDevice = (id: string, secret: string) => {
  receptionDeviceCredential = { id, secret };
};

const clearStoredReceptionDevice = () => {
  receptionDeviceCredential = undefined;
};

export default function ReceptionCheckIn() {
  const { message, modal } = App.useApp();
  const showError = useFriendlyError();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedAppointmentId = searchParams.get("appointmentId") ?? undefined;
  const appointments = useStore(appointmentRepository);
  const patients = useStore(patientRepository);
  const queueTickets = useStore(queueRepository);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | undefined>(requestedAppointmentId);
  const [ticket, setTicket] = useState<QueueTicket>();
  const [submitting, setSubmitting] = useState(false);
  const [queueActionId, setQueueActionId] = useState<string>();
  const [callCounts, setCallCounts] = useState<Record<string, number>>({});
  const [queuePage, setQueuePage] = useState(1);
  const [refreshing, setRefreshing] = useState(true);
  const [eligibilityCutoff, setEligibilityCutoff] = useState(
    () => localDayRange().start,
  );
  const [eligibilityCeiling, setEligibilityCeiling] = useState(
    () => localDayRange().end,
  );

  const refreshReceptionData = useCallback(async () => {
    setRefreshing(true);
    const clinicLocationId = appointmentRepository
      .getAll()
      .find((item) => item.clinicLocationId)?.clinicLocationId;
    const [appointmentsResult, queueResult] = await Promise.allSettled([
      listAppointments(),
      listQueueTickets({ clinicLocationId: clinicLocationId }),
    ]);
    if (appointmentsResult.status === "fulfilled") {
      appointmentRepository.replaceAll(appointmentsResult.value);
    }
    if (queueResult.status === "fulfilled") {
      queueRepository.replaceAll(
        mergeQueueTicketSnapshot(
          queueResult.value,
          queueRepository.getAll(),
        ),
      );
    }
    const today = localDayRange();
    const nextCutoff = today.start;
    const nextCeiling = today.end;
    setEligibilityCutoff(nextCutoff);
    setEligibilityCeiling(nextCeiling);
    if (
      appointmentsResult.status === "fulfilled" &&
      queueResult.status === "fulfilled"
    ) {
      setSelectedAppointmentId((selectedId) => {
        if (!selectedId) return undefined;
        const selected = appointmentsResult.value.find(
          (item) => item.id === selectedId,
        );
        if (!selected?.startAt) return undefined;
        const alreadyQueued = queueResult.value.some(
          (item) =>
            item.status !== "completed" &&
            (item.appointmentId === selected.id ||
              item.patientId === selected.patientId),
        );
        const startsAt = new Date(selected.startAt).getTime();
        const endsAt = new Date(selected.endAt ?? selected.startAt).getTime();
        return !alreadyQueued &&
          startsAt <= nextCeiling &&
          endsAt >= nextCutoff
          ? selectedId
          : undefined;
      });
    }
    setRefreshing(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshReceptionData(), 0);
    const refreshOnFocus = () => void refreshReceptionData();
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshOnFocus);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshOnFocus);
    };
  }, [refreshReceptionData]);

  const receptionAppointments = useMemo(
    () =>
      appointments
        .filter(
          (item) =>
            item.status === "upcoming" &&
            Boolean(item.startAt) &&
            new Date(item.startAt!).getTime() <= eligibilityCeiling &&
            new Date(item.endAt ?? item.startAt!).getTime() >= eligibilityCutoff &&
            !queueTickets.some(
              (ticketItem) =>
                ticketItem.status !== "completed" &&
                (ticketItem.appointmentId === item.id ||
                  ticketItem.patientId === item.patientId),
            ),
        )
        .sort((a, b) => (a.startAt ?? "").localeCompare(b.startAt ?? "")),
    [appointments, eligibilityCeiling, eligibilityCutoff, queueTickets],
  );
  const bookedReceptionAppointments = useMemo(
    () =>
      appointments
        .filter(
          (item) =>
            item.status === "upcoming" &&
            Boolean(item.startAt) &&
            new Date(item.startAt!).getTime() >= eligibilityCutoff &&
            new Date(item.startAt!).getTime() <= eligibilityCeiling &&
            !queueTickets.some(
              (ticketItem) =>
                ticketItem.appointmentId === item.id ||
                (ticketItem.patientId === item.patientId &&
                  ticketItem.status !== "completed"),
            ),
        )
        .sort((a, b) => (a.startAt ?? "").localeCompare(b.startAt ?? "")),
    [appointments, eligibilityCeiling, eligibilityCutoff, queueTickets],
  );
  const activeReceptionTickets = useMemo(
    () => {
      const statusOrder: Record<QueueTicket["status"], number> = {
        called: 0,
        acknowledged: 1,
        waiting: 2,
        in_service: 3,
        skipped: 4,
        routed: 5,
        completed: 6,
        cancelled: 7,
        no_show: 8,
      };
      return queueTickets
        .filter((item) => {
          const issuedAt = new Date(item.issuedAt).getTime();
          return item.status !== "completed"
            && issuedAt >= eligibilityCutoff
            && issuedAt <= eligibilityCeiling;
        })
        .sort(
          (a, b) =>
            statusOrder[a.status] - statusOrder[b.status] ||
            a.issuedAt.localeCompare(b.issuedAt) ||
            a.id.localeCompare(b.id),
        );
    },
    [eligibilityCeiling, eligibilityCutoff, queueTickets],
  );
  const firstWaitingTicketByDepartment = useMemo(() => {
    const result = new Map<string, string>();
    activeReceptionTickets.forEach((item) => {
      if (item.status === "waiting" && !result.has(item.department)) {
        result.set(item.department, item.id);
      }
    });
    return result;
  }, [activeReceptionTickets]);

  const runQueueAction = async (
    queueTicket: QueueTicket,
    action: "call" | "acknowledge" | "start" | "skip",
  ) => {
    setQueueActionId(queueTicket.id);
    try {
      let updated: QueueTicket;
      if (action === "call") {
        const appointment = appointments.find(
          (item) => item.id === queueTicket.appointmentId,
        );
        const clinicLocationId =
          appointment?.clinicLocationId ??
          appointmentRepository
            .getAll()
            .find((item) => item.clinicLocationId)?.clinicLocationId;
        if (!clinicLocationId) {
          throw new Error("Không xác định được cơ sở khám của hàng đợi.");
        }
        updated = await callNextQueueTicket({
          department: queueTicket.department,
          clinicLocationId,
        });
      } else if (action === "acknowledge") {
        updated = await acknowledgeQueueTicket(
          queueTicket.id,
          queueTicket.version ?? 0,
        );
      } else if (action === "start") {
        updated = await startQueueTicketService(
          queueTicket.id,
          queueTicket.version ?? 0,
        );
      } else {
        updated = await skipQueueTicket(
          queueTicket.id,
          queueTicket.version ?? 0,
        );
      }
      queueRepository.upsert(updated);
      if (action === "call") {
        setCallCounts((current) => ({ ...current, [updated.id]: 1 }));
        announceTicket(updated);
        message.success(`Đang gọi số ${updated.number}.`);
      } else if (action === "skip") {
        message.success(`Đã tạm hoãn số ${queueTicket.number}.`);
        const appointment = appointments.find(
          (item) => item.id === queueTicket.appointmentId,
        );
        if (appointment?.clinicLocationId) {
          try {
            const next = await callNextQueueTicket({
              department: queueTicket.department,
              clinicLocationId: appointment.clinicLocationId,
            });
            queueRepository.upsert(next);
            setCallCounts((current) => ({ ...current, [next.id]: 1 }));
            announceTicket(next);
            message.success(`Đã chuyển sang gọi số ${next.number}.`);
          } catch {
            // Hết hàng chờ là trạng thái hợp lệ sau khi tạm hoãn.
          }
        }
      }
      void refreshReceptionData();
    } catch (error) {
      showError(error, "Không cập nhật được hàng đợi");
    } finally {
      setQueueActionId(undefined);
    }
  };

  const announceTicket = (queueTicket: QueueTicket) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `Mời số ${queueTicket.number.split("").join(" ")}, đến ${
        queueTicket.room ?? queueTicket.serviceStation
      }`,
    );
    utterance.lang = "vi-VN";
    window.speechSynthesis.speak(utterance);
  };

  const recallTicket = (queueTicket: QueueTicket) => {
    announceTicket(queueTicket);
    setCallCounts((current) => {
      const nextCount = Math.min(
        (current[queueTicket.id] ?? 1) + 1,
        MIN_CALLS_BEFORE_SKIP,
      );
      message.info(
        `Đã gọi số ${queueTicket.number} lần ${nextCount}/${MIN_CALLS_BEFORE_SKIP}.`,
      );
      return { ...current, [queueTicket.id]: nextCount };
    });
  };

  const confirmSkip = (queueTicket: QueueTicket) => {
    modal.confirm({
      title: `Tạm hoãn số ${queueTicket.number}?`,
      content:
        "Bệnh nhân sẽ được đánh dấu vắng mặt và hệ thống gọi người kế tiếp cùng khoa.",
      okText: "Hoãn và gọi số kế",
      cancelText: "Tiếp tục chờ",
      okButtonProps: { danger: true },
      onOk: () => runQueueAction(queueTicket, "skip"),
    });
  };

  const syncAfterCheckIn = async () => {
    const clinicLocationId = appointmentRepository
      .getAll()
      .find((item) => item.clinicLocationId)?.clinicLocationId;
    const [appointmentsResult, encountersResult, queueResult] =
      await Promise.allSettled([
      listAppointments(),
      listEncounters(),
      listQueueTickets({ clinicLocationId: clinicLocationId }),
    ]);
    if (appointmentsResult.status === "fulfilled") {
      appointmentRepository.replaceAll(appointmentsResult.value);
    }
    if (encountersResult.status === "fulfilled") {
      encounterRepository.replaceAll(encountersResult.value);
    }
    if (queueResult.status === "fulfilled") {
      queueRepository.replaceAll(
        mergeQueueTicketSnapshot(
          queueResult.value,
          queueRepository.getAll(),
        ),
      );
    }
  };

  const performCheckIn = async (
    tokenValue: string,
    appointment: Appointment,
  ) => {
    const clinicLocationId =
      appointment.clinicLocationId ??
      import.meta.env.VITE_CLINIC_LOCATION_ID ??
      "CS-HCM-01";
    // Device credentials are never baked into the app bundle or persisted in
    // browser storage. They live only for this page lifetime; a durable kiosk
    // session must be implemented as a server-issued HttpOnly cookie.
    let deviceId: string | undefined;
    let deviceSecret: string | undefined;
    const stored = storedReceptionDevice();
    if (stored) {
      deviceId = stored.id;
      deviceSecret = stored.secret;
    } else {
      const created = await createKioskDevice({
        clinicLocationId,
        label: `Quầy lễ tân · ${window.location.hostname}`,
      });
      if (!created.deviceSecret) {
        throw new Error(
          "Không nhận được khóa thiết bị từ máy chủ. Vui lòng cấu hình lại quầy lễ tân.",
        );
      }
      deviceId = created.id;
      deviceSecret = created.deviceSecret;
      storeReceptionDevice(deviceId, deviceSecret);
    }

    const checkInPayload = {
        token: tokenValue,
        clinicLocationId,
        deviceId,
        deviceSecret,
        patientId: appointment.patientId,
      };
    let result: QueueTicket;
    try {
      result = await checkIn(checkInPayload, { authenticated: true });
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 403)) {
        throw error;
      }
      clearStoredReceptionDevice();
      const replacement = await createKioskDevice({
        clinicLocationId,
        label: `Quầy lễ tân · ${window.location.hostname}`,
      });
      if (!replacement.deviceSecret) throw error;
      storeReceptionDevice(replacement.id, replacement.deviceSecret);
      result = await checkIn(
        {
          ...checkInPayload,
          deviceId: replacement.id,
          deviceSecret: replacement.deviceSecret,
        },
        { authenticated: true },
      );
    }
    queueRepository.upsert(result);
    setTicket(result);
    void syncAfterCheckIn();
  };

  const checkInSelectedAppointment = async (appointmentId?: string) => {
    const targetAppointmentId = appointmentId ?? selectedAppointmentId;
    if (!targetAppointmentId || submitting) return;
    const appointment = appointments.find(
      (item) => item.id === targetAppointmentId,
    );
    if (!appointment) return;
    setSubmitting(true);
    try {
      const freshTickets = mergeQueueTicketSnapshot(
        await listQueueTickets({ clinicLocationId: appointment.clinicLocationId }),
        queueRepository.getAll(),
      );
      queueRepository.replaceAll(freshTickets);
      const existingTicket = freshTickets.find(
        (item) =>
          item.status !== "completed" &&
          (item.appointmentId === appointment.id ||
            item.patientId === appointment.patientId),
      );
      if (existingTicket) {
        setTicket(existingTicket);
        setSelectedAppointmentId(undefined);
        return;
      }
      // A reception check-in must not reuse the appointment's previously
      // issued QR. That token may have expired while still being marked
      // active by an older backend version.
      try {
        await revokeCheckInToken(
          appointment.id,
          "Lễ tân phát mã mới để tiếp nhận trực tiếp",
        );
      } catch {
        // No active token is a valid state; issuing below remains authoritative.
      }
      const issued = await issueCheckInToken(appointment.id);
      if (!issued.token) {
        throw new Error("Máy chủ không trả về mã check-in.");
      }
      const now = Date.now();
      const validFrom = Date.parse(issued.validFrom);
      const expiresAt = Date.parse(issued.expiresAt);
      if (!Number.isFinite(validFrom) || !Number.isFinite(expiresAt)) {
        throw new Error("Máy chủ trả về thời hạn mã check-in không hợp lệ.");
      }
      if (now < validFrom) {
        throw new Error(
          `Chưa đến thời gian tiếp nhận. Mã có hiệu lực từ ${new Date(validFrom).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}.`,
        );
      }
      if (now > expiresAt) {
        throw new Error(
          "Mã vừa phát hành đã hết hạn. Cần kiểm tra đồng hồ hoặc cấu hình thời gian check-in trên máy chủ.",
        );
      }
      await performCheckIn(issued.token, appointment);
    } catch (error) {
      showError(error, "Không thể tiếp nhận bệnh nhân");
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setTicket(undefined);
    setSelectedAppointmentId(undefined);
    navigate("/app/reception/qr-check-in", {
      replace: true,
    });
    void refreshReceptionData();
  };

  return (
    <div
      style={{
        maxWidth: 1560,
        margin: "24px auto",
        padding: "0 24px 32px",
      }}
    >
      <Card styles={{ body: { padding: 20 } }}>
          <Space direction="vertical" size="large" style={{ width: "100%" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  display: "grid",
                  placeItems: "center",
                  background: "#eaf4ff",
                  flex: "0 0 auto",
                }}
              >
                <QrCode size={25} color="#1769aa" />
              </div>
              <div>
                <Title level={2} style={{ margin: 0 }}>
                  Tiếp nhận bệnh nhân
                </Title>
                <Text type="secondary">
                  Quét QR trên phiếu khám hoặc tra cứu lịch hẹn.
                </Text>
              </div>
            </div>

              <Tabs
                defaultActiveKey="lookup"
                items={[
                  {
                    key: "lookup",
                    label: "Tra cứu lịch hẹn",
                    children: (
                      <Space
                        direction="vertical"
                        size="middle"
                        style={{ width: "100%" }}
                      >
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "minmax(360px, 1fr) 190px",
                            gap: 12,
                            alignItems: "end",
                          }}
                        >
                          <div>
                            <Text strong>Chọn bệnh nhân có lịch hẹn</Text>
                            <Select
                              showSearch
                              optionFilterProp="label"
                              value={selectedAppointmentId}
                              onChange={setSelectedAppointmentId}
                              placeholder="Tìm theo tên bệnh nhân, ngày hoặc giờ khám"
                              suffixIcon={<Search size={15} />}
                              loading={refreshing}
                              disabled={refreshing}
                              size="large"
                              style={{ width: "100%", marginTop: 8 }}
                              options={receptionAppointments.map(
                                (appointment) => {
                                  const patient = patients.find(
                                    (item) =>
                                      item.id === appointment.patientId,
                                  );
                                  return {
                                    value: appointment.id,
                                    label: `${patient?.name ?? appointment.patientId} · ${appointment.time} ${appointment.date} · ${appointment.department ?? "Khám bệnh"}`,
                                  };
                                },
                              )}
                              notFoundContent={
                                refreshing
                                  ? "Đang đồng bộ danh sách…"
                                  : "Không có lịch hẹn đang chờ check-in"
                              }
                            />
                          </div>
                          <Button
                            type="primary"
                            size="large"
                            block
                            icon={<CalendarCheck size={17} />}
                            disabled={!selectedAppointmentId}
                            loading={submitting}
                            onClick={() => void checkInSelectedAppointment()}
                          >
                            Tiếp nhận
                          </Button>
                        </div>
                        <div style={{ marginTop: 8 }}>
                          <Space
                            style={{
                              width: "100%",
                              justifyContent: "space-between",
                              marginBottom: 8,
                            }}
                          >
                            <Text strong>Hàng đợi hôm nay</Text>
                            <Space size={8}>
                              <Tag>
                                Chờ{" "}
                                {
                                  activeReceptionTickets.filter(
                                    (item) => item.status === "waiting",
                                  ).length
                                }
                              </Tag>
                              <Tag color="processing">
                                Đang gọi{" "}
                                {
                                  activeReceptionTickets.filter(
                                    (item) => item.status === "called",
                                  ).length
                                }
                              </Tag>
                              <Tag color="success">
                                Phục vụ{" "}
                                {
                                  activeReceptionTickets.filter(
                                    (item) =>
                                      item.status === "acknowledged" ||
                                      item.status === "in_service",
                                  ).length
                                }
                              </Tag>
                              <Tag color="blue">
                                Tổng {activeReceptionTickets.length}
                              </Tag>
                            </Space>
                          </Space>
                          <Table<QueueTicket>
                            rowKey="id"
                            size="middle"
                            tableLayout="fixed"
                            dataSource={activeReceptionTickets}
                            scroll={{ x: 1320 }}
                            locale={{
                              emptyText:
                                "Chưa có bệnh nhân nào trong hàng đợi khám.",
                            }}
                            pagination={{
                              pageSize: QUEUE_PAGE_SIZE,
                              current: queuePage,
                              onChange: setQueuePage,
                              size: "small",
                              showSizeChanger: false,
                              hideOnSinglePage: true,
                              showTotal: (total, range) =>
                                `${range[0]}–${range[1]} / ${total} bệnh nhân`,
                            }}
                            columns={[
                              {
                                title: "STT",
                                width: 64,
                                align: "center",
                                render: (_value, _row, index) => (
                                  <Text strong>
                                    {(queuePage - 1) * QUEUE_PAGE_SIZE +
                                      index +
                                      1}
                                  </Text>
                                ),
                              },
                              {
                                title: "Số khám",
                                width: 105,
                                render: (_value, row) => (
                                  <Tag
                                    color={
                                      row.status === "called"
                                        ? "blue"
                                        : "default"
                                    }
                                    style={{
                                      fontSize: 15,
                                      fontWeight: 700,
                                      padding: "4px 10px",
                                    }}
                                  >
                                    {row.number}
                                  </Tag>
                                ),
                              },
                              {
                                title: "Bệnh nhân",
                                width: 220,
                                render: (_value, row) => {
                                  const patient = patients.find(
                                    (item) => item.id === row.patientId,
                                  );
                                  return (
                                    <Space direction="vertical" size={1}>
                                      <Text strong>
                                        {patient?.name ?? row.patientId}
                                      </Text>
                                      <Text type="secondary">
                                        ID {row.id.slice(0, 8)}
                                      </Text>
                                    </Space>
                                  );
                                },
                              },
                              {
                                title: "Khoa / khu vực",
                                width: 190,
                                render: (_value, row) => (
                                  <Space direction="vertical" size={1}>
                                    <Text>{row.department}</Text>
                                    <Text type="secondary">
                                      {row.waitingArea}
                                    </Text>
                                  </Space>
                                ),
                              },
                              {
                                title: "Thời điểm đến",
                                width: 135,
                                render: (_value, row) => (
                                  <Space direction="vertical" size={1}>
                                    <Text strong>
                                      {new Date(row.issuedAt).toLocaleTimeString(
                                        "vi-VN",
                                        {
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        },
                                      )}
                                    </Text>
                                    {row.status === "waiting" && (
                                      <Text type="secondary">
                                        {row.peopleAhead} người trước · ~
                                        {row.estimatedWaitMinutes} phút
                                      </Text>
                                    )}
                                  </Space>
                                ),
                              },
                              {
                                title: "Trạng thái",
                                width: 130,
                                render: (_value, row) => {
                                  const status = {
                                    waiting: ["Đang chờ", "default"],
                                    called: ["Đang gọi", "processing"],
                                    acknowledged: ["Đã có mặt", "cyan"],
                                    in_service: ["Đang phục vụ", "success"],
                                    skipped: ["Tạm hoãn", "warning"],
                                    routed: ["Đã chuyển", "purple"],
                                    completed: ["Hoàn tất", "success"],
                                    cancelled: ["Đã hủy", "error"],
                                    no_show: ["Vắng mặt", "orange"],
                                  }[row.status] as [string, string];
                                  return (
                                    <Tag color={status[1]}>{status[0]}</Tag>
                                  );
                                },
                              },
                              {
                                title: "Thao tác",
                                width: 460,
                                fixed: "right",
                                render: (_value, row) => {
                                  const callCount =
                                    callCounts[row.id] ??
                                    (row.status === "called" ? 1 : 0);
                                  const isFirst =
                                    firstWaitingTicketByDepartment.get(
                                      row.department,
                                    ) === row.id;
                                  return (
                                    <Space size={10} style={{ whiteSpace: "nowrap" }}>
                                      <Button
                                        type="link"
                                        onClick={() => setTicket(row)}
                                      >
                                        Chi tiết
                                      </Button>
                                      {row.status === "waiting" && (
                                        <Button
                                          type={isFirst ? "primary" : "default"}
                                          disabled={!isFirst}
                                          loading={queueActionId === row.id}
                                          icon={<BellRing size={14} />}
                                          onClick={() =>
                                            void runQueueAction(row, "call")
                                          }
                                        >
                                          {isFirst ? "Gọi tiếp" : "Chờ lượt"}
                                        </Button>
                                      )}
                                      {row.status === "called" && (
                                        <>
                                          <Button
                                            icon={<BellRing size={14} />}
                                            onClick={() => recallTicket(row)}
                                          >
                                            Gọi lại {callCount}/3
                                          </Button>
                                          <Button
                                            type="primary"
                                            loading={queueActionId === row.id}
                                            icon={<Check size={14} />}
                                            onClick={() =>
                                              void runQueueAction(
                                                row,
                                                "acknowledge",
                                              )
                                            }
                                          >
                                            Có mặt
                                          </Button>
                                          <Tooltip
                                            title={
                                              callCount < 3
                                                ? "Cần gọi đủ 3 lần"
                                                : "Hoãn và gọi số kế tiếp"
                                            }
                                          >
                                            <Button
                                              danger
                                              disabled={callCount < 3}
                                              icon={<SkipForward size={14} />}
                                              onClick={() => confirmSkip(row)}
                                            >
                                              Vắng
                                            </Button>
                                          </Tooltip>
                                        </>
                                      )}
                                      {row.status === "acknowledged" && (
                                        <Button
                                          type="primary"
                                          loading={queueActionId === row.id}
                                          icon={<LogIn size={14} />}
                                          onClick={() =>
                                            void runQueueAction(row, "start")
                                          }
                                        >
                                          Bắt đầu phục vụ
                                        </Button>
                                      )}
                                    </Space>
                                  );
                                },
                              },
                            ]}
                          />
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              margin: "28px 0 10px",
                            }}
                          >
                            <div>
                              <Text strong>Lịch hẹn hôm nay chưa tiếp nhận</Text>
                              <br />
                              <Text type="secondary">
                                Chỉ hiển thị lịch trong ngày; lịch cũ được giữ
                                trong hồ sơ và không làm dài màn vận hành
                              </Text>
                            </div>
                            <Tag color="gold">
                              {bookedReceptionAppointments.length} lịch hẹn
                            </Tag>
                          </div>
                          <Table<Appointment>
                            rowKey="id"
                            size="middle"
                            tableLayout="fixed"
                            dataSource={bookedReceptionAppointments}
                            scroll={{ x: 980 }}
                            pagination={{
                              pageSize: QUEUE_PAGE_SIZE,
                              size: "small",
                              showSizeChanger: false,
                              hideOnSinglePage: true,
                              showTotal: (total, range) =>
                                `${range[0]}–${range[1]} / ${total} lịch hẹn`,
                            }}
                            locale={{
                              emptyText:
                                "Không còn lịch hẹn nào chờ tiếp nhận.",
                            }}
                            columns={[
                              {
                                title: "Bệnh nhân",
                                width: 280,
                                render: (_value, row) => {
                                  const patient = patients.find(
                                    (item) => item.id === row.patientId,
                                  );
                                  return (
                                    <Space direction="vertical" size={1}>
                                      <Text strong>
                                        {patient?.name ?? row.patientId}
                                      </Text>
                                      <Text type="secondary">
                                        Mã lịch {row.id.slice(0, 8)}
                                      </Text>
                                    </Space>
                                  );
                                },
                              },
                              {
                                title: "Thời gian hẹn",
                                width: 200,
                                render: (_value, row) => (
                                  <Text strong>
                                    {row.time} · {row.date}
                                  </Text>
                                ),
                              },
                              {
                                title: "Khoa",
                                width: 220,
                                render: (_value, row) =>
                                  row.department ?? "Khám bệnh",
                              },
                              {
                                title: "Trạng thái",
                                width: 160,
                                render: () => (
                                  <Tag color="gold">Chưa tiếp nhận</Tag>
                                ),
                              },
                              {
                                title: "Thao tác",
                                width: 200,
                                align: "right",
                                render: (_value, row) => {
                                  const startsAt = new Date(
                                    row.startAt ?? "",
                                  ).getTime();
                                  const endsAt = new Date(
                                    row.endAt ?? row.startAt ?? "",
                                  ).getTime();
                                  const eligible =
                                    startsAt <= eligibilityCeiling &&
                                    endsAt >= eligibilityCutoff;
                                  return (
                                    <Tooltip
                                      title={
                                        eligible
                                          ? undefined
                                          : "Lịch hẹn chưa nằm trong khung thời gian tiếp nhận"
                                      }
                                    >
                                      <Button
                                        type={eligible ? "primary" : "default"}
                                        disabled={!eligible}
                                        loading={submitting}
                                        icon={<CalendarCheck size={15} />}
                                        onClick={() =>
                                          void checkInSelectedAppointment(
                                            row.id,
                                          )
                                        }
                                      >
                                        Tiếp nhận
                                      </Button>
                                    </Tooltip>
                                  );
                                },
                              },
                            ]}
                          />
                        </div>
                      </Space>
                    ),
                  },
                  {
                    key: "scanner",
                    label: "Quét QR",
                    children: <VisitScanPanel />,
                  },
                ]}
              />
          </Space>
      </Card>
      <Modal
        open={Boolean(ticket)}
        footer={null}
        closable={false}
        centered
        width={640}
        styles={{ body: { padding: "8px 12px 4px" } }}
      >
        {ticket && (
          <QueueResult
            ticket={ticket}
            onReset={reset}
          />
        )}
      </Modal>
    </div>
  );
}
