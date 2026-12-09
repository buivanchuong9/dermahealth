import assert from "node:assert/strict";
import test from "node:test";
import { channelLabel, showsDelivery, timeAgo } from "./notificationText.ts";

const NOW = Date.parse("2026-12-09T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();

test("says how long ago in words a person uses", () => {
  assert.equal(timeAgo(ago(20_000), NOW), "Vừa xong");
  assert.equal(timeAgo(ago(5 * 60_000), NOW), "5 phút trước");
  assert.equal(timeAgo(ago(3 * 3_600_000), NOW), "3 giờ trước");
  assert.equal(timeAgo(ago(30 * 3_600_000), NOW), "Hôm qua");
  assert.equal(timeAgo(ago(3 * 86_400_000), NOW), "3 ngày trước");
  assert.equal(timeAgo("not a date", NOW), "");
});

test("shows delivery only when it failed or is being retried", () => {
  assert.deepEqual(["queued", "sent", "delivered", "failed", "retrying"].map(showsDelivery), [false, false, false, true, true]);
});

test("never shows a raw channel code", () => {
  assert.equal(channelLabel("in_app"), "Trong ứng dụng");
  assert.equal(channelLabel("carrier_pigeon"), "Kênh khác");
});
