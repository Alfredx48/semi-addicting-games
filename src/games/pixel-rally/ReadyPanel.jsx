import React, { useEffect, useState, useSyncExternalStore } from "react";

export function courtView() {
  return document.hidden ? "away" : window.innerWidth > window.innerHeight ? "landscape" : "portrait";
}

function subscribe(update) {
  window.addEventListener("resize", update);
  document.addEventListener("visibilitychange", update);
  return () => {
    window.removeEventListener("resize", update);
    document.removeEventListener("visibilitychange", update);
  };
}

export function useCourtView() {
  return useSyncExternalStore(subscribe, courtView);
}

function waitingFor(state, mine) {
  switch (state) {
    case "portrait":
      return "Waiting for your friend to rotate to landscape…";
    case "away":
      return "Waiting for your friend to return…";
    case "counting":
      return "Your friend is finishing the countdown…";
    case "ready":
      return "Your friend is ready!";
    case "landscape":
      return mine === "ready"
        ? "Waiting for your friend to tap Ready…"
        : "Both in landscape. Tap Ready when you’re set.";
    default:
      return "Checking your friend’s screen…";
  }
}

export function OnlineReady({ room, resume = false }) {
  const { mine, theirs } = room.check;
  const enabled = mine === "landscape" && ["landscape", "ready"].includes(theirs);
  return (
    <div className="pr-confirm">
      <span role="status">
        {mine === "portrait" ? "Rotate to landscape to resume" : waitingFor(theirs, mine)}
      </span>
      <button className="go" disabled={!enabled} onClick={room.confirm}>
        {mine === "ready" ? "You’re ready ✓" : resume ? "Ready to resume" : "Ready"}
      </button>
    </div>
  );
}

export default function ReadyPanel({ mode, room, view, begin, cancel }) {
  const [seconds, setSeconds] = useState(() => (view === "portrait" ? 3 : 0));
  const [votes, setVotes] = useState(0);
  const rotating = view !== "landscape";
  const hidden = view === "away";
  useEffect(() => {
    if (!seconds || hidden) return;
    const timer = setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds, hidden]);
  useEffect(() => {
    if (rotating) setVotes(0);
    if (mode === "online") room.report(seconds && !rotating ? "counting" : view);
    else if (!seconds && !rotating && (mode !== "local" || votes === 3)) begin();
  }, [view, seconds, votes, mode]);
  return (
    <>
      {rotating && <div className="pr-phone" aria-hidden="true" />}
      <h2>{rotating ? "Rotate to play" : seconds ? "Get ready" : "Ready to rally?"}</h2>
      {seconds > 0 && <strong role="timer">{seconds}</strong>}
      {rotating ? (
        <p>Turn your device sideways. We’ll wait until you’re in landscape.</p>
      ) : !seconds && mode === "online" ? (
        <OnlineReady room={room} />
      ) : !seconds && mode === "local" ? (
        <div className="pr-local-votes">
          {[1, 2].map((n) => (
            <button key={n} disabled={!!(votes & n)} onClick={() => setVotes((old) => old | n)}>
              P{n} · Ready{votes & n ? " ✓" : ""}
            </button>
          ))}
        </div>
      ) : null}
      <button onClick={cancel}>{mode === "online" ? "Leave Room" : "Back"}</button>
    </>
  );
}
