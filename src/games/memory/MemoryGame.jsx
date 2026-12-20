// Ported from the portfolio's SolidJS Memory Game. deck.js, daily.js and
// share-text.js are copied unchanged with their tests; this file is the screen.
import { useEffect, useRef, useState } from "react";
import Segmented from "../../components/Segmented.jsx";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { shareResult } from "../../lib/share";
import { playSound } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import { dailyStreak, dateKey, recordDaily } from "./daily";
import { createDeck, DAILY_LEVEL, dailyDeck, formatCountdown, formatTime, LEVELS, starsFor } from "./deck";
import cardBack from "./images/card-back.webp";
import { classicShareText, dailyShareText, timeAttackShareText } from "./share-text";
import "./memory-game.css";

const FLIP_BACK_MS = 1000;
const PEEK_MS = 1000;
const COMBO_FLASH_MS = 900;
const FLOAT_MS = 900;
const MATCH_BONUS_MS = 3000;
const MISS_PENALTY_MS = 1000;
const TICK_FROM = 5; // seconds left when the clock starts ticking
const LOSS_REVEAL_MS = 1800; // keep in step with the delay on .mg-overlay.lost
const REVEAL_SLACK_MS = 100;

const MODE_OPTIONS = [
  { value: "classic", label: "Classic" },
  { value: "drift", label: "Drift", title: "Unmatched cards shift after every third miss" },
  { value: "daily", label: "Daily", title: "The same board for everyone today" },
  { value: "time", label: "Time Attack", title: "Beat the clock: matches add time, misses cost it" },
];
const MODES = MODE_OPTIONS.map((o) => o.value);
const LEVEL_OPTIONS = Object.entries(LEVELS).map(([value, level]) => ({ value, label: level.label }));
const LEVEL_ORDER = Object.keys(LEVELS);
const BURST = Array.from({ length: 8 }, (_, i) => i);

const resultText = (stars, moves, time) => `${"★".repeat(stars)}${"☆".repeat(3 - stars)} ${moves} moves · ${formatTime(time)}`;

function Card({ name, image, faceUp, matched, miss, disabled, onFlip }) {
  const classes = ["mg-card", faceUp && "face-up", matched && "matched", miss && "miss"].filter(Boolean).join(" ");
  return (
    <button className={classes} onClick={onFlip} disabled={disabled} aria-label={faceUp ? name : "Hidden card"}>
      <span className="mg-inner">
        <img className="mg-face" src={image} alt="" draggable="false" />
        <img className="mg-back" src={cardBack} alt="" draggable="false" />
      </span>
      {matched && (
        <span className="mg-burst" aria-hidden="true">
          {BURST.map((i) => (
            <i key={i} style={{ "--angle": `${i * 45 + 22}deg`, "--reach": `${i % 2 ? 2.4 : 1.7}rem` }} />
          ))}
        </span>
      )}
    </button>
  );
}

export default function MemoryGame({ onScore }) {
  const [mode, setMode] = useState(() => (MODES.includes(load("memory-mode")) ? load("memory-mode") : "classic"));
  const [level, setLevel] = useState(() => (LEVELS[load("memory-level")] ? load("memory-level") : "medium"));
  const [dailyDate, setDailyDate] = useState(dateKey);
  // Daily is always the same level, so its layout can be the same for everyone
  const activeLevel = mode === "daily" ? DAILY_LEVEL : level;
  const pairs = LEVELS[activeLevel].pairs;

  const [deck, setDeck] = useState(() => (mode === "daily" ? dailyDeck(dailyDate) : createDeck(LEVELS[level].pairs)));
  const [matched, setMatched] = useState(() => new Set()); // names of matched logos
  const [first, setFirst] = useState(null);
  const [second, setSecond] = useState(null);
  const [moves, setMoves] = useState(0);
  const [log, setLog] = useState(""); // '1' (match) or '0' (miss) per move, for sharing
  const [combo, setCombo] = useState(0);
  const [misses, setMisses] = useState(0);
  const [drifts, setDrifts] = useState(0);
  const [comboFlash, setComboFlash] = useState(null);
  const [status, setStatus] = useState("ready"); // ready | playing | paused | won | lost
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [finalTime, setFinalTime] = useState(0);
  const [bonus, setBonus] = useState(0); // Time Attack: net ms won from matches and lost to misses
  const [timeFloat, setTimeFloat] = useState(null);
  const [peeked, setPeeked] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const [best, setBest] = useState(() => load("memory-best", {}));
  const [bestRemaining, setBestRemaining] = useState(() => load("memory-time-attack", {}));
  const [daily, setDaily] = useState(() => load("memory-daily", null)); // { date, moves, time, stars, streak, log }
  const [lastGame, setLastGame] = useState(null);

  const timers = useRef({});
  const flip$ = useRef({ deadline: 0, remaining: 0, pausedAt: 0, lastTick: Infinity, pauseFocus: null });
  const boardRef = useRef(null);

  const recordKey = mode === "drift" ? `drift-${level}` : level;
  const levelBest = best[recordKey];
  const dailyDone = daily?.date === dailyDate;
  const streak = dailyStreak(daily, dailyDate);
  const timeLimit = LEVELS[activeLevel].timeLimit * 1000;
  const elapsed = status === "won" ? finalTime : status === "playing" || status === "paused" ? now - startedAt : 0;
  const remainingAt = (t) => Math.max(0, timeLimit + bonus - (t - startedAt));
  const remaining =
    status === "ready" ? timeLimit : status === "playing" ? remainingAt(now) : status === "won" ? (lastGame?.remaining ?? 0) : 0;
  const canPause = mode === "classic" || mode === "drift";

  // Timers and listeners outlive a render, so they read the latest values through this ref
  const live = useRef();
  live.current = { mode, status, first, second, matched, misses, deck, startedAt, bonus, timeLimit, canPause };

  const later = (name, fn, ms) => {
    clearTimeout(timers.current[name]);
    timers.current[name] = setTimeout(fn, ms);
  };
  const cancel = (...names) => names.forEach((n) => clearTimeout(timers.current[n]));
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const shiftCards = () => {
    const { deck: current, matched: done } = live.current;
    const original = current.filter((card) => !done.has(card.name));
    const pending = [...original];
    for (let i = pending.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pending[i], pending[j]] = [pending[j], pending[i]];
    }
    if (pending.length > 1 && pending.every((card, i) => card.name === original[i].name)) pending.push(pending.shift());
    let at = 0;
    setDeck(current.map((card) => (done.has(card.name) ? card : pending[at++])));
    setDrifts((d) => d + 1);
    playSound("pop");
  };

  // Turns a missed pair back over (and, in Drift, shuffles after every third miss)
  const clearPicks = () => {
    const L = live.current;
    const missed = L.first && L.second && L.first.name !== L.second.name;
    setFirst(null);
    setSecond(null);
    flip$.current.remaining = 0;
    if (missed && L.mode === "drift" && L.misses % 3 === 0) shiftCards();
  };

  const lose = () => {
    cancel("flip");
    setFirst(null);
    setSecond(null);
    setStatus("lost"); // face-up cards are derived from this, which reveals the rest of the board
    setLastGame({ lost: true, found: live.current.matched.size });
    playSound("lose");
  };

  // The clock: Time Attack counts down and ticks in the last seconds
  useEffect(() => {
    const id = setInterval(() => {
      const L = live.current;
      if (L.status !== "playing") return;
      const t = Date.now();
      setNow(t);
      if (L.mode !== "time") return;
      const left = Math.max(0, L.timeLimit + L.bonus - (t - L.startedAt));
      if (left <= 0) return lose();
      const seconds = Math.ceil(left / 1000);
      if (seconds > TICK_FROM) flip$.current.lastTick = Infinity;
      else if (seconds !== flip$.current.lastTick) {
        flip$.current.lastTick = seconds;
        playSound("tick");
      }
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pause = () => {
    const L = live.current;
    if (!L.canPause || L.status !== "playing") return;
    const t = Date.now();
    flip$.current.pausedAt = t;
    flip$.current.pauseFocus = document.activeElement;
    setNow(t);
    if (L.second) {
      flip$.current.remaining = Math.max(0, flip$.current.deadline - t);
      cancel("flip");
    }
    cancel("peek", "flash");
    setPeeking(false);
    setComboFlash(null);
    setStatus("paused");
  };

  const resume = () => {
    if (live.current.status !== "paused") return;
    const t = Date.now();
    setStartedAt((s) => s + t - flip$.current.pausedAt);
    setNow(t);
    setStatus("playing");
    if (live.current.second) {
      flip$.current.deadline = t + flip$.current.remaining;
      later("flip", clearPicks, flip$.current.remaining);
    }
  };

  // Focus follows pause and resume, so keyboard players never lose their place
  useEffect(() => {
    if (status === "paused") boardRef.current?.querySelector(".mg-pause-overlay button")?.focus();
    else if (status === "playing" && flip$.current.pauseFocus) {
      const el = flip$.current.pauseFocus;
      flip$.current.pauseFocus = null;
      if (el?.isConnected && el.closest(".mg-grid")) el.focus();
    }
  }, [status]);

  const makeDeck = (m, lvl, date) => (m === "daily" ? dailyDeck(date) : createDeck(LEVELS[lvl].pairs));

  const newGame = (m = mode, lvl = level) => {
    cancel("flip", "flash", "peek", "float", "focus");
    const date = dateKey(); // a game left open overnight gets the new day's board
    setFirst(null);
    setSecond(null);
    flip$.current.remaining = 0;
    flip$.current.lastTick = Infinity;
    setMatched(new Set());
    setMoves(0);
    setMisses(0);
    setDrifts(0);
    setLog("");
    setCombo(0);
    setComboFlash(null);
    setBonus(0);
    setTimeFloat(null);
    setPeeked(false);
    setPeeking(false);
    setStatus("ready");
    setLastGame(null);
    setDailyDate(date);
    setDeck(makeDeck(m, lvl, date));
  };

  // Daily boards belong to a date: an unstarted board left open overnight is re-dealt
  const refreshDay = () => {
    const L = live.current;
    if (L.mode !== "daily" || L.status !== "ready" || dateKey() === dailyDate) return false;
    newGame();
    return true;
  };

  const actions = useRef();
  actions.current = { pause, resume, refreshDay };
  useEffect(() => {
    const onVisible = () => (document.visibilityState === "visible" ? actions.current.refreshDay() : actions.current.pause());
    const onFocus = () => actions.current.refreshDay();
    const onKey = (e) => {
      if (!e.target.closest?.(".memory-game") && e.target !== document.body) return;
      if (e.target.closest?.("input,textarea,select") || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.key.toLowerCase() !== "p" || !live.current.canPause) return;
      e.preventDefault();
      live.current.status === "paused" ? actions.current.resume() : actions.current.pause();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const changeLevel = (value) => {
    setLevel(value);
    save("memory-level", value);
    newGame(mode, value);
  };
  const changeMode = (value) => {
    setMode(value);
    save("memory-mode", value);
    newGame(value, level);
  };

  // The clock starts on the first flip or peek, whichever comes first
  const begin = () => {
    if (status !== "ready") return;
    const t = Date.now();
    setStatus("playing");
    setStartedAt(t);
    setNow(t);
    return t;
  };

  const adjustTime = (ms) => {
    setBonus((b) => b + ms);
    setNow(Date.now());
    setTimeFloat({ text: ms > 0 ? `+${ms / 1000}s` : `−${-ms / 1000}s`, good: ms > 0, key: Math.random() });
    later("float", () => setTimeFloat(null), FLOAT_MS);
  };

  const finishClassic = (time, finalMoves) => {
    // A peek is a clue, so peeked games don't compete for the records
    if (peeked) return { newBestMoves: false, newBestTime: false };
    const previous = best[recordKey];
    const newBestMoves = !previous || finalMoves < previous.moves;
    const newBestTime = !previous || time < previous.time;
    const next = {
      ...best,
      [recordKey]: { moves: newBestMoves ? finalMoves : previous.moves, time: newBestTime ? time : previous.time },
    };
    setBest(next);
    save("memory-best", next);
    return { newBestMoves, newBestTime };
  };

  const finishTimeAttack = (left) => {
    const previous = bestRemaining[level];
    const newBestRemaining = !previous || left > previous;
    if (newBestRemaining) {
      const next = { ...bestRemaining, [level]: left };
      setBestRemaining(next);
      save("memory-time-attack", next);
    }
    return { remaining: left, newBestRemaining };
  };

  const finishDaily = (time, stars, finalMoves, finalLog) => {
    // Read storage again: another tab may have finished today's board since this one loaded
    const current = load("memory-daily", null);
    const record = recordDaily(current, { date: dailyDate, moves: finalMoves, time, stars, log: finalLog });
    const counted = record !== current; // later runs on the same day don't change the result or streak
    setDaily(record);
    if (counted) save("memory-daily", record);
    return { counted };
  };

  const finish = (finalMoves, finalLog, start) => {
    const t = Date.now();
    const left = Math.max(0, timeLimit + bonus + MATCH_BONUS_MS - (t - start));
    const time = t - start;
    setNow(t);
    setFinalTime(time);
    setStatus("won");
    const stars = Math.max(1, starsFor(finalMoves, pairs) - (peeked ? 1 : 0));
    const extra =
      mode === "time"
        ? finishTimeAttack(left)
        : mode === "daily"
          ? finishDaily(time, stars, finalMoves, finalLog)
          : finishClassic(time, finalMoves);
    setLastGame({ stars, time, moves: finalMoves, log: finalLog, peeked, ...extra });
    playSound("win");
    confetti();
    const cleared = load("memory-cleared", 0) + 1;
    save("memory-cleared", cleared);
    onScore?.(cleared);
  };

  const isFaceUp = (card) =>
    status !== "paused" && (card === first || card === second || matched.has(card.name) || peeking || status === "lost");
  // Both cards of a pair that didn't match, until they flip back
  const isMiss = (card) => first && second && first.name !== second.name && (card === first || card === second);

  const flip = (card) => {
    // Ignore clicks after the game, during a peek, while two cards are showing, and on cards already face up
    if (status === "won" || status === "lost" || status === "paused" || peeking || second || isFaceUp(card)) return;
    if (refreshDay()) return; // the click that finds a stale board only re-deals it
    const start = begin() ?? startedAt;
    playSound("flip");

    if (!first) return setFirst(card);

    setSecond(card);
    const finalMoves = moves + 1;
    setMoves(finalMoves);

    if (first.name !== card.name) {
      setMisses((m) => m + 1);
      setLog((l) => `${l}0`);
      setCombo(0);
      playSound("miss");
      flip$.current.deadline = Date.now() + FLIP_BACK_MS;
      later("flip", clearPicks, FLIP_BACK_MS);
      if (mode === "time") {
        adjustTime(-MISS_PENALTY_MS);
        if (remainingAt(Date.now()) - MISS_PENALTY_MS <= 0) lose();
      }
      return;
    }

    const finalLog = `${log}1`;
    const nextMatched = new Set(matched).add(card.name);
    const nextCombo = combo + 1;
    setLog(finalLog);
    setMatched(nextMatched);
    setFirst(null);
    setSecond(null);
    setCombo(nextCombo);
    playSound("match");
    if (mode === "time") adjustTime(MATCH_BONUS_MS);
    if (nextCombo >= 2) {
      setComboFlash({ count: nextCombo, key: Math.random() });
      later("flash", () => setComboFlash(null), COMBO_FLASH_MS);
    }
    if (nextMatched.size === pairs) finish(finalMoves, finalLog, start);
  };

  const canPeek = mode !== "time" && !peeked && !peeking && (status === "ready" || status === "playing");
  const peek = () => {
    if (!canPeek || refreshDay()) return;
    begin();
    setPeeked(true);
    setPeeking(true);
    playSound("flip");
    later("peek", () => setPeeking(false), PEEK_MS);
  };

  const share = () => {
    const url = `${location.origin}/play/memory`;
    const game = lastGame;
    if (mode === "daily") shareResult(dailyShareText(daily, url));
    else if (mode === "time")
      shareResult(timeAttackShareText({ label: LEVELS[level].label, remaining: game.remaining, moves: game.moves }, url));
    else
      shareResult(
        classicShareText(
          { label: `${mode === "drift" ? "Drift · " : ""}${LEVELS[level].label}`, stars: game.stars, moves: game.moves, time: game.time },
          url,
        ),
      );
  };

  const announcement = (() => {
    if (!lastGame) return "";
    if (lastGame.lost) return `Time's up! ${lastGame.found} of ${pairs} pairs found.`;
    if (mode === "time") return `Board cleared with ${formatCountdown(lastGame.remaining)} left.`;
    return `Board cleared in ${lastGame.moves} moves, ${lastGame.stars} out of 3 stars.`;
  })();

  // Keyboard users land on the result's first button. The lost dialog is invisible until its fade-in ends.
  useEffect(() => {
    cancel("focus");
    if (!lastGame) return;
    const focusResult = () => boardRef.current?.querySelector(".mg-result-actions button")?.focus();
    if (lastGame.lost) later("focus", focusResult, LOSS_REVEAL_MS + REVEAL_SLACK_MS);
    else focusResult();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastGame]);

  const nextLevel = mode === "daily" ? undefined : LEVEL_ORDER[LEVEL_ORDER.indexOf(level) + 1];
  const cols = LEVELS[activeLevel].cols;
  const colsNarrow = LEVELS[activeLevel].colsNarrow;

  let bestText = "—";
  if (mode === "daily" && dailyDone && daily) bestText = `${daily.moves} · ${formatTime(daily.time)}`;
  else if (mode === "time" && bestRemaining[level]) bestText = formatCountdown(bestRemaining[level]);
  else if (mode !== "daily" && mode !== "time" && levelBest) bestText = `${levelBest.moves} · ${formatTime(levelBest.time)}`;

  return (
    <div className={`memory-game fs-wide${mode === "daily" ? " daily" : ""}`}>
      <div className="fs-side">
      <div className="mg-toolbar">
        <Segmented label="Mode" options={MODE_OPTIONS} value={mode} onChange={changeMode} />
        {mode !== "daily" ? (
          <Segmented label="Difficulty" options={LEVEL_OPTIONS} value={level} onChange={changeLevel} />
        ) : (
          <div className="mg-daily">
            <p>
              <strong>Today's challenge</strong> · <time dateTime={dailyDate}>{dailyDate}</time>
              {streak > 0 && <span className="mg-streak" title="Days in a row"> 🔥{streak}</span>}
              {dailyDone && !lastGame && (
                <button className="btn small mg-share-small" onClick={share}>Share</button>
              )}
            </p>
            {/* One line that is always there, so finishing doesn't resize the pill and shift the board */}
            <p className="mg-daily-sub">
              {lastGame ? (
                <span aria-hidden="true">&nbsp;</span>
              ) : dailyDone ? (
                <>
                  <strong>Come back tomorrow</strong> · {resultText(daily.stars, daily.moves, daily.time)}
                </>
              ) : (
                "Same board for everyone today"
              )}
            </p>
          </div>
        )}
        <button className="btn primary" onClick={() => newGame()}>{mode === "daily" ? "Restart" : "New game"}</button>
        {mode !== "time" && (
          <button
            className="btn small mg-peek"
            disabled={!canPeek}
            onClick={peek}
            aria-label="Peek, costs one star"
            title="Show every unmatched card for a second. Once per game, costs a star."
          >
            <span className="mg-peek-word">Peek</span>
            <span className="mg-peek-eye" aria-hidden="true">👁</span> <span className="mg-cost">−1★</span>
          </button>
        )}
        {canPause && (
          <button
            className="btn small"
            onClick={() => (status === "paused" ? resume() : pause())}
            disabled={status !== "playing" && status !== "paused"}
          >
            {status === "paused" ? "Resume" : "Pause"}
          </button>
        )}
        <SoundToggle />
      </div>

      <p className="mg-sr" role="status" aria-live="polite">{announcement}</p>

      {mode === "drift" && (
        <p className="mg-note" role="status">
          <strong>↝ {drifts} drifts</strong> · {3 - (misses % 3)} misses until the next shuffle. Matched pairs stay put;
          the rest move.
        </p>
      )}
      {canPause && (
        <p className="mg-note">
          {status === "paused" ? "Paused: cards are hidden and the clock is stopped." : "Press P to pause. Switching tabs pauses too."}
        </p>
      )}

      <dl className="mg-stats">
        <div>
          <dt>Moves</dt>
          <dd>{moves}</dd>
        </div>
        <div>
          <dt>{mode === "time" ? "Left" : "Time"}</dt>
          <dd className={mode === "time" && status === "playing" && remaining <= TICK_FROM * 1000 ? "hot" : undefined}>
            {mode === "time" ? formatCountdown(remaining) : formatTime(elapsed)}
          </dd>
          {timeFloat && (
            <span key={timeFloat.key} className={`mg-float${timeFloat.good ? " good" : ""}`} aria-hidden="true">
              {timeFloat.text}
            </span>
          )}
        </div>
        <div>
          <dt>Combo</dt>
          <dd className={combo >= 2 ? "hot" : undefined}>×{combo}</dd>
        </div>
        <div>
          <dt>{mode === "daily" ? "Today" : "Best"}</dt>
          <dd>{bestText}</dd>
        </div>
      </dl>

      </div>

      <div className="fs-fit">
      <div
        className={`mg-board${status === "lost" ? " locked" : ""}`}
        ref={boardRef}
        style={{
          "--cols": cols,
          "--cols-narrow": colsNarrow,
          "--rows": (pairs * 2) / cols,
          "--rows-narrow": (pairs * 2) / colsNarrow,
        }}
      >
        <div className={`mg-grid${status === "paused" ? " is-paused" : ""}`} aria-hidden={status === "paused"}>
          {deck.map((card) => (
            <Card
              key={card.id}
              name={card.name}
              image={card.image}
              faceUp={isFaceUp(card)}
              matched={matched.has(card.name)}
              miss={isMiss(card)}
              disabled={status === "paused"}
              onFlip={() => flip(card)}
            />
          ))}
        </div>

        {status === "paused" && (
          <div className="mg-overlay mg-pause-overlay" role="group" aria-label="Game paused">
            <div className="mg-result">
              <p className="mg-result-title">Take a break.</p>
              <p>Your clock will wait.</p>
              <button className="btn primary" onClick={resume}>Resume game</button>
            </div>
          </div>
        )}

        {comboFlash && (
          <p key={comboFlash.key} className="mg-combo" aria-live="polite">Combo ×{comboFlash.count}!</p>
        )}

        {lastGame && (
          <div className={`mg-overlay${lastGame.lost ? " lost" : ""}`} role="dialog" aria-label={lastGame.lost ? "Time's up" : "Board cleared"}>
            <div className="mg-result">
              {lastGame.lost ? (
                <>
                  <p className="mg-result-title">Time's up!</p>
                  <p>{lastGame.found} of {pairs} pairs found</p>
                </>
              ) : (
                <>
                  <p className="mg-result-title">
                    {mode === "daily" && !lastGame.counted ? "Practice cleared!" : "Board cleared!"}
                  </p>
                  {mode === "time" ? (
                    <p>
                      {formatCountdown(lastGame.remaining)} left
                      {lastGame.newBestRemaining && <span className="mg-new-best">best!</span>} · {lastGame.moves} moves
                    </p>
                  ) : (
                    <>
                      <p className="mg-stars" aria-label={`${lastGame.stars} out of 3 stars`}>
                        {[1, 2, 3].map((n) => (
                          <span key={n} className={n <= lastGame.stars ? "lit" : undefined}>★</span>
                        ))}
                      </p>
                      <p>
                        {lastGame.moves} moves{lastGame.newBestMoves && <span className="mg-new-best">best!</span>} ·{" "}
                        {formatTime(lastGame.time)}
                        {lastGame.newBestTime && <span className="mg-new-best">best!</span>}
                      </p>
                      {lastGame.peeked && <p className="mg-note">Peek used: −1★{canPause && ", not eligible for best"}</p>}
                    </>
                  )}
                  {mode === "daily" && (
                    <p className="mg-note">
                      <strong>Come back tomorrow</strong> for a new board.
                      {lastGame.counted
                        ? ` 🔥${streak} day${streak === 1 ? "" : "s"} in a row`
                        : ` Today's result stays: ${resultText(daily.stars, daily.moves, daily.time)}`}
                    </p>
                  )}
                </>
              )}
              <div className="mg-result-actions">
                <button className="btn primary" onClick={() => newGame()}>
                  {lastGame.lost ? "Try again" : mode === "daily" ? "Practice again" : "Play again"}
                </button>
                {!lastGame.lost && <button className="btn small" onClick={share}>Share</button>}
                {!lastGame.lost && nextLevel && (
                  <button className="btn small" onClick={() => changeLevel(nextLevel)}>Try {LEVELS[nextLevel].label}</button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
