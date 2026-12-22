import { paddleHalf } from "./physics";
import { unprojectY } from "./projection";
import { C } from "./config";
export function controls(canvas, g, prefs, pause) {
  const keys = new Set(),
    fingers = new Map(),
    local = g.mode === "local",
    side = g.guest ? 1 : 0;
  const abort = new AbortController();
  function on(el, event, fn) {
    el.addEventListener(event, fn, { signal: abort.signal });
  }
  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  function key(e) {
    if (g.paused || e.repeat) return;
    if (e.code === "Escape" && e.type === "keydown") return pause();
    if (!["KeyW", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "Space"].includes(e.code)) return;
    e.preventDefault();
    if (e.type === "keydown") {
      keys.add(e.code);
      if (local ? e.code === "KeyD" : e.code === "Space") g.tap(side);
      if (local && e.code === "ArrowLeft") g.tap(1);
    } else keys.delete(e.code);
    g.axes[side] = axis("KeyS", "KeyW") || (local ? 0 : axis("ArrowDown", "ArrowUp"));
    if (local) g.axes[1] = axis("ArrowDown", "ArrowUp");
  }
  on(window, "keydown", key);
  on(window, "keyup", key);
  on(canvas, "pointerdown", (e) => {
    if (g.paused) return;
    if (g.phase === "replay") {
      g.skip();
      return;
    }
    if (e.pointerType === "mouse") {
      if (!local) g.tap(side);
      return;
    }
    const rect = canvas.getBoundingClientRect(),
      i = local ? +(e.clientX > rect.left + rect.width / 2) : side;
    if (e.buttons && !canvas.hasPointerCapture(e.pointerId)) canvas.setPointerCapture(e.pointerId);
    const steer = ![...fingers.values()].some((f) => f.i === i && f.steer);
    fingers.set(e.pointerId, { i, steer, y: e.clientY });
    if (steer) g.players[i].target = g.players[i].y;
    else g.tap(i);
  });
  on(canvas, "pointermove", (e) => {
    if (g.paused) return;
    const rect = canvas.getBoundingClientRect(),
      scale = C.height / (g.screenHeight || rect.height || 1);
    if (e.pointerType === "mouse" && !local)
      g.players[side].target = unprojectY(
        C.height / 2 + (e.clientY - rect.top - rect.height / 2 - (g.centerOffset || 0)) * scale,
      );
    const f = fingers.get(e.pointerId);
    if (f?.steer) {
      // Reverse immediately after reaching the rail, even between physics ticks.
      const p = g.players[f.i],
        half = paddleHalf(p);
      p.target = Math.max(
        half,
        Math.min(C.height - half, p.target + (e.clientY - f.y) * scale * prefs.sensitivity),
      );
      if (f.y !== e.clientY) g.steered = true;
      f.y = e.clientY;
    }
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    on(canvas, event, (e) => {
      const f = fingers.get(e.pointerId);
      if (f?.steer) g.players[f.i].target = g.players[f.i].y;
      fingers.delete(e.pointerId);
    });
  g.resetInput = () => {
    for (const f of fingers.values()) if (f.steer) g.players[f.i].target = g.players[f.i].y;
    keys.clear();
    fingers.clear();
    g.axes = [0, 0];
  };
  on(window, "blur", g.resetInput);
  on(window, "orientationchange", g.resetInput);
  return () => {
    g.resetInput();
    abort.abort();
  };
}
