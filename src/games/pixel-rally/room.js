import { makeRoomCode, parseRoomCode } from "../tictactoe/online/protocol";

const prefix = "sag-rally-v2-";
export const roomCode = (value) =>
  typeof value === "string" && value.trim().length === 6 ? parseRoomCode(value) : null;

// One direct data channel per match. The public broker only introduces peers.
export function openRoom(code, handlers, load = () => import("peerjs")) {
  const host = !code;
  let peer,
    connection,
    closed = false,
    connected = false,
    attempts = 0,
    timeout,
    heartbeat;
  let lastSeen = Date.now();
  function stop() {
    if (closed) return;
    closed = true;
    if (connected && connection?.open) {
      try {
        connection.send(JSON.stringify({ type: "bye" }));
      } catch {
        /* already closed */
      }
    }
    clearTimeout(timeout);
    clearInterval(heartbeat);
    connection?.close();
    peer?.destroy();
  }
  function fail(message) {
    if (closed) return;
    stop();
    handlers.error(message);
  }
  function deadline() {
    clearTimeout(timeout);
    timeout = setTimeout(() => fail("Connection timed out. Check your network and try again."), 20000);
  }
  function send(message) {
    if (closed || !connection?.open) return;
    // Avoid building up obsolete frames on congested mobile links.
    if (
      message.type === "frame" &&
      message.phase !== "done" &&
      connection.dataChannel?.bufferedAmount > 48000
    )
      return;
    try {
      connection.send(JSON.stringify(message));
    } catch {
      fail("Connection lost. Create a new room to play again.");
    }
  }
  function attach(link) {
    if (closed) return link.close();
    if (connection) {
      link.on("open", () => {
        link.send(JSON.stringify({ type: "full" }));
        setTimeout(() => link.close(), 500);
      });
      return;
    }
    connection = link;
    deadline();
    link.on("close", () => fail("Your opponent disconnected. Create a new room to play again."));
    link.on("error", () => fail("Connection lost. Try a new room."));
    link.on("open", () => {
      if (!host) send({ type: "join" });
    });
    link.on("data", (raw) => {
      if (closed || typeof raw !== "string" || raw.length > (host ? 256 : 64000)) return;
      let message;
      try {
        message = JSON.parse(raw);
      } catch {
        return;
      }
      if (!message || typeof message.type !== "string") return;
      lastSeen = Date.now();
      if (!connected) {
        if (!host && message.type === "full") return fail("Room full. Ask your friend for another code.");
        if (message.type !== (host ? "join" : "welcome")) return;
        connected = true;
        clearTimeout(timeout);
        if (host) send({ type: "welcome" });
        heartbeat = setInterval(() => {
          if (Date.now() - lastSeen > 10000) fail("Connection lost. Try a new room.");
          else send({ type: "ping" });
        }, 1500);
        handlers.connected();
      } else if (message.type === "bye") fail("Your opponent left the room. Create a new room to play again.");
      else if (message.type !== "ping") handlers.receive(message);
    });
  }
  function create(Peer) {
    if (closed) return;
    const id = host ? makeRoomCode() : code;
    const current = (peer = host ? new Peer(prefix + id) : new Peer());
    current.on("open", () => {
      if (closed || current !== peer) return;
      if (host) {
        clearTimeout(timeout);
        handlers.waiting(id);
      } else attach(current.connect(prefix + id, { serialization: "raw", reliable: true }));
    });
    current.on("connection", (link) => (host ? attach(link) : link.close()));
    current.on("disconnected", () => {
      if (!connected && current === peer) fail("Room service disconnected. Please retry.");
    });
    current.on("error", (err) => {
      if (closed || current !== peer || connected) return;
      if (host && err.type === "unavailable-id" && attempts++ < 3) {
        peer = null;
        current.destroy();
        create(Peer);
        return;
      }
      fail(
        err.type === "peer-unavailable"
          ? "Room not found. Check the code and ask the host to stay online."
          : "Could not connect. Check your network and try again.",
      );
    });
  }
  deadline();
  load()
    .then((m) => create(m.Peer ?? m.default))
    .catch(() => fail("Unable to open the room service."));
  return { host, send, stop };
}
