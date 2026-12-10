import { useCallback, useRef, useState } from "react";

// State that animation-frame callbacks can also read straight away: `ref.current` changes
// as soon as `set` is called, while the component re-renders as usual.
export function useRefState(initial) {
  const [value, setValue] = useState(initial);
  const ref = useRef(value);
  const set = useCallback((next) => {
    const v = typeof next === "function" ? next(ref.current) : next;
    ref.current = v;
    setValue(v);
  }, []);
  return [value, set, ref];
}
