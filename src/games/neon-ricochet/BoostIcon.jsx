// One stroke weight and size for every boost, unlike the font glyphs drawn on the campaign canvas.
const shapes = {
  giant: (
    <>
      <path d="M20.5 2.5 15.5 7.5" />
      <circle cx="10" cy="13.5" r="7.5" fill="currentColor" fillOpacity="0.35" />
      <path d="M6.5 12a4 4 0 0 1 2.5-2.5" />
    </>
  ),
  snowball: (
    <>
      <circle cx="4" cy="5" r="1.5" />
      <circle cx="8.5" cy="9" r="2.5" />
      <circle cx="16" cy="16" r="5.5" fill="currentColor" fillOpacity="0.35" />
    </>
  ),
  splitter: <path d="M12 21v-6L5 7M12 15l7-8M5 12.5V7h5.5M13.5 7H19v5.5" />,
  multiball: (
    <>
      <path d="M12 21v-8M12 13 5.5 6.5M12 13l6.5-6.5M12 13V6" />
      <g fill="currentColor" stroke="none">
        <circle cx="4.5" cy="5.5" r="2.5" />
        <circle cx="12" cy="4" r="2.5" />
        <circle cx="19.5" cy="5.5" r="2.5" />
      </g>
    </>
  ),
  laser: <path d="M7.5 21V8M16.5 21V8M4 8l3.5-5L11 8M13 8l3.5-5L20 8" />,
  fire: (
    <path d="M12.5 2.5c.7 3.7 6 6.2 6 11.5a6.5 6.5 0 0 1-13 0c0-2.6 1.3-4.3 2.7-5.7.3 1.7 1 2.7 2 3.2-.4-3.6.6-6.7 2.3-9z" />
  ),
  phase: (
    <>
      <path d="M4.5 21V10a7.5 7.5 0 0 1 15 0v11L17 18.8 14.5 21 12 18.8 9.5 21 7 18.8z" />
      <path d="M9.3 10.5v1M14.7 10.5v1" strokeWidth="2.6" />
    </>
  ),
  extra: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7.5v9M7.5 12h9" />
    </>
  ),
  bomb: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="12" r="5.5" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </>
  ),
  storm: <path d="M13.5 2.5 4.5 13.5h6l-1 8 10-12h-6.5z" />,
};

export default function BoostIcon({ id }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {shapes[id]}
    </svg>
  );
}
