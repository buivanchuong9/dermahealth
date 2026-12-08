import assert from "node:assert/strict";
import { test } from "node:test";
import {
  callExitOf,
  canRejoin,
  deviceErrorText,
  inviteBlock,
  lobbyOf,
  nameOf,
  rosterRows,
  type MeetingContext,
  type Participant,
} from "./logic.ts";

const now = Date.parse("2026-05-04T09:00:00Z");
const running = {
  id: "m1",
  appointmentId: "a1",
  status: "in_progress" as const,
  startedAt: "2026-05-04T09:00:00Z",
  expiresAt: "2026-05-04T11:00:00Z",
  endedAt: null,
  endReason: null,
};
const context = (over: Partial<MeetingContext> = {}): MeetingContext => ({
  appointmentId: "a1",
  role: "host",
  unavailableReason: null,
  joinOpensAt: "2026-05-04T08:45:00Z",
  joinClosesAt: "2026-05-04T11:00:00Z",
  patientId: null,
  consentRequired: false,
  groupConsentMissing: false,
  guestsAllowed: true,
  maxParticipants: 5,
  participants: [],
  meeting: null,
  ...over,
});

test("the doctor starts, the patient waits", () => {
  assert.deepEqual(lobbyOf(context(), now), { kind: "start" });
  assert.deepEqual(lobbyOf(context({ role: "patient" }), now), { kind: "wait" });
});

test("both join a running call", () => {
  for (const role of ["host", "patient"] as const) {
    assert.deepEqual(lobbyOf(context({ role, meeting: running }), now), {
      kind: "join",
      meetingId: "m1",
    });
  }
});

test("an ended or overdue call is not joinable", () => {
  const ended = { ...running, status: "completed" as const };
  assert.deepEqual(lobbyOf(context({ meeting: ended }), now), { kind: "start" });
  assert.deepEqual(lobbyOf(context({ meeting: running }), Date.parse(running.expiresAt)), {
    kind: "start",
  });
});

test("consent comes before the patient waits or joins", () => {
  const needs = context({ role: "patient", consentRequired: true, meeting: running });
  assert.deepEqual(lobbyOf(needs, now), { kind: "consent" });
});

test("a cancelled appointment shows why, even with a call row still open", () => {
  const cancelled = context({ unavailableReason: "appointment_not_active", meeting: running });
  assert.deepEqual(lobbyOf(cancelled, now), {
    kind: "unavailable",
    reason: "appointment_not_active",
  });
});

test("a running call can still be rejoined after the opening window", () => {
  const late = context({ unavailableReason: "too_late", meeting: running });
  assert.equal(lobbyOf(late, now).kind, "join");
});

test("device errors say what to do", () => {
  assert.match(deviceErrorText("camera", { name: "NotAllowedError" }), /chặn camera/);
  assert.match(deviceErrorText("microphone", { name: "NotFoundError" }), /Không tìm thấy micrô/);
  assert.match(deviceErrorText("microphone", { name: "NotReadableError" }), /ứng dụng khác/);
  assert.match(deviceErrorText("camera", undefined), /thử lại/);
});

test("a dropped connection is told apart from a closed call", () => {
  assert.equal(callExitOf("CLIENT_INITIATED"), "left");
  assert.equal(callExitOf("ROOM_DELETED"), "ended");
  assert.equal(callExitOf("DUPLICATE_IDENTITY"), "replaced");
  assert.equal(callExitOf("SIGNAL_CLOSE"), "lost");
  assert.equal(callExitOf(undefined), "lost");
});

const seat = (identity: string, role: Participant["role"] = "clinician"): Participant => ({
  identity,
  role,
  displayName: `Tên ${identity}`,
});
const five = [seat("a", "host"), seat("b", "patient"), seat("c"), seat("d"), seat("e")];

test("an invited colleague joins a running call and cannot start one", () => {
  assert.equal(lobbyOf(context({ role: "clinician", meeting: running }), now).kind, "join");
  assert.equal(lobbyOf(context({ role: "clinician" }), now).kind, "wait");
});

test("the list follows who arrives and leaves", () => {
  const present = (remotes: string[]) =>
    rosterRows(five, "a", remotes).filter((row) => row.present).map((row) => row.identity);
  assert.deepEqual(present([]), ["a"]);
  assert.deepEqual(present(["b", "d"]), ["a", "b", "d"]);
  assert.deepEqual(present(["d"]), ["a", "d"]);
  assert.deepEqual(rosterRows(five, "a", []).filter((row) => row.isSelf).length, 1);
});

test("names come from the newest list that knows the person", () => {
  assert.equal(nameOf("c", five, []), "Tên c");
  assert.equal(nameOf("z", [], [seat("z")]), "Tên z");
  assert.equal(nameOf("unknown", five), "Người tham gia");
});

test("a full call or a patient who has not agreed stops invitations", () => {
  assert.equal(inviteBlock(context({ participants: five.slice(0, 4) })), null);
  assert.equal(inviteBlock(context({ participants: five })), "Phòng đã đủ 5 người.");
  assert.match(inviteBlock(context({ participants: [], guestsAllowed: false }))!, /chưa đồng ý/);
});

test("only the same running call is rejoined after its room closes", () => {
  assert.equal(canRejoin(context({ meeting: running }), "m1", now), true);
  assert.equal(canRejoin(context({ meeting: running }), "m2", now), false);
  assert.equal(canRejoin(context({ meeting: { ...running, status: "completed" } }), "m1", now), false);
  assert.equal(canRejoin(context({ meeting: running, consentRequired: true }), "m1", now), false);
  assert.equal(canRejoin(context({ meeting: running, unavailableReason: "disabled" }), "m1", now), false);
});
