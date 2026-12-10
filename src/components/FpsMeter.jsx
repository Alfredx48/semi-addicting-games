import { useEffect, useRef } from "react";

// Frames drawn per second, measured from the browser's own animation frames
// (the same clock every game draws on). Also shows the slowest frame in the
// last half second, since one long hitch feels worse than a steady lower rate.
export default function FpsMeter() {
  const ref = useRef(null);
  useEffect(() => {
    let raf;
    let last = performance.now();
    let since = last;
    let frames = 0;
    let worst = 0;
    const frame = (now) => {
      frames++;
      worst = Math.max(worst, now - last);
      last = now;
      if (now - since >= 500) {
        const fps = Math.round((frames * 1000) / (now - since));
        const el = ref.current;
        if (el) {
          el.textContent = `${fps} fps · ${Math.round(worst)} ms`;
          el.dataset.level = fps >= 55 ? "good" : fps >= 40 ? "ok" : "bad";
        }
        frames = 0;
        worst = 0;
        since = now;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="fps-meter" ref={ref} aria-live="off" title="Frames per second · slowest frame">
      – fps
    </div>
  );
}
