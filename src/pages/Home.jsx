import { useState } from "react";
import { Link } from "react-router-dom";
import { rallyImage, rallyPath } from "../rallyMetadata";
import { GameIcon } from "../components/GameArt.jsx";
import GameTile from "../components/GameTile.jsx";
import { CATEGORIES, GAMES, gameById, gameOfTheDay } from "../games/registry";
import { getPlays } from "../lib/progress";

// Keep this order local to All. The daily pick and filters use registry order.
const featured = [
  "pixel-rally", "night-swarm", "tower-defense", "neon-ricochet", "critter-launch",
  "rps-sim", "tictactoe", "cave-flyer", "brick-drop", "snake",
];
const priority = new Map(featured.map((id, index) => [id, index]));

export default function Home() {
  const [category, setCategory] = useState("All");
  const gotd = gameOfTheDay();
  const playable = GAMES.filter((g) => g.status === "play").length;

  const shown = category === "All" ? GAMES : GAMES.filter((g) => g.category === category);
  // Playable cabinets first, then everything still under construction.
  const sorted = [...shown].sort((a, b) => {
    if (a.status !== b.status) return a.status === "play" ? -1 : 1;
    if (category !== "All") return 0;
    return (priority.get(a.id) ?? featured.length) - (priority.get(b.id) ?? featured.length);
  });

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
            <span className="chip">{playable} playable games</span>
            {playable < GAMES.length && <span className="chip">{GAMES.length - playable} under construction</span>}
          </div>
          {gotd.id !== "pixel-rally" && (
            <Link className="daily-pick" to={`/play/${gotd.id}`}>Game of the day · {gotd.title}</Link>
          )}
        </div>
        <article className="flagship">
          <img src={rallyImage} width="1200" height="630" fetchPriority="high"
            alt="Pixel Rally in play with cyan and pink paddles defending their nets" />
          <div>
            <h2>Pixel Rally</h2>
            <p>{gameById("pixel-rally").blurb}</p>
            <Link to={rallyPath} aria-label="Play Now – Pixel Rally">▶ Play Now</Link>
          </div>
        </article>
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
          <GameTile key={g.id} game={g} index={i} />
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
