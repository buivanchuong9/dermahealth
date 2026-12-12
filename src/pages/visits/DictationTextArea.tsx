// Ô nhập có nút ghi âm riêng: đọc vào ô nào thì chữ vào đúng ô đó, đọc lại rồi mới lưu.
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Flex, Input, Typography } from "antd";
import type { TextAreaProps } from "antd/es/input";
import { Mic, Square } from "lucide-react";
import { getDictationStatus } from "../../api/dictation";
import { useDictation } from "../../features/dictation/useDictation";
import { formatElapsed, insertTranscript } from "../../features/voiceDictation/draft";

/** Độ cao tương đối của các vạch mức âm. */
const BARS = [0.5, 0.8, 1, 0.7, 0.45];

type Props = Omit<TextAreaProps, "value" | "onChange"> & {
  appointmentId: string;
  /** Form.Item truyền vào. */
  value?: string;
  onChange?: (value: unknown) => void;
};

export default function DictationTextArea({ appointmentId, value, onChange, style, ...props }: Props) {
  const [enabled, setEnabled] = useState(false);
  /** Chữ không vừa giới hạn của ô: hiện ra đủ để chép, không cắt bớt. */
  const [overflow, setOverflow] = useState<string>();
  // Chữ đến sau: nối vào những gì ô đang có lúc đó, không phải lúc bắt đầu ghi.
  const latest = useRef({ value, onChange, overflow });
  useEffect(() => {
    latest.current = { value, onChange, overflow };
  });

  const dictation = useDictation(appointmentId, (words) => {
    const current = latest.current.value ?? "";
    // Đã tràn thì các đoạn sau cũng để chung, giữ đúng thứ tự.
    const next = latest.current.overflow
      ? null
      : insertTranscript(current, current.length, words, props.maxLength ?? Infinity);
    if (next) {
      latest.current.value = next.text;
      latest.current.onChange?.(next.text);
    } else {
      latest.current.overflow = [latest.current.overflow, words].filter(Boolean).join(" ");
      setOverflow(latest.current.overflow);
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    getDictationStatus(controller.signal).then(
      (status) => setEnabled(status.enabled),
      () => setEnabled(false),
    );
    return () => controller.abort();
  }, []);

  const recording = dictation.phase === "recording";
  const working = dictation.phase === "starting" || (!recording && dictation.waiting > 0 && !dictation.failure);
  const label = recording ? "Dừng ghi âm" : "Ghi âm cho ô này";
  const start = () => {
    setOverflow(undefined);
    latest.current.overflow = undefined;
    dictation.start();
  };

  return (
    <>
      <div style={{ position: "relative" }}>
        <Input.TextArea
          {...props}
          value={value}
          onChange={(event) => onChange?.(event)}
          // Chừa chỗ cho nút nằm trong ô.
          style={enabled ? { ...style, paddingRight: 44 } : style}
        />
        {enabled && (
          <Button
            size="small"
            shape="circle"
            type={recording ? "primary" : "text"}
            danger={recording}
            icon={recording ? <Square size={12} fill="currentColor" /> : <Mic size={16} />}
            loading={working}
            aria-label={label}
            title={label}
            onClick={recording ? dictation.stop : start}
            // showCount thêm một dòng dưới ô, nên neo nút theo mép trên.
            style={{ position: "absolute", top: 6, right: 6 }}
          />
        )}
      </div>

      {(recording || working) && (
        <Flex align="center" gap={8} style={{ marginTop: 4, minHeight: 24 }}>
          {recording && (
            <>
              <Flex align="center" gap={2} style={{ height: 16 }} aria-hidden>
                {BARS.map((weight, index) => (
                  <span
                    key={index}
                    style={{
                      width: 3,
                      borderRadius: 2,
                      background: "var(--ant-color-error, #ff4d4f)",
                      height: 3 + dictation.level * weight * 13,
                      transition: "height 80ms linear",
                    }}
                  />
                ))}
              </Flex>
              <Typography.Text type="danger">{formatElapsed(dictation.seconds * 1_000)}</Typography.Text>
            </>
          )}
          <Typography.Text type="secondary" role="status">
            {recording
              ? dictation.waiting > 0
                ? "Đang nghe, đang chuyển đoạn trước thành chữ…"
                : "Đang nghe… chữ hiện dần khi bạn ngắt nghỉ"
              : dictation.phase === "starting"
                ? "Đang bật micrô…"
                : "Đang chuyển thành chữ…"}
          </Typography.Text>
          <Button type="link" size="small" onClick={dictation.cancel}>Hủy</Button>
        </Flex>
      )}

      {dictation.failure && (
        <Alert
          type="warning"
          showIcon
          title={dictation.failure}
          description={dictation.waiting > 0 ? "Bản ghi vẫn còn, không cần đọc lại." : undefined}
          action={
            dictation.waiting > 0 ? (
              <Flex gap={4}>
                <Button size="small" type="primary" onClick={dictation.retry}>Thử lại</Button>
                <Button size="small" onClick={dictation.cancel}>Bỏ</Button>
              </Flex>
            ) : undefined
          }
          style={{ marginTop: 8 }}
        />
      )}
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
