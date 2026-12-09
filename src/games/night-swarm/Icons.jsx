// Small pictures for each weapon and passive, used on the level-up cards and the loadout strip
const PATHS = {
  bolt: (
    <>
      <path d="M4 20 L12 12" stroke="#ffd23f" strokeWidth="3" strokeLinecap="round" opacity="0.45" />
      <circle cx="15" cy="9" r="5" fill="#ffd23f" />
      <circle cx="15" cy="9" r="2.2" fill="#fff6c9" />
    </>
  ),
  halo: (
    <>
      <circle cx="12" cy="12" r="8" fill="none" stroke="#c9b8ff" strokeWidth="3" />
      <circle cx="12" cy="12" r="3" fill="#f6f0ff" />
    </>
  ),
  orbit: (
    <>
      <circle cx="12" cy="12" r="8" fill="none" stroke="#7fdcff" strokeWidth="1.2" strokeDasharray="2 2" />
      <path d="M12 1 L13.4 4 L16.5 4.3 L14.1 6.3 L14.9 9.3 L12 7.6 L9.1 9.3 L9.9 6.3 L7.5 4.3 L10.6 4 Z" fill="#ffe066" />
      <path d="M12 14.7 L13.4 17.7 L16.5 18 L14.1 20 L14.9 23 L12 21.3 L9.1 23 L9.9 20 L7.5 18 L10.6 17.7 Z" fill="#ffe066" />
    </>
  ),
  storm: <path d="M14 1 L5 13 H11 L8 23 L19 9 H13 Z" fill="#7fdcff" stroke="#fff" strokeWidth="0.8" strokeLinejoin="round" />,
  shards: (
    <g fill="#a8e8ff">
      <path d="M3 21 L7 9 L9 19 Z" />
      <path d="M10 21 L12 4 L14 21 Z" />
      <path d="M15 19 L17 9 L21 21 Z" />
    </g>
  ),
  might: <path d="M12 2 C16 7 19 10 18 15 C17 20 13 22 12 22 C11 22 7 20 6 15 C5.5 12 8 10 9 8 C10 11 11 12 12 12 C11 9 11 5 12 2 Z" fill="#ff7a45" />,
  haste: (
    <path d="M6 2 H18 V4 C18 8 14 10 13 12 C14 14 18 16 18 20 V22 H6 V20 C6 16 10 14 11 12 C10 10 6 8 6 4 Z" fill="#ffd23f" stroke="#7a5c00" strokeWidth="0.8" />
  ),
  boots: (
    <>
      <path d="M7 3 H13 V13 L20 16 V21 H5 Z" fill="#8fd16a" />
      <path d="M1 9 H6 M2 13 H6 M3 17 H6" stroke="#cdf7b5" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
  heart: <path d="M12 21 C5 15 2 12 2 8 C2 5 4.5 3 7 3 C9 3 11 4.5 12 6 C13 4.5 15 3 17 3 C19.5 3 22 5 22 8 C22 12 19 15 12 21 Z" fill="#ff4f6d" />,
  magnet: (
    <>
      <path d="M5 3 V12 A7 7 0 0 0 19 12 V3 H15 V12 A3 3 0 0 1 9 12 V3 Z" fill="#ff4f6d" />
      <path d="M5 3 H9 V7 H5 Z M15 3 H19 V7 H15 Z" fill="#dfe3ee" />
    </>
  ),
  regrow: (
    <>
      <path d="M12 22 V11" stroke="#4dff9e" strokeWidth="2" />
      <path d="M12 12 C6 12 4 8 4 3 C9 3 12 6 12 12 Z M12 15 C14 9 17 7 21 7 C21 12 17 15 12 15 Z" fill="#4dff9e" />
    </>
  ),
  heal: <path d="M9 3 H15 V9 H21 V15 H15 V21 H9 V15 H3 V9 H9 Z" fill="#4dff9e" />,
};

export default function ItemIcon({ id, size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {PATHS[id]}
    </svg>
  );
}
