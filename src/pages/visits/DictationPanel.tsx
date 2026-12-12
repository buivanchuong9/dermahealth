// Bác sĩ đọc, hệ thống điền gợi ý vào phiếu; bác sĩ đọc lại rồi mới bấm Lưu.
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Space, Typography } from "antd";
import { Mic, Square } from "lucide-react";
import { dictate, getDictationStatus, type Dictation } from "../../api/dictation";
import { encodeWav, MAX_SECONDS, SAMPLE_RATE, type Suggestion } from "../../features/dictation/logic";
import { errorText } from "./shared";

const { Text } = Typography;

/** The browser records webm or mp4; the speech service takes WAV. */
async function toWav(recording: Blob): Promise<Blob> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await recording.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * SAMPLE_RATE)), SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const rendered = await offline.startRendering();
    return new Blob([encodeWav(rendered.getChannelData(0))], { type: "audio/wav" });
  } finally {
    await context.close();
  }
}

type Phase = "idle" | "recording" | "working";

export default function DictationPanel({ appointmentId, onSuggestion, onTranscript, hint }: {
  appointmentId: string;
  /** Phiếu kết luận: nhận gợi ý đã tách thành các ô. */
  onSuggestion?: (suggestion: Suggestion) => void;
  /** Ô ghi chú tự do: chỉ nhận chữ nhận dạng, không dùng phần tách ô. */
  onTranscript?: (transcript: string) => void;
  hint?: string;
}) {
  const [enabled, setEnabled] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<Dictation>();
  const [failure, setFailure] = useState<string>();
  const recorder = useRef<MediaRecorder | null>(null);
  // Closing the form must stop the microphone and drop a late answer.
  const life = useRef<AbortController>(new AbortController());

  useEffect(() => {
    const controller = new AbortController();
    life.current = controller;
    getDictationStatus(controller.signal).then(
      (status) => setEnabled(status.enabled),
      () => setEnabled(false),
    );
    return () => {
      controller.abort();
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1_000);
    const limit = window.setTimeout(() => recorder.current?.stop(), MAX_SECONDS * 1_000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(limit);
    };
  }, [phase]);

  const send = async (recording: Blob) => {
    const { signal } = life.current;
    setPhase("working");
    try {
      const answer = await dictate(appointmentId, await toWav(recording), signal);
      if (signal.aborted) return;
      setResult(answer);
      if (onTranscript) onTranscript(answer.transcript);
      else if (answer.suggestion) onSuggestion?.(answer.suggestion);
    } catch (error) {
      if (!signal.aborted) setFailure(errorText(error));
    } finally {
      if (!signal.aborted) setPhase("idle");
    }
  };

  const start = async () => {
    const { signal } = life.current;
    setFailure(undefined);
    setResult(undefined);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      setFailure("Không dùng được micrô. Hãy cho phép trình duyệt truy cập micrô.");
      return;
    }
    if (signal.aborted) return stream.getTracks().forEach((track) => track.stop());
    const chunks: Blob[] = [];
    const media = new MediaRecorder(stream);
    media.ondataavailable = (event) => chunks.push(event.data);
    media.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      if (!signal.aborted) void send(new Blob(chunks, { type: media.mimeType }));
    };
    media.start();
    recorder.current = media;
    setSeconds(0);
    setPhase("recording");
  };

  if (!enabled) return null;
  return (
    <Space direction="vertical" style={{ width: "100%", marginBottom: 16 }}>
      <Space wrap>
        {phase === "recording" ? (
          <Button danger type="primary" icon={<Square size={16} />} onClick={() => recorder.current?.stop()}>
            Dừng ({seconds}/{MAX_SECONDS} giây)
          </Button>
        ) : (
          <Button icon={<Mic size={16} />} loading={phase === "working"} onClick={() => void start()}>
            {phase === "working" ? "Đang nhận dạng…" : "Đọc để điền phiếu"}
          </Button>
        )}
        <Text type="secondary">{hint ?? "Đọc chẩn đoán, thuốc, dặn dò. Không đọc tên người bệnh."}</Text>
      </Space>
      {failure && <Alert type="warning" showIcon title={failure} />}
      {result && onTranscript && (
        <Alert type="info" showIcon title="Đã thêm vào ô nội dung. Hãy đọc lại và sửa trước khi lưu." />
      )}
      {result && !onTranscript && (
        <Alert
          type={result.suggestion ? "info" : "warning"}
          showIcon
          title={result.suggestion ? "Đã điền gợi ý. Kiểm tra kỹ tên thuốc và liều trước khi lưu." : "Chưa tách được vào các ô. Bạn có thể chép từ đoạn dưới."}
          description={<Text copyable>{result.transcript}</Text>}
        />
      )}
    </Space>
  );
}
