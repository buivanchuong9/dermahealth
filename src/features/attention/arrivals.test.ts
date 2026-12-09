import assert from "node:assert/strict";
import test from "node:test";
import { arrivalsOf, noticeBody, type Watched } from "./arrivals.ts";

const chat = (id: string, unread: number, stamp: number): Watched => ({ id, unread, stamp, title: id, body: "hi" });

test("the first look announces nothing", () => {
  const { arrivals, next } = arrivalsOf(null, [chat("a", 3, 10)]);
  assert.deepEqual(arrivals, []);
  assert.equal(next.get("a")?.unread, 3);
});

test("announces a conversation that got a newer message while unread", () => {
  const first = arrivalsOf(null, [chat("a", 1, 10), chat("b", 0, 5)]);
  const second = arrivalsOf(first.next, [chat("a", 2, 11), chat("b", 0, 5)]);
  assert.deepEqual(second.arrivals.map((x) => x.id), ["a"]);
});

test("announces a conversation that appeared after the first look", () => {
  const first = arrivalsOf(null, [chat("a", 0, 1)]);
  assert.deepEqual(arrivalsOf(first.next, [chat("a", 0, 1), chat("new", 1, 2)]).arrivals.map((x) => x.id), ["new"]);
});

test("does not repeat itself, and is silent when messages were read", () => {
  const first = arrivalsOf(null, [chat("a", 1, 10)]);
  const same = arrivalsOf(first.next, [chat("a", 1, 10)]);
  assert.deepEqual(same.arrivals, []);
  assert.deepEqual(arrivalsOf(same.next, [chat("a", 0, 10)]).arrivals, []);
});

test("shortens a long message and names the sender in a group", () => {
  assert.equal(noticeBody("Lan", "  xin   chào "), "Lan: xin chào");
  assert.equal(noticeBody(null, "x".repeat(200)).length, 120);
});
