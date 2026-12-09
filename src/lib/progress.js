import { useCallback, useState } from "react";
import { load, save } from "./storage";

// Is `score` better than `best` for a game whose scores run high or low?
export function isBetter(score, best, order = "high") {
  if (order === "high" && score <= 0) return false;
  if (best == null) return true;
  return order === "low" ? score < best : score > best;
}

export function getBest(gameId) {
  return load(`best:${gameId}`, null);
}

export function getPlays() {
  return load("plays", {});
}

export function countPlay(gameId) {
  const plays = getPlays();
  plays[gameId] = (plays[gameId] ?? 0) + 1;
  save("plays", plays);
}

// Games call report(score) when a round ends. Returns true on a new record.
export function useBestScore(gameId, order = "high") {
  const [best, setBest] = useState(() => getBest(gameId));
  const report = useCallback(
    (score) => {
      const current = getBest(gameId);
      if (!isBetter(score, current, order)) return false;
      save(`best:${gameId}`, score);
      setBest(score);
      return true;
    },
    [gameId, order],
  );
  return [best, report];
}
