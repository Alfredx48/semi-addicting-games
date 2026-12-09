import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { countPlay, useBestScore } from "../lib/progress";
import { GameIcon } from "./GameArt.jsx";

// Shared chrome for every game: title, best score, how-to, fullscreen and a
// link to rate it. Games receive `onScore(score)` and report each finished round.
export default function GameFrame({ game }) {
  const frameRef = useRef(null);
  const [showHelp, setShowHelp] = useState(false);
  const [best, report] = useBestScore(game.id, game.score?.order);
  const [record, setRecord] = useState(false);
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

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else frameRef.current?.requestFullscreen?.();
  };

  return (
    <section className="frame" ref={frameRef} aria-label={game.title}>
      <div className="frame-bar">
        <h1>
          <GameIcon game={game} size={36} /> {game.title}
        </h1>
        {game.score && (
          <span className="frame-best" aria-live="polite">
            {game.score.label}: <strong>{best == null ? "—" : game.score.format ? game.score.format(best) : best}</strong>
            {record && <strong style={{ color: "var(--good)" }}> · New record!</strong>}
          </span>
        )}
        <div className="frame-actions">
          <button className="btn small" aria-expanded={showHelp} onClick={() => setShowHelp((s) => !s)}>
            How to play
          </button>
          {document.fullscreenEnabled && (
            <button className="btn small" onClick={toggleFullscreen}>Fullscreen</button>
          )}
          <Link className="btn small" to={`/reviews?game=${game.id}`}>Rate it</Link>
        </div>
      </div>
      {showHelp && (
        <div className="howto">
          <ul>{game.howTo.map((line) => <li key={line}>{line}</li>)}</ul>
        </div>
      )}
      <div className="frame-stage">
        <Suspense fallback={<p className="muted" style={{ textAlign: "center" }}>Inserting coin…</p>}>
          <Game onScore={onScore} best={best} />
        </Suspense>
      </div>
    </section>
  );
}
