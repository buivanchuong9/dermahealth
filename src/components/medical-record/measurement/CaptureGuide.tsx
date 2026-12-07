import { Button, Collapse } from "antd";
import { Download } from "lucide-react";
import styles from "./Measurement.module.scss";

const STEPS = [
  "In thẻ đo ở đúng 100% (không chọn “Vừa trang”), kiểm bằng thước: ô vuông đen dài 20 mm.",
  "Đặt thẻ sát tổn thương, cùng mặt phẳng với vùng da, không gập, không che khuất.",
  "Giữ máy song song với mặt da (vuông góc), thấy trọn tổn thương, thẻ đo và một viền da lành.",
  "Đủ sáng, đều; tránh loá, bóng đổ, cháy sáng. Chạm để lấy nét trước khi chụp.",
  "Không dùng zoom số, không cắt hay thu nhỏ ảnh trước khi tải lên.",
  "Lần theo dõi: cùng vùng cơ thể, cùng tư thế, ánh sáng và khoảng cách càng giống càng tốt.",
];

/** Drawing of a correct and a tilted capture. */
function Illustration() {
  return (
    <svg viewBox="0 0 320 120" className={styles.illustration} role="img" aria-label="Chụp vuông góc, thẻ đo đặt sát tổn thương">
      <g>
        <rect x="8" y="78" width="140" height="8" rx="4" fill="#e8c4ae" />
        <ellipse cx="92" cy="78" rx="20" ry="4" fill="#c0564b" />
        <rect x="42" y="73" width="22" height="6" fill="#111" />
        <rect x="58" y="14" width="40" height="22" rx="4" fill="#334155" />
        <path d="M78 36 L78 66" stroke="#2563eb" strokeWidth="2" strokeDasharray="4 3" />
        <text x="78" y="106" textAnchor="middle" fontSize="11" fill="#166534">Đúng: vuông góc, thẻ sát</text>
      </g>
      <g>
        <rect x="172" y="78" width="140" height="8" rx="4" fill="#e8c4ae" />
        <ellipse cx="270" cy="78" rx="20" ry="4" fill="#c0564b" />
        <rect x="180" y="73" width="22" height="6" fill="#111" />
        <rect x="196" y="20" width="40" height="22" rx="4" fill="#334155" transform="rotate(35 216 31)" />
        <path d="M208 44 L252 70" stroke="#b91c1c" strokeWidth="2" strokeDasharray="4 3" />
        <text x="242" y="106" textAnchor="middle" fontSize="11" fill="#b91c1c">Sai: nghiêng, thẻ xa</text>
      </g>
    </svg>
  );
}

export function CaptureGuide({ open }: { open: boolean }) {
  return (
    <Collapse
      size="small"
      defaultActiveKey={open ? ["guide"] : []}
      items={[
        {
          key: "guide",
          label: "Cách chụp để đo được bằng cm²",
          extra: (
            <a href="/dermahealth-calibration-card.svg" download="dermahealth-calibration-card.svg" onClick={(e) => e.stopPropagation()}>
              <Button size="small" icon={<Download size={14} />}>Tải thẻ đo</Button>
            </a>
          ),
          children: (
            <div className={styles.guide}>
              <ol>{STEPS.map((step) => <li key={step}>{step}</li>)}</ol>
              <Illustration />
            </div>
          ),
        },
      ]}
    />
  );
}
