// The prediction controls and the sandbox sliders, ported from the portfolio
import Segmented from "../../components/Segmented.jsx";
import { hasSketch, PRESETS } from "./prediction";
import { COUNT_RANGE, RADIUS_RANGE, SPEED_RANGE } from "./sandbox";

// `state` is 'idle' (before the round, can sketch), 'locked' (the round is on, or the board was
// changed after it ended) or 'done' (it ended, and Predict starts a fresh board).
export function PredictControls({ rules, state, active, type, prediction, result, onType, onToggle, onClear, onPreset }) {
  const options = rules.types.map((t) => ({
    value: t,
    label: `${rules.emoji[t]}${hasSketch(prediction[t]) ? " ✓" : ""}`,
    title: rules.label[t],
    ariaLabel: `Draw ${rules.label[t].toLowerCase()}`,
  }));
  const sketched = Object.values(prediction).some(hasSketch);
  return (
    <div className="rps-predict">
      {state === "idle" && active && (
        <>
          <Segmented label="Line to draw" options={options} value={type} onChange={onType} />
          <label className="rps-select">
            <span className="visually-hidden">Quick shape for the {rules.label[type]} line</span>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) onPreset(type, e.target.value);
              }}
            >
              <option value="">Quick shape…</option>
              {PRESETS.map((preset) => <option key={preset.value} value={preset.value}>{preset.label}</option>)}
            </select>
          </label>
          <button type="button" className="btn small" onClick={() => onClear(type)}>Clear line</button>
        </>
      )}
      {/* Always in the page, so screen readers announce the score when it appears */}
      <span className="rps-predict-note" role="status" aria-live="polite">
        {state === "locked" && sketched && "🔮 Prediction locked in"}
        {state === "done" && result && (
          <>
            🔮 Prediction score <strong>{result.score}</strong>/100{" "}
            <span className="rps-muted">({result.accuracy}% accurate; 0 = no better than a flat guess; dashed = your prediction)</span>
          </>
        )}
      </span>
      {state !== "locked" && (
        <button type="button" className="btn small" aria-pressed={active} onClick={onToggle}>
          {active ? "Done" : "🔮 Predict"}
        </button>
      )}
    </div>
  );
}

const times = (value) => `${value}×`;

// Sliders for bending the rules: how fast each type moves, how many of each start, and how close
// pieces must be to fight.
export function SandboxPanel({ open, rules, sandbox, count, custom, lockCounts, onChange, onReset }) {
  const update = (key, name, value) => onChange({ ...sandbox, [key]: { ...sandbox[key], [name]: value } });
  const read = (e) => parseFloat(e.target.value);
  return (
    <section className="rps-sandbox" id="rps-sandbox" aria-label="Sandbox" hidden={!open}>
      <div className="rps-sandbox-grid" role="group" aria-label="Per-type settings">
        <span className="rps-label">Type</span>
        <span className="rps-label">Speed</span>
        <span className="rps-label">Start count</span>
        {rules.types.map((name) => (
          <div className="rps-sandbox-row" key={name}>
            <span className="rps-sandbox-name">
              <span className="swatch" style={{ background: rules.color[name] }} />
              {rules.emoji[name]} {rules.label[name]}
            </span>
            <label className="rps-slider">
              <span className="rps-cap" aria-hidden="true">Speed</span>
              <input
                type="range"
                aria-label={`${rules.label[name]} speed`}
                min={SPEED_RANGE.min}
                max={SPEED_RANGE.max}
                step={SPEED_RANGE.step}
                value={sandbox.speed[name]}
                onChange={(e) => update("speed", name, read(e))}
              />
              <output>{times(sandbox.speed[name])}</output>
            </label>
            <label className="rps-slider">
              <span className="rps-cap" aria-hidden="true">Start</span>
              <input
                type="range"
                aria-label={`${rules.label[name]} starting count`}
                min={COUNT_RANGE.min}
                max={COUNT_RANGE.max}
                step="1"
                value={sandbox.counts[name] ?? count}
                disabled={lockCounts}
                onChange={(e) => update("counts", name, read(e) === count ? null : read(e))}
              />
              <output>{sandbox.counts[name] ?? count}</output>
            </label>
          </div>
        ))}
      </div>
      <label className="rps-slider rps-radius">
        <span>
          Interaction radius <small>how close pieces must be to fight</small>
        </span>
        <input
          type="range"
          aria-label="Interaction radius"
          min={RADIUS_RANGE.min}
          max={RADIUS_RANGE.max}
          step={RADIUS_RANGE.step}
          value={sandbox.radius}
          onChange={(e) => onChange({ ...sandbox, radius: read(e) })}
        />
        <output>{times(sandbox.radius)}</output>
      </label>
      <div className="rps-sandbox-foot">
        <p>Speed and radius change the round as it plays. Start counts apply to the next board.</p>
        <button type="button" className="btn small" disabled={!custom} onClick={onReset}>Reset to defaults</button>
      </div>
    </section>
  );
}
