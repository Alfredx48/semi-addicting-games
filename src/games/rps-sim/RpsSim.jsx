import { useCallback, useEffect, useRef, useState } from "react";
import Segmented from "../../components/Segmented.jsx";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { shareResult } from "../../lib/share";
import { playSound } from "../../lib/sound";
import { load, save } from "../../lib/storage";
import { toast } from "../../lib/toast";
import BatchPanel from "./BatchPanel.jsx";
import { PredictControls, SandboxPanel } from "./Panels.jsx";
import PopulationChart from "./PopulationChart.jsx";
import { emptyCurve, presetCurve, scorePrediction } from "./prediction";
import { defaultSandbox, isCustom, normalizeSandbox, simOptions, startCounts } from "./sandbox";
import { shareText } from "./shareText";
import { advance, clampToBounds, countTypes, createEntities, createEntity, EMOJI, getRules, getWinner, LABEL, RADIUS, RULESETS } from "./simulation";
import { createThrottle, POP_INTERVAL } from "./throttle";
import { useRefState } from "./useRefState";
import "./rps.css";

const DEFAULT_COUNT = 10;
const MAX_COUNT = 100;
const MAX_ENTITIES = 600;
const MAX_WIDTH = 860;
const MAX_AREA = MAX_WIDTH * 533; // the biggest board in a window, in square pixels
const MIN_SPEED = 0.25;
const MAX_SPEED = 8;
const MAX_FRAME_SECONDS = 1 / 30; // avoid huge jumps after the tab was in the background
const MAX_SAMPLES = 600; // chart history is halved whenever it reaches this
const RULES_OPTIONS = RULESETS.map((rules) => ({ value: rules.id, label: rules.name }));
const EMOJI_FONT = `${RADIUS * 2}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;

export default function RpsSim({ onScore }) {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const size = useRef({ width: MAX_WIDTH, height: 520, zoom: 1 });
  const batchSize = useRef(null); // the board the batch is being played on
  const entities = useRef([]);
  const batchEntities = useRef(null); // the batch game on show while watching
  const frame = useRef(0);
  const lastTime = useRef(0);
  const allowPop = useRef(createThrottle(POP_INTERVAL)).current;
  const samples = useRef([]);
  const simTime = useRef(0);
  const sampleEvery = useRef(0.1);
  const nextSample = useRef(0);
  const portalCooldown = useRef(new WeakMap());

  const [samplesVersion, setSamplesVersion] = useState(0);
  const [simulatedSeconds, setSimulatedSeconds] = useState(0);
  const [portals, setPortals, portalsRef] = useRefState(false);
  const [, setPortalUsed, portalUsedRef] = useRefState(false);
  const [teleports, setTeleports] = useState(0);
  const [rulesId, setRulesId, rulesIdRef] = useRefState(() => getRules(load("rps-rules", "classic")).id);
  const [sandbox, setSandbox, sandboxRef] = useRefState(() => normalizeSandbox(load("rps-sandbox", null)));
  const [count, setCount, countRef] = useRefState(DEFAULT_COUNT);
  const [speed, setSpeed, speedRef] = useRefState(1);
  const [running, setRunning, runningRef] = useRefState(false);
  const [roundStarted, setRoundStarted, roundStartedRef] = useRefState(false);
  const [finished, setFinished, finishedRef] = useRefState(false);
  const [counts, setCounts] = useState(() => countTypes([]));
  const [scores, setScores] = useState({ rock: 0, paper: 0, scissors: 0, lizard: 0, spock: 0 });
  const [bet, setBet, betRef] = useRefState("none");
  const [, setMeddled, meddledRef] = useRefState(false);
  const [streak, setStreak, streakRef] = useRefState(0);
  const [bestStreak, setBestStreak] = useState(() => load("rps-best-streak", 0));
  const [brush, setBrush] = useState("rock");
  const [watch, setWatch, watchRef] = useRefState(null); // batch status while watching, else null
  const [predictOpen, setPredictOpen] = useState(false);
  const [predictType, setPredictType] = useState("rock");
  const [prediction, setPrediction, predictionRef] = useRefState({}); // { type: curve }
  const [result, setResult] = useState(null); // { score, accuracy } for the last round's prediction
  const [revived, setRevived, revivedRef] = useRefState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false); // the chart and batch panel, on a small fullscreen
  const [outcome, setOutcome] = useState(null); // what the last round came to, for sharing

  const rules = getRules(rulesId);
  const types = rules.types;
  const shownRules = watch?.rules ?? rules;
  const shownCounts = watch?.counts ?? counts;
  const rulesNow = () => getRules(rulesIdRef.current);
  const roundCountsNow = () => startCounts(sandboxRef.current, rulesNow(), countRef.current);
  const customNow = () => isCustom(sandboxRef.current, rulesNow(), countRef.current);
  const custom = isCustom(sandbox, rules, count);
  const predictState = finished ? "done" : roundStarted || revived ? "locked" : "idle";

  const betOptions = [
    { value: "none", label: "No bet" },
    // Five names don't fit in a row on a phone
    ...types.map((type) =>
      types.length > 3
        ? { value: type, label: EMOJI[type], title: LABEL[type], ariaLabel: `Bet on ${LABEL[type].toLowerCase()}` }
        : {
            value: type,
            label: (
              <>
                {EMOJI[type]}
                <span className="rps-wide-only"> {LABEL[type]}</span>
              </>
            ),
            title: LABEL[type],
            ariaLabel: `Bet on ${LABEL[type].toLowerCase()}`,
          },
    ),
  ];
  const brushOptions = types.map((type) => ({ value: type, label: EMOJI[type], title: LABEL[type], ariaLabel: `Drop ${LABEL[type].toLowerCase()}` }));

  // ---- Drawing ----
  const portalPoints = () => [
    { x: size.current.width * 0.25, y: size.current.height * 0.52 },
    { x: size.current.width * 0.75, y: size.current.height * 0.52 },
  ];
  const portalRadius = () => Math.max(RADIUS * 1.8, Math.min(size.current.width, size.current.height) * 0.065);

  const drawEntities = useCallback((list) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const { width, height } = size.current;
    ctx.clearRect(0, 0, width, height);
    // A batch keeps the board it started on, so if the screen has changed since, fit it in
    const played = batchEntities.current && batchSize.current;
    const fit = played ? Math.min(width / played.width, height / played.height) : 1;
    if (portalsRef.current && !watchRef.current) {
      ctx.save();
      portalPoints().forEach((point, i) => {
        ctx.beginPath();
        ctx.arc(point.x, point.y, portalRadius(), 0, Math.PI * 2);
        ctx.fillStyle = i ? "#a78bfa22" : "#4fd1c522";
        ctx.fill();
        ctx.strokeStyle = i ? "#c4b5fd" : "#4fd1c5";
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.stroke();
        ctx.font = "bold 13px system-ui";
        ctx.fillStyle = i ? "#c4b5fd" : "#4fd1c5";
        ctx.fillText(i ? "B" : "A", point.x, point.y);
      });
      ctx.restore();
    }
    ctx.save();
    if (fit !== 1) ctx.scale(fit, fit);
    for (const e of list) ctx.fillText(EMOJI[e.type], e.x, e.y);
    ctx.restore();
  }, []);
  const draw = () => drawEntities(batchEntities.current ?? entities.current);
  const drawBatch = useCallback(
    (list) => {
      batchEntities.current = list;
      drawEntities(list);
    },
    [drawEntities],
  );

  const recordSample = () => {
    samples.current.push({ t: simTime.current, ...countTypes(entities.current, rulesNow()) });
    if (samples.current.length >= MAX_SAMPLES) {
      samples.current = samples.current.filter((_, i) => i % 2 === 0);
      sampleEvery.current *= 2;
    }
    nextSample.current = simTime.current + sampleEvery.current;
    setSamplesVersion((v) => v + 1);
  };

  const newBoard = () => {
    entities.current = createEntities(roundCountsNow(), size.current.width, size.current.height, Math.random, rulesNow());
    samples.current = [];
    simTime.current = 0;
    sampleEvery.current = 0.1;
    portalCooldown.current = new WeakMap();
    setSimulatedSeconds(0);
    setTeleports(0);
    setPortalUsed(false);
    setCounts(countTypes(entities.current, rulesNow()));
    setFinished(false);
    setRoundStarted(false);
    setResult(null);
    setMeddled(false);
    setRevived(false);
    recordSample();
    draw();
  };

  // Size the board to its box, and set it up the first time
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    ctxRef.current = canvas.getContext("2d");
    const resize = () => {
      const full = !!wrapper.closest(".frame.full") && wrapper.clientHeight > 0;
      let width = Math.min(wrapper.clientWidth || MAX_WIDTH, MAX_WIDTH);
      let height = Math.round(Math.min(560, Math.max(320, width * 0.62)));
      let zoom = 1;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (full) {
        // The board takes all the space. Past the size of the biggest window board the
        // pieces grow with it, so a round plays out like it does there.
        zoom = Math.max(1, Math.sqrt((wrapper.clientWidth * wrapper.clientHeight) / MAX_AREA));
        width = wrapper.clientWidth / zoom;
        height = wrapper.clientHeight / zoom;
      }
      // Into or out of fullscreen the pieces spread out or close up with the board
      const was = size.current;
      if (full || was.full) {
        for (const e of entities.current) {
          e.x *= width / was.width;
          e.y *= height / was.height;
        }
      }
      size.current = { width, height, zoom, full };
      canvas.width = Math.round(width * zoom * dpr);
      canvas.height = Math.round(height * zoom * dpr);
      canvas.style.height = `${height * zoom}px`;
      const ctx = ctxRef.current;
      if (ctx) {
        ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
        ctx.font = EMOJI_FONT;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#e2e8f0"; // only shows if the system has no colour emoji font
      }
      clampToBounds(entities.current, width, height);
      draw();
    };
    resize();
    newBoard();
    const observer = new ResizeObserver(resize);
    observer.observe(wrapper);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, []);

  // ---- Running a round ----
  const pause = () => {
    cancelAnimationFrame(frame.current);
    setRunning(false);
  };

  const teleport = () => {
    const points = portalPoints();
    const radius = portalRadius();
    let moved = 0;
    for (const entity of entities.current) {
      if ((portalCooldown.current.get(entity) || 0) > simTime.current) continue;
      const entered = points.findIndex((point) => Math.hypot(entity.x - point.x, entity.y - point.y) <= radius * 0.72);
      if (entered < 0) continue;
      const exit = points[1 - entered];
      const sp = Math.hypot(entity.vx, entity.vy) || 1;
      entity.x = exit.x + (entity.vx / sp) * (radius + RADIUS);
      entity.y = exit.y + (entity.vy / sp) * (radius + RADIUS);
      portalCooldown.current.set(entity, simTime.current + 0.8);
      moved++;
    }
    if (moved) setTeleports((value) => value + moved);
    clampToBounds(entities.current, size.current.width, size.current.height);
  };

  const settleBet = (winner) => {
    const message = `${EMOJI[winner]} ${LABEL[winner]} wins!`;
    if (betRef.current === "none") {
      playSound("win");
      return toast(message);
    }
    if (meddledRef.current || portalUsedRef.current) {
      playSound("win");
      return toast(`${message} Experimental round, so the bet doesn't count.`);
    }
    if (betRef.current !== winner) {
      playSound("lose");
      setStreak(0);
      return toast(`${message} Your pick lost; streak reset.`, "error");
    }
    playSound("win");
    const next = streakRef.current + 1;
    setStreak(next);
    setBestStreak((best) => {
      if (next <= best) return best;
      save("rps-best-streak", next);
      return next;
    });
    onScore?.(next);
    toast(`${message} You called it! 🔥 Streak: ${next}`);
    const rect = canvasRef.current.getBoundingClientRect();
    confetti({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  };

  const advanceRound = (dt, time = performance.now()) => {
    const r = rulesNow();
    const converted = advance(entities.current, size.current.width, size.current.height, dt, { rules: r, ...simOptions(sandboxRef.current) });
    simTime.current += dt;
    if (portalsRef.current) {
      setPortalUsed(true);
      teleport();
    }
    setSimulatedSeconds(simTime.current);
    draw();
    if (converted > 0 && allowPop(time)) playSound("pop");
    const current = countTypes(entities.current, r);
    setCounts(current);
    if (simTime.current >= nextSample.current) recordSample();

    const winner = getWinner(current);
    if (!winner) return false;
    recordSample();
    pause();
    setFinished(true);
    setRoundStarted(false);
    setScores((prev) => ({ ...prev, [winner]: prev[winner] + 1 }));
    // A board brought back to life has already shown how the round went, so it can't be predicted
    const scored = revivedRef.current || portalUsedRef.current ? null : scorePrediction(predictionRef.current, samples.current, r.types);
    setResult(scored && { score: scored.score, accuracy: scored.accuracy });
    setOutcome({
      winner,
      seconds: simTime.current,
      rules: r,
      custom: customNow(),
      called: betRef.current === winner && !meddledRef.current && !portalUsedRef.current,
      score: scored?.score ?? null,
    });
    settleBet(winner);
    return true;
  };

  const tick = (time) => {
    const dt = Math.max(0, Math.min((time - lastTime.current) / 1000, MAX_FRAME_SECONDS)) * speedRef.current;
    lastTime.current = time;
    if (!advanceRound(dt, time) && runningRef.current) frame.current = requestAnimationFrame(tickRef.current);
  };
  const tickRef = useRef(tick);
  tickRef.current = tick;

  const start = () => {
    if (runningRef.current || watchRef.current) return;
    if (finishedRef.current) {
      newBoard();
      setPrediction({});
    }
    setPredictOpen(false);
    setRunning(true);
    setRoundStarted(true);
    frame.current = requestAnimationFrame((time) => {
      lastTime.current = time;
      tickRef.current(time);
    });
  };

  const stepOnce = () => {
    if (running || finished || watch || batchRunning) return;
    setPredictOpen(false);
    setRoundStarted(true);
    advanceRound(0.1);
  };

  const reset = () => {
    pause();
    setSpeed(1);
    setPrediction({});
    setPredictOpen(false);
    newBoard();
  };

  const changeRules = (id) => {
    pause();
    setRulesId(id);
    save("rps-rules", id);
    const next = getRules(id);
    setScores((prev) => Object.fromEntries(Object.keys(prev).map((type) => [type, 0])));
    setPrediction({});
    setPredictOpen(false);
    setPredictType(next.types[0]);
    if (!next.types.includes(brush)) setBrush(next.types[0]);
    if (bet !== "none" && !next.types.includes(bet)) setBet("none");
    newBoard();
  };

  // Speed and radius take hold straight away, which counts as meddling with a bet. Starting counts need a
  // new board, so they only change the board while a round hasn't started.
  const changeSandbox = (next) => {
    const before = JSON.stringify(roundCountsNow());
    setSandbox(next);
    save("rps-sandbox", next);
    if (roundStartedRef.current && betRef.current !== "none") setMeddled(true);
    if (!roundStartedRef.current && JSON.stringify(roundCountsNow()) !== before) newBoard();
  };
  const resetSandbox = () => {
    const fresh = defaultSandbox();
    changeSandbox(roundStarted ? { ...fresh, counts: sandbox.counts } : fresh);
  };

  const togglePortals = () => {
    setPortals((value) => !value);
    if (roundStartedRef.current) {
      setMeddled(true);
      setPortalUsed(true);
    }
    draw();
  };

  const togglePredict = () => {
    if (finished) {
      newBoard();
      setPrediction({});
      setPredictOpen(true);
      return;
    }
    setPredictOpen((open) => !open);
  };
  const sketch = useCallback((type, curve) => setPrediction((prev) => ({ ...prev, [type]: curve })), [setPrediction]);
  const sketchPreset = (type, kind) => sketch(type, presetCurve(kind, 1 / types.length));

  const changeSpeed = (factor) => setSpeed((s) => Math.min(MAX_SPEED, Math.max(MIN_SPEED, factor ? s * factor : 1)));

  const changeCount = (e) => {
    const value = parseInt(e.target.value, 10);
    if (Number.isNaN(value)) return;
    if (value > MAX_COUNT) toast(`The most you can have is ${MAX_COUNT} of each.`, "error");
    setCount(Math.min(MAX_COUNT, Math.max(1, value)));
    newBoard();
  };

  // Clicking the board drops in a new piece of the selected type
  const drop = (e) => {
    if (watch) return;
    if (entities.current.length >= MAX_ENTITIES) {
      toast(`The board is full (${MAX_ENTITIES} pieces).`, "error");
      return;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    entities.current.push(createEntity(brush, (e.clientX - rect.left) / size.current.zoom, (e.clientY - rect.top) / size.current.zoom));
    clampToBounds(entities.current, size.current.width, size.current.height);
    if (roundStarted && bet !== "none") setMeddled(true);
    const current = countTypes(entities.current, rules);
    setCounts(current);
    // Dropping a different type onto a finished board brings it back to life. That round is
    // already decided, so a bet or prediction on it no longer counts.
    if (finished && !getWinner(current)) {
      setFinished(false);
      setResult(null);
      setRevived(true);
      setMeddled(true);
    }
    recordSample();
    draw();
  };

  const watchChange = useCallback(
    (state) => {
      const was = watchRef.current;
      setWatch(state);
      if (state && !was) {
        cancelAnimationFrame(frame.current);
        setRunning(false);
        setExtrasOpen(false);
        if (!size.current.full) wrapperRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      } else if (!state && was) {
        batchEntities.current = null;
        drawEntities(entities.current);
      }
    },
    [setWatch, setRunning, watchRef, drawEntities],
  );

  const onBatchStart = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setRunning(false);
  }, [setRunning]);

  const watchMessage = () => {
    const { index, total, counts: c, holding, lastWinner } = watch;
    if (!holding) return `Simulation ${index} / ${total} · ${shownRules.types.map((t) => `${EMOJI[t]} ${c[t]}`).join(" ")}`;
    return lastWinner ? `${EMOJI[lastWinner]} ${LABEL[lastWinner]} wins game ${index}` : `Game ${index} ran out of time`;
  };
  const boardLabel = `${watch ? `Simulation game ${watch.index} of ${watch.total}` : "Arena"}: ${shownRules.types
    .map((type) => `${shownCounts[type]} ${shownRules.plural[type]}`)
    .join(", ")}`;

  return (
    <div className="rps fs-wide">
      <div className="fs-side">
      <div className="rps-stats">
        <p className="rps-legend" aria-label="On the board">
          {shownRules.types.map((type) => (
            <span className="rps-count" key={type}>
              <span className="swatch" style={{ background: shownRules.color[type] }} />
              {EMOJI[type]} {LABEL[type]} <strong>{shownCounts[type]}</strong>
            </span>
          ))}
        </p>
        <p>
          <span className="rps-label">Rounds won</span>
          {types.map((type) => <span className="rps-count" key={type}>{LABEL[type]}: {scores[type]}</span>)}
        </p>
      </div>

      <div className="rps-row">
        <button className="btn primary" disabled={!!watch} onClick={() => (running ? pause() : start())}>
          {running ? "Pause" : finished ? "New round" : roundStarted ? "Resume" : "Start"}
        </button>
        <button className="btn small" disabled={!!watch} onClick={reset}>Reset</button>
        <button
          className="btn small"
          onClick={stepOnce}
          disabled={running || finished || !!watch || batchRunning}
          title="Advance 0.1 simulated seconds while paused. This starts the round and locks predictions."
        >
          Step +0.1s
        </button>
        <output className="rps-clock" aria-label="Simulated time">{simulatedSeconds.toFixed(1)}s</output>
        <SoundToggle />
        {finished && outcome && (
          <button className="btn small" onClick={() => shareResult(`${shareText(outcome)}\n${location.origin}/play/rps-sim`)}>Share</button>
        )}
      </div>

      <div className="rps-row">
        <div className="rps-speed" role="group" aria-label="Speed">
          <button className="btn small" onClick={() => changeSpeed(1 / 1.5)} aria-label="Slower">−</button>
          <button className="btn small rps-speed-value" onClick={() => changeSpeed()} title="Reset speed">
            {speed.toFixed(2).replace(/\.?0+$/, "")}×
          </button>
          <button className="btn small" onClick={() => changeSpeed(1.5)} aria-label="Faster">+</button>
        </div>
        <label className="rps-number">
          Per type
          <input type="number" min="1" max={MAX_COUNT} value={count} disabled={running || !!watch} onChange={changeCount} />
        </label>
        <button type="button" className="btn small" aria-expanded={sandboxOpen} aria-controls="rps-sandbox" onClick={() => setSandboxOpen((o) => !o)}>
          Sandbox
        </button>
        <button type="button" className="btn small fs-only rps-more" onClick={() => setExtrasOpen(true)}>Chart &amp; batch</button>
        {custom && <span className="rps-badge">Custom rules</span>}
        <button className="btn small" aria-pressed={portals} onClick={togglePortals} disabled={!!watch || batchRunning}>
          {portals ? "◉ Portals on" : "◎ Portals"}
        </button>
      </div>

      <div className="rps-row">
        <Segmented label="Rules" options={RULES_OPTIONS} value={rulesId} onChange={changeRules} disabled={running || !!watch || batchRunning} />
        <div className="rps-group">
          <span className="rps-label">Bet</span>
          <Segmented label="Bet on a winner" options={betOptions} value={bet} onChange={setBet} disabled={roundStarted} />
          {bet !== "none" && <span className="rps-streak" title={`Best streak: ${bestStreak}`}>🔥 {streak}</span>}
        </div>
        <div className="rps-group">
          <span className="rps-label">Drop</span>
          <Segmented label="Piece to drop" options={brushOptions} value={brush} onChange={setBrush} />
        </div>
      </div>

      {portals && (
        <p className="rps-muted" role="status">
          {teleports} wormhole jumps. Enter A, come out at B. Rounds with portals don't count for bets or predictions.
        </p>
      )}

      <SandboxPanel
        open={sandboxOpen}
        rules={rules}
        sandbox={sandbox}
        count={count}
        custom={custom}
        lockCounts={roundStarted || running || !!watch}
        onChange={changeSandbox}
        onReset={resetSandbox}
      />

      </div>

      <div className="fs-fit">
      <div className="rps-board" ref={wrapperRef}>
        <canvas ref={canvasRef} role="img" aria-label={boardLabel} onPointerDown={drop} />
        {watch && <p className="rps-board-overlay" aria-hidden="true">{watchMessage()}</p>}
      </div>

      </div>

      {/* Beside the board on a big fullscreen; opens over it on a small one */}
      <div className={`fs-more rps-extras${extrasOpen ? " open" : ""}`}>
      <div className="rps-chart-wrap">
        <PopulationChart
          getSamples={() => samples.current}
          version={samplesVersion}
          rules={rules}
          predicting={predictOpen && predictState === "idle"}
          predictType={predictType}
          prediction={prediction}
          showPrediction={finished && result !== null}
          onSketch={sketch}
          actions={
            <PredictControls
              rules={rules}
              state={predictState}
              active={predictOpen}
              type={predictType}
              prediction={prediction}
              result={result}
              onType={setPredictType}
              onToggle={togglePredict}
              onClear={(type) => sketch(type, emptyCurve())}
              onPreset={sketchPreset}
            />
          }
        />
      </div>

      <BatchPanel
        count={startCounts(sandbox, rules, count)}
        rules={rules}
        sim={simOptions(sandbox)}
        custom={custom}
        boardSize={() => (batchSize.current = size.current)}
        onStart={onBatchStart}
        drawBoard={drawBatch}
        onWatchChange={watchChange}
        onRunningChange={setBatchRunning}
      />
      <button type="button" className="btn primary fs-only rps-back" onClick={() => setExtrasOpen(false)}>Back to the board</button>
      </div>
    </div>
  );
}
