// Drawn marks: they scale with the cell on every board size, and the display
// font's O would look like a zero.
export default function Mark({ v }) {
  return (
    <svg className="mark" viewBox="0 0 100 100" aria-hidden="true">
      {v === "X" ? <path d="M26 26 L74 74 M74 26 L26 74" /> : <circle cx="50" cy="50" r="26" />}
    </svg>
  );
}
