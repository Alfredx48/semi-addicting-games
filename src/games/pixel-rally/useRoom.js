import { useEffect, useRef, useState } from "react";
import { openRoom, roomCode } from "./room";
import { acceptFrame, applyInput, snapshot } from "./online";
import { Match } from "./engine";
import { courtView } from "./ReadyPanel";

const sounds = new Set([
  "hit",
  "tick",
  "boost",
  "serve",
  "goal",
  "wall",
  "post",
  "item",
  "milestone",
  "rare",
  "expire",
  "win",
  "lose",
]);
export function useRoom(prefs, audio, setGame, show) {
  const ref = useRef(null);
  const [status, setStatus] = useState("");
  const [code, setCode] = useState(() => roomCode(new URLSearchParams(location.search).get("room")) || "");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [check, setCheck] = useState(null);
  function leave() {
    setCheck(null);
    ref.current?.stop();
    ref.current = null;
    setStatus("");
    setReady(false);
    setError("");
    const url = new URL(location.href);
    if (url.searchParams.has("room")) {
      url.searchParams.delete("room");
      history.replaceState(history.state, "", url);
    }
  }
  useEffect(() => {
    const close = () => ref.current?.stop();
    const restore = (e) => {
      if (e.persisted && ref.current) fail("Room closed. Join again to play.");
    };
    window.addEventListener("pagehide", close);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", close);
      window.removeEventListener("pageshow", restore);
      close();
    };
  }, []);
  function fail(reason) {
    leave();
    setGame(null);
    setError(reason);
    show("online");
  }
  // The host owns the match clock. Each pause or new match starts a fresh
  // check so delayed Ready packets cannot authorize the next game.
  function prepare(r, target, resume = false) {
    const round = (r.round ?? 0) + 1;
    r.round = round;
    r.check = { round, target, resume, mine: null, theirs: null };
    setCheck(r.check);
    setReady(false);
    if (!resume) {
      r.game = null;
      setGame(null);
      show("ready");
      if (r.host) r.send({ type: "prepare", target, round });
    }
  }
  function commit(r) {
    const { resume, target, round, mine } = r.check;
    r.check = null;
    setCheck(null);
    if (resume) {
      r.game.paused = false;
      show("play");
    } else launch(r, target);
    if (r.host) r.send({ type: "start", round });
    // A guest might rotate while the host's final confirmation is in flight.
    if (mine !== "ready" || courtView() !== "landscape") hold();
  }
  function report(state, remote = false) {
    const r = ref.current;
    const current = r?.check;
    if (!current) return;
    const key = remote ? "theirs" : "mine";
    if (current[key] === state) return;
    if (
      state === "ready" &&
      (current[key] !== "landscape" || !["landscape", "ready"].includes(current[remote ? "mine" : "theirs"]))
    )
      return;
    const next = { ...current, [key]: state };
    if (!remote && state === "ready") next.confirmed = true;
    if (!["landscape", "ready"].includes(state)) {
      if (next.mine === "ready") next.mine = "landscape";
      if (next.theirs === "ready") next.theirs = "landscape";
    }
    r.check = next;
    setCheck(next);
    if (!remote) r.send({ type: "view", round: next.round, state });
    if (r.host && r.check === next && next.mine === "ready" && next.theirs === "ready") {
      if (courtView() === "landscape") commit(r);
      else report(courtView());
    }
  }
  function launch(room, target) {
    room.mine = room.theirs = false;
    room.axis = room.y = room.last = undefined;
    setReady(false);
    const sound = (key, pitch = 1) => {
      audio.sound(key, pitch);
      if (room.host && room.game)
        room.send({ type: "sound", key: key === "win" ? "lose" : key === "lose" ? "win" : key, pitch });
    };
    const g = new Match(
      "online",
      room.host ? prefs : { ...prefs, enabled: [] },
      room.host ? sound : () => {},
      () => {
        room.send(snapshot(g));
        show("results");
      },
    );
    room.game = g;
    g.guest = !room.host;
    g.target = target;
    if (g.guest) {
      audio.sound("tick");
      g.options = prefs; // local presentation settings, no local wave generation
      g.tap = () => room.send({ type: "boost" });
      g.skip = () => room.send({ type: "skip" });
    }
    setGame(g);
    show("play");
  }
  function hold(notify = true) {
    const r = ref.current;
    if (!r?.game || r.game.paused || r.game.phase === "done") return;
    r.game.paused = true;
    r.game.resetInput?.();
    r.axis = undefined;
    r.mine = r.theirs = false;
    setReady(false);
    prepare(r, r.game.target, true);
    if (notify) r.send({ type: "pause" });
    show("pause");
  }
  function rematch(r, local) {
    if (r?.game?.phase !== "done") return;
    if (local) {
      r.mine = true;
      setReady(true);
      r.send({ type: "rematch" });
    } else r.theirs = true;
    if (r.host && r.mine && r.theirs) prepare(r, r.game.target);
  }
  function connect(host) {
    const id = host ? null : roomCode(code);
    if (!host && !id) {
      setError("Enter the six-character room code.");
      return;
    }
    leave();
    show("online");
    setStatus("connecting");
    const r = openRoom(id, {
      waiting(value) {
        setCode(value);
        setStatus("waiting");
      },
      connected() {
        setStatus("connected");
      },
      error: fail,
      receive(m) {
        const g = r.game;
        if (
          !host &&
          m.type === "prepare" &&
          !r.check &&
          (!g || (g.phase === "done" && r.mine)) &&
          m.round === (r.round ?? 0) + 1 &&
          Number.isInteger(m.target) &&
          m.target >= 1 &&
          m.target <= 100
        ) {
          prepare(r, m.target);
          return;
        }
        if (r.check && m.round === r.check.round) {
          if (m.type === "view" && ["portrait", "landscape", "away", "counting", "ready"].includes(m.state))
            report(m.state, true);
          if (!host && m.type === "start" && r.check.confirmed) commit(r);
          return;
        }
        if (!g) return;
        if (m.type === "pause") {
          hold(false);
          return;
        }
        if (m.type === "rematch") {
          rematch(r, false);
          return;
        }
        if (host) {
          if (m.type === "skip" && g.phase === "replay" && !g.paused) g.skip();
          else applyInput(g, m);
        } else if (m.type === "frame") {
          if (!acceptFrame(g, m)) return fail("Incompatible match data. Refresh both games and try again.");
          if (g.phase === "done") {
            // A guest pause can cross the host's final frame. The finished
            // match takes precedence over that unacknowledged pause.
            if (r.check?.resume) {
              r.round--;
              r.check = null;
              setCheck(null);
            }
            setReady(false);
            show("results");
          }
        } else if (
          m.type === "sound" &&
          sounds.has(m.key) &&
          Number.isFinite(m.pitch) &&
          m.pitch > 0 &&
          m.pitch <= 4
        )
          audio.sound(m.key, m.pitch);
      },
    });
    ref.current = r;
  }
  return {
    ref,
    code,
    setCode,
    status,
    error,
    ready,
    leave,
    connect,
    hold,
    check,
    report,
    confirm: () => report(courtView() === "landscape" ? "ready" : courtView()),
    start: () => prepare(ref.current, prefs.target),
    rematch: () => rematch(ref.current, true),
  };
}
