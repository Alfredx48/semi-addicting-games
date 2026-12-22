import { Suspense } from "react";
import { Link, useParams } from "react-router-dom";
import ConstructionZone from "../components/ConstructionZone.jsx";
import GameFrame from "../components/GameFrame.jsx";
import { gameById } from "../games/registry";
import NotFound from "./NotFound.jsx";

export default function Play({ id: fixedId }) {
  const params = useParams();
  const game = gameById(fixedId ?? params.id);
  if (!game) return <NotFound />;

  if (game.status === "soon") {
    return (
      <div className="frame">
        <div className="frame-stage">
          <ConstructionZone title={game.title}>
            <p>{game.blurb}</p>
            <p>This cabinet is still being built. Check back soon, or go play something that works.</p>
            <div className="game-row" style={{ marginBottom: 16 }}>
              <Link to="/" className="btn">Back to the arcade</Link>
            </div>
          </ConstructionZone>
        </div>
      </div>
    );
  }

  if (game.id === "pixel-rally") return <Suspense fallback={null}><game.component /></Suspense>;
  return <GameFrame key={game.id} game={game} />;
}
