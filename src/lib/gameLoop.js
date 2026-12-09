// Shared pieces for the action games: a frame loop, pausing when the tab is hidden,
// and a canvas that stays sharp at any size.
import { useEffect, useLayoutEffect, useRef } from "react";

// The longest step one frame may take, in seconds. A tab that stalls for a moment
// would otherwise move things a long way at once (straight through a wall, say).
export const MAX_DT = 0.05;

// Calls frame(dt, now) on every animation frame while the component is mounted.
// `dt` is in seconds and capped at MAX_DT. The latest `frame` is always used, so it
// can read fresh props and state without restarting the loop.
export function useFrameLoop(frame) {
  const latest = useRef(frame);
  useLayoutEffect(() => {
    latest.current = frame;
  });
  useEffect(() => {
    let raf;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(MAX_DT, Math.max(0, (now - last) / 1000));
      last = now;
      latest.current(dt, now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
}

// Calls onHide when the player switches tabs or apps, so a game can pause itself
export function usePauseOnHide(onHide) {
  const latest = useRef(onHide);
  useLayoutEffect(() => {
    latest.current = onHide;
  });
  useEffect(() => {
    const check = () => document.hidden && latest.current();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);
}

// Matches a canvas's pixels to its size on screen (up to 2× for sharp phones) and
// returns a context that draws in CSS pixels, with the width and height to draw in.
export function fitCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

// A small seeded random generator (mulberry32). The same seed gives the same
// sequence, which keeps daily challenges identical for everyone and tests exact.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Today's date as a number like 20261209, in the player's own time zone
export function todaySeed(date = new Date()) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}
