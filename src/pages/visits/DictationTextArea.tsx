// Ô nhập có nút ghi âm riêng: đọc vào ô nào thì chữ vào đúng ô đó, đọc lại rồi mới lưu.
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Input, Typography } from "antd";
import type { TextAreaProps } from "antd/es/input";
import { Mic, Square } from "lucide-react";
import { dictate, getDictationStatus } from "../../api/dictation";
import { encodeWav, MAX_SECONDS, SAMPLE_RATE } from "../../features/dictation/logic";
import { insertTranscript } from "../../features/voiceDictation/draft";
import { errorText } from "./shared";

/** Bấm Dừng khi còn đang nói dở: thu thêm một chút để không mất chữ cuối. */
const TAIL_MS = 600;

/** Mỗi lúc chỉ một ô được ghi: bấm ô khác thì ô đang ghi dừng và nhận phần chữ của nó. */
let stopCurrent: (() => void) | undefined;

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

type Phase = "idle" | "starting" | "recording" | "working";

type Props = Omit<TextAreaProps, "value" | "onChange"> & {
  appointmentId: string;
  /** Form.Item truyền vào. */
  value?: string;
  onChange?: (value: unknown) => void;
};

export default function DictationTextArea({ appointmentId, value, onChange, style, ...props }: Props) {
  const [enabled, setEnabled] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [failure, setFailure] = useState<string>();
  /** Chữ không vừa giới hạn của ô: hiện ra đủ để chép, không cắt bớt. */
  const [overflow, setOverflow] = useState<string>();
  const recorder = useRef<MediaRecorder | null>(null);
  // Closing the form must stop the microphone and drop a late answer.
  const life = useRef<AbortController>(new AbortController());
  // The answer arrives later: add it to what the box holds then, not when recording began.
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });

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

  const stop = () => {
    const media = recorder.current;
    if (!media || media.state === "inactive") return;
    setPhase("working");
    window.setTimeout(() => {
      if (media.state !== "inactive") media.stop();
    }, TAIL_MS);
  };

  useEffect(() => {
    if (phase !== "recording") return;
    const timer = window.setInterval(() => setSeconds((count) => count + 1), 1_000);
    // Trừ phần thu thêm để bản ghi không vượt giới hạn.
    const limit = window.setTimeout(stop, MAX_SECONDS * 1_000 - TAIL_MS);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(limit);
    };
  }, [phase]);

  const send = async (recording: Blob) => {
    const { signal } = life.current;
    setPhase("working");
    try {
      // Lấy nguyên văn lời đọc, không dùng phần gợi ý đã tách ô.
      const { transcript } = await dictate(appointmentId, await toWav(recording), signal);
      if (signal.aborted) return;
      const words = transcript.trim();
      if (!words) return setFailure("Không nghe được chữ nào. Hãy thử đọc lại.");
      const current = latest.current.value ?? "";
      const next = insertTranscript(current, current.length, words, props.maxLength ?? Infinity);
      if (next) latest.current.onChange?.(next.text);
      else setOverflow(words);
    } catch (error) {
      if (!signal.aborted) setFailure(errorText(error));
    } finally {
      if (!signal.aborted) setPhase("idle");
    }
  };

  const start = async () => {
    const { signal } = life.current;
    stopCurrent?.();
    setFailure(undefined);
    setOverflow(undefined);
    setPhase("starting");
    let stream: MediaStream;
    try {
      // Tắt lọc ồn và khử vọng vì chúng cắt mất tiếng nói nhỏ; chỉ giữ tự chỉnh âm lượng.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
      });
    } catch {
      setFailure("Không dùng được micrô. Hãy cho phép trình duyệt truy cập micrô.");
      setPhase("idle");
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
    stopCurrent = stop;
    setSeconds(0);
    setPhase("recording");
  };

  const recording = phase === "recording";
  const label = recording ? "Dừng ghi âm" : "Ghi âm cho ô này";
  return (
    <>
      <div style={{ position: "relative" }}>
        <Input.TextArea
          {...props}
          value={value}
          onChange={(event) => onChange?.(event)}
          // Chừa chỗ cho nút nằm trong ô.
          style={enabled ? { ...style, paddingRight: recording ? 96 : 44 } : style}
        />
        {enabled && (
          <Button
            size="small"
            type={recording ? "primary" : "text"}
            danger={recording}
            icon={recording ? <Square size={14} /> : <Mic size={16} />}
            loading={phase === "starting" || phase === "working"}
            aria-label={label}
            title={label}
            onClick={recording ? stop : () => void start()}
            // showCount thêm một dòng dưới ô, nên neo nút theo mép trên.
            style={{ position: "absolute", top: 6, right: 6 }}
          >
            {recording ? `${seconds}s` : null}
          </Button>
        )}
      </div>
      {failure && <Alert type="warning" showIcon title={failure} style={{ marginTop: 8 }} />}
      {overflow && (
        <Alert
          type="warning"
          showIcon
          title="Ô không đủ chỗ cho đoạn vừa đọc. Hãy chép và rút gọn."
          description={<Typography.Text copyable>{overflow}</Typography.Text>}
          style={{ marginTop: 8 }}
        />
      )}
    </>
  );
}
