import { playSound, toggleMuted, useMuted } from "../lib/sound";

// A round speaker button for a game's action row.
export default function SoundToggle() {
  const muted = useMuted();
  const click = () => {
    toggleMuted();
    // Confirms that sound works; only audible when it has just been turned on
    playSound("pop");
  };
  return (
    <button
      type="button"
      className="btn sound-toggle"
      aria-label="Sound"
      aria-pressed={!muted}
      title={muted ? "Sound off" : "Sound on"}
      onClick={click}
    >
      <span aria-hidden="true">{muted ? "🔇" : "🔊"}</span>
    </button>
  );
}
