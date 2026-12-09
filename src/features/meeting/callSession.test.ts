import assert from "node:assert/strict";
import { test } from "node:test";
import { createCallSession, type CallPhase, type RoomSignals } from "./callSession.ts";
import type { DeviceKind } from "./logic.ts";

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));
const credentials = async () => ({ url: "ws://media", token: "t" });

class Track {
  live = true;
  device: DeviceKind;
  unmuting = deferred();
  constructor(device: DeviceKind) {
    this.device = device;
  }
  async mute() {
    this.live = false;
  }
  async unmute() {
    // Like the SDK's camera: the device is opened again, after whatever stopped it.
    await this.unmuting.promise;
    this.live = true;
  }
  stop() {
    this.live = false;
  }
}

function setup(options: { holdPermission?: boolean; holdConnect?: boolean; holdPublish?: boolean } = {}) {
  const asked: DeviceKind[] = [];
  const tracks: Track[] = [];
  const prompts: Array<() => void> = [];
  const phases: CallPhase[] = [];
  const errors: DeviceKind[] = [];
  const rooms: Array<{ signals: RoomSignals; connected: boolean; published: Track[] }> = [];
  const connecting = deferred();
  const publishing = deferred();

  const session = createCallSession({
    createRoom(signals) {
      const state = { signals, connected: false, published: [] as Track[] };
      rooms.push(state);
      return {
        async connect() {
          if (options.holdConnect) await connecting.promise;
          state.connected = true;
        },
        async disconnect() {
          state.connected = false;
        },
        async publish(track: Track) {
          if (options.holdPublish) await publishing.promise;
          state.published.push(track);
        },
      };
    },
    createTrack(device) {
      asked.push(device);
      const grant = () => {
        const track = new Track(device);
        tracks.push(track);
        return track;
      };
      if (!options.holdPermission) return Promise.resolve(grant());
      const prompt = deferred<Track>();
      prompts.push(() => prompt.resolve(grant()));
      return prompt.promise;
    },
    onPhase: (phase) => phases.push(phase),
    onChange: () => undefined,
    onDeviceError: (device, error) => error !== null && errors.push(device),
  });
  const live = () => tracks.filter((t) => t.live).map((t) => t.device);
  return { session, asked, tracks, prompts, phases, errors, rooms, connecting, publishing, live };
}

test("joining connects and turns on microphone then camera", async () => {
  const call = setup();
  await call.session.join(credentials);
  assert.deepEqual(call.live(), ["microphone", "camera"]);
  assert.equal(call.rooms[0].published.length, 2);
  assert.deepEqual(call.phases, ["connecting", "connected"]);
});

test("leaving the page before the token arrives connects nothing", async () => {
  const call = setup();
  const token = deferred<{ url: string; token: string }>();
  const joining = call.session.join(() => token.promise);

  await call.session.leave();
  token.resolve({ url: "ws://media", token: "t" });
  await joining;

  assert.equal(call.rooms.length, 0);
  assert.deepEqual(call.asked, []);
  assert.deepEqual(call.phases, []);
});

test("leaving during the permission prompt stops the device once it is granted", async () => {
  const call = setup({ holdPermission: true });
  const joining = call.session.join(credentials);
  await settle();
  assert.deepEqual(call.asked, ["microphone"]);

  await call.session.leave();
  call.prompts[0]();
  await joining;

  assert.deepEqual(call.live(), []);
  assert.deepEqual(call.rooms[0].published, []);
  assert.equal(call.rooms[0].connected, false);
  // The camera is never asked for, and nothing restores the screen.
  assert.deepEqual(call.asked, ["microphone"]);
  assert.equal(call.phases.at(-1), "exited");
});

test("leaving releases a device already on while another is still pending", async () => {
  const call = setup({ holdPermission: true });
  const joining = call.session.join(credentials);
  await settle();
  call.prompts[0]();
  await settle();
  assert.deepEqual(call.live(), ["microphone"]);

  const leaving = call.session.leave();
  // At once, without waiting for the media server.
  assert.deepEqual(call.live(), []);
  await leaving;
  call.prompts[1]();
  await joining;
  assert.deepEqual(call.live(), []);
});

test("leaving while still connecting never asks for a device", async () => {
  const call = setup({ holdConnect: true });
  const joining = call.session.join(credentials);
  await settle();

  await call.session.leave();
  call.connecting.resolve();
  await joining;

  assert.deepEqual(call.asked, []);
  assert.equal(call.rooms[0].connected, false);
});

test("a connection that fails after leaving is not reported", async () => {
  const call = setup({ holdConnect: true });
  const joining = call.session.join(credentials);
  await settle();
  await call.session.leave();
  call.connecting.reject(new Error("aborted"));
  await joining;
});

test("a connection that fails while waiting is reported", async () => {
  const call = setup({ holdConnect: true });
  const joining = call.session.join(credentials);
  await settle();
  call.connecting.reject(new Error("unreachable"));
  await assert.rejects(joining, /unreachable/);
  assert.equal(call.phases.at(-1), "idle");
});

test("leaving during publish stops the track", async () => {
  const call = setup({ holdPublish: true });
  const joining = call.session.join(credentials);
  await settle();
  await call.session.leave();
  call.publishing.resolve();
  await joining;
  assert.deepEqual(call.live(), []);
});

test("a camera reopening after leaving is shut again", async () => {
  const call = setup();
  await call.session.join(credentials);
  const camera = call.tracks[1];
  await call.session.setDevice("camera", false);
  const turningOn = call.session.setDevice("camera", true);
  await settle();

  await call.session.leave();
  camera.unmuting.resolve();
  await turningOn;

  assert.equal(camera.live, false);
});

test("the server closing the call releases a device granted later", async () => {
  const call = setup({ holdPermission: true });
  const joining = call.session.join(credentials);
  await settle();

  call.rooms[0].signals.disconnected("ROOM_DELETED");
  call.prompts[0]();
  await joining;

  assert.deepEqual(call.live(), []);
  assert.equal(call.phases.at(-1), "exited");
  call.rooms[0].signals.reconnected();
  assert.equal(call.phases.at(-1), "exited");
});

test("a network reconnect keeps the devices on", async () => {
  const call = setup();
  await call.session.join(credentials);
  call.rooms[0].signals.reconnecting();
  call.rooms[0].signals.reconnected();
  assert.deepEqual(call.live(), ["microphone", "camera"]);
  assert.deepEqual(call.phases.slice(-2), ["reconnecting", "connected"]);
});

test("an abandoned attempt does not disturb the next one", async () => {
  const call = setup();
  const slow = deferred<{ url: string; token: string }>();
  const first = call.session.join(() => slow.promise);
  await call.session.join(credentials);
  slow.resolve({ url: "ws://media", token: "old" });
  await first;
  assert.equal(call.rooms.length, 1);
  assert.deepEqual(call.live(), ["microphone", "camera"]);
});

test("a refused device leaves the call usable", async () => {
  const phases: CallPhase[] = [];
  const failed: DeviceKind[] = [];
  const session = createCallSession({
    createRoom: () => ({
      connect: async () => undefined,
      disconnect: async () => undefined,
      publish: async () => undefined,
    }),
    createTrack: async (device) => {
      if (device === "camera") throw Object.assign(new Error(), { name: "NotAllowedError" });
      return new Track(device);
    },
    onPhase: (phase) => phases.push(phase),
    onChange: () => undefined,
    onDeviceError: (device, error) => error !== null && failed.push(device),
  });
  await session.join(credentials);
  assert.deepEqual(failed, ["camera"]);
  assert.equal(phases.at(-1), "connected");
});

test("rejoining a replaced room keeps a muted microphone and an off camera off", async () => {
  const { session, asked, tracks, rooms } = setup();
  await session.join(credentials);
  await session.setDevice("microphone", false);
  await session.setDevice("camera", false);
  rooms[0].signals.disconnected("ROOM_DELETED");
  asked.length = 0;

  await session.join(credentials, { keepDevices: true });

  assert.deepEqual(asked, []);
  assert.equal(tracks.filter((track) => track.live).length, 0);
  assert.equal(rooms[1].connected, true);
});

test("rejoining keeps only the device that was on, and a new join turns both on", async () => {
  const { session, asked, rooms } = setup();
  await session.join(credentials);
  await session.setDevice("camera", false);
  rooms[0].signals.disconnected("ROOM_DELETED");
  asked.length = 0;

  await session.join(credentials, { keepDevices: true });
  assert.deepEqual(asked, ["microphone"]);

  await session.leave();
  asked.length = 0;
  await session.join(credentials);
  assert.deepEqual(asked, ["microphone", "camera"]);
});

test("leaving while a rejoin waits for its token opens nothing", async () => {
  const { session, asked, tracks, rooms } = setup();
  await session.join(credentials);
  rooms[0].signals.disconnected("ROOM_DELETED");
  asked.length = 0;
  const token = deferred<{ url: string; token: string }>();

  const rejoining = session.join(() => token.promise, { keepDevices: true });
  await session.leave();
  token.resolve({ url: "ws://media", token: "t2" });
  await rejoining;

  assert.equal(rooms.length, 1);
  assert.deepEqual(asked, []);
  assert.equal(tracks.filter((track) => track.live).length, 0);
});

test("media rights are asked for after connecting and before anything is published", async () => {
  const call = setup();
  const order: string[] = [];
  const room = call.rooms;
  await call.session.join(credentials, {
    admit: async () => {
      order.push(`admit(published=${room[0].published.length},connected=${room[0].connected})`);
    },
  });
  assert.deepEqual(order, ["admit(published=0,connected=true)"]);
  assert.equal(room[0].published.length, 2);
});

test("a refused admission leaves the call and publishes nothing", async () => {
  const call = setup();
  await assert.rejects(
    call.session.join(credentials, {
      admit: async () => {
        throw new Error("404");
      },
    }),
  );
  assert.equal(call.rooms[0].published.length, 0);
  assert.deepEqual(call.live(), []);
  assert.equal(call.rooms[0].connected, false);
});

test("a reconnection asks for media rights again", async () => {
  const call = setup();
  let asked = 0;
  await call.session.join(credentials, { admit: async () => void (asked += 1) });
  call.rooms[0].signals.reconnected();
  await settle();
  assert.equal(asked, 2);
});
