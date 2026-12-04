import { useCallback, useEffect, useState } from "react";
import { Alert, App, Button, Card, Form, Input, Popconfirm, Select, Space, Switch, Table, Typography } from "antd";
import { listPractitioners, type Practitioner } from "../../api/clinical";
import {
  createClinicRoom,
  createRoomShift,
  deleteRoomShift,
  listClinicRooms,
  listRoomShifts,
  updateClinicRoom,
  type ClinicRoom,
  type RoomShift,
  type ShiftCode,
} from "../../api/visit";
import { errorText, today, usePolled } from "./shared";

const SHIFT: Record<ShiftCode, string> = { morning: "Ca sáng", afternoon: "Ca chiều", evening: "Ca tối" };

export default function ClinicRooms() {
  const { message } = App.useApp();
  const [date, setDate] = useState(today);
  const [doctors, setDoctors] = useState<Practitioner[]>([]);
  const [roomForm] = Form.useForm<{ name: string }>();
  const [shiftForm] = Form.useForm<{ roomId: string; practitionerId: string; shift: ShiftCode }>();
  const loadShifts = useCallback(() => listRoomShifts(date), [date]);
  const rooms = usePolled(listClinicRooms, 30_000);
  const shifts = usePolled(loadShifts, 30_000);

  useEffect(() => {
    listPractitioners().then(setDoctors, (error: unknown) => void message.error(errorText(error)));
  }, [message]);

  const clinicLocationId =
    rooms.data?.[0]?.clinicLocationId ??
    doctors.find((item) => item.clinicLocationId)?.clinicLocationId ??
    import.meta.env.VITE_CLINIC_LOCATION_ID ??
    "";

  const run = async (task: () => Promise<unknown>, reload: () => Promise<void>) => {
    try {
      await task();
      await reload();
    } catch (error) {
      void message.error(errorText(error));
    }
  };

  const error = rooms.error ?? shifts.error;
  const roomName = (id: string) => rooms.data?.find((room) => room.id === id)?.name ?? id;

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Typography.Title level={3} style={{ margin: 0 }}>Phòng khám và ca trực</Typography.Title>
      {error && <Alert type="warning" showIcon message={error} />}
      <Card title="Phòng khám">
        <Form
          form={roomForm}
          layout="inline"
          onFinish={({ name }) =>
            void run(async () => {
              await createClinicRoom({ clinicLocationId, name: name.trim() });
              roomForm.resetFields();
            }, rooms.reload)
          }
        >
          <Form.Item name="name" rules={[{ required: true, whitespace: true, message: "Nhập tên phòng." }]}>
            <Input placeholder="Tên phòng, ví dụ P.201" />
          </Form.Item>
          <Button type="primary" htmlType="submit" disabled={!clinicLocationId}>Thêm phòng</Button>
        </Form>
        <Table<ClinicRoom>
          rowKey="id"
          pagination={false}
          loading={rooms.loading}
          dataSource={rooms.data ?? []}
          columns={[
            { title: "Phòng", dataIndex: "name" },
            {
              title: "Đang dùng",
              render: (_, room) => (
                <Switch
                  aria-label={`Bật phòng ${room.name}`}
                  checked={room.active}
                  onChange={(active) => void run(() => updateClinicRoom(room.id, { active }), rooms.reload)}
                />
              ),
            },
          ]}
        />
      </Card>
      <Card
        title="Ca trực"
        extra={<Input type="date" aria-label="Ngày trực" value={date} onChange={(event) => setDate(event.target.value || today())} />}
      >
        <Form
          form={shiftForm}
          layout="inline"
          onFinish={(values) => void run(() => createRoomShift({ ...values, date }), shifts.reload)}
        >
          <Form.Item name="roomId" rules={[{ required: true, message: "Chọn phòng." }]}>
            <Select placeholder="Phòng" style={{ width: 160 }} options={(rooms.data ?? []).filter((room) => room.active).map((room) => ({ value: room.id, label: room.name }))} />
          </Form.Item>
          <Form.Item name="practitionerId" rules={[{ required: true, message: "Chọn bác sĩ." }]}>
            <Select placeholder="Bác sĩ" style={{ width: 220 }} options={doctors.map((doctor) => ({ value: doctor.id as string, label: doctor.name }))} />
          </Form.Item>
          <Form.Item name="shift" rules={[{ required: true, message: "Chọn ca." }]}>
            <Select placeholder="Ca" style={{ width: 130 }} options={Object.entries(SHIFT).map(([value, label]) => ({ value: value as ShiftCode, label }))} />
          </Form.Item>
          <Button type="primary" htmlType="submit">Xếp ca</Button>
        </Form>
        <Table<RoomShift>
          rowKey="id"
          pagination={false}
          loading={shifts.loading}
          dataSource={shifts.data ?? []}
          columns={[
            { title: "Phòng", render: (_, row) => roomName(row.roomId) },
            { title: "Bác sĩ", dataIndex: "practitionerName" },
            { title: "Ca", render: (_, row) => SHIFT[row.shift] ?? row.shift },
            {
              title: "",
              render: (_, row) => (
                <Popconfirm title="Xóa ca trực này?" okText="Xóa" cancelText="Đóng" onConfirm={() => run(() => deleteRoomShift(row.id), shifts.reload)}>
                  <Button type="link" danger>Xóa</Button>
                </Popconfirm>
              ),
            },
          ]}
        />
      </Card>
    </Space>
  );
}
