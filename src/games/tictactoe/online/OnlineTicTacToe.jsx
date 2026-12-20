// Ported from the portfolio's SolidJS Online TicTacToe. protocol.js is copied with its
// tests (only the room prefix changed); this file is the screen and the connection handling.
//
// The network callbacks fire outside React, often several in a row before a re-render,
// so the game lives in a plain object (`s`) that they read and write directly. `set`
// updates it and asks React to draw the new state.
import { useEffect, useReducer, useRef } from "react";
import { flushSync } from "react-dom";
import { useSearchParams } from "react-router-dom";
import SoundToggle from "../../../components/SoundToggle.jsx";
import { confetti } from "../../../lib/confetti";
import { shareResult } from "../../../lib/share";
import { playSound } from "../../../lib/sound";
import { getOutcome, nextPlayer, other } from "../logic";
import Mark from "../Mark.jsx";
import {
  cellsFrom, checkMove, checkState, decodeFrame, encodeFrame, flipScores, makeRoomCode, markFor, messages,
  parseRoomCode, peerId, PROTOCOL_VERSION, REACTIONS, ROOM_PREFIX, SERIALIZATION,
} from "./protocol";
import "./online.css";

const CONNECT_TIMEOUT_MS = 10000;
const ID_RETRIES = 4;
const PING_MS = 5000;
// Three missed pings. A crashed tab or a sleeping phone never says goodbye, so silence is the only sign.
const SILENCE_MS = 15000;
const RECONNECT_ATTEMPTS = 3;
const RECONNECT_BASE_MS = 1000; // then 2s, then 4s
const FULL_CLOSE_DELAY_MS = 300; // lets the "full" message flush before the connection closes
const REACTION_COOLDOWN_MS = 1500;
const emptyScore = { you: 0, draws: 0, friend: 0 };
// Broker errors that PeerJS reports when the socket to the matchmaking server drops
const BROKER_ERRORS = new Set(["network", "socket-closed", "server-error", "socket-error"]);

const ERRORS = {
  badLink: "That link doesn't look right. Ask your friend to send it again.",
  notFound: "Couldn't find that game. Your friend may have closed it, or the link is wrong.",
  timeout: "Couldn't reach your friend. Some networks block direct connections, so try another network or ask them to try.",
  server: "Couldn't reach the free matchmaking server. Check your connection and try again.",
  browser: "This browser can't make peer-to-peer connections.",
  full: "This game already has two players.",
  version: "Your friend is running a different version of the game. Refresh the page and try again.",
  other: "Something went wrong while connecting.",
};

const errorFor = (error) => {
  switch (error?.type) {
    case "peer-unavailable":
      return ERRORS.notFound;
    case "browser-incompatible":
      return ERRORS.browser;
    case "network":
    case "server-error":
    case "socket-error":
    case "socket-closed":
      return ERRORS.server;
    default:
      return ERRORS.other;
  }
};

// Centre of each cell in the win-line overlay's 300×300 viewBox
const centre = (i) => [(i % 3) * 100 + 50, Math.floor(i / 3) * 100 + 50];

const ignored = (reason) => {
  // Only worth seeing while developing
  if (import.meta.env.DEV && import.meta.env.MODE !== "test") console.debug("[online] ignored message:", reason);
};

// PeerJS is only needed here, so it's loaded on demand to keep it out of every other page
async function loadPeer() {
  const module = await import("peerjs");
  return module.Peer ?? module.default;
}

// The host's connection to a second guest: say the room is full, then hang up
function turnAway(extra) {
  const tell = () => {
    try {
      extra.send(encodeFrame(messages.full()));
    } catch {}
    setTimeout(() => {
      try {
        extra.close();
      } catch {}
    }, FULL_CLOSE_DELAY_MS);
  };
  extra.on("error", () => {});
  if (extra.open) tell();
  else extra.on("open", tell);
}

// Above zero while React is running an effect or a clean-up, where flushSync isn't allowed.
// Module-wide because a goodbye can reach another board on the same page (as in the tests).
let inReact = 0;

const initial = () => ({
  phase: "lobby", // lobby | creating | waiting | connecting | playing | left | error
  role: "host",
  code: "",
  error: "",
  canRetry: true,
  friendLeft: false,
  typedCode: "",
  badCode: false,
  scores: emptyScore,
  game: 0, // which game of this session it is; the sides swap on every rematch
  moves: [], // the cell indexes played so far, oldest first. Everything else is derived from this.
  askedRematch: false,
  friendAsked: false,
  friendReactions: false,
  reactionLog: [],
  reactionCooling: false,
});

export default function OnlineTicTacToe() {
  const [params, setParams] = useSearchParams();
  const room = params.get("room");
  const [, redraw] = useReducer((n) => n + 1, 0);
  const boardRef = useRef(null);
  const store = useRef(null);
  if (!store.current) store.current = { s: initial(), net: {} };
  const { s } = store.current;

  // Network handles. `session` changes whenever the connection is torn down or restarted,
  // so late callbacks from an old one can be told apart.
  const net = store.current.net;
  net.session ??= 0;

  const myMark = () => markFor(s.role, s.game);
  const cells = () => cellsFrom(s.moves);
  // Games are drawn as soon as nobody can win, like on the main page
  const result = () => {
    const c = cells();
    return getOutcome(c, nextPlayer(c));
  };
  const myTurn = () => s.phase === "playing" && !result() && nextPlayer(cells()) === myMark();
  const link = () => `${location.origin}/play/tictactoe?room=${s.code}`;

  // Score a game once it ends, with a sound to match
  const scoreIfOver = () => {
    const r = result();
    if (!r || s.game === net.scored) return;
    net.scored = s.game;
    const won = r.player === myMark();
    const prev = s.scores;
    s.scores = !r.player ? { ...prev, draws: prev.draws + 1 } : won ? { ...prev, you: prev.you + 1 } : { ...prev, friend: prev.friend + 1 };
    playSound(!r.player ? "draw" : won ? "win" : "lose");
    if (won) {
      const rect = boardRef.current?.getBoundingClientRect();
      confetti(rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : {});
    }
  };

  const set = (patch) => {
    Object.assign(s, patch);
    if ("moves" in patch && !patch.skipScore) scoreIfOver();
    delete s.skipScore;
    // Network events arrive outside React; draw them straight away, like the Solid original,
    // so a burst of messages is never read against a screen that's behind. (Not allowed inside an effect.)
    if (inReact) redraw();
    else flushSync(redraw);
  };

  const send = (message) => {
    try {
      if (net.conn?.open) net.conn.send(encodeFrame(message));
    } catch {
      // The connection will report that it closed
    }
  };

  const showReaction = (kind, from) => {
    const reaction = REACTIONS.find((item) => item.id === kind);
    if (reaction) set({ reactionLog: [...s.reactionLog, { ...reaction, from, token: Date.now() + Math.random() }].slice(-3) });
  };
  const react = (kind) => {
    if (s.phase !== "playing" || !net.conn?.open || !s.friendReactions || s.reactionCooling) return;
    send(messages.reaction(kind, s.game));
    showReaction(kind, "You");
    set({ reactionCooling: true });
    clearTimeout(net.reactionTimer);
    net.reactionTimer = setTimeout(() => set({ reactionCooling: false }), REACTION_COOLDOWN_MS);
  };

  const stopHeartbeat = () => {
    clearInterval(net.heartbeat);
    net.heartbeat = 0;
  };

  // Drops the friend's connection but keeps the peer, so a host can wait for somebody new
  const dropConn = () => {
    stopHeartbeat();
    const old = net.conn;
    net.conn = null;
    try {
      old?.close();
    } catch {}
  };

  // Closes everything that's open. Safe to call more than once.
  const release = () => {
    clearTimeout(net.timer);
    clearTimeout(net.reconnectTimer);
    net.reconnectTimer = net.reconnectAttempts = 0;
    const [oldPeer, oldPending] = [net.peer, net.pending];
    net.peer = net.pending = null;
    dropConn();
    for (const each of [oldPeer, oldPending]) {
      try {
        each?.destroy();
      } catch {}
    }
  };

  const newGameState = (n) => {
    net.lastReaction = -Infinity;
    clearTimeout(net.reactionTimer);
    return { game: n, moves: [], reactionLog: [], reactionCooling: false, askedRematch: false, friendAsked: false };
  };

  const begin = (role, phase) => {
    release();
    net.scored = -1;
    set({
      role, phase, error: "", canRetry: true, code: "", friendLeft: false, friendReactions: false,
      scores: emptyScore, ...newGameState(0), skipScore: true,
    });
    return ++net.session;
  };

  const fail = (id, message, retry = true) => {
    if (id !== net.session) return;
    release();
    net.session++; // so a peer that's still opening gets discarded
    set({ error: message, canRetry: retry, phase: "error" });
  };

  // Brings a host's dropped broker connection back, with a growing pause between tries.
  // The same peer keeps its id, so the link that was shared stays good.
  const reconnect = (id, target) => {
    if (net.reconnectTimer || id !== net.session || target !== net.peer || target.destroyed || s.phase !== "waiting") return;
    if (net.reconnectAttempts >= RECONNECT_ATTEMPTS) return fail(id, ERRORS.server);
    net.reconnectTimer = setTimeout(
      () => {
        net.reconnectTimer = 0;
        if (id !== net.session || target !== net.peer || target.destroyed) return;
        try {
          target.reconnect();
        } catch {}
      },
      RECONNECT_BASE_MS * 2 ** net.reconnectAttempts++,
    );
  };

  // Once a friend is connected the broker is no longer needed, so losing it then is harmless
  const startHeartbeat = (id, from) => {
    stopHeartbeat();
    net.lastHeard = Date.now();
    net.heartbeat = setInterval(() => {
      if (id !== net.session || from !== net.conn) return stopHeartbeat();
      if (Date.now() - net.lastHeard > SILENCE_MS) return gone(id, from);
      send(messages.ping());
    }, PING_MS);
  };

  const connected = (id, from) => {
    if (id !== net.session || from !== net.conn) return;
    set({ friendLeft: false });
    startHeartbeat(id, from);
    if (s.role === "host") {
      send(messages.hello({ features: ["reactions"], state: { moves: s.moves, game: s.game, scores: s.scores } }));
      set({ phase: "playing" });
    } else {
      // A guest waits for the host's hello, which says whether there's room and where the game is up to
      send(messages.hello({ features: ["reactions"] }));
    }
  };

  // The guest's side of the introduction. The host's game state is untrusted like everything else:
  // it's replayed from an empty board and rejected if any of it doesn't add up.
  const welcome = (id, message) => {
    if (message.version !== PROTOCOL_VERSION) return fail(id, ERRORS.version, false);
    // A state that was sent but is malformed comes through as null
    const state = message.state && checkState(message.state);
    if (message.state !== undefined && !state) {
      ignored("inconsistent game state");
      return fail(id, ERRORS.other);
    }
    clearTimeout(net.timer);
    const patch = { friendReactions: Boolean(message.features?.includes("reactions")), phase: "playing" };
    if (state) {
      // Already counted in the scores we were just given
      net.scored = getOutcome(cellsFrom(state.moves)) ? state.game : -1;
      Object.assign(patch, { moves: state.moves, game: state.game, scores: flipScores(state.scores), skipScore: true });
    }
    set(patch);
  };

  // The friend is gone. A host keeps the room open for them to come back (say, after a reload).
  const friendGone = (id) => {
    if (s.role === "host") {
      dropConn();
      set({ askedRematch: false, friendAsked: false, friendLeft: true, phase: "waiting" });
      if (net.peer?.disconnected) reconnect(id, net.peer);
    } else {
      release();
      set({ phase: "left" });
    }
  };

  const gone = (id, from) => {
    if (id !== net.session || from !== net.conn) return;
    if (s.phase === "playing") friendGone(id);
    else if (s.phase === "connecting") fail(id, ERRORS.timeout);
    else dropConn(); // the host is still waiting, so another friend can try
  };

  const receive = (id, from, data) => {
    if (id !== net.session || from !== net.conn) return;
    const message = decodeFrame(data);
    if (!message) return ignored("malformed");
    net.lastHeard = Date.now();
    if (message.type === "ping") return send(messages.pong());
    if (message.type === "pong") return;
    if (s.phase === "connecting") {
      if (message.type === "full") return fail(id, ERRORS.full, false);
      if (message.type === "hello") return welcome(id, message);
      return ignored(`${message.type} before hello`);
    }
    if (s.phase !== "playing") return;
    switch (message.type) {
      case "hello":
        if (message.version !== PROTOCOL_VERSION) return fail(id, ERRORS.version, false);
        set({ friendReactions: Boolean(message.features?.includes("reactions")) });
        break;
      case "reaction":
        if (!s.friendReactions || message.game !== s.game || Date.now() - net.lastReaction < REACTION_COOLDOWN_MS) return;
        net.lastReaction = Date.now();
        showReaction(message.kind, "Friend");
        break;
      case "move": {
        const check = checkMove(message, { cells: cells(), sender: other(myMark()), seq: s.moves.length });
        if (!check.ok) return ignored(check.reason);
        playSound("place");
        set({ moves: [...s.moves, check.index] });
        break;
      }
      case "rematch":
        if (!result()) return ignored("rematch before the game ended");
        // We both asked at once, so that's agreement
        if (s.askedRematch) {
          send(messages.rematchAccept());
          set(newGameState(s.game + 1));
        } else {
          set({ friendAsked: true });
        }
        break;
      case "rematch-accept":
        if (!result() || !s.askedRematch) return ignored("unexpected rematch-accept");
        set(newGameState(s.game + 1));
        break;
      case "bye":
        friendGone(id);
        break;
      default:
        // Hellos and the like only mean something at the start
        ignored(`unexpected ${message.type}`);
    }
  };

  const attach = (id, from) => {
    net.conn = from;
    from.on("data", (data) => receive(id, from, data));
    from.on("close", () => gone(id, from));
    from.on("error", () => gone(id, from));
    if (from.open) connected(id, from);
    else from.on("open", () => connected(id, from));
  };

  const brokerFailed = (id, from, failure) => {
    if (id !== net.session || from !== net.peer) return;
    // A host's room is only findable while the broker knows about it, so retry before giving up
    if (s.role === "host" && s.phase === "waiting" && BROKER_ERRORS.has(failure?.type)) return reconnect(id, from);
    // Once a friend is connected the data channel is direct and doesn't need the broker
    if (s.phase === "connecting" || s.phase === "waiting") fail(id, errorFor(failure));
  };

  const brokerLost = (id, from) => {
    // destroy() emits this too, before it marks the peer destroyed, so check that we still want it
    if (id !== net.session || from !== net.peer || from.destroyed) return;
    if (s.role === "host" && s.phase === "waiting") reconnect(id, from);
  };

  const openPeer = (Peer, wantedId, id) =>
    new Promise((resolve, reject) => {
      const next = wantedId ? new Peer(wantedId) : new Peer();
      net.pending = next;
      let opened = false;
      next.on("open", () => {
        if (opened) {
          // Back from a reconnect
          if (id === net.session && next === net.peer) net.reconnectAttempts = 0;
          return;
        }
        opened = true;
        if (net.pending === next) net.pending = null;
        resolve(next);
      });
      next.on("error", (failure) => {
        if (opened) return brokerFailed(id, next, failure);
        if (net.pending === next) net.pending = null;
        next.destroy();
        reject(failure);
      });
      next.on("disconnected", () => opened && brokerLost(id, next));
    });

  async function host() {
    const id = begin("host", "creating");
    net.timer = setTimeout(() => fail(id, ERRORS.server), CONNECT_TIMEOUT_MS);
    try {
      const Peer = await loadPeer();
      if (id !== net.session) return;
      let next;
      for (let attempt = 0; !next; attempt++) {
        const code = makeRoomCode();
        try {
          next = await openPeer(Peer, ROOM_PREFIX + code, id);
          if (id === net.session) set({ code });
        } catch (failure) {
          // Somebody else has that id, so roll again
          if (failure?.type !== "unavailable-id" || attempt >= ID_RETRIES) throw failure;
        }
        if (id !== net.session) {
          next?.destroy();
          return;
        }
      }
      clearTimeout(net.timer);
      net.peer = next;
      next.on("connection", (incoming) => {
        if (id !== net.session || incoming.serialization !== SERIALIZATION) return incoming.close();
        if (net.conn || s.phase !== "waiting") return turnAway(incoming);
        attach(id, incoming);
      });
      set({ phase: "waiting" });
    } catch (failure) {
      fail(id, errorFor(failure));
    }
  }

  async function join(raw) {
    const id = begin("guest", "connecting");
    const code = parseRoomCode(raw);
    if (!code) return fail(id, ERRORS.badLink, false);
    set({ code });
    net.timer = setTimeout(() => fail(id, ERRORS.timeout), CONNECT_TIMEOUT_MS);
    try {
      const Peer = await loadPeer();
      if (id !== net.session) return;
      const next = await openPeer(Peer, undefined, id);
      if (id !== net.session) return next.destroy();
      net.peer = next;
      attach(id, next.connect(peerId(code), { reliable: true, serialization: SERIALIZATION }));
    } catch (failure) {
      fail(id, errorFor(failure));
    }
  }

  const dropRoomParam = () => {
    if (!params.has("room")) return;
    const next = new URLSearchParams(params);
    next.delete("room");
    setParams(next, { replace: true });
  };

  const createOwn = () => {
    dropRoomParam();
    host();
  };

  const joinWithCode = (event) => {
    event.preventDefault();
    const code = parseRoomCode(s.typedCode);
    set({ badCode: !code });
    if (!code) return;
    if (room === code) join(code);
    else {
      const next = new URLSearchParams(params);
      next.set("room", code);
      setParams(next, { replace: true });
    }
  };

  const leave = () => {
    send(messages.bye());
    release();
    net.session++;
    clearTimeout(net.reactionTimer);
  };

  // A link with ?room= joins that game as soon as the page opens
  useEffect(() => {
    inReact++;
    try {
      if (room) join(room);
    } finally {
      inReact--;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);

  useEffect(() => {
    const hangUp = () => send(messages.bye());
    window.addEventListener("pagehide", hangUp);
    return () => {
      window.removeEventListener("pagehide", hangUp);
      inReact++;
      try {
        leave();
      } finally {
        inReact--;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const play = (index) => {
    if (!myTurn() || cells()[index]) return;
    send(messages.move(index, s.moves.length));
    playSound("place");
    set({ moves: [...s.moves, index] });
  };

  const requestRematch = () => {
    if (!result()) return;
    set({ askedRematch: true });
    send(messages.rematch());
  };

  const acceptRematch = () => {
    if (!result()) return;
    send(messages.rematchAccept());
    set(newGameState(s.game + 1));
  };

  const r = result();
  const mine = myMark();
  const board = cells();
  const winLine = (() => {
    const line = r?.line;
    if (!line?.length) return null;
    const [x1, y1] = centre(line[0]);
    const [x2, y2] = centre(line[2]);
    // Run the stroke a little past the outer cells' centres
    const dx = (x2 - x1) * 0.18;
    const dy = (y2 - y1) * 0.18;
    return { x1: x1 - dx, y1: y1 - dy, x2: x2 + dx, y2: y2 + dy, mark: r.player };
  })();
  const shareLabel = typeof navigator !== "undefined" && navigator.share ? "Share link" : "Copy link";
  const retry = () => (s.role === "guest" ? join(room) : host());
  const inGame = s.phase === "playing" || s.phase === "left";
  const isMyTurn = myTurn();

  let status;
  if (s.phase === "left") status = "Your friend left";
  else if (r?.early) status = "Draw. Nobody can win from here.";
  else if (r && !r.player) status = "It's a draw!";
  else if (r) status = r.player === mine ? "You win! 🎉" : "Your friend wins";
  else if (isMyTurn) status = "Your turn";
  else status = "Waiting for your friend…";

  let note;
  if (s.phase === "left") note = null;
  else if (s.friendAsked && r) note = "Your friend wants a rematch";
  else if (s.askedRematch && r) note = "Rematch requested…";
  else note = <>You play <span className={`mark-${mine}`}>{mine}</span></>;

  return (
    <div className={`ttt ttto${inGame ? " fs-wide" : ""}`}>
      {!inGame ? (
        <div className="ttto-panel">
          {s.phase === "lobby" && (
            <>
              <h2 className="ttto-heading">Play a friend online</h2>
              <p className="ttto-text">Create a game, send your friend the link, and play on separate devices.</p>
              <button className="btn primary" onClick={host}>Create game</button>
              <form className="ttto-join" onSubmit={joinWithCode} noValidate>
                <label className="ttto-code-label" htmlFor="ttto-join-code">Join with code</label>
                <div className="ttto-share">
                  <input
                    id="ttto-join-code"
                    className="ttto-link ttto-join-input"
                    value={s.typedCode}
                    onChange={(e) => set({ typedCode: e.currentTarget.value })}
                    maxLength={20}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="e.g. abc234"
                    aria-invalid={s.badCode}
                    aria-describedby={s.badCode ? "ttto-join-error" : undefined}
                  />
                  <button className="btn" type="submit">Join</button>
                </div>
                {s.badCode && (
                  <p className="ttto-join-error" id="ttto-join-error" role="alert">
                    That doesn't look like a game code.
                  </p>
                )}
              </form>
            </>
          )}
          {s.phase === "creating" && <p className="ttto-text" role="status">Setting up your game…</p>}
          {s.phase === "waiting" && (
            <>
              <h2 className="ttto-heading">{s.friendLeft ? "Your friend left" : "Share this link"}</h2>
              {s.friendLeft && <p className="ttto-text" role="status">They can rejoin with the same link.</p>}
              <div className="ttto-share">
                <input className="ttto-link" readOnly value={link()} aria-label="Game link" onFocus={(e) => e.currentTarget.select()} />
                <button className="btn primary" onClick={() => shareResult(link())}>{shareLabel}</button>
              </div>
              <p className="ttto-code-label">Or tell them the code</p>
              <p className="ttto-code">{s.code}</p>
              <p className="ttto-waiting" aria-live="polite">Waiting for your friend to join…</p>
            </>
          )}
          {s.phase === "connecting" && <p className="ttt-status ttt-thinking" role="status">Connecting</p>}
          {s.phase === "error" && (
            <>
              <h2 className="ttto-heading">Couldn't connect</h2>
              <p className="ttto-text" role="alert">{s.error}</p>
              <div className="ttt-actions">
                {s.canRetry && <button className="btn primary" onClick={retry}>Try again</button>}
                {s.role === "guest" && <button className="btn" onClick={createOwn}>Create your own game</button>}
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="fs-side">
          <div className="ttt-scoreboard" aria-label="Score">
            <div className={`ttt-score${s.scores.you > s.scores.friend ? " leading" : ""}`}>
              <span className="ttt-score-label">You</span>
              <span className="ttt-score-value">{s.scores.you}</span>
            </div>
            <div className="ttt-score">
              <span className="ttt-score-label">Draws</span>
              <span className="ttt-score-value">{s.scores.draws}</span>
            </div>
            <div className={`ttt-score${s.scores.friend > s.scores.you ? " leading" : ""}`}>
              <span className="ttt-score-label">Friend</span>
              <span className="ttt-score-value">{s.scores.friend}</span>
            </div>
          </div>

          <p className="ttt-status" aria-live="polite">{status}</p>
          <p className="ttto-note" aria-live="polite">{note}</p>

          </div>

          <div className="fs-fit">
          <div className="ttt-board-wrap" style={{ "--ttt-n": 3 }}>
            <div
              className={`ttt-board${r?.early ? " dead-draw" : ""}`}
              ref={boardRef}
              role="group"
              aria-label="Game board"
              aria-busy={s.phase === "playing" && !r && !isMyTurn}
            >
              {board.map((cell, index) => (
                <button
                  key={index}
                  className={[
                    "ttt-cell",
                    cell ? `mark-${cell}` : "empty",
                    r?.line?.includes(index) && "winning",
                    s.moves.at(-1) === index && "ttto-latest",
                  ].filter(Boolean).join(" ")}
                  onClick={() => play(index)}
                  disabled={Boolean(cell || !isMyTurn)}
                  aria-label={`Row ${Math.floor(index / 3) + 1}, column ${(index % 3) + 1}: ${cell || "empty"}`}
                >
                  {cell && <Mark v={cell} />}
                </button>
              ))}
            </div>
            {winLine && (
              <svg className="ttt-win-line" viewBox="0 0 300 300" aria-hidden="true">
                <line className={`stroke-${winLine.mark}`} style={{ strokeWidth: "10px" }} pathLength="1" x1={winLine.x1} y1={winLine.y1} x2={winLine.x2} y2={winLine.y2} />
              </svg>
            )}
          </div>

          </div>

          <div className="fs-side">
          <div className="ttt-actions">
            {s.phase === "left" ? (
              <button className="btn primary" onClick={createOwn}>Create a new game</button>
            ) : r && s.friendAsked ? (
              <button className="btn primary" onClick={acceptRematch}>Accept rematch</button>
            ) : r ? (
              <button className="btn primary" onClick={requestRematch} disabled={s.askedRematch}>
                {s.askedRematch ? "Waiting…" : "Rematch"}
              </button>
            ) : null}
            <SoundToggle />
          </div>

          <div className="ttto-reactions">
            <p className="ttto-reaction-heading">A little table talk</p>
            <div className="ttto-reaction-buttons" role="group" aria-label="Send a quick reaction">
              {REACTIONS.map((reaction) => (
                <button
                  key={reaction.id}
                  className="btn small"
                  onClick={() => react(reaction.id)}
                  disabled={s.phase !== "playing" || !s.friendReactions || s.reactionCooling}
                  aria-label={`Send ${reaction.label}`}
                  title={reaction.label}
                >
                  <span aria-hidden="true">{reaction.icon}</span>
                  <span>{reaction.label}</span>
                </button>
              ))}
            </div>
            <p className="ttto-reaction-status" role="status">
              {s.reactionLog.length
                ? `${s.reactionLog.at(-1).from}: ${s.reactionLog.at(-1).label}`
                : s.friendReactions
                  ? "Send a hello, celebrate a move, or say good game."
                  : "Reactions become available when both players use this version."}
            </p>
            <div className="ttto-reaction-bubbles" aria-hidden="true">
              {s.reactionLog.map((reaction) => (
                <span key={reaction.token} className={reaction.from === "You" ? "mine" : undefined}>
                  {reaction.icon} {reaction.from}: {reaction.label}
                </span>
              ))}
            </div>
          </div>

          <details className="ttto-move-log">
            <summary>Move log · {s.moves.length} moves</summary>
            {s.moves.length ? (
              <ol>
                {s.moves.map((index, step) => {
                  const mark = step % 2 === 0 ? "X" : "O";
                  return (
                    <li key={step} className={step === s.moves.length - 1 ? "latest" : undefined}>
                      <span className={`mark-${mark}`}>{mark}</span>
                      <strong>{mark === mine ? "You" : "Friend"}</strong>
                      <span>Row {Math.floor(index / 3) + 1}, column {(index % 3) + 1}</span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p>The first move will appear here.</p>
            )}
          </details>
          </div>
        </>
      )}

      <p className="ttto-privacy">Moves and reactions go directly between your browsers; a free PeerJS server only introduces you.</p>
    </div>
  );
}
