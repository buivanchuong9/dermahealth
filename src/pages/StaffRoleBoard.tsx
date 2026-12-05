import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { Alert, App, Button, Card, Dropdown, Empty, Flex, Form, Input, Modal, QRCode, Select, Spin, Typography } from 'antd';
import { MoreHorizontal } from 'lucide-react';
import { getClinicId } from '../api/clinicSite';
import {
  beginMfa, confirmMfa, getRoleBoard, grantStaffRole, revokeStaffRole, STAFF_ROLES,
  type Person, type RoleBoard, type StaffRole,
} from '../api/staffRoles';
import './StaffRoleBoard.css';

const { Text, Paragraph } = Typography;
const ROLES = Object.keys(STAFF_ROLES) as StaffRole[];

/** What was dragged: an account, and the staff role it leaves when it comes from a staff column. */
interface Dragged { person: Person; from?: { role: StaffRole; organizationId: string } }
type Change = { person: Person } & ({ grant: StaffRole } | { revoke: { role: StaffRole; organizationId: string } });

const codeRules = [{ required: true, pattern: /^\d{6}$/, message: 'Nhập đủ 6 chữ số' }];

function MfaSetup({ onDone }: { onDone: () => void }) {
  const { message } = App.useApp();
  const [secret, setSecret] = useState<{ secret: string; otpAuthUri: string }>();
  const [code, setCode] = useState('');
  const fail = (error: Error) => void message.error(error.message);
  return (
    <Alert
      type="warning"
      showIcon
      message="Bật mã duyệt trước khi phân vai trò"
      description={
        secret ? (
          <Flex gap={16} wrap align="center">
            <QRCode value={secret.otpAuthUri} />
            <div>
              <Paragraph>Quét bằng Google hoặc Microsoft Authenticator, hoặc nhập khóa: <Text code copyable>{secret.secret}</Text></Paragraph>
              <Flex gap={8}>
                <Input.OTP length={6} value={code} onChange={setCode} />
                <Button type="primary" onClick={() => void confirmMfa(code).then(onDone, fail)}>Xác nhận</Button>
              </Flex>
            </div>
          </Flex>
        ) : (
          <Button type="primary" onClick={() => void beginMfa().then(setSecret, fail)}>Thiết lập ứng dụng xác thực</Button>
        )
      }
    />
  );
}

export default function StaffRoleBoard() {
  const { message } = App.useApp();
  const [board, setBoard] = useState<RoleBoard>();
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [dragged, setDragged] = useState<Dragged>();
  const [change, setChange] = useState<Change>();
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();
  const locationId = Form.useWatch('clinicLocationId', form);

  const load = useCallback(
    () => getRoleBoard(search).then((next) => { setBoard(next); setError(''); }, (e: Error) => setError(e.message)),
    [search],
  );
  useEffect(() => { void load(); }, [load]);

  if (error) return <Alert type="error" showIcon message={error} />;
  if (!board) return <Spin />;

  const open = (next: Change) => {
    if (!board.mfaEnabled) return void message.warning('Hãy bật mã duyệt trước.');
    form.resetFields();
    setChange(next);
    void getClinicId().then(
      (id) => form.setFieldValue('clinicLocationId', id),
      (e: Error) => void message.error(e.message),
    );
  };
  const drop = (target: StaffRole | 'patient') => (event: DragEvent) => {
    event.preventDefault();
    if (!dragged) return;
    const { person, from } = dragged;
    setDragged(undefined);
    if (target === 'patient') {
      if (from) open({ person, revoke: from });
    } else if (from?.role !== target) {
      open({ person, grant: target });
    }
  };

  const submit = async (values: { clinicLocationId: string; departmentId?: string; licenseNumber?: string; reason: string; mfaCode: string }) => {
    if (!change) return;
    setSaving(true);
    try {
      const userId = change.person.id;
      if ('grant' in change) await grantStaffRole({ ...values, userId, role: change.grant });
      else await revokeStaffRole({ ...change.revoke, userId, reason: values.reason, mfaCode: values.mfaCode });
      void message.success('Đã cập nhật vai trò. Người này cần đăng nhập lại.');
      setChange(undefined);
      await load();
    } catch (e) {
      void message.error((e as Error).message);
    } finally {
      form.setFieldValue('mfaCode', '');
      setSaving(false);
    }
  };

  const card = (person: Person, from?: Dragged['from']) => (
    <div
      key={`${person.id}-${from?.organizationId ?? ''}`}
      className="role-board__card"
      draggable
      onDragStart={(event) => { event.dataTransfer.setData('text/plain', person.id); setDragged({ person, from }); }}
      onDragEnd={() => setDragged(undefined)}
    >
      <div className="role-board__who">
        <Text strong>{person.displayName}</Text>
        <Text type="secondary">{person.email}</Text>
      </div>
      {/* Same actions without dragging, for keyboard and touch. */}
      <Dropdown
        trigger={['click']}
        menu={{
          items: [
            ...ROLES.filter((role) => role !== from?.role).map((role) => ({ key: role, label: `Cấp vai trò ${STAFF_ROLES[role]}`, onClick: () => open({ person, grant: role }) })),
            ...(from ? [{ key: 'revoke', danger: true, label: 'Thu hồi vai trò này', onClick: () => open({ person, revoke: from }) }] : []),
          ],
        }}
      >
        <Button type="text" size="small" icon={<MoreHorizontal size={16} />} aria-label={`Đổi vai trò ${person.displayName}`} />
      </Dropdown>
    </div>
  );

  const column = (key: StaffRole | 'patient', title: string, cards: ReturnType<typeof card>[]) => (
    <Card
      key={key}
      size="small"
      title={`${title} (${cards.length})`}
      className={`role-board__column${key === 'patient' ? ' role-board__column--source' : ''}`}
      onDragOver={(event) => event.preventDefault()}
      onDrop={drop(key)}
    >
      {cards.length ? cards : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Kéo tài khoản vào đây" />}
    </Card>
  );

  const organizationId = board.locations.find((l) => l.id === locationId)?.organizationId;
  const granting = change && 'grant' in change ? change.grant : undefined;
  const revoking = change && 'revoke' in change ? change.revoke : undefined;

  return (
    <Flex vertical gap={12}>
      {!board.mfaEnabled && <MfaSetup onDone={() => void load()} />}
      <Alert type="info" showIcon message="Kéo tài khoản sang cột vai trò để cấp, kéo về cột Người dùng để thu hồi. Mỗi lần đổi cần mã duyệt của quản trị cấp cao và được ghi nhật ký." />
      <Input.Search placeholder="Tìm theo tên hoặc email" allowClear onSearch={setSearch} style={{ maxWidth: 360 }} />
      <div className="role-board">
        {column('patient', 'Người dùng', board.patients.map((p) => card(p)))}
        {ROLES.map((role) =>
          column(role, STAFF_ROLES[role], board.staff.flatMap((p) => p.memberships.filter((m) => m.role === role).map((m) => card(p, m)))),
        )}
      </div>
      <Modal
        open={!!change}
        title={granting ? `Cấp vai trò ${STAFF_ROLES[granting]}` : revoking ? `Thu hồi vai trò ${STAFF_ROLES[revoking.role]}` : ''}
        okText="Duyệt thay đổi"
        cancelText="Hủy"
        confirmLoading={saving}
        okButtonProps={{ danger: !!revoking }}
        onOk={() => form.submit()}
        onCancel={() => setChange(undefined)}
        destroyOnHidden
      >
        <Paragraph><Text strong>{change?.person.displayName}</Text> · {change?.person.email}</Paragraph>
        <Form form={form} layout="vertical" onFinish={(values) => void submit(values)}>
          {granting && (
            <>
              <Form.Item name="clinicLocationId" hidden rules={[{ required: true }]}>
                <Input />
              </Form.Item>
              <Form.Item name="departmentId" label="Khoa" rules={[{ required: granting === 'doctor', message: 'Chọn khoa' }]}>
                <Select
                  allowClear
                  disabled={!organizationId}
                  options={board.departments
                    .filter((d) => d.organizationId === organizationId && (!d.clinicLocationId || d.clinicLocationId === locationId))
                    .map((d) => ({ value: d.id, label: d.name }))}
                />
              </Form.Item>
              {granting === 'doctor' && (
                <Form.Item name="licenseNumber" label="Số chứng chỉ hành nghề" rules={[{ required: true, whitespace: true, message: 'Bắt buộc với bác sĩ' }]}>
                  <Input maxLength={60} />
                </Form.Item>
              )}
            </>
          )}
          <Form.Item name="reason" label="Lý do (lưu vào nhật ký)" rules={[{ required: true, min: 10, message: 'Tối thiểu 10 ký tự' }]}>
            <Input.TextArea maxLength={500} rows={2} />
          </Form.Item>
          <Form.Item name="mfaCode" label="Mã duyệt 6 số trong ứng dụng xác thực của bạn" rules={codeRules}>
            <Input.OTP length={6} />
          </Form.Item>
        </Form>
      </Modal>
    </Flex>
  );
}
