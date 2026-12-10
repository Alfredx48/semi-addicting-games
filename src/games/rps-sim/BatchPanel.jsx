import { useEffect, useMemo, useRef, useState } from "react";
import Segmented from "../../components/Segmented.jsx";
import { toast } from "../../lib/toast";
import { BATCH_DT, createGame, insights, MAX_RUNS, summarize } from "./batch";
import { CLASSIC, countTypes, EMOJI } from "./simulation";

const DEFAULT_RUNS = 20;
const DEFAULT_SPEED = 4;
const FRAME_BUDGET = 12; // ms of simulating per animation frame
const STEPS_PER_CALL = 50;
const MAX_FRAME_SECONDS = 1 / 30;
const HOLD_MS = 700; // how long a finished game stays on the board when watching
const MAX_HOLD_SPEED = 4; // faster than this and the pause would drag, so skip it
const LARGE_GAME = 300; // pieces per game, above which a big batch takes minutes
const SPEED_OPTIONS = [1, 4, 16, 64].map((value) => ({ value, label: `${value}×` }));

const seconds = (value) => (Number.isFinite(value) ? `${value.toFixed(1)}s` : "–");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const emoji = (type) => (type ? EMOJI[type] : "–");

// Runs lots of headless games in the background and summarises who tends to win. When
// watching, `drawBoard(entities)` paints each frame and `onWatchChange(state)` gets
// { index, total, counts, holding, lastWinner, rules }, or null when nothing is being watched.
export default function BatchPanel({ count, rules = CLASSIC, sim, custom, boardSize, onStart, drawBoard, onWatchChange, onRunningChange }) {
  const frame = useRef(0);
  const reporting = useRef(false);
  const records = useRef([]);
  const played = useRef({ rules: CLASSIC, custom: false });
  const [runs, setRuns] = useState(DEFAULT_RUNS);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState(null); // { records, partial, rules, custom }
  const [watching, setWatching] = useState(false);
  const [speed, setSpeed] = useState(DEFAULT_SPEED);
  const live = useRef({});
  live.current = { watching, speed, onWatchChange, drawBoard };
  const summary = useMemo(() => (result ? summarize(result.records, result.rules) : null), [result]);

  useEffect(() => onRunningChange?.(running), [running, onRunningChange]);

  const report = (state) => {
    reporting.current = true;
    live.current.onWatchChange?.(state);
  };
  const clearReport = () => {
    if (!reporting.current) return;
    reporting.current = false;
    live.current.onWatchChange?.(null);
  };
  const stop = () => {
    cancelAnimationFrame(frame.current);
    setRunning(false);
    clearReport();
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const cancel = () => {
    stop();
    setResult(records.current.length ? { records: [...records.current], partial: true, ...played.current } : null);
  };

  const changeRuns = (e) => {
    const value = parseInt(e.target.value, 10);
    if (Number.isNaN(value)) return;
    if (value > MAX_RUNS) toast(`The most you can run at once is ${MAX_RUNS}.`, "error");
    setRuns(Math.min(MAX_RUNS, Math.max(1, value)));
  };

  const run = () => {
    onStart?.();
    stop();
    const total = runs;
    const { width, height } = boardSize();
    played.current = { rules, custom };
    const options = { countPerType: count, width, height, rules, ...sim };
    records.current = [];
    let game = createGame(options);
    let last = null;
    let carry = 0;
    let held = null; // { record, until } while a finished game stays on the board

    setResult(null);
    setProgress({ done: 0, total });
    setRunning(true);

    // True once the last game is in
    const commit = (record) => {
      records.current.push(record);
      if (records.current.length === total) {
        setResult({ records: records.current, partial: false, ...played.current });
        setRunning(false);
        clearReport();
        return true;
      }
      game = createGame(options);
      carry = 0;
      return false;
    };

    const headlessFrame = () => {
      const deadline = performance.now() + FRAME_BUDGET;
      do {
        const record = game.advance(STEPS_PER_CALL);
        if (record && commit(record)) return true;
      } while (performance.now() < deadline);
      return false;
    };

    const watchFrame = (time, elapsed) => {
      const sp = live.current.speed;
      if (held && time >= held.until) {
        const { record } = held;
        held = null;
        if (commit(record)) return true;
      }
      if (!held) {
        carry += (sp * Math.min(elapsed, MAX_FRAME_SECONDS)) / BATCH_DT;
        const steps = Math.floor(carry);
        carry -= steps;
        const record = steps > 0 ? game.advance(steps) : null;
        if (record) {
          if (sp <= MAX_HOLD_SPEED) held = { record, until: time + HOLD_MS };
          else if (commit(record)) return true;
        }
      }
      live.current.drawBoard?.(game.entities);
      report({
        index: records.current.length + 1,
        total,
        counts: countTypes(game.entities, rules),
        rules,
        holding: !!held,
        lastWinner: held?.record.winner ?? null,
      });
      return false;
    };

    const tick = (time) => {
      const elapsed = last === null ? 0 : (time - last) / 1000;
      last = time;
      if (live.current.watching) {
        if (watchFrame(time, elapsed)) return;
      } else {
        clearReport();
        if (held) {
          const { record } = held;
          held = null;
          if (commit(record)) return;
        }
        if (headlessFrame()) return;
      }
      setProgress({ done: records.current.length, total });
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  // e.g. "Lizard-Spock rules and custom sandbox settings", or null for a plain classic game
  const playedUnder = () => {
    const showRules = result.rules.id !== "classic" || rules !== result.rules;
    const parts = [showRules && `${result.rules.name} rules`, result.custom && "custom sandbox settings"].filter(Boolean);
    return parts.length ? parts.join(" and ") : null;
  };
  const pieces = typeof count === "number" ? count * rules.types.length : Object.values(count).reduce((a, b) => a + b, 0);
  const percent = (type) => Math.round((summary.winRate[type] || 0) * 100);

  return (
    <section className="rps-batch" aria-labelledby="rps-batch-title">
      <h2 id="rps-batch-title" className="rps-batch-title">Simulate many</h2>
      <p className="rps-muted">Run up to {MAX_RUNS} games in the background and see who tends to win, and why.</p>
      <div className="rps-row">
        <label className="rps-number">
          Simulations
          <input type="number" min="1" max={MAX_RUNS} value={runs} disabled={running} onChange={changeRuns} />
        </label>
        {running ? (
          <button className="btn small" onClick={cancel}>Cancel</button>
        ) : (
          <button className="btn small primary" onClick={run}>Run</button>
        )}
        <label className="rps-check">
          <input type="checkbox" checked={watching} onChange={(e) => setWatching(e.target.checked)} />
          Watch the games
        </label>
        {watching && <Segmented label="Watch speed" options={SPEED_OPTIONS} value={speed} onChange={setSpeed} />}
      </div>

      {pieces > LARGE_GAME && !running && (
        <p className="rps-warning" role="note">
          {pieces} pieces per game is a lot. Every game is slow to settle, so a batch this size can take minutes.
        </p>
      )}

      {running && (
        <div className="rps-progress">
          <div className="rps-track" role="progressbar" aria-label="Simulation progress" aria-valuemin="0" aria-valuemax={progress.total} aria-valuenow={progress.done}>
            <span style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
          </div>
          <p>Simulating {progress.done} / {progress.total}…</p>
        </div>
      )}

      {summary && (
        <div className="rps-results" aria-live="polite">
          <p className="rps-muted">
            {result.partial ? `Partial results: ${plural(summary.runs, "run")} finished before you cancelled.` : `Results from ${plural(summary.runs, "run")}.`}
            {playedUnder() && ` Played with ${playedUnder()}.`}
          </p>
          <ul className="rps-bars" aria-label="Win share">
            {result.rules.types.map((type) => (
              <li key={type} className={summary.leader === type ? "leader" : undefined}>
                <span className="rps-bar-name">{EMOJI[type]} {result.rules.label[type]}</span>
                <span className="rps-bar">
                  <span style={{ width: `${percent(type)}%`, background: result.rules.color[type] }} />
                </span>
                <span className="rps-bar-value">{plural(summary.wins[type], "win")} · {percent(type)}%</span>
              </li>
            ))}
          </ul>
          <dl className="rps-tiles">
            <div><dt>Avg length</dt><dd>{seconds(summary.duration.mean)}</dd></div>
            <div><dt>Fastest</dt><dd>{summary.fastest ? `${seconds(summary.fastest.duration)} ${emoji(summary.fastest.winner)}` : "–"}</dd></div>
            <div><dt>Slowest</dt><dd>{summary.slowest ? `${seconds(summary.slowest.duration)} ${emoji(summary.slowest.winner)}` : "–"}</dd></div>
            <div><dt>Avg lead changes</dt><dd>{summary.avgLeadChanges.toFixed(1)}</dd></div>
            <div><dt>Comebacks</dt><dd>{summary.comebacks}</dd></div>
            {summary.draws > 0 && <div><dt>Draws</dt><dd>{summary.draws}</dd></div>}
          </dl>
          <div className="rps-insights">
            <h3 className="rps-label">Insights</h3>
            <ul>{insights(summary).map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
          <details className="rps-runs">
            <summary>Every run</summary>
            <div className="rps-table">
              <table>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Winner</th>
                    <th scope="col">Length</th>
                    <th scope="col">First out</th>
                    <th scope="col">Halfway leader</th>
                    <th scope="col">Winner's low point</th>
                  </tr>
                </thead>
                <tbody>
                  {result.records.map((record, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>{record.winner ? emoji(record.winner) : "Draw"}</td>
                      <td>{seconds(record.duration)}</td>
                      <td>{emoji(record.firstEliminated)}</td>
                      <td>{emoji(record.leaderAtHalf)}</td>
                      <td>{record.winnerMin ?? "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </section>
  );
}
