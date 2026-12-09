import { areaSeries, areaText, type Reconstruction } from "./logic";
import styles from "./Lesion3d.module.scss";

const W = 560;
const H = 200;
const PAD = { left: 56, right: 40, top: 28, bottom: 44 };
const day = (value: string) => new Date(value).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });

/** Valid physical areas over time. Visits without one sit on the axis as hollow marks, never as zero. */
export function AreaTrendChart({ visits }: { visits: Reconstruction[] }) {
  const series = areaSeries(visits);
  const measured = series.filter((p) => p.areaCm2 !== null);
  if (series.length < 3 || measured.length < 2) return null;
  const times = series.map((p) => Date.parse(p.capturedAt));
  const [t0, t1] = [Math.min(...times), Math.max(...times)];
  const top = Math.max(...measured.map((p) => p.areaCm2!)) * 1.25 || 1;
  const x = (t: number) => PAD.left + (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);
  const axis = H - PAD.bottom;
  const path = series
    .map((p, i) => ({ p, t: times[i] }))
    .filter(({ p }) => p.areaCm2 !== null)
    .map(({ p, t }, i) => `${i ? "L" : "M"}${x(t).toFixed(1)} ${y(p.areaCm2!).toFixed(1)}`)
    .join(" ");
  const summary = series
    .map((p) => `${new Date(p.capturedAt).toLocaleDateString("vi-VN")}: ${p.areaCm2 === null ? "không có số đo" : areaText(p.areaCm2)}`)
    .join("; ");
  return (
    <figure className={styles.trendChart}>
      <figcaption>Diện tích theo các lần khám (cm²)</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(top * f)} y2={y(top * f)} stroke="#e2e8f0" />
            <text x={PAD.left - 8} y={y(top * f) + 4} textAnchor="end" fontSize="12" fill="#64748b">
              {(top * f).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}
            </text>
          </g>
        ))}
        <path d={path} fill="none" stroke="#1e3a5f" strokeWidth="2" />
        {series.map((p, i) => (
          <g key={p.id}>
            {p.areaCm2 === null ? (
              <circle cx={x(times[i])} cy={axis} r="5" fill="#fff" stroke="#64748b" strokeWidth="2" strokeDasharray="2 2" />
            ) : (
              <>
                <circle cx={x(times[i])} cy={y(p.areaCm2)} r="5" fill="#1e3a5f" />
                <text x={x(times[i]) + (i === 0 ? 8 : 0)} y={y(p.areaCm2) - 10} textAnchor={i === 0 ? "start" : i === series.length - 1 ? "end" : "middle"} fontSize="12" fill="#0f172a">
                  {areaText(p.areaCm2)}
                </text>
              </>
            )}
            <text x={x(times[i])} y={H - 22} textAnchor="middle" fontSize="12" fill="#334155">{day(p.capturedAt)}</text>
            {p.areaCm2 === null && (
              <text x={x(times[i])} y={H - 8} textAnchor="middle" fontSize="11" fill="#64748b">chưa có số đo</text>
            )}
          </g>
        ))}
      </svg>
    </figure>
  );
}
