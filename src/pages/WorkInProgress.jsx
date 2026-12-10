import { Link } from "react-router-dom";
import ConstructionZone from "../components/ConstructionZone.jsx";
import { GameIcon } from "../components/GameArt.jsx";
import { GAMES } from "../games/registry";

export default function WorkInProgress() {
  const soon = GAMES.filter((g) => g.status === "soon");
  return (
    <div className="frame">
      <div className="frame-stage">
        <ConstructionZone>
          {soon.length ? (
            <>
              <p>Our engineers are working around the clock. Here's what's on the workbench:</p>
              <div className="game-row" style={{ marginBottom: 20 }}>
                {soon.map((g) => (
                  <Link key={g.id} to={`/play/${g.id}`} className="chip" style={{ textDecoration: "none" }}>
                    <GameIcon game={g} size={22} /> {g.title}
                  </Link>
                ))}
              </div>
            </>
          ) : (
            <p style={{ marginBottom: 20 }}>
              The workbench is empty: all {GAMES.length} games are built and playable. Next on the list are
              achievements and global leaderboards. <Link to="/">Go play something</Link>.
            </p>
          )}
        </ConstructionZone>
      </div>
    </div>
  );
}
