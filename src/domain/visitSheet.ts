// Khung "Quá trình khám" của phiếu theo dõi: luôn đủ các dòng, bước nào có dữ liệu thì điền.
// Chỉ dựng để hiển thị; máy chủ vẫn quyết định trạng thái và thao tác được phép.
// Chỉ khai báo những trường cần dùng để module này không phụ thuộc lớp API; `VisitDetail` khớp sẵn.
export interface SheetSource {
  status: string;
  lateMinutes: number | null;
  preliminaryNote: string | null;
  tests: Array<{ name: string; sampleCode?: string | null; result?: string | null; unit?: string | null; rejectedReason?: string | null }>;
  diagnosis: string | null;
  advice: string | null;
  medications: Array<{ name: string; dose: string; frequency: string; durationDays: number; instructions?: string }>;
  signature: { method: string; signedBy: string; signedAt: string } | null;
  history: Array<{ status: string; by: string; at: string }>;
}

export type StepKey =
  | "check_in"
  | "exam"
  | "test_order"
  | "sample"
  | "result"
  | "diagnosis"
  | "prescription"
  | "signature";

export type StepState = "pending" | "current" | "done" | "skipped";

export interface SheetStep {
  key: StepKey;
  title: string;
  state: StepState;
  lines: string[];
  by: string | null;
  at: string | null;
}

const currentStep = (visit: SheetSource): StepKey | null => {
  switch (visit.status) {
    case "confirmed":
      return "check_in";
    case "waiting":
      return "exam";
    case "in_exam":
      return visit.preliminaryNote || visit.tests.length || visit.diagnosis ? "diagnosis" : "exam";
    case "awaiting_sample":
      return "sample";
    case "awaiting_results":
      return "result";
    case "results_ready":
      return "diagnosis";
    case "awaiting_signature":
      return "signature";
    default:
      return null;
  }
};

export function buildVisitSheet(visit: SheetSource): SheetStep[] {
  const current = currentStep(visit);
  // Lần gần nhất lượt khám chuyển sang trạng thái này.
  const entry = (status: string) => visit.history.findLast((item) => item.status === status);
  const concluded = Boolean(visit.diagnosis) && visit.status !== "in_exam";
  const hasTests = visit.tests.length > 0;
  /** Bước không bắt buộc: đã kết luận mà không có dữ liệu thì coi là bỏ qua. */
  const optional = (done: boolean, lines: string[], skippedText: string) => {
    if (done) return { state: "done" as const, lines };
    if (concluded) return { state: "skipped" as const, lines: [skippedText] };
    return { state: "pending" as const, lines };
  };

  const step = (
    key: StepKey,
    title: string,
    data: { state: StepState; lines: string[] },
    from?: string,
  ): SheetStep => {
    const record = from && data.state === "done" ? entry(from) : undefined;
    return {
      key,
      title,
      state: current === key ? "current" : data.state,
      lines: data.lines,
      by: record?.by ?? null,
      at: record?.at ?? null,
    };
  };

  const plain = (done: boolean, lines: string[]) => ({
    state: done ? ("done" as const) : ("pending" as const),
    lines,
  });

  const signature = visit.signature;

  return [
    step(
      "check_in",
      "Check-in",
      plain(Boolean(entry("waiting")), visit.lateMinutes ? [`Đến muộn ${visit.lateMinutes} phút`] : []),
      "waiting",
    ),
    step(
      "exam",
      "Khám ban đầu",
      optional(Boolean(visit.preliminaryNote), visit.preliminaryNote ? [visit.preliminaryNote] : [], "Không ghi nhận định"),
      "in_exam",
    ),
    step(
      "test_order",
      "Chỉ định xét nghiệm",
      optional(hasTests, visit.tests.map((test) => test.name), "Không chỉ định"),
      "awaiting_sample",
    ),
    step(
      "sample",
      "Lấy mẫu",
      optional(
        Boolean(entry("awaiting_results")),
        visit.tests.flatMap((test) => [
          ...(test.sampleCode ? [`${test.name}: mã mẫu ${test.sampleCode}`] : []),
          ...(test.rejectedReason ? [`${test.name}: mẫu hỏng, ${test.rejectedReason}`] : []),
        ]),
        "Không lấy mẫu",
      ),
      "awaiting_results",
    ),
    step(
      "result",
      "Kết quả xét nghiệm",
      optional(
        hasTests && visit.tests.every((test) => test.result),
        visit.tests.flatMap((test) => (test.result ? [`${test.name}: ${test.result}${test.unit ? ` ${test.unit}` : ""}`] : [])),
        "Không có xét nghiệm",
      ),
      "results_ready",
    ),
    step(
      "diagnosis",
      "Chẩn đoán",
      plain(
        concluded,
        visit.diagnosis ? [visit.diagnosis, ...(visit.advice ? [`Dặn dò: ${visit.advice}`] : [])] : [],
      ),
      "awaiting_signature",
    ),
    step(
      "prescription",
      "Đơn thuốc",
      optional(
        visit.medications.length > 0,
        visit.medications.map((item) =>
          [`${item.name} ${item.dose}`, item.frequency, `${item.durationDays} ngày`, item.instructions]
            .filter(Boolean)
            .join(" · "),
        ),
        "Không kê đơn",
      ),
    ),
    {
      ...step(
        "signature",
        "Bác sĩ ký",
        plain(
          Boolean(signature),
          signature ? [signature.method === "electronic" ? "Ký điện tử" : "Ký bản giấy"] : [],
        ),
      ),
      by: signature?.signedBy ?? null,
      at: signature?.signedAt ?? null,
    },
  ];
}
