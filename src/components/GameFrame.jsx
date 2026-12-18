import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { countPlay, useBestScore } from "../lib/progress";
import { load, save } from "../lib/storage";
import FpsMeter from "./FpsMeter.jsx";
import { GameIcon } from "./GameArt.jsx";

// Shared chrome for every game: title, best score, how-to and fullscreen.
// Games receive `onScore(score)` and report each finished round.
export default function GameFrame({ game }) {
  const frameRef = useRef(null);
  const [showHelp, setShowHelp] = useState(false);
  const [best, report] = useBestScore(game.id, game.score?.order);
  const [record, setRecord] = useState(false);
  const [showFps, setShowFps] = useState(() => load("show-fps", false));
  const toggleFps = () =>
    setShowFps((v) => {
      save("show-fps", !v);
      return !v;
    });
  const Game = game.component;

  useEffect(() => {
    countPlay(game.id);
    document.title = `${game.title} · Semi-Addicting Games`;
    return () => {
      document.title = "Semi-Addicting Games";
    };
  }, [game]);

  const onScore = useCallback(
    (score) => {
      if (report(score)) {
        setRecord(true);
        setTimeout(() => setRecord(false), 2500);
      }
    },
    [report],
  );

  // Real fullscreen where the browser allows it on an element (desktop,
  // Android, iPad). iPhone Safari and Chrome only allow it for <video>, so
  // there the frame fills the screen with CSS instead ("full" mode).
  const [full, setFull] = useState(false);
  const nativeFull = typeof document !== "undefined" && document.fullscreenEnabled;

  useEffect(() => {
    if (!nativeFull) return;
    const sync = () => setFull(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [nativeFull]);

  useEffect(() => {
    if (!full || nativeFull) return;
    const root = document.documentElement;
    root.classList.add("sag-full");
    window.scrollTo(0, 0);
    const onKey = (e) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    return () => {
      root.classList.remove("sag-full");
      window.removeEventListener("keydown", onKey);
    };
  }, [full, nativeFull]);

  // A phone's on-screen keyboard covers the bottom of the screen without
  // shrinking the page. While it is up the frame gets "kb-open", and in CSS
  // fullscreen the frame follows the part of the screen left above it, so iOS
  // has no reason to pan the page around to show the focused text box.
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !matchMedia("(hover: none)").matches) return;
    const frame = frameRef.current;
    const cssFull = full && !nativeFull;
    const sync = () => {
      setKeyboard(vv.height < window.innerHeight * 0.8);
      if (!cssFull || !frame) return;
      frame.style.top = `${vv.offsetTop}px`;
      frame.style.height = `${vv.height}px`;
    };
    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
      if (frame) frame.style.top = frame.style.height = "";
    };
  }, [full, nativeFull]);

  const toggleFullscreen = () => {
    if (!nativeFull) return setFull((f) => !f);
    if (document.fullscreenElement) document.exitFullscreen();
    else frameRef.current?.requestFullscreen?.().catch(() => setFull(true));
  };

  return (
    <section className={`frame${full && !document.fullscreenElement ? " is-full" : ""}${keyboard ? " kb-open" : ""}`} ref={frameRef} aria-label={game.title}>
      <div className="frame-bar">
        <h1>
          <GameIcon game={game} size={full ? 26 : 36} /> {game.title}
        </h1>
        {game.score && (
          <span className="frame-best" aria-live="polite">
            {game.score.label}: <strong>{best == null ? "—" : game.score.format ? game.score.format(best) : best}</strong>
            {record && <strong style={{ color: "var(--good)" }}> · New record!</strong>}
          </span>
        )}
        <div className="frame-actions">
          <button className="btn small" aria-expanded={showHelp} onClick={() => setShowHelp((s) => !s)}>
            {full ? "Help" : "How to play"}
          </button>
          <button className="btn small" aria-pressed={full} aria-label={full ? "Exit fullscreen" : "Fullscreen"} onClick={toggleFullscreen}>
            {full ? "✕ Exit" : "Fullscreen"}
          </button>
          <button className="btn small" aria-pressed={showFps} title="Show frames per second" onClick={toggleFps}>
            FPS
          </button>
        </div>
      </div>
      {showHelp && (
        <div className="howto">
          <ul>{game.howTo.map((line) => <li key={line}>{line}</li>)}</ul>
        </div>
      )}
      <div className="frame-stage">
        {showFps && <FpsMeter />}
        <Suspense fallback={<p className="muted" style={{ textAlign: "center" }}>Inserting coin…</p>}>
          <Game onScore={onScore} best={best} />
        </Suspense>
      </div>
    </section>
  );
}
