import { useEffect, useRef, useState } from "react";
import { spreadLabels } from "./chartLayout";
import { completeCurve, emptyCurve, paintCurve, POINTS } from "./prediction";
import { CLASSIC, EMOJI, LABEL } from "./simulation";

const HEIGHT = 150;
const PAD = { top: 12, right: 40, bottom: 22, left: 32 };
const LABEL_GAP = 15; // minimum vertical space between end-of-line labels
const AXIS_TEXT = "#a3b1c6";
const GRID = "rgba(226, 232, 240, 0.1)";
const SURFACE = "#1f2738";

// Index of the sample closest to time `t` (samples are sorted by t)
function nearestIndex(samples, t) {
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && t - samples[lo - 1].t < samples[lo].t - t) lo--;
  return lo;
}

// Live line chart of each type's population over simulated time. `getSamples()` returns
// [{ t, [type]: count }] and `version` changes whenever it grows. While `predicting`, the chart
// becomes a sketch pad for `predictType`, calling `onSketch(type, curve)`; `showPrediction` lays
// the sketch over the real curves, dashed. `actions` is extra header content.
export default function PopulationChart({ getSamples, version, rules = CLASSIC, predicting, predictType, prediction = {}, showPrediction, onSketch, actions }) {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const drawing = useRef(null); // last { x, y } of a sketch stroke in progress
  const [width, setWidth] = useState(0);
  const [pointerX, setPointerX] = useState(null); // px within the canvas, while hovering
  const types = rules.types;
  const total = (sample) => types.reduce((sum, type) => sum + (sample[type] ?? 0), 0);

  const scales = (samples) => {
    const tMax = Math.max(samples.at(-1)?.t ?? 0, 1);
    const yMax = Math.max(1, ...samples.map(total));
    const plotW = width - PAD.left - PAD.right;
    const plotH = HEIGHT - PAD.top - PAD.bottom;
    return { tMax, yMax, x: (t) => PAD.left + (t / tMax) * plotW, y: (v) => PAD.top + plotH - (v / yMax) * plotH };
  };

  // The sample under the pointer, kept as a position so the crosshair stays put as data arrives
  const hoveredIndex = (samples) => {
    if (pointerX === null || samples.length === 0) return null;
    const { tMax } = scales(samples);
    const t = ((pointerX - PAD.left) / (width - PAD.left - PAD.right)) * tMax;
    return nearestIndex(samples, Math.max(0, Math.min(tMax, t)));
  };

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const observer = new ResizeObserver(() => setWidth(wrapper.clientWidth));
    observer.observe(wrapper);
    setWidth(wrapper.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !width) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== width * dpr) canvas.width = width * dpr;
    canvas.height = HEIGHT * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const samples = getSamples();
    const scale = scales(samples);
    const { tMax, y } = scale;
    // While sketching, the scale is the starting population: nothing else is known yet
    const yMax = predicting ? Math.max(1, total(samples[0] ?? {})) : scale.yMax;
    const plotW = width - PAD.left - PAD.right;

    const drawCurve = (curve, max) => {
      let pen = false;
      ctx.beginPath();
      curve.forEach((value, i) => {
        if (value === null) {
          pen = false;
          return;
        }
        const px = PAD.left + (i / (curve.length - 1)) * plotW;
        if (pen) ctx.lineTo(px, y(value * max));
        else ctx.moveTo(px, y(value * max));
        pen = true;
      });
      ctx.stroke();
    };

    ctx.clearRect(0, 0, width, HEIGHT);
    ctx.font = "11px Sono, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1;
    for (const v of [0, yMax]) {
      ctx.beginPath();
      ctx.moveTo(PAD.left, Math.round(y(v)) + 0.5);
      ctx.lineTo(width - PAD.right, Math.round(y(v)) + 0.5);
      ctx.stroke();
    }
    ctx.fillStyle = AXIS_TEXT;
    ctx.textAlign = "right";
    ctx.fillText(String(yMax), PAD.left - 6, y(yMax));
    ctx.fillText("0", PAD.left - 6, y(0));
    ctx.textAlign = "left";
    ctx.fillText(predicting ? "Start" : "0s", PAD.left, HEIGHT - 8);
    ctx.textAlign = "right";
    ctx.fillText(predicting ? "End of round" : `${tMax.toFixed(tMax < 10 ? 1 : 0)}s`, width - PAD.right, HEIGHT - 8);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    if (predicting) {
      for (const type of types) {
        const curve = prediction[type];
        if (!curve) continue;
        ctx.strokeStyle = rules.color[type];
        ctx.lineWidth = type === predictType ? 3 : 2;
        drawCurve(curve, yMax);
      }
      if (!Object.values(prediction).some((curve) => curve?.some((v) => v !== null))) {
        ctx.fillStyle = AXIS_TEXT;
        ctx.textAlign = "center";
        ctx.fillText("Pick a type, then drag across here to draw its line", PAD.left + plotW / 2, HEIGHT / 2);
      }
      return;
    }
    if (samples.length === 0) return;
    const { x } = scale;
    ctx.lineWidth = 2;
    for (const type of types) {
      ctx.strokeStyle = rules.color[type];
      ctx.beginPath();
      samples.forEach((s, i) => (i ? ctx.lineTo(x(s.t), y(s[type])) : ctx.moveTo(x(s.t), y(s[type]))));
      ctx.stroke();
    }
    // Labels at the end of each line, nudged apart; a type that died out gets none
    const last = samples.at(-1);
    const alive = types.filter((type) => last[type] > 0);
    const spread = spreadLabels(alive.map((type) => y(last[type])), LABEL_GAP, PAD.top, HEIGHT - PAD.bottom);
    ctx.textAlign = "left";
    ctx.font = '12px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    alive.forEach((type, i) => ctx.fillText(EMOJI[type], x(last.t) + 8, spread[i]));

    if (showPrediction) {
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      for (const type of types) {
        const curve = completeCurve(prediction[type] ?? emptyCurve());
        if (!curve) continue;
        ctx.strokeStyle = rules.color[type];
        drawCurve(curve, scale.yMax);
      }
      ctx.setLineDash([]);
    }

    const h = hoveredIndex(samples);
    if (h !== null) {
      const s = samples[h];
      ctx.strokeStyle = "rgba(226, 232, 240, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(x(s.t)) + 0.5, PAD.top);
      ctx.lineTo(Math.round(x(s.t)) + 0.5, HEIGHT - PAD.bottom);
      ctx.stroke();
      for (const type of types) {
        ctx.beginPath();
        ctx.arc(x(s.t), y(s[type]), 4, 0, Math.PI * 2);
        ctx.fillStyle = rules.color[type];
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = SURFACE;
        ctx.stroke();
      }
    }
  });

  // A pointer position as { x, y }, both 0 to 1 across the plot (y up from the baseline)
  const plotPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left - PAD.left) / (width - PAD.left - PAD.right),
      y: 1 - (e.clientY - rect.top - PAD.top) / (HEIGHT - PAD.top - PAD.bottom),
    };
  };
  const sketch = (from, to) => {
    onSketch?.(predictType, paintCurve(prediction[predictType] ?? emptyCurve(POINTS), from, to));
    drawing.current = to;
  };

  let tip = null;
  if (!predicting) {
    const samples = getSamples();
    const h = hoveredIndex(samples);
    if (h !== null) tip = { sample: samples[h], left: Math.min(Math.max(scales(samples).x(samples[h].t), 70), width - 70) };
  }

  return (
    <figure className="rps-chart">
      <figcaption className="rps-chart-header">
        <span className="rps-label">Population over time</span>
        {actions}
      </figcaption>
      <div className="rps-chart-plot" ref={wrapperRef} data-version={version}>
        <canvas
          ref={canvasRef}
          style={{ height: `${HEIGHT}px` }}
          className={predicting ? "sketching" : undefined}
          role="img"
          aria-label={
            predicting
              ? `Drawing area for your predicted ${LABEL[predictType]?.toLowerCase()} line. Drag to draw it, or use Quick shape instead.`
              : `Line chart of how many ${types.map((type) => rules.plural[type]).join(", ")} are on the board over time`
          }
          onPointerDown={(e) => {
            if (!predicting) return;
            canvasRef.current.setPointerCapture?.(e.pointerId);
            const point = plotPoint(e);
            sketch(point, point);
          }}
          onPointerMove={(e) => {
            if (predicting) {
              if (drawing.current) sketch(drawing.current, plotPoint(e));
              return;
            }
            setPointerX(e.clientX - canvasRef.current.getBoundingClientRect().left);
          }}
          onPointerUp={() => (drawing.current = null)}
          onPointerCancel={() => (drawing.current = null)}
          onPointerLeave={() => setPointerX(null)}
        />
        {tip && (
          <div className="rps-chart-tooltip" style={{ left: `${tip.left}px` }}>
            <p className="rps-chart-tooltip-time">{tip.sample.t.toFixed(1)}s</p>
            {types.map((type) => (
              <p key={type}>
                <span className="swatch" style={{ background: rules.color[type] }} />
                {LABEL[type]}
                <strong>{tip.sample[type]}</strong>
              </p>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}
