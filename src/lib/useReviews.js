import { useEffect, useState } from "react";
import { fetchReviews } from "./reviews";

// One fetch per page load, shared by the homepage tiles and the reviews page.
let cache = null;

export function useReviews() {
  const [state, setState] = useState(() =>
    cache ? { reviews: cache, status: "ready" } : { reviews: [], status: "loading" },
  );

  useEffect(() => {
    if (cache) return;
    let alive = true;
    fetchReviews()
      .then((reviews) => {
        cache = reviews;
        if (alive) setState({ reviews, status: "ready" });
      })
      .catch(() => alive && setState({ reviews: [], status: "error" }));
    return () => {
      alive = false;
    };
  }, []);

  const add = (review) => {
    cache = [review, ...(cache ?? [])];
    setState({ reviews: cache, status: "ready" });
  };

  return { ...state, add };
}
