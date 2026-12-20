// The shape of the space a game has in fullscreen, so a game whose board isn't square
// can lie it down or stand it up as the screen (or a rotated phone) asks.
import { useEffect, useState } from "react";

// "tall" or "wide" in fullscreen, null in a window. `ref` is any element in the game.
export function useStageShape(ref) {
  const [shape, setShape] = useState(null);
  useEffect(() => {
    const stage = ref.current?.closest(".frame-stage");
    if (!stage || typeof ResizeObserver === "undefined") return;
    const check = () => setShape(stage.closest(".frame.full") ? (stage.clientHeight > stage.clientWidth ? "tall" : "wide") : null);
    const observer = new ResizeObserver(check);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [ref]);
  return shape;
}
