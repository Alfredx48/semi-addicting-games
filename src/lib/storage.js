// Small, crash-proof wrapper around localStorage. Private windows and blocked
// storage throw on access, so every call falls back to a default.
const PREFIX = "sag:";

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: progress just won't persist */
  }
}
