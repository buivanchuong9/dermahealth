import { useEffect, useRef, useState } from 'react';
import { App, Avatar, Button, Col, Flex, Form, Input, InputNumber, Modal, Row, Select, Spin } from 'antd';
import { Camera, UserRound } from 'lucide-react';
import { getCurrentPatientDetails, mapApiPatient, updateCurrentPatient, type ApiPatient } from '../../api/clinical';
import { getMe, updateMe } from '../../api/me';
import type { AuthUser } from '../../api/types';
import { uploadFile } from '../../api/uploads';
import { patientRepository } from '../../domain/repositories';
import { useAppState } from '../../state/useAppState';

interface ProfileValues {
  name: string;
  dob: string;
  gender: string;
  bloodType: string;
  phone: string;
  address?: string;
  heightCm?: number | null;
  weightKg?: number | null;
}

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const GENDER_OPTIONS = [
  { value: 'male', label: 'Nam' },
  { value: 'female', label: 'Nữ' },
  { value: 'other', label: 'Khác' },
  { value: 'unknown', label: 'Chưa cập nhật' },
];
const BLOOD_OPTIONS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'unknown']
  .map((value) => ({ value, label: value === 'unknown' ? 'Chưa biết' : value }));

/** Bệnh nhân sửa thông tin của chính mình ngay trên hồ sơ; dùng cùng API với trang Hồ sơ cá nhân. */
export function EditProfileModal({ open, onClose, onSaved }: EditProfileModalProps) {
  const { message } = App.useApp();
  const { refreshIdentity } = useAppState();
  const [form] = Form.useForm<ProfileValues>();
  const fileInput = useRef<HTMLInputElement>(null);
  // Tải lại mỗi lần mở để gửi đúng version mới nhất.
  const [account, setAccount] = useState<{ me: AuthUser; patient: ApiPatient }>();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([getMe(), getCurrentPatientDetails()])
      .then(([me, patient]) => {
        if (!active) return;
        if (patient.userId !== me.id) throw new Error('Hồ sơ không thuộc tài khoản này.');
        setAccount({ me, patient });
        form.setFieldsValue({
          name: patient.name || me.displayName,
          dob: patient.dob?.slice(0, 10) ?? '',
          gender: patient.gender || 'unknown',
          bloodType: patient.bloodType || 'unknown',
          phone: patient.phone || me.phone || '',
          address: patient.address ?? '',
          heightCm: patient.heightCm,
          weightKg: patient.weightKg,
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        void message.error(error instanceof Error ? error.message : 'Không tải được thông tin cá nhân.');
        onClose();
      });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi mở popup
  }, [open]);

  const syncHeader = () => {
    refreshIdentity().catch((error: unknown) => console.warn('Không đồng bộ được thông tin lên header:', error));
  };

  const save = async (values: ProfileValues) => {
    if (!account) return;
    setSaving(true);
    try {
      const name = values.name.trim();
      const phone = values.phone.trim();
      const me = await updateMe({ displayName: name, phone, version: account.me.version });
      setAccount({ ...account, me });
      const patient = await updateCurrentPatient({
        name,
        phone,
        dob: values.dob,
        gender: values.gender,
        bloodType: values.bloodType,
        address: values.address?.trim() || null,
        heightCm: values.heightCm ?? null,
        weightKg: values.weightKg ?? null,
        version: account.patient.version,
      });
      patientRepository.upsert(mapApiPatient(patient));
      syncHeader();
      void message.success('Đã cập nhật thông tin cá nhân.');
      onSaved();
      onClose();
    } catch (error) {
      void message.error(error instanceof Error ? error.message : 'Không thể cập nhật thông tin cá nhân.');
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async (file?: File) => {
    if (!file || !account) return;
    if (!file.type.startsWith('image/')) return void message.error('Vui lòng chọn tệp ảnh.');
    if (file.size > 5 * 1024 * 1024) return void message.error('Ảnh đại diện không được vượt quá 5 MB.');
    setUploading(true);
    try {
      const uploaded = await uploadFile(file, 'avatar');
      const me = await updateMe({ avatarFileId: uploaded.fileId, version: account.me.version });
      setAccount({ ...account, me });
      syncHeader();
      void message.success('Đã cập nhật ảnh đại diện.');
    } catch (error) {
      void message.error(error instanceof Error ? error.message : 'Không thể tải ảnh đại diện.');
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    <Modal
      title="Chỉnh sửa thông tin cá nhân"
      open={open}
      onCancel={onClose}
      // Bỏ dữ liệu cũ để lần mở sau không gửi version đã lỗi thời.
      afterClose={() => setAccount(undefined)}
      onOk={() => form.submit()}
      okText="Lưu"
      cancelText="Huỷ"
      confirmLoading={saving}
      okButtonProps={{ disabled: !account || uploading }}
      width={560}
    >
      <Spin spinning={!account}>
        <Flex vertical align="center" gap={8} style={{ marginBottom: 16 }}>
          <Avatar size={80} src={account?.me.avatarUrl || undefined} icon={<UserRound size={32} />} />
          <Button size="small" icon={<Camera size={14} />} loading={uploading} disabled={!account || saving} onClick={() => fileInput.current?.click()}>
            Đổi ảnh đại diện
          </Button>
          <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void uploadAvatar(event.target.files?.[0])} />
        </Flex>
        <Form form={form} layout="vertical" onFinish={save}>
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="name" label="Họ và tên" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ tên' }]}><Input /></Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="phone" label="Điện thoại" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập số điện thoại' }]}><Input /></Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="dob" label="Ngày sinh" rules={[{ required: true, message: 'Vui lòng nhập ngày sinh' }]}><Input type="date" /></Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="gender" label="Giới tính"><Select options={GENDER_OPTIONS} /></Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="bloodType" label="Nhóm máu"><Select options={BLOOD_OPTIONS} /></Form.Item>
            </Col>
            <Col xs={12} sm={8}>
              <Form.Item name="heightCm" label="Chiều cao (cm)"><InputNumber min={50} max={250} precision={1} style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col xs={12} sm={8}>
              <Form.Item name="weightKg" label="Cân nặng (kg)"><InputNumber min={2} max={500} precision={1} style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="address" label="Địa chỉ"><Input /></Form.Item>
            </Col>
          </Row>
        </Form>
      </Spin>
    </Modal>
  );
}
