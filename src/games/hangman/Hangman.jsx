import { useCallback, useEffect, useState } from "react";
import { load, save } from "../../lib/storage";
import { CATEGORIES, MAX_WRONG, dailyWord, dayNumber, gameStatus, pickWord, wrongGuesses } from "./logic";
import "./hangman.css";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

// Body parts appear one per wrong guess, in this order.
const PARTS = [
  <circle key="head" cx="140" cy="70" r="20" />,
  <line key="body" x1="140" y1="90" x2="140" y2="150" />,
  <line key="larm" x1="140" y1="110" x2="115" y2="130" />,
  <line key="rarm" x1="140" y1="110" x2="165" y2="130" />,
  <line key="lleg" x1="140" y1="150" x2="120" y2="180" />,
  <line key="rleg" x1="140" y1="150" x2="160" y2="180" />,
];

function Figure({ wrong }) {
  return (
    <svg className="hm-figure spin-in" viewBox="0 0 200 220" role="img" aria-label={`${wrong} of ${MAX_WRONG} wrong guesses`}>
      <g className="hm-gallows">
        <line x1="60" y1="20" x2="140" y2="20" />
        <line x1="140" y1="20" x2="140" y2="50" />
        <line x1="60" y1="20" x2="60" y2="210" />
        <line x1="20" y1="210" x2="100" y2="210" />
      </g>
      <g className="hm-body">{PARTS.slice(0, wrong)}</g>
    </svg>
  );
}

export default function Hangman({ onScore }) {
  const [category, setCategory] = useState("classic");
  const [mode, setMode] = useState("free");
  const [word, setWord] = useState(() => pickWord("classic"));
  const [guessed, setGuessed] = useState([]);
  const [streak, setStreak] = useState(() => load("hangman:streak", 0));
  const [daily, setDaily] = useState(() => load("hangman:daily", null));

  const status = gameStatus(word, guessed);
  const wrong = wrongGuesses(word, guessed);
  const today = dayNumber();
  const dailyDone = mode === "daily" && daily?.day === today && status === "playing";

  const newRound = useCallback(
    (nextMode = mode, nextCategory = category) => {
      setGuessed([]);
      setWord(nextMode === "daily" ? dailyWord() : pickWord(nextCategory, Math.random, word));
    },
    [mode, category, word],
  );

  const guess = useCallback(
    (letter) => {
      if (status !== "playing" || dailyDone || guessed.includes(letter)) return;
      const next = [...guessed, letter];
      setGuessed(next);
      const result = gameStatus(word, next);
      if (result === "playing") return;
      const nextStreak = result === "win" ? streak + 1 : 0;
      setStreak(nextStreak);
      save("hangman:streak", nextStreak);
      if (result === "win") onScore(nextStreak);
      if (mode === "daily") {
        const record = { day: today, result, word };
        setDaily(record);
        save("hangman:daily", record);
      }
    },
    [status, dailyDone, guessed, word, streak, onScore, mode, today],
  );

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[a-z]$/i.test(e.key)) guess(e.key.toLowerCase());
      else if (e.key === "Enter" && status !== "playing" && mode === "free") newRound();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [guess, status, newRound, mode]);

  const switchMode = (m) => {
    setMode(m);
    newRound(m);
  };

  return (
    <div className="hm">
      <div className="fs-top">
      <div className="game-row">
        <button className="btn small" aria-pressed={mode === "free"} onClick={() => switchMode("free")}>Free play</button>
        <button className="btn small" aria-pressed={mode === "daily"} onClick={() => switchMode("daily")}>Daily word</button>
        {mode === "free" && (
          <select
            className="btn small"
            aria-label="Word category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              newRound("free", e.target.value);
            }}
          >
            {Object.entries(CATEGORIES).map(([id, c]) => (
              <option key={id} value={id}>{c.label}</option>
            ))}
          </select>
        )}
      </div>

      <div className="hud" style={{ marginTop: 12 }}>
        <div><span>Streak </span>{streak}</div>
        <div><span>Wrong </span>{wrong.length}/{MAX_WRONG}</div>
      </div>

      </div>

      <div className="fs-fit">
        <Figure wrong={wrong.length} />
      </div>

      <div className="hm-play">

      {dailyDone ? (
        <p className={`banner ${daily.result}`}>
          Today's word was “{daily.word}”. You {daily.result === "win" ? "got it!" : "didn't make it."} New word tomorrow.
        </p>
      ) : (
        <>
          <div className="hm-word" aria-label="Word">
            {[...word].map((l, i) => (
              <span key={i} className={`hm-slot${status === "lose" && !guessed.includes(l) ? " missed" : ""}`}>
                {guessed.includes(l) || status === "lose" ? l : ""}
              </span>
            ))}
          </div>

          {status !== "playing" && (
            <div style={{ textAlign: "center" }}>
              <p className={`banner ${status}`} role="status">
                {status === "win" ? "You won! 🎉" : `Oof. It was “${word}”.`}
              </p>
              {mode === "free" && (
                <button className="btn primary" onClick={() => newRound()}>Play again</button>
              )}
            </div>
          )}

          <div className="hm-keys" aria-label="Letters">
            {ROWS.map((row) => (
              <div key={row} className="hm-row">
                {[...row].map((l) => {
                  const used = guessed.includes(l);
                  return (
                    <button
                      key={l}
                      className={`hm-key${used ? (word.includes(l) ? " hit" : " miss") : ""}`}
                      disabled={used || status !== "playing"}
                      onClick={() => guess(l)}
                    >
                      {l}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </>
      )}
      </div>
    </div>
  );
}
