import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Input, Space } from "antd";
import { Camera, QrCode } from "lucide-react";
import { readQr } from "./readQr";

/** Đọc QR bằng máy quét QR (gõ vào ô rồi Enter) hoặc camera của trình duyệt. */
export default function QrScanner({ onCode, busy = false }: { onCode: (code: string) => void; busy?: boolean }) {
  const [value, setValue] = useState("");
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string>();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const frame = useRef(0);
  const run = useRef(0);

  const stop = useCallback(() => {
    run.current += 1;
    window.cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    setActive(false);
  }, []);
  useEffect(() => stop, [stop]);

  const submit = (raw: string) => {
    const code = raw.trim();
    if (!code || busy) return;
    setValue("");
    onCode(code);
  };

  const start = async () => {
    setError(undefined);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Trình duyệt không cho dùng camera (cần mở bằng https). Hãy dùng máy quét QR.");
      return;
    }
    stop();
    const id = run.current;
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      // Người dùng đã tắt hoặc rời trang trong lúc chờ cấp quyền.
      if (id !== run.current || !video.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      setActive(true);
      video.current.srcObject = media;
      await video.current.play();
      const canvas = document.createElement("canvas");
      const read = () => {
        if (id !== run.current || !video.current) return;
        const code = readQr(video.current, canvas);
        if (code) {
          stop();
          submit(code);
          return;
        }
        frame.current = window.requestAnimationFrame(read);
      };
      read();
    } catch {
      stop();
      setError("Không mở được camera. Kiểm tra quyền camera hoặc dùng máy quét QR.");
    }
  };

  return (
    <Space direction="vertical" size={12} style={{ width: "100%" }}>
      <Input.Password
        autoFocus
        size="large"
        value={value}
        visibilityToggle={false}
        prefix={<QrCode size={17} />}
        placeholder="Quét mã QR tại đây"
        aria-label="Mã QR"
        onChange={(event) => setValue(event.target.value)}
        onPressEnter={() => submit(value)}
      />
      <Space wrap>
        <Button type="primary" loading={busy} disabled={!value.trim()} onClick={() => submit(value)}>Xử lý mã</Button>
        {active ? (
          <Button onClick={stop}>Tắt camera</Button>
        ) : (
          <Button icon={<Camera size={15} />} disabled={busy} onClick={() => void start()}>Quét bằng webcam</Button>
        )}
      </Space>
      <video ref={video} muted playsInline style={{ display: active ? "block" : "none", width: "100%", maxWidth: 480, borderRadius: 12 }} />
      {error && <Alert type="error" showIcon message={error} />}
    </Space>
  );
}
