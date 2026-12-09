import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Stars from "../components/Stars.jsx";
import { GAMES, gameTitle } from "../games/registry";
import { averageRatings, postReview } from "../lib/reviews";
import { useReviews } from "../lib/useReviews";

const GAME_OPTIONS = [...GAMES.map((g) => g.id), "construction-zone"];
const blank = (game) => ({ game, name: "", rating: 0, review: "" });

export default function Reviews() {
  const [params, setParams] = useSearchParams();
  const filter = params.get("game") ?? "all";
  const { reviews, status, add } = useReviews();
  const [form, setForm] = useState(() => blank(GAME_OPTIONS.includes(filter) ? filter : "hangman"));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [thanks, setThanks] = useState(false);

  const ratings = useMemo(() => averageRatings(reviews), [reviews]);
  const shown = filter === "all" ? reviews : reviews.filter((r) => r.game === filter);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setThanks(false);
    if (!form.name.trim()) return setError("Tell us who you are. A fake name is fine.");
    if (!form.rating) return setError("Pick a star rating.");
    if (form.review.trim().length < 3) return setError("Write at least a few words.");
    setError("");
    setSending(true);
    try {
      add(await postReview(form));
      setForm(blank(form.game));
      setThanks(true);
      setParams(form.game === "construction-zone" ? {} : { game: form.game });
    } catch {
      setError("The reviews server didn't answer. It may be waking up; try again in a minute.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <h1 className="page-title fx font-effect-anaglyph spin-in">Reviews</h1>
      <p className="muted">Honest opinions from real players and at least one horror-movie villain.</p>

      <div className="reviews-layout">
        <form className="card" onSubmit={submit} noValidate>
          <h2 className="section-title" style={{ marginTop: 0 }}>Leave a review</h2>
          <div className="field">
            <label htmlFor="r-game">Game</label>
            <select id="r-game" value={form.game} onChange={set("game")}>
              {GAME_OPTIONS.map((id) => (
                <option key={id} value={id}>{gameTitle(id)}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="r-name">Name</label>
            <input id="r-name" maxLength={40} value={form.name} onChange={set("name")} autoComplete="nickname" />
          </div>
          <fieldset className="field star-input" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={n <= form.rating ? "on" : ""}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
                aria-pressed={n === form.rating}
                onClick={() => setForm((f) => ({ ...f, rating: n }))}
              >
                ★
              </button>
            ))}
          </fieldset>
          <div className="field">
            <label htmlFor="r-text">Review</label>
            <textarea id="r-text" maxLength={500} value={form.review} onChange={set("review")} />
            <span className="hint">{form.review.length}/500</span>
          </div>
          {error && <p className="notice error" role="alert">{error}</p>}
          {thanks && <p className="notice" role="status">Thanks! Your review is up.</p>}
          <button className="btn primary" disabled={sending} style={{ width: "100%" }}>
            {sending ? "Sending…" : "Post review"}
          </button>
        </form>

        <div>
          <div className="filters" role="group" aria-label="Show reviews for">
            {["all", ...GAME_OPTIONS.filter((id) => id === filter || ratings[id])].map((id) => (
              <button
                key={id}
                className="btn small"
                aria-pressed={filter === id}
                onClick={() => setParams(id === "all" ? {} : { game: id })}
              >
                {id === "all" ? "All" : gameTitle(id)}
                {ratings[id] && <span className="muted"> {ratings[id].avg.toFixed(1)}★</span>}
              </button>
            ))}
          </div>
          <div className="review-list" style={{ marginTop: 16 }}>
            {status === "loading" && (
              <p className="notice">Loading reviews… the server naps when nobody's around, so this can take a moment.</p>
            )}
            {status === "error" && <p className="notice error">Couldn't reach the reviews server. Try again later.</p>}
            {status === "ready" && shown.length === 0 && (
              <p className="notice">No reviews for this one yet. Be the first.</p>
            )}
            {shown.map((r) => (
              <article key={r.id} className="card review">
                <header>
                  <span className="who">{r.name}</span>
                  <Stars value={r.rating} />
                  <span className="muted">on {gameTitle(r.game)}</span>
                </header>
                <p>{r.review}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
