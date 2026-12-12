import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Checkbox, Col, Image, Input, List, Modal, Progress, Row, Select, Skeleton, Space, Spin, Tag, Typography } from 'antd';
import { Box } from 'lucide-react';
import {
  analyzeOwnSkin,
  getOwnAnalysis,
  listOwnAnalyses,
  type SelfSkinResult,
  type SelfSkinSummary,
  type TriageLevel,
} from '../api/selfSkinAnalysis';
import { aiAssessmentService, SYMPTOM_OPTIONS, type SymptomKey } from '../domain/services/aiAssessmentService';
import { AiPlanCards, AiPlanCatalog } from '../components/ai-plan/AiPlan';
import { useAiPlan } from '../components/ai-plan/useAiPlan';
import { PhotoSlot } from '../features/selfSkin/PhotoSlot';
import { createSubmissionKeys, errorView, imageProblem, type ErrorView } from '../features/selfSkin/logic';
import { useCan } from '../security/useCan';
import { useAppState } from '../state/useAppState';
import type { Skin3dPhoto } from '../features/selfSkin/Skin3dViewer';

// three.js is only downloaded when someone asks for the 3D view.
const Skin3dViewer = lazy(() => import('../features/selfSkin/Skin3dViewer'));

const { Title, Text, Paragraph } = Typography;

const BODY_REGIONS = [
  { value: 'face', label: 'Mặt' },
  { value: 'scalp', label: 'Da đầu' },
  { value: 'neck', label: 'Cổ' },
  { value: 'chest', label: 'Ngực' },
  { value: 'back', label: 'Lưng' },
  { value: 'arm-hand', label: 'Tay / bàn tay' },
  { value: 'leg-foot', label: 'Chân / bàn chân' },
  { value: 'other', label: 'Vùng khác' },
];

const DURATIONS = [
  { value: 1, label: 'Hôm nay' },
  { value: 3, label: '2–3 ngày' },
  { value: 7, label: '4–7 ngày' },
  { value: 14, label: '1–2 tuần' },
  { value: 30, label: 'Trên 2 tuần' },
];

const TRIAGE: Record<TriageLevel, { label: string; color: string; advice: string }> = {
  emergency: { label: 'Khẩn cấp', color: 'red', advice: 'Đến khoa cấp cứu hoặc cơ sở y tế gần nhất ngay.' },
  urgent: { label: 'Cần gặp bác sĩ hôm nay', color: 'volcano', advice: 'Trao đổi với bác sĩ trong hôm nay.' },
  soon: { label: 'Nên khám sớm', color: 'gold', advice: 'Nên được bác sĩ đánh giá trong 24–48 giờ.' },
  routine: { label: 'Theo dõi', color: 'green', advice: 'Theo dõi và đi khám nếu thay đổi hoặc không cải thiện.' },
};

const regionLabel = (value: string) => BODY_REGIONS.find((item) => item.value === value)?.label ?? value;

type Slot = 'closeup' | 'overview' | 'alternate';
const SLOTS: Array<{ slot: Slot; title: string; hint: string; required?: boolean }> = [
  { slot: 'closeup', title: 'Ảnh cận cảnh', hint: 'Cách da 10–15 cm, đủ sáng, vùng tổn thương nằm giữa.', required: true },
  { slot: 'overview', title: 'Ảnh toàn cảnh', hint: 'Chụp xa hơn để thấy vị trí trên cơ thể.' },
  { slot: 'alternate', title: 'Góc chụp khác', hint: 'Chụp nghiêng để thấy độ nổi, vảy hoặc mủ.' },
];

const photosOf = (files: Partial<Record<Slot, File>>): Skin3dPhoto[] =>
  SLOTS.flatMap(({ slot, title }) => {
    const file = files[slot];
    return file ? [{ key: slot, title, file }] : [];
  });

/** Informational AI analysis for the signed-in account. Nothing is written to the clinical
 * record, and images and results stay in component memory only. */
export default function SelfSkinAnalysis() {
  const navigate = useNavigate();
  const { resetSession } = useAppState();
  const canBook = useCan('appointment.book');
  const ai = useAiPlan();
  const reloadPlan = ai.reload;

  const [files, setFiles] = useState<Partial<Record<Slot, File>>>({});
  const [bodyRegion, setBodyRegion] = useState<string>();
  const [durationDays, setDurationDays] = useState<number>();
  const [symptoms, setSymptoms] = useState<SymptomKey[]>([]);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [emergency, setEmergency] = useState(false);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [result, setResult] = useState<SelfSkinResult | null>(null);
  const [history, setHistory] = useState<SelfSkinSummary[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  // Only the photos still in memory can be shown in 3D: the server keeps small previews.
  const [analysed, setAnalysed] = useState<{ caseId: string; photos: Skin3dPhoto[] }>();
  const [viewing3d, setViewing3d] = useState<Skin3dPhoto[]>();

  const keyFor = useRef(createSubmissionKeys()).current;
  const fileIds = useRef(new WeakMap<File, number>()).current;
  const nextFileId = useRef(0);
  const inFlight = useRef(false);
  const signedOut = useRef(false);

  const handleError = useCallback((error: unknown) => {
    const next = errorView(error);
    if (next.signOut) {
      // A full navigation also stops every running poll and refetch.
      signedOut.current = true;
      resetSession();
      window.location.replace('/login');
      return;
    }
    setFailure(next);
  }, [resetSession]);

  const loadHistory = useCallback(async () => {
    if (signedOut.current) return;
    try {
      setHistory(await listOwnAnalyses());
    } catch (error) {
      handleError(error);
    } finally {
      setLoadingHistory(false);
    }
  }, [handleError]);

  useEffect(() => {
    let active = true;
    listOwnAnalyses()
      .then((rows) => active && setHistory(rows))
      .catch((error) => active && handleError(error))
      .finally(() => active && setLoadingHistory(false));
    return () => {
      active = false;
    };
  }, [handleError]);

  useEffect(() => {
    if (!busy) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  const pickFile = (slot: Slot, file: File | undefined) => {
    const issue = file ? imageProblem(file) : null;
    setProblem(issue);
    setFailure(null);
    setFiles((current) => ({ ...current, [slot]: issue ? undefined : file }));
  };

  const idOf = (file?: File) => {
    if (!file) return null;
    if (!fileIds.has(file)) fileIds.set(file, (nextFileId.current += 1));
    return fileIds.get(file);
  };

  const submit = async (isRetry: boolean) => {
    if (inFlight.current) return;
    if (!files.closeup || !bodyRegion) {
      setProblem('Vui lòng chọn ảnh cận cảnh và vùng cơ thể.');
      return;
    }
    setProblem(null);
    setFailure(null);
    // Danger signs are answered immediately, without waiting for any AI output.
    const redFlag = aiAssessmentService.evaluateRedFlag({
      chiefComplaint: note.trim() || `Tổn thương da tại ${regionLabel(bodyRegion)}`,
      severity: null,
      durationDays: durationDays ?? null,
      symptoms,
      history: [],
      currentMedication: [],
    });
    if (redFlag.urgency === 'emergency') {
      setEmergency(true);
      return;
    }
    setEmergency(false);

    const signature = JSON.stringify([idOf(files.closeup), idOf(files.overview), idOf(files.alternate), bodyRegion, durationDays ?? null, symptoms, note.trim()]);
    inFlight.current = true;
    setBusy(true);
    setSeconds(0);
    setResult(null);
    try {
      const next = await analyzeOwnSkin(
        { closeup: files.closeup, overview: files.overview, alternate: files.alternate, bodyRegion, durationDays, symptoms, note },
        keyFor(signature, isRetry),
      );
      setResult(next);
      setAnalysed({ caseId: next.caseId, photos: photosOf(files) });
      void loadHistory();
      reloadPlan().catch(() => undefined);
    } catch (error) {
      handleError(error);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const open = async (caseId: string) => {
    setFailure(null);
    try {
      setResult(await getOwnAnalysis(caseId));
    } catch (error) {
      handleError(error);
    }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <Title level={3} style={{ margin: 0 }}>Phân tích da bằng AI</Title>
        <Text type="secondary">Tự kiểm tra cho chính bạn. Không tạo lượt khám và không ghi vào bệnh án.</Text>
      </div>
      <Alert type="warning" showIcon message="Đây không phải chẩn đoán y khoa. Kết quả chỉ để tham khảo; hãy gặp bác sĩ da liễu để được khám." />

      <Card title="Gửi ảnh để phân tích">
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <div className="photo-slots">
            {SLOTS.map(({ slot, ...info }) => (
              <PhotoSlot key={slot} {...info} file={files[slot]} disabled={busy} onPick={(file) => pickFile(slot, file)} />
            ))}
          </div>
          <Row gutter={[12, 12]}>
            <Col xs={24} md={12}>
              <Select aria-label="Vùng cơ thể" placeholder="Vùng cơ thể được chụp *" options={BODY_REGIONS} value={bodyRegion} onChange={setBodyRegion} disabled={busy} style={{ width: '100%' }} />
            </Col>
            <Col xs={24} md={12}>
              <Select aria-label="Thời gian xuất hiện" placeholder="Xuất hiện bao lâu (tùy chọn)" allowClear options={DURATIONS} value={durationDays} onChange={setDurationDays} disabled={busy} style={{ width: '100%' }} />
            </Col>
          </Row>
          <Checkbox.Group
            options={SYMPTOM_OPTIONS.map((item) => ({ label: item.label, value: item.key }))}
            value={symptoms}
            onChange={(values) => setSymptoms(values as SymptomKey[])}
            disabled={busy}
          />
          <Input.TextArea aria-label="Mô tả thêm" placeholder="Mô tả thêm (tùy chọn)" maxLength={500} showCount value={note} onChange={(event) => setNote(event.target.value)} disabled={busy} />
          {problem && <Alert type="error" showIcon message={problem} />}
          <Space wrap>
            <Button type="primary" onClick={() => submit(false)} loading={busy} disabled={busy}>Phân tích</Button>
            <Button icon={<Box size={16} />} disabled={busy || !photosOf(files).length} onClick={() => setViewing3d(photosOf(files))}>
              Xem bệnh 3D
            </Button>
          </Space>
          {busy && (
            <div role="status">
              <Spin size="small" /> <Text>Đang phân tích… {seconds} giây. Có thể mất tới nửa phút hoặc lâu hơn, vui lòng không đóng trang.</Text>
            </div>
          )}
        </Space>
      </Card>

      {emergency && (
        <Alert type="error" showIcon message="Có dấu hiệu cần cấp cứu" description="Hãy đến khoa cấp cứu hoặc cơ sở y tế gần nhất ngay. Không chờ kết quả AI và không tự điều trị." />
      )}
      {failure && (
        <Alert
          type="error"
          showIcon
          message={failure.message}
          action={
            failure.buyMore ? <Button size="small" type="primary" onClick={() => document.getElementById('service-plans')?.scrollIntoView({ behavior: 'smooth' })}>Mua thêm lượt / Nâng gói</Button>
              : failure.retryable && files.closeup ? <Button size="small" disabled={busy} onClick={() => submit(true)}>Thử lại</Button>
                : undefined
          }
        />
      )}

      {result && (
        <Card title={`Kết quả tham khảo · ${regionLabel(result.bodyRegion)}`} extra={<Tag color="red">Không phải chẩn đoán</Tag>}>
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Alert type="warning" showIcon message={result.disclaimer} />
            <div>
              <Tag color={TRIAGE[result.triage.level]?.color}>{TRIAGE[result.triage.level]?.label ?? result.triage.level}</Tag>
              <Paragraph style={{ marginTop: 8 }}>{TRIAGE[result.triage.level]?.advice}</Paragraph>
            </div>
            {result.aggregate.abstained ? (
              <Alert type="info" message="AI chưa đủ chắc chắn để đưa ra gợi ý từ những ảnh này." />
            ) : (
              result.aggregate.predictions.slice(0, 3).map((item) => (
                <div key={item.classIndex}>
                  <Text>{item.label ?? `Nhóm ${item.classIndex}`}</Text>
                  <Progress percent={Math.round(item.probability * 100)} />
                </div>
              ))
            )}
            <Space wrap>
              {result.images.flatMap((image) => [image.original, image.heatmap].map((picture, index) =>
                picture ? <Image key={`${image.role}-${index}`} width={160} src={picture.dataUrl} alt={index ? 'Vùng ảnh ảnh hưởng đến kết quả' : 'Ảnh đã gửi'} /> : null,
              ))}
            </Space>
            <Space wrap>
              {analysed?.caseId === result.caseId ? (
                <Button type="primary" icon={<Box size={16} />} onClick={() => setViewing3d(analysed.photos)}>Xem bệnh 3D</Button>
              ) : (
                <Text type="secondary">Ảnh gốc của lần trước không được lưu. Muốn xem 3D, hãy chọn lại ảnh ở trên.</Text>
              )}
              {canBook && <Button onClick={() => navigate('/app/appointments')}>Đặt lịch khám</Button>}
            </Space>
          </Space>
        </Card>
      )}

      <Modal
        title="Xem bệnh 3D"
        open={Boolean(viewing3d)}
        onCancel={() => setViewing3d(undefined)}
        footer={null}
        width="100vw"
        style={{ top: 0, maxWidth: '100vw', margin: 0, paddingBottom: 0 }}
        styles={{ container: { height: '100dvh', overflow: 'auto', borderRadius: 0 } }}
        destroyOnHidden
      >
        {viewing3d && (
          <Suspense fallback={<Skeleton active />}>
            <Skin3dViewer photos={viewing3d} />
          </Suspense>
        )}
      </Modal>

      <Card title="Lần phân tích trước">
        <List
          loading={loadingHistory}
          dataSource={history}
          locale={{ emptyText: 'Chưa có lần phân tích nào.' }}
          renderItem={(item) => (
            <List.Item actions={[<Button key="open" type="link" onClick={() => open(item.caseId)}>Xem</Button>]}>
              <Space wrap>
                <Text>{new Date(item.generatedAt).toLocaleString('vi-VN')}</Text>
                <Text>{regionLabel(item.bodyRegion)}</Text>
                <Tag color={TRIAGE[item.triage.level]?.color}>{TRIAGE[item.triage.level]?.label ?? item.triage.level}</Tag>
                <Tag>Không phải chẩn đoán</Tag>
              </Space>
            </List.Item>
          )}
        />
      </Card>

      {/* Hai thẻ gói và mua thêm lượt chia đôi hết chiều ngang; màn hẹp thì xếp dọc. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: '0 24px', alignItems: 'start' }}>
        <AiPlanCards ai={ai} />
      </div>
      <AiPlanCatalog ai={ai} />
    </Space>
  );
}
