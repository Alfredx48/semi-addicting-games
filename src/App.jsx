import {selectManifest} from "./appManifest";
import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import SiteHeader from "./components/SiteHeader.jsx";
import Home from "./pages/Home.jsx";
import Play from "./pages/Play.jsx";
import WorkInProgress from "./pages/WorkInProgress.jsx";
import NotFound from "./pages/NotFound.jsx";

export default function App() {
  const { pathname } = useLocation();
  // Braces matter: newer browsers make scrollTo() return a Promise, and React
  // would try to call anything an effect returns as its cleanup function.
  useEffect(() => {
    selectManifest(pathname);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <SiteHeader />
      <main className="wrap">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/play/:id" element={<Play />} />
          <Route path="/workinprogress" element={<WorkInProgress />} />
          {/* Links from the 2022 site keep working. */}
          <Route path="/tic_tac_toe" element={<Play id="tictactoe" />} />
          <Route path="/hangman" element={<Play id="hangman" />} />
          <Route path="/reviews" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="site-footer">
        <div className="wrap">
          <span>Semi-Addicting Games · a love letter to the flash game sites of the 2000s.</span>
          <span>First built in 2022 by Alfred, Cameron &amp; John. Rebuilt in 2026.</span>
        </div>
      </footer>
    </>
  );
}
