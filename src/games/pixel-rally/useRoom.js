import { useEffect, useRef, useState } from "react";
import { openRoom, roomCode } from "./room";
import { acceptFrame, applyInput, snapshot } from "./online";
import { Match } from "./engine";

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
  function leave() {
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
  function launch(room, target) {
    room.mine = room.theirs = false;
    room.axis = room.y = room.last = undefined;
    setReady(false);
    const sound = (key, pitch = 1) => {
      audio.sound(key, pitch);
      if (room.host)
        room.send({ type: "sound", key: key === "win" ? "lose" : key === "lose" ? "win" : key, pitch });
    };
    if (room.host) room.send({ type: "start", target });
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
    if (notify) r.send({ type: "pause" });
    show("pause");
  }
  function agree(r, action, local) {
    if (!r?.game) return;
    if (action === "resume" ? !r.game.paused : r.game.phase !== "done") return;
    if (local) {
      r.mine = true;
      setReady(true);
      r.send({ type: action });
    } else r.theirs = true;
    if (!r.mine || !r.theirs) return;
    if (action === "rematch") {
      if (r.host) launch(r, r.game.target);
      return;
    }
    r.mine = r.theirs = false;
    setReady(false);
    r.game.paused = false;
    show("play");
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
          m.type === "start" &&
          (!g || (g.phase === "done" && r.mine)) &&
          Number.isInteger(m.target) &&
          m.target >= 1 &&
          m.target <= 100
        ) {
          launch(r, m.target);
          return;
        }
        if (!g) return;
        if (m.type === "pause") {
          hold(false);
          return;
        }
        if (m.type === "resume" || m.type === "rematch") {
          agree(r, m.type, false);
          return;
        }
        if (host) {
          if (m.type === "skip" && g.phase === "replay" && !g.paused) g.skip();
          else applyInput(g, m);
        } else if (m.type === "frame") {
          if (!acceptFrame(g, m)) return fail("Incompatible match data. Refresh both games and try again.");
          if (g.phase === "done") {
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
    start: () => launch(ref.current, prefs.target),
    agree: (action) => agree(ref.current, action, true),
  };
}
