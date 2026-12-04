import { useCallback, useState } from "react";
import { Alert, App, Button, Card, Input, List, Modal, Tag } from "antd";
import { Link } from "react-router-dom";
import { listAppointments } from "../../api/appointments";
import { getVisit, runVisitAction } from "../../api/visit";
import { appointmentRepository, patientRepository, userRepository } from "../../domain/repositories";
import { useStore } from "../../state/useStore";
import { errorText, formatDateTime, usePolled } from "./shared";

/** Lịch chờ lễ tân duyệt, dùng ở trang Tiếp đón. */
export default function PendingApprovals() {
  const { message, modal } = App.useApp();
  const patients = useStore(patientRepository);
  const users = useStore(userRepository);
  const [busyId, setBusyId] = useState<string>();
  const [rejecting, setRejecting] = useState<string>();
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    const rows = await listAppointments();
    appointmentRepository.replaceAll(rows);
    return rows
      .filter((item) => item.status === "pending")
      .sort((a, b) => (a.startAt ?? "").localeCompare(b.startAt ?? ""));
  }, []);
  const { data, error, loading, reload } = usePolled(load);

  const decide = async (appointmentId: string, action: "approve" | "reject", note?: string) => {
    setBusyId(appointmentId);
    try {
      // Lấy version mới nhất và hỏi máy chủ còn được phép thao tác không.
      const visit = await getVisit(appointmentId);
      if (!visit.allowedActions.includes(action)) {
        void message.warning("Lịch này đã được xử lý hoặc bạn không có quyền.");
      } else {
        await runVisitAction(appointmentId, action, visit.version, note ? { reason: note } : {});
        void message.success(action === "approve" ? "Đã xác nhận lịch." : "Đã từ chối lịch.");
      }
      setRejecting(undefined);
      await reload();
    } catch (failure) {
      void message.error(errorText(failure));
    } finally {
      setBusyId(undefined);
    }
  };

  return (
    <Card title="Chờ duyệt" extra={<Tag color="gold">{data?.length ?? 0} lịch</Tag>}>
      {error && <Alert type="warning" showIcon message={error} />}
      <List
        loading={loading}
        dataSource={data ?? []}
        locale={{ emptyText: "Không có lịch chờ duyệt." }}
        renderItem={(item) => (
          <List.Item
            actions={[
              <Button
                key="approve"
                type="primary"
                loading={busyId === item.id}
                disabled={Boolean(busyId)}
                onClick={() =>
                  void modal.confirm({
                    title: "Xác nhận lịch khám này?",
                    okText: "Xác nhận",
                    cancelText: "Đóng",
                    onOk: () => decide(item.id, "approve"),
                  })
                }
              >
                Xác nhận
              </Button>,
              <Button
                key="reject"
                danger
                disabled={Boolean(busyId)}
                onClick={() => {
                  setReason("");
                  setRejecting(item.id);
                }}
              >
                Từ chối
              </Button>,
            ]}
          >
            <List.Item.Meta
              title={
                <Link to={`/app/visits/${item.id}`}>
                  {patients.find((patient) => patient.id === item.patientId)?.name ?? item.patientId}
                </Link>
              }
              description={[
                item.startAt && formatDateTime(item.startAt),
                users.find((user) => user.id === item.doctorId)?.name,
                item.department,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          </List.Item>
        )}
      />
      <Modal
        open={Boolean(rejecting)}
        title="Từ chối lịch khám"
        okText="Từ chối"
        cancelText="Đóng"
        okButtonProps={{ danger: true, disabled: !reason.trim() }}
        confirmLoading={Boolean(busyId)}
        onOk={() => rejecting && void decide(rejecting, "reject", reason.trim())}
        onCancel={() => setRejecting(undefined)}
      >
        <Input.TextArea
          rows={3}
          aria-label="Lý do từ chối"
          placeholder="Lý do (bệnh nhân sẽ nhìn thấy)"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Modal>
    </Card>
  );
}
