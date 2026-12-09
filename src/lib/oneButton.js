// One-button input for games like Cave Flyer and Stack Tower: Space, Up, W or Enter
// on the keyboard, or holding the mouse or a finger on the play area.
// onDown fires when the first input goes down and onUp when the last one comes up,
// so holding Space and touching the screen together still counts as one press.
import { useEffect, useLayoutEffect, useRef } from "react";

export const ONE_BUTTON_KEYS = new Set([" ", "Spacebar", "ArrowUp", "w", "W", "Enter"]);

// Keys pressed on these belong to them (a focused button's Space clicks it)
const OWNS_KEYS = "button, input, select, textarea, a, [role=radio], [contenteditable]";

export function useOneButton(targetRef, { onDown, onUp, enabled = true }) {
  const handlers = useRef({ onDown, onUp, enabled });
  useLayoutEffect(() => {
    handlers.current = { onDown, onUp, enabled };
  });

  useEffect(() => {
    const held = new Set();
    const press = (source) => {
      if (!handlers.current.enabled || held.has(source)) return;
      held.add(source);
      if (held.size === 1) handlers.current.onDown?.();
    };
    const release = (source) => {
      if (!held.delete(source)) return;
      if (held.size === 0) handlers.current.onUp?.();
    };
    const releaseAll = () => {
      if (!held.size) return;
      held.clear();
      handlers.current.onUp?.();
    };

    const keyDown = (e) => {
      if (!ONE_BUTTON_KEYS.has(e.key) || e.target.closest?.(OWNS_KEYS)) return;
      e.preventDefault(); // no page scroll on Space or Up
      if (!e.repeat) press(`key:${e.key.toLowerCase()}`);
    };
    const keyUp = (e) => {
      if (ONE_BUTTON_KEYS.has(e.key)) release(`key:${e.key.toLowerCase()}`);
    };
    const pointerDown = (e) => {
      if (e.button > 0) return; // left button, touch or pen only
      e.preventDefault(); // stops text selection and the delayed mouse events after a touch
      press(`pointer:${e.pointerId}`);
    };
    const pointerUp = (e) => release(`pointer:${e.pointerId}`);
    const hidden = () => document.hidden && releaseAll();

    const target = targetRef.current;
    target?.addEventListener("pointerdown", pointerDown);
    window.addEventListener("pointerup", pointerUp);
    window.addEventListener("pointercancel", pointerUp);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      target?.removeEventListener("pointerdown", pointerDown);
      window.removeEventListener("pointerup", pointerUp);
      window.removeEventListener("pointercancel", pointerUp);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [targetRef]);
}
