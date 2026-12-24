// One stroke weight and size for every boost, unlike the font glyphs drawn on the campaign canvas.
const shapes = {
  wide: <path d="M2.5 12h19M7 7l-4.5 5L7 17M17 7l4.5 5-4.5 5" />,
  slow: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6.5V12l4 2.5" />
    </>
  ),
  shield: <path d="M12 2.5 20 5.5V11c0 5-3.2 8.6-8 10.5C7.2 19.6 4 16 4 11V5.5z" />,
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
  magnet: <path d="M4.5 3.5V12a7.5 7.5 0 0 0 15 0V3.5h-4.7V12a2.8 2.8 0 0 1-5.6 0V3.5zM4.5 8h4.7M14.8 8h4.7" />,
  life: (
    <path d="M12 20.5C6 16.2 2.8 13 2.8 8.9a4.8 4.8 0 0 1 9.2-2 4.8 4.8 0 0 1 9.2 2c0 4.1-3.2 7.3-9.2 11.6z" />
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
