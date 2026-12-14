import { Flex, Modal, Typography } from 'antd';
import { QRCodeCanvas } from 'qrcode.react';
import { toRecordQr } from '../../domain/recordQr';

const { Text } = Typography;

interface ShareRecordQrModalProps {
  open: boolean;
  onClose: () => void;
  patient: { id: string; name: string; code: string };
}

export function ShareRecordQrModal({ open, onClose, patient }: ShareRecordQrModalProps) {
  return (
    <Modal title="Chia sẻ hồ sơ bệnh án" open={open} onCancel={onClose} footer={null} width={360} centered>
      <Flex vertical align="center" gap={8} style={{ textAlign: 'center', paddingTop: 8 }}>
        <QRCodeCanvas value={toRecordQr(patient.id)} size={220} marginSize={2} />
        <Text strong style={{ fontSize: 16 }}>{patient.name}</Text>
        <Text type="secondary">Mã bệnh nhân: {patient.code}</Text>
        <Text>Đưa mã này cho phòng khám để mở hồ sơ bệnh án của bạn.</Text>
      </Flex>
    </Modal>
  );
}
