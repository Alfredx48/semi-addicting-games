import { useState } from "react";
export default function RoomPanel({ room, setup }) {
  const { code, status, error, connect, setCode } = room;
  const [copied, setCopied] = useState("");
  const host = room.ref.current?.host;
  const link = new URL(location.pathname, location.origin);
  link.searchParams.set("room", code);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link.href);
      setCopied("Invite copied");
    } catch {
      setCopied("Share the code above");
    }
  }
  if (!status)
    return (
      <div className="roomBox">
        <button className="go" onClick={setup}>
          Create Room
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            connect(false);
          }}
        >
          <input
            aria-label="Room code"
            placeholder="CODE"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={6}
            value={code.toUpperCase()}
            onChange={(e) => setCode(e.target.value.toLowerCase().trim())}
          />
          <button type="submit">Join Room</button>
        </form>
        {error && <b role="alert">{error}</b>}
        <small>
          Two devices · No account needed
          <br />
          PeerJS connects your browsers for direct play.
        </small>
      </div>
    );
  return (
    <div className="roomBox">
      {status === "connecting" ? (
        <p>Connecting…</p>
      ) : (
        <>
          <small>Room code</small>
          <strong>{code.toUpperCase()}</strong>
          {host && <button onClick={copy}>{copied || "Copy invite link"}</button>}
          <b>{host ? "You’re cyan · Left paddle" : "You’re pink · Right paddle"}</b>
          {status === "waiting" ? (
            <p>Waiting for a friend…</p>
          ) : host ? (
            <button className="go" onClick={room.start}>
              Start Match
            </button>
          ) : (
            <p>Connected · Waiting for the host to start</p>
          )}
        </>
      )}
    </div>
  );
}
