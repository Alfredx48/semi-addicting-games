import { Link } from "react-router-dom";
import GameArt from "./GameArt.jsx";
import Stars from "./Stars.jsx";

export default function GameTile({ game, rating, index = 0 }) {
  const soon = game.status === "soon";
  const badge = soon ? "soon" : game.badge;
  return (
    <Link
      to={`/play/${game.id}`}
      className={`tile${soon ? " soon" : ""}`}
      style={{ animationDelay: `${Math.min(index, 12) * 40}ms` }}
    >
      <div className="tile-art" style={{ background: `linear-gradient(135deg, ${game.colors[0]}, ${game.colors[1]})` }}>
        <GameArt id={game.id} className="art" />
        {badge && <span className={`badge ${badge}`}>{badge === "soon" ? "SOON" : badge.toUpperCase()}</span>}
      </div>
      <div className="tile-body">
        <span className="tile-title">{game.title}</span>
        <span className="tile-meta">
          <span>{game.category}</span>
          {rating ? <Stars value={rating.avg} count={rating.count} /> : null}
        </span>
      </div>
    </Link>
  );
}
