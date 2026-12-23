// Ported from the portfolio's SolidJS TicTacToe. The rules live in logic.js and
// orbit.js, copied unchanged with their tests; this file is the screen.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Segmented from "../../components/Segmented.jsx";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { shareResult } from "../../lib/share";
import { playSound } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import { cellsFromMoves, chooseMove, evaluateMoves, getOutcome, getResult, movesFromEvents, other, SIZES } from "./logic";
import { chooseEndlessMove, evaluateEndlessMoves } from "./endless";
import { chooseOrbitMove, orbitOutcome } from "./orbit";
import { difficultyLabel, resultText } from "./shareText";
import Mark from "./Mark.jsx";
import "./tictactoe.css";

const AI_DELAY_MS = 450; // long enough to feel like it's thinking
const CLEAR_DELAY_MS = 350; // matches the fade-out on the mark being cleared
const REPLAY_STEP_MS = 500;
const emptyScore = { a: 0, b: 0, draws: 0 };

// PeerJS and the online screen load only when someone picks Online
const OnlineTicTacToe = lazy(() => import("./online/OnlineTicTacToe.jsx"));

const MODES = [
  { value: "ai", label: "vs AI" },
  { value: "pvp", label: "2 Players" },
  { value: "online", label: "Online", title: "Play a friend on another device" },
];
// Only 3×3 can be solved, so on the bigger boards the top level is honestly just "Hard"
const difficulties = (size, rules) =>
  ["easy", "medium", "impossible"].map((value) => ({
    value,
    label: difficultyLabel(value, size, rules),
  }));
const BOARDS = SIZES.map((size) => ({
  value: size,
  label: `${size}×${size}`,
  title: size === 3 ? "Three in a row" : "Four in a row",
}));
const RULES = [
  { value: "classic", label: "Classic", title: "Draws end the game" },
  { value: "orbit", label: "Orbit", title: "The outer ring shifts clockwise after every two moves" },
  { value: "endless", label: "Endless", title: "Instead of a draw, the oldest mark is cleared until someone wins" },
];
const MARKS = [
  { value: "X", label: "Play X", title: "X moves first" },
  { value: "O", label: "Play O", title: "The AI moves first" },
];

// The win-line overlay's viewBox is 100 units per cell; this is the centre of cell i
const centre = (i, size) => [(i % size) * 100 + 50, Math.floor(i / size) * 100 + 50];

// Adds a placement, then (Orbit) shifts the ring after every second placement,
// unless that placement just won.
export function withPlacement(prev, index, mark, rules, size) {
  const next = [...prev, { type: "place", index, mark }];
  if (rules !== "orbit") return next;
  const placements = next.filter((e) => e.type === "place").length;
  const cells = cellsFromMoves(movesFromEvents(next), size);
  if (placements % 2 === 0 && !getResult(cells)?.player) next.push({ type: "orbit", size });
  return next;
}

export default function TicTacToe({ onScore }) {
  const [saved] = useState(() => load("ttt-settings", {}));
  const [params, setParams] = useSearchParams();
  // A shared game link (…?room=abc234) opens straight into Online
  const [mode, setMode] = useState(() => (params.get("room") ? "online" : saved.mode === "online" ? "ai" : (saved.mode ?? "ai")));
  const [difficulty, setDifficulty] = useState(saved.difficulty ?? "medium");
  const [human, setHuman] = useState(saved.human ?? "X");
  const [rules, setRules] = useState(saved.rules ?? "classic");
  const [size, setSize] = useState(SIZES.includes(saved.size) ? saved.size : 3);
  const [scores, setScores] = useState(() => load("ttt-scores", {}));
  // Everything that has happened this game: marks placed, marks cleared (Endless) and
  // ring shifts (Orbit). The board is derived from this, which makes undo and replay exact.
  const [events, setEvents] = useState([]);
  // null, or the replay of a finished game: how many events are on show, and whether it's paused
  const [replay, setReplay] = useState(null);
  const [hints, setHints] = useState(false);
  // Hints and undo are assists: a game that used them doesn't count toward your record
  const [hintsUsed, setHintsUsed] = useState(false);
  const [undoUsed, setUndoUsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [game, setGame] = useState(0);
  const [shake, setShake] = useState(false);
  const [matchGoal, setMatchGoal] = useState(0);
  const [matchScore, setMatchScore] = useState(emptyScore);
  const boardRef = useRef(null);
  const pauseRef = useRef(null);
  const replayRef = useRef(null);
  const scoredRef = useRef(null);

  const orbit = rules === "orbit";
  const endless = rules === "endless";
  const vsAi = mode === "ai";
  const aiMark = other(human);

  const moves = useMemo(() => movesFromEvents(events), [events]);
  const cleared = events.filter((e) => e.type === "clear").length;
  const placements = events.filter((e) => e.type === "place").length;
  const rotations = events.filter((e) => e.type === "orbit").length;
  // Endless clears marks, so counts can't tell whose turn it is, but the newest mark always survives
  const turn = moves.length ? other(moves.at(-1).mark) : "X";
  const cells = useMemo(() => cellsFromMoves(moves, size), [moves, size]);
  // Games are drawn as soon as nobody can win, not only when the board is full
  const outcome = useMemo(
    () => (orbit ? orbitOutcome(cells) : getOutcome(cells, turn)),
    [orbit, cells, turn],
  );
  // In Endless a draw doesn't end the game: the oldest mark is cleared instead (repeatedly if need be)
  const clearing = endless && outcome && !outcome.player;
  const result = clearing ? null : outcome;
  const aiNext = vsAi && !result && turn === aiMark;
  const aiTurn = aiNext && !outcome; // false while Endless is clearing a mark
  const matchWinner = !matchGoal ? null : matchScore.a >= matchGoal ? "a" : matchScore.b >= matchGoal ? "b" : null;

  // 3×3 keeps the plain keys, so each board size and rule set has its own tally
  const scoreKey = `${vsAi ? `ai-${difficulty}` : "pvp"}${endless ? "-endless" : orbit ? "-orbit" : ""}${size === 3 ? "" : `-${size}x${size}`}`;
  const score = scores[scoreKey] ?? emptyScore;

  // What's drawn on the board: the real game, or a replay of it
  const shown = replay ? cellsFromMoves(movesFromEvents(events.slice(0, replay.step)), size) : cells;

  // Hints show what perfect play leads to for whoever is about to move: 3×3 only, on a human's turn.
  // In Endless a "draw" would be a misleading promise, so only wins and losses are shown.
  const hintsShown = hints && !orbit && size === 3 && !replay && !outcome && !aiNext;
  const hintValues = useMemo(() => {
    if (!hintsShown) return [];
    return endless ? evaluateEndlessMoves(moves) : evaluateMoves(cells, turn);
  }, [hintsShown, cells, moves, turn, endless]);

  useEffect(() => {
    if (hintValues.length) setHintsUsed(true);
  }, [hintValues, game]);

  useEffect(() => {
    save("ttt-settings", { mode, difficulty, human, rules, size });
  }, [mode, difficulty, human, rules, size]);

  const place = (index, mark) => {
    playSound("place");
    const next = withPlacement(events, index, mark, rules, size);
    if (next.length > events.length + 1) playSound("pop");
    setEvents(next);
  };

  const play = (index) => {
    if (cells[index] || outcome || aiTurn || replay) return;
    place(index, turn);
  };

  const newGame = () => {
    setEvents([]);
    setReplay(null);
    setHintsUsed(false);
    setUndoUsed(false);
    setGame((n) => n + 1);
  };

  // Changing any setting starts a fresh game and a fresh match series
  const changeSetting = (setter) => (value) => {
    setter(value);
    if (value === "orbit") setHints(false);
    setMatchScore(emptyScore);
    newGame();
  };
  // Leaving Online forgets the room, so coming back doesn't rejoin an old game
  const changeMode = (value) => {
    if (value !== "online" && params.has("room")) {
      const next = new URLSearchParams(params);
      next.delete("room");
      setParams(next, { replace: true });
    }
    changeSetting(setMode)(value);
  };
  // Hints only exist on 3×3, so leaving that size turns them off rather than leaving them on unseen
  const changeSize = (value) => {
    setHints(false);
    changeSetting(setSize)(value);
  };

  // Against the AI, undo takes back your last move and everything after it (the AI's reply, any
  // cleared marks), so it's your turn again. With a friend it takes back one move.
  const undoable = (e) => e.type === "place" && (!vsAi || e.mark === human);
  const canUndo = !matchGoal && !replay && !result && events.some(undoable);
  const undo = () => {
    if (!canUndo) return;
    setUndoUsed(true);
    setEvents((prev) => prev.slice(0, prev.findLastIndex(undoable)));
  };

  // The AI moves after a short pause
  useEffect(() => {
    if (!aiTurn) return;
    const timer = setTimeout(() => {
      const move = orbit
        ? chooseOrbitMove(cells, turn, difficulty, (placements + 1) % 2 === 0)
        : endless && size === 3 && difficulty === "impossible"
          ? chooseEndlessMove(moves)
          : chooseMove(cells, difficulty, Math.random, turn);
      if (move !== null && move !== undefined) place(move, turn);
    }, AI_DELAY_MS + Math.random() * 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiTurn, events, difficulty]);

  // Endless: fade out the oldest mark, then clear it. If it's still a draw, this runs again.
  useEffect(() => {
    if (!clearing) return;
    const timer = setTimeout(() => {
      playSound("pop");
      setEvents((prev) => [...prev, { type: "clear" }]);
    }, CLEAR_DELAY_MS);
    return () => clearTimeout(timer);
  }, [clearing, events]);
  const vanishing = clearing ? moves[0]?.index : null;

  // Replays the finished game from an empty board, one event at a time
  useEffect(() => {
    if (!replay || replay.paused) return;
    const timer = setTimeout(() => {
      const event = events[replay.step];
      if (!event) return setReplay(null);
      playSound(event.type === "place" ? "place" : "pop");
      setReplay({ ...replay, step: replay.step + 1 });
    }, REPLAY_STEP_MS);
    return () => clearTimeout(timer);
  }, [replay, events]);

  // Replaying swaps the action row, so keep keyboard focus on a control that exists
  const replaying = Boolean(replay);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) return void (firstRender.current = false);
    (replaying ? pauseRef : replayRef).current?.focus();
  }, [replaying]);

  // Score the game and celebrate, once per finished game
  useEffect(() => {
    if (!result) return;
    const id = `${game}:${events.length}`;
    if (scoredRef.current === id) return;
    scoredRef.current = id;

    const firstSide = vsAi ? human : "X";
    const tally = (prev) =>
      !result.player
        ? { ...prev, draws: prev.draws + 1 }
        : result.player === firstSide
          ? { ...prev, a: prev.a + 1 }
          : { ...prev, b: prev.b + 1 };
    const nextScores = { ...scores, [scoreKey]: tally(scores[scoreKey] ?? emptyScore) };
    setScores(nextScores);
    save("ttt-scores", nextScores);
    if (matchGoal) setMatchScore(tally);

    const humanWon = result.player && (!vsAi || result.player === human);
    playSound(!result.player ? "draw" : vsAi && result.player === aiMark ? "lose" : "win");
    if (humanWon) {
      const rect = boardRef.current?.getBoundingClientRect();
      confetti(rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : {});
    }
    if (vsAi && result.player === aiMark) {
      setShake(true);
      setTimeout(() => setShake(false), 600);
    }
    // The site-wide record: fair wins against the AI (no hints, no undo), any rules or size
    if (vsAi && humanWon && !hintsUsed && !undoUsed) {
      const wins = load("ttt-fair-wins", 0) + 1;
      save("ttt-fair-wins", wins);
      onScore?.(wins);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const changeMatch = (e) => {
    setMatchGoal(Number(e.target.value));
    setMatchScore(emptyScore);
    setHints(false);
    newGame();
  };
  const nextRound = () => {
    if (matchWinner) setMatchScore(emptyScore);
    newGame();
  };

  const resetScore = () => {
    const next = { ...scores, [scoreKey]: emptyScore };
    setScores(next);
    save("ttt-scores", next);
  };

  const share = () =>
    shareResult(
      resultText({
        result,
        vsAi,
        human,
        difficulty,
        rules,
        size,
        cells,
        url: `${location.origin}/play/tictactoe`,
      }),
    );

  const winLine = (() => {
    const line = result?.line;
    if (!line?.length || replay) return null;
    const [x1, y1] = centre(line[0], size);
    const [x2, y2] = centre(line.at(-1), size);
    // Run the stroke a third of a cell past the outer centres, whatever the line's length
    const length = Math.hypot(x2 - x1, y2 - y1);
    const dx = ((x2 - x1) / length) * 36;
    const dy = ((y2 - y1) / length) * 36;
    return { x1: x1 - dx, y1: y1 - dy, x2: x2 + dx, y2: y2 + dy, mark: result.player };
  })();

  const assistNote = vsAi
    ? [hints ? "Hints on" : hintsUsed && "Hints used", undoUsed && "Undo used"].filter(Boolean)
    : [];
  // The settings that aren't at their defaults, for the collapsed "More options" button
  const optionsSummary = [
    size !== 3 && `${size}×${size}`,
    endless && "Endless",
    orbit && "Orbit",
    vsAi && human === "O" && "Play O",
  ]
    .filter(Boolean)
    .join(" · ");

  let status;
  if (replay) status = "Replaying the game";
  else if (result?.early) status = "Draw. Nobody can win from here.";
  else if (result && !result.player) status = result.simultaneous ? "Both lines at once: it's a draw!" : "It's a draw!";
  else if (result && vsAi) status = result.player === human ? "You win! 🎉" : "The AI wins this one.";
  else if (result) status = <><span className={`mark-${result.player}`}>{result.player}</span> wins!</>;
  else if (aiNext) status = <span className="ttt-thinking">AI is thinking</span>;
  else if (vsAi) status = <>Your turn (<span className={`mark-${human}`}>{human}</span>)</>;
  else status = <>Turn: <span className={`mark-${turn}`}>{turn}</span></>;

  if (mode === "online") {
    return (
      <div className="ttt">
        <div className="ttt-settings">
          <Segmented label="Opponent" options={MODES} value={mode} onChange={changeMode} />
        </div>
        <Suspense fallback={<p className="ttt-status ttt-thinking">Loading</p>}>
          <OnlineTicTacToe />
        </Suspense>
      </div>
    );
  }

  return (
    <div className={`ttt fs-wide${orbit ? " orbit-mode" : ""}`}>
      <div className="fs-side">
      <div className="ttt-settings">
        <Segmented label="Opponent" options={MODES} value={mode} onChange={changeMode} />
        <button
          type="button"
          className="ttt-more-toggle"
          aria-expanded={moreOpen}
          aria-controls="ttt-more"
          aria-label={`More options${optionsSummary ? `: ${optionsSummary}` : ""}`}
          onClick={() => setMoreOpen((open) => !open)}
        >
          <span className="ttt-more-label">More options</span>
          {optionsSummary && <span className="ttt-more-summary">{optionsSummary}</span>}
          <span aria-hidden="true">{moreOpen ? "▴" : "▾"}</span>
        </button>
        {vsAi && (
          <div className="ttt-difficulty">
            <Segmented label="Difficulty" options={difficulties(size, rules)} value={difficulty} onChange={changeSetting(setDifficulty)} />
          </div>
        )}
        {/* On wide screens these sit in the row with the rest; on phones they fold away */}
        <div id="ttt-more" className={`ttt-more${moreOpen ? " open" : ""}`}>
          <Segmented label="Rules" options={RULES} value={rules} onChange={changeSetting(setRules)} />
          <Segmented label="Board size" options={BOARDS} value={size} onChange={changeSize} />
          {vsAi && <Segmented label="Your mark" options={MARKS} value={human} onChange={changeSetting(setHuman)} />}
        </div>
      </div>

      {orbit && (
        <p className="ttt-rule-note" role="status">
          <strong>↻ Orbit {rotations}</strong> · The outer ring shifts clockwise after every second move.{" "}
          {placements % 2 ? "The next move triggers the shift." : "Two moves until the next shift."} Wins are checked
          before and after the shift.
        </p>
      )}
      {endless && (
        <p className="ttt-rule-note" role="status">
          <strong>∞ Endless</strong> · When nobody can win, the oldest mark fades and play goes on.
          {vsAi && size === 3 && difficulty === "impossible" &&
            " With perfect play, X can force a win."}
        </p>
      )}

      <div className="ttt-match-tools">
        <label>
          Match{" "}
          <select value={matchGoal} onChange={changeMatch}>
            <option value="0">Free play</option>
            <option value="3">First to 3 wins</option>
            <option value="5">First to 5 wins</option>
          </select>
        </label>
        {matchGoal > 0 && (
          <p className="ttt-match-progress" role="status">
            {vsAi ? "You" : "X"} {matchScore.a} : {matchScore.b} {vsAi ? "AI" : "O"} · {matchScore.draws} draws
            {matchWinner && (
              <strong>
                {" "}· {matchWinner === "a" ? (vsAi ? "You win the match!" : "X wins the match!") : vsAi ? "The AI wins the match." : "O wins the match!"}
              </strong>
            )}
          </p>
        )}
      </div>

      <div className="ttt-scoreboard" aria-label="Score">
        <div className={`ttt-score${score.a > score.b ? " leading" : ""}`}>
          <span className="ttt-score-label">{vsAi ? `You (${human})` : "X"}</span>
          <span className="ttt-score-value">{score.a}</span>
        </div>
        {endless ? (
          <div className="ttt-score" title="Marks cleared this game to avoid a draw">
            <span className="ttt-score-label">Cleared</span>
            <span className="ttt-score-value">{cleared}</span>
          </div>
        ) : (
          <div className="ttt-score">
            <span className="ttt-score-label">Draws</span>
            <span className="ttt-score-value">{score.draws}</span>
          </div>
        )}
        <div className={`ttt-score${score.b > score.a ? " leading" : ""}`}>
          <span className="ttt-score-label">{vsAi ? `AI (${aiMark})` : "O"}</span>
          <span className="ttt-score-value">{score.b}</span>
        </div>
      </div>

      <p className="ttt-status" aria-live="polite">{status}</p>
      <p className="ttt-note" aria-live="polite">
        {assistNote.length ? `${assistNote.join(" · ")} · this game won't count toward your record` : ""}
      </p>

      </div>

      <div className="fs-fit">
      <div className={`ttt-board-wrap${shake ? " shake" : ""}`} style={{ "--ttt-n": size }}>
        <div
          className={`ttt-board${result?.early && !replay ? " dead-draw" : ""}`}
          ref={boardRef}
          role="group"
          aria-label="Game board"
          aria-busy={aiTurn}
        >
          {shown.map((cell, index) => {
            const hint = hintValues[index];
            const classes = [
              "ttt-cell",
              cell ? `mark-${cell}` : "empty",
              !replay && result?.line.includes(index) && "winning",
              vanishing === index && "vanishing",
              hint && `hint-${hint}`,
            ].filter(Boolean).join(" ");
            return (
              <button
                key={index}
                className={classes}
                onClick={() => play(index)}
                disabled={Boolean(cell || outcome || replay)}
                aria-label={`Row ${Math.floor(index / size) + 1}, column ${(index % size) + 1}: ${cell || "empty"}${hint ? `, leads to a ${hint}` : ""}`}
              >
                {cell && <Mark v={cell} />}
              </button>
            );
          })}
        </div>
        {winLine && (
          <svg className="ttt-win-line" viewBox={`0 0 ${size * 100} ${size * 100}`} aria-hidden="true">
            <line
              className={`stroke-${winLine.mark}`}
              style={{ strokeWidth: `${(size * 10) / 3}px` }}
              pathLength="1"
              x1={winLine.x1}
              y1={winLine.y1}
              x2={winLine.x2}
              y2={winLine.y2}
            />
          </svg>
        )}
      </div>

      </div>

      <div className="fs-side">
      <div className="ttt-actions">
        {replay ? (
          <>
            <span className="ttt-replay-step">Step {replay.step} / {events.length}</span>
            <button className="btn small" ref={pauseRef} onClick={() => setReplay((r) => ({ ...r, paused: !r.paused }))}>
              {replay.paused ? "Resume" : "Pause"}
            </button>
            <button className="btn small" onClick={() => setReplay(null)}>Skip to end</button>
          </>
        ) : (
          <>
            <button className="btn primary" onClick={nextRound}>
              {matchWinner ? "New match" : result ? (matchGoal ? "Next round" : "Play again") : "Restart"}
            </button>
            <button className="btn small" onClick={undo} disabled={!canUndo} title="Take back your last move">
              ↶ Undo
            </button>
            {result ? (
              <>
                <button className="btn small" ref={replayRef} onClick={() => setReplay({ step: 0, paused: false })}>
                  ▶ Replay
                </button>
                <button className="btn small" onClick={share}>↗ Share</button>
              </>
            ) : (
              <button
                className="btn small"
                aria-pressed={hints}
                disabled={size !== 3 || Boolean(matchGoal) || orbit}
                title={
                  orbit
                    ? "Hints can't predict a moving Orbit board."
                    : matchGoal
                      ? "Hints are off during a match."
                      : size === 3
                        ? "Shade each square by what perfect play leads to"
                        : "Hints are only available on 3×3"
                }
                onClick={() => setHints((on) => !on)}
              >
                💡 Hints
              </button>
            )}
            <SoundToggle />
          </>
        )}
      </div>
      <button className="ttt-reset" onClick={resetScore}>Reset score</button>
      </div>
    </div>
  );
}

