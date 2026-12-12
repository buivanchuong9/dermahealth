// Một phiên ghi âm của một ô: thu tiếng, cắt đoạn ở chỗ nghỉ, gửi lần lượt và trả chữ theo thứ tự.
import { useEffect, useRef, useState } from "react";
import { dictate } from "../../api/dictation";
import { ApiError } from "../../api/apiErrors";
import { createSegmenter, encodeWav, loudness, MAX_SECONDS, SAMPLE_RATE } from "./logic";
import { markPending } from "./pending";

/** Bấm Dừng khi còn đang nói dở: thu thêm một chút để không mất chữ cuối. */
const TAIL_MS = 600;
const RETRY_MS = 1_500;

/** Mỗi lúc chỉ một ô được ghi: bấm ô khác thì ô đang ghi dừng và vẫn nhận đủ chữ của nó. */
let stopOther: (() => void) | undefined;

interface Segment {
  samples: Float32Array;
  rate: number;
}

async function toWav({ samples, rate }: Segment): Promise<Blob> {
  const length = Math.max(1, Math.ceil((samples.length * SAMPLE_RATE) / rate));
  const offline = new OfflineAudioContext(1, length, SAMPLE_RATE);
  const buffer = offline.createBuffer(1, samples.length, rate);
  buffer.getChannelData(0).set(samples);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return new Blob([encodeWav(rendered.getChannelData(0))], { type: "audio/wav" });
}

/** Đoạn chỉ có tiếng ồn: máy chủ báo không nghe được lời nói. Không phải lỗi. */
const noSpeech = (error: unknown) => error instanceof ApiError && error.code === "VALIDATION_ERROR";
/** Mạng chập chờn hoặc dịch vụ đang bận: đáng thử lại ngay một lần. */
const passing = (error: unknown) => !(error instanceof ApiError) || error.status >= 500;

async function transcribe(appointmentId: string, segment: Segment, signal: AbortSignal): Promise<string> {
  const wav = await toWav(segment);
  for (let attempt = 0; ; attempt++) {
    try {
      return (await dictate(appointmentId, wav, signal)).transcript.trim();
    } catch (error) {
      if (noSpeech(error)) return "";
      if (signal.aborted || attempt > 0 || !passing(error)) throw error;
      await new Promise((resolve) => window.setTimeout(resolve, RETRY_MS));
      signal.throwIfAborted();
    }
  }
}

function microphoneError(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "Trình duyệt đang chặn micrô. Hãy cho phép micrô cho trang này rồi bấm lại.";
  if (name === "NotFoundError") return "Không tìm thấy micrô trên máy.";
  if (name === "NotReadableError") return "Micrô đang được ứng dụng khác dùng.";
  return "Không bật được ghi âm trên trình duyệt này.";
}

export function useDictation(appointmentId: string, onText: (words: string) => void) {
  const [phase, setPhase] = useState<"idle" | "starting" | "recording">("idle");
  const [waiting, setWaiting] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [failure, setFailure] = useState<string>();

  const queue = useRef<Segment[]>([]);
  const sending = useRef(false);
  /** Đổi mới khi hủy hoặc đóng phiếu: câu trả lời đến muộn bị bỏ. */
  const run = useRef(new AbortController());
  const finish = useRef<((discard?: boolean) => void) | undefined>(undefined);
  const text = useRef(onText);
  useEffect(() => {
    text.current = onText;
  });

  const pump = async () => {
    if (sending.current) return;
    sending.current = true;
    const { signal } = run.current;
    setFailure(undefined);
    try {
      while (queue.current.length) {
        const words = await transcribe(appointmentId, queue.current[0], signal);
        if (signal.aborted) return;
        queue.current.shift();
        setWaiting(queue.current.length);
        if (words) text.current(words);
      }
    } catch (error) {
      // Giữ nguyên hàng đợi để thử lại, không bắt đọc lại.
      if (!signal.aborted) setFailure(error instanceof Error ? error.message : "Không chuyển được thành chữ.");
    } finally {
      if (run.current.signal === signal) sending.current = false;
    }
  };

  const enqueue = (samples: Float32Array | null, rate: number) => {
    if (!samples) return false;
    queue.current.push({ samples, rate });
    setWaiting(queue.current.length);
    void pump();
    return true;
  };

  const stop = () => finish.current?.();

  const start = async () => {
    if (finish.current) return;
    stopOther?.();
    setFailure(undefined);
    setSeconds(0);
    setLevel(0);
    setPhase("starting");

    let stopped = false;
    let release = () => {};
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    const close = () => {
      stopped = true;
      finish.current = undefined;
      stream?.getTracks().forEach((track) => track.stop());
      if (context && context.state !== "closed") void context.close();
      release();
      setPhase("idle");
    };
    // Bấm ô khác hoặc đóng phiếu trong lúc còn đang xin micrô cũng phải dừng được.
    finish.current = close;
    stopOther = () => finish.current?.();

    try {
      // Tắt lọc ồn và khử vọng vì chúng cắt mất tiếng nói nhỏ; chỉ giữ tự chỉnh âm lượng.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
      });
      if (stopped) return stream.getTracks().forEach((track) => track.stop());
      context = new AudioContext();
      await context.audioWorklet.addModule(`${import.meta.env.BASE_URL}dictation-worklet.js`);
      if (stopped) return;
    } catch (error) {
      if (stopped) return;
      close();
      setFailure(microphoneError(error));
      return;
    }

    const rate = context.sampleRate;
    const segmenter = createSegmenter(rate);
    const node = new AudioWorkletNode(context, "dictation-capture");
    let heard = false;
    let samples = 0;
    let ending = false;

    const end = (discard?: boolean) => {
      // Hủy hoặc đóng phiếu: tắt ngay và không gửi phần đang thu.
      if (discard) return close();
      if (ending) return;
      ending = true;
      window.setTimeout(() => {
        if (stopped) return;
        node.port.onmessage = null;
        heard = enqueue(segmenter.flush(), rate) || heard;
        close();
        if (!heard) setFailure("Không nghe thấy gì. Hãy kiểm tra micrô rồi đọc lại.");
      }, TAIL_MS);
    };

    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      samples += data.length;
      setSeconds(Math.floor(samples / rate));
      // Giọng nói thường quanh 0,02 đến 0,2: lấy căn để vạch mức nhúc nhích rõ.
      setLevel(Math.min(1, Math.sqrt(loudness(data)) * 2));
      heard = enqueue(segmenter.push(data), rate) || heard;
      if (samples >= MAX_SECONDS * rate) end();
    };
    context.createMediaStreamSource(stream).connect(node);
    // Nối ra loa (worklet không phát gì) để trình duyệt chắc chắn chạy nó.
    node.connect(context.destination);
    release = () => node.disconnect();
    finish.current = end;
    setPhase("recording");
  };

  const cancel = () => {
    run.current.abort();
    run.current = new AbortController();
    queue.current = [];
    sending.current = false;
    finish.current?.(true);
    setWaiting(0);
    setFailure(undefined);
  };

  useEffect(() => {
    run.current = new AbortController();
    return () => {
      run.current.abort();
      queue.current = [];
      sending.current = false;
      finish.current?.(true);
    };
  }, []);

  // Đoạn lỗi đang chờ thử lại thì không khóa nút lưu: người dùng được quyền gõ tay.
  const busy = phase !== "idle" || (waiting > 0 && !failure);
  useEffect(() => {
    if (busy) return markPending();
  }, [busy]);

  return {
    phase,
    seconds,
    level,
    failure,
    /** Số đoạn chưa thành chữ. */
    waiting,
    start: () => void start(),
    stop,
    cancel,
    retry: () => void pump(),
  };
}
