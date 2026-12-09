import { normalizeGameId } from "../games/registry";

// The 2022 json-server backend. See ROADMAP.md: reviews move to storage that
// survives restarts in a later step, and only this file has to change.
const API = "https://reviews-json.onrender.com/posts";

export function cleanReview(r) {
  return {
    id: r.id,
    game: normalizeGameId(r.game),
    name: String(r.name ?? "Anonymous").slice(0, 40) || "Anonymous",
    rating: Math.max(0, Math.min(5, Math.round(Number(r.rating) || 0))),
    review: String(r.review ?? "").slice(0, 500),
  };
}

export async function fetchReviews() {
  const res = await fetch(API);
  if (!res.ok) throw new Error(`Reviews server said ${res.status}`);
  const data = await res.json();
  return data.map(cleanReview).reverse();
}

export async function postReview({ game, name, rating, review }) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ game, name: name.trim(), rating: Number(rating), review: review.trim() }),
  });
  if (!res.ok) throw new Error(`Reviews server said ${res.status}`);
  return cleanReview(await res.json());
}

export function averageRatings(reviews) {
  const sums = {};
  for (const r of reviews) {
    const s = (sums[r.game] ??= { total: 0, count: 0 });
    s.total += r.rating;
    s.count += 1;
  }
  return Object.fromEntries(
    Object.entries(sums).map(([g, s]) => [g, { avg: s.total / s.count, count: s.count }]),
  );
}
