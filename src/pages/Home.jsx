import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import GameArt, { GameIcon } from "../components/GameArt.jsx";
import GameTile from "../components/GameTile.jsx";
import { CATEGORIES, GAMES, gameById, gameOfTheDay } from "../games/registry";
import { getPlays } from "../lib/progress";
import { averageRatings } from "../lib/reviews";
import { useReviews } from "../lib/useReviews";

export default function Home() {
  const [category, setCategory] = useState("All");
  const { reviews } = useReviews();
  const ratings = useMemo(() => averageRatings(reviews), [reviews]);
  const gotd = gameOfTheDay();
  const playable = GAMES.filter((g) => g.status === "play").length;

  const shown = category === "All" ? GAMES : GAMES.filter((g) => g.category === category);
  // Playable cabinets first, then everything still under construction.
  const sorted = [...shown].sort((a, b) => (a.status === b.status ? 0 : a.status === "play" ? -1 : 1));

  const mostPlayed = Object.entries(getPlays())
    .filter(([id]) => gameById(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <>
      <section className="hero">
        <div className="hero-intro">
          <h1 className="fx font-effect-3d-float spin-in">Semi-Addicting Games</h1>
          <p>
            Free games, no downloads, no sign-up. Like the sites we played in the computer lab,
            only slightly less addicting. Probably.
          </p>
          <div className="hero-stats">
            <span className="chip">🕹️ {playable} playable</span>
            <span className="chip">🚧 {GAMES.length - playable} under construction</span>
            <span className="chip">⭐ {reviews.length} reviews</span>
          </div>
        </div>
        <Link
          to={`/play/${gotd.id}`}
          className="gotd"
          style={{ background: `linear-gradient(135deg, ${gotd.colors[0]}, ${gotd.colors[1]})` }}
        >
          <GameArt id={gotd.id} className="art" />
          <span className="label">GAME OF THE DAY</span>
          <h2>{gotd.title}</h2>
          <p>{gotd.blurb}</p>
        </Link>
      </section>

      <h2 className="section-title">
        All games <small>{GAMES.length} cabinets</small>
      </h2>
      <div className="filters" role="group" aria-label="Filter by category">
        {["All", ...CATEGORIES].map((c) => (
          <button
            key={c}
            className="btn small"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="grid" style={{ marginTop: 16 }}>
        {sorted.map((g, i) => (
          <GameTile key={g.id} game={g} rating={ratings[g.id]} index={i} />
        ))}
      </div>

      {mostPlayed.length > 0 && (
        <>
          <h2 className="section-title">
            Your most played <small>saved on this device</small>
          </h2>
          <ol className="most-played">
            {mostPlayed.map(([id, n]) => (
              <li key={id}>
                <Link to={`/play/${id}`}>
                  <GameIcon game={gameById(id)} size={28} />
                  {gameById(id).title}
                  <span className="count">{n} {n === 1 ? "play" : "plays"}</span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}
