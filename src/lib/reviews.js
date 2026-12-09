import { normalizeGameId } from "../games/registry";

// Reviews live in Supabase (table `public.reviews`, see supabase/migrations).
// We talk to its REST API with fetch, so the site needs no Supabase SDK.
// The publishable key is meant to be public; row-level security decides what
// visitors may do (read everything, post 1-5 star reviews, nothing else).
const BASE = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_KEY;
const API = `${BASE}/rest/v1/reviews`;
const HEADERS = { apikey: KEY, "content-type": "application/json" };

function assertConfigured() {
  if (!BASE || !KEY) throw new Error("VITE_SUPABASE_URL and VITE_SUPABASE_KEY are not set");
}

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
  assertConfigured();
  const res = await fetch(`${API}?select=*&order=created_at.desc&limit=500`, { headers: HEADERS });
  if (!res.ok) throw new Error(`Reviews server said ${res.status}`);
  return (await res.json()).map(cleanReview);
}

export async function postReview({ game, name, rating, review }) {
  assertConfigured();
  const res = await fetch(API, {
    method: "POST",
    headers: { ...HEADERS, prefer: "return=representation" },
    body: JSON.stringify({ game, name: name.trim(), rating: Number(rating), review: review.trim() }),
  });
  if (!res.ok) throw new Error(`Reviews server said ${res.status}`);
  const [row] = await res.json();
  return cleanReview(row);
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
