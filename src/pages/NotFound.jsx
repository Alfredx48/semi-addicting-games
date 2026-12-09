import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div style={{ textAlign: "center", padding: "60px 0" }}>
      <h1 className="page-title fx font-effect-fire-animation spin-in" style={{ fontSize: "clamp(4rem, 20vw, 9rem)" }}>404</h1>
      <p className="muted">This cabinet's been unplugged. Or it never existed.</p>
      <Link to="/" className="btn primary">Back to the arcade</Link>
    </div>
  );
}
