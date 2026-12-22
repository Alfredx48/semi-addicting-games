import { it, expect, afterEach, vi } from "vitest";
import { openRoom, roomCode } from "./room";
import { FakePeer, network } from "../tictactoe/online/fake-peer";
import { Match } from "./engine";
import { acceptFrame, applyInput, snapshot, broadcast } from "./online";
import { powers, activate } from "./powers";

const sessions = [];
function connect(code) {
  const events = { error: vi.fn(), waiting: vi.fn(), connected: vi.fn(), receive: vi.fn() };
  const room = openRoom(code, events, async () => ({ Peer: FakePeer }));
  sessions.push(room);
  return { room, ...events };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
afterEach(() => {
  sessions.forEach((s) => s.stop());
  sessions.length = 0;
  network.reset();
  vi.useRealTimers();
});
it("handles case and excludes ambiguous room codes", () => {
  expect(roomCode(" AbC234 ")).toBe("abc234");
  for (const code of ["abc", "abc123", "abcdefg", "<x000>", "sag-ttt-abc234"])
    expect(roomCode(code)).toBeNull();
});
it("pairs exactly two players and cleans up disconnects", async () => {
  network.unavailableIds = 1;
  const host = connect();
  await settle();
  const code = host.waiting.mock.calls[0][0];
  const guest = connect(code);
  await settle();
  expect(guest.connected).toHaveBeenCalledOnce();
  expect(host.connected).toHaveBeenCalledOnce();
  const third = connect(code);
  await settle();
  expect(third.error).toHaveBeenCalledWith(expect.stringMatching(/full/));
  guest.room.send({ type: "boost" });
  expect(host.receive).toHaveBeenCalledWith({ type: "boost" });
  guest.room.stop();
  expect(host.error).toHaveBeenCalledOnce();
  expect(network.sockets.size).toBe(0);
});
it("reports absent rooms and cancels pending requests", async () => {
  const missing = connect("abc234");
  await settle();
  expect(missing.error).toHaveBeenCalledWith(expect.stringMatching(/not found/));
  const cancelled = connect();
  cancelled.room.stop();
  await settle();
  expect(cancelled.waiting).not.toHaveBeenCalled();
  expect(network.sockets.size).toBe(0);
});
it("fails a silent connection after a lost heartbeat", async () => {
  vi.useFakeTimers();
  const h = connect();
  await vi.advanceTimersByTimeAsync(1);
  connect(h.waiting.mock.calls[0][0]);
  await vi.advanceTimersByTimeAsync(1);
  network.pairs[0].guest.muted = true;
  await vi.advanceTimersByTimeAsync(12000);
  expect(h.error).toHaveBeenCalledOnce();
});
const game = () => new Match("online", { target: 5, enabled: [], replay: true }, vi.fn(), vi.fn());
const wire = (g) => JSON.parse(JSON.stringify(snapshot(g)));
it("runs no CPU and only accepts guest paddle commands", () => {
  const g = game();
  g.phase = "play";
  applyInput(g, { type: "input", axis: 0, y: 60 });
  for (let j = 0; j < 35; j++) g.step();
  expect(g.players[1].y).toBe(60);
  applyInput(g, { type: "input", axis: 30, y: 100 });
  applyInput(g, { type: "input", axis: 0, y: NaN });
  applyInput(g, { type: "frame", score: [0, 5] });
  expect(g.players[1].target).toBe(60);
  expect(g.score).toEqual([0, 0]);
  expect(g.players[0].y).toBe(250);
  g.paused = true;
  applyInput(g, { type: "boost" });
  expect(g.players[1].tap).toBeUndefined();
});
it("round trips all pickup types without copying preferences", () => {
  const remote = game(),
    options = remote.options;
  for (const d of powers) {
    const host = game();
    activate(host, host.balls[0], d.id);
    const frame = wire(host);
    frame.options = { sound: false };
    frame.step = null;
    expect(acceptFrame(remote, frame)).toBe(true);
    expect(remote.balls).toEqual(frame.balls);
    expect(remote.options).toBe(options);
    expect(remote.step).toBeTypeOf("function");
  }
});
it("rejects corrupt frames without partial writes", () => {
  const remote = game();
  for (const change of [
    { balls: [] },
    { items: [{ x: 0, y: 7, id: "unknown" }] },
    { players: [{}, {}] },
    { score: [-1, 3] },
    { time: Infinity },
  ]) {
    expect(acceptFrame(remote, { ...wire(game()), phase: "play", ...change })).toBe(false);
    expect(remote.phase).toBe("count");
  }
});
it("streams replay and final score, and limits redundant updates", () => {
  const host = game(),
    guest = game(),
    room = { host: true, send: vi.fn() };
  host.phase = "play";
  broadcast(room, host, 0);
  broadcast(room, host, 4);
  expect(room.send).toHaveBeenCalledTimes(1);
  host.balls[0].x = 999;
  host.scoreGoal(1, host.balls[0]);
  for (let i = 0; i < 75; i++) host.step();
  expect(acceptFrame(guest, wire(host))).toBe(true);
  expect(guest.phase).toBe("replay");
  expect(guest.history.read(guest.time).balls).toEqual(wire(host).balls);
  expect(guest.score).toEqual([1, 0]);
});
