import assert from "node:assert/strict";
import { test } from "node:test";
import { pickDefaultVisit, refreshInterval } from "./visitJourney.ts";

const now = Date.parse("2026-12-08T12:00:00Z");
const item = (id: string, status: string, startAt: string) => ({ id, status, startAt });

test("ưu tiên lịch chưa kết thúc gần hiện tại nhất", () => {
  const picked = pickDefaultVisit(
    [
      item("xong", "done", "2026-12-08T11:00:00Z"),
      item("xa", "upcoming", "2026-12-20T08:00:00Z"),
      item("gan", "upcoming", "2026-12-08T08:00:00Z"),
    ],
    now,
  );
  assert.equal(picked?.id, "gan");
});

test("không còn lịch mở thì lấy lịch mới nhất", () => {
  const picked = pickDefaultVisit(
    [item("cu", "done", "2026-11-01T08:00:00Z"), item("moi", "cancelled", "2026-12-01T08:00:00Z")],
    now,
  );
  assert.equal(picked?.id, "moi");
  assert.equal(pickDefaultVisit([], now), undefined);
});

test("chỉ làm mới nhanh khi lượt khám đang diễn ra hoặc sắp tới giờ", () => {
  const at = (status: string, startAt: string) => refreshInterval({ status, startAt }, now);
  assert.equal(at("in_exam", "2026-12-01T08:00:00Z"), 5_000);
  assert.equal(at("confirmed", "2026-12-08T14:00:00Z"), 5_000);
  assert.equal(at("confirmed", "2026-12-20T08:00:00Z"), 60_000);
  assert.equal(at("closed", "2026-12-08T11:00:00Z"), 60_000);
});
