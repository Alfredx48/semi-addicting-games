export default function Stars({ value, count }) {
  const rounded = Math.round(value);
  return (
    <span className="stars" aria-label={`${value.toFixed(1)} out of 5 stars${count ? ` from ${count} reviews` : ""}`}>
      {"★".repeat(rounded)}
      <span style={{ opacity: 0.3 }}>{"★".repeat(5 - rounded)}</span>
    </span>
  );
}
