import { Link, NavLink } from "react-router-dom";

export default function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap">
        <Link to="/" className="logo" aria-label="Semi-Addicting Games home">
          <span className="logo-mark" aria-hidden="true">SA</span>
          <span className="logo-text">Semi-Addicting Games</span>
        </Link>
        <nav className="site-nav" aria-label="Main">
          <NavLink to="/" end>Games</NavLink>
          <NavLink to="/reviews">Reviews</NavLink>
          <NavLink to="/workinprogress"><span className="long">Construction Zone</span><span className="short">Coming soon</span></NavLink>
        </nav>
      </div>
    </header>
  );
}
