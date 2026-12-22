// Hand-drawn SVG scenes for each cabinet, drawn on top of the game's gradient.
// Inline SVG so they're crisp at every size and look the same on every device.
const W = "#fff";
const INK = "#1a0d33";
const SHADOW = "rgb(0 0 0 / 0.22)";

const art = {
  "pixel-rally": (
    <>
      <path fill="#171337" stroke="#ce81ff" strokeWidth="4" d="M24 25H136L149 96H11Z"/>
      <path stroke="#8272cc" strokeDasharray="6" strokeWidth="3" d="M80 26V96"/>
      <path stroke="#14ffff" strokeWidth="9" d="M36 36L32 66"/>
      <path stroke="#ff3978" strokeWidth="9" d="M125 54L129 84"/>
      <path fill="#87e7ff" d="M51 53L90 58V71Z"/>
      <circle cx="90" cy="64" r="9" fill="white"/>
    </>
  ),
  hangman: (
    <>
      <path d="M38 104h44M52 104V18h46v14" stroke={INK} strokeWidth="6" strokeLinecap="round" fill="none" />
      <circle cx="98" cy="42" r="10" stroke={W} strokeWidth="5" fill="none" />
      <path d="M98 52v24M98 60l-12 10M98 60l12 10M98 76l-10 16M98 76l10 16" stroke={W} strokeWidth="5" strokeLinecap="round" />
      <g fill={W} opacity="0.9">
        <rect x="112" y="98" width="10" height="4" rx="2" />
        <rect x="126" y="98" width="10" height="4" rx="2" />
        <rect x="140" y="98" width="10" height="4" rx="2" />
      </g>
      <text x="117" y="94" fill={W} fontFamily="Bungee, sans-serif" fontSize="12" textAnchor="middle">A</text>
    </>
  ),
  tictactoe: (
    <>
      <path d="M62 22v76M98 22v76M38 46h84M38 74h84" stroke={INK} strokeWidth="5" strokeLinecap="round" opacity="0.55" />
      <path d="M44 28l12 12M56 28l-12 12M104 80l12 12M116 80l-12 12" stroke="#3df2ff" strokeWidth="6" strokeLinecap="round" />
      <circle cx="80" cy="60" r="9" stroke="#ffd23f" strokeWidth="6" fill="none" />
      <circle cx="110" cy="34" r="8" stroke="#ffd23f" strokeWidth="6" fill="none" />
      <path d="M44 92L116 28" stroke={W} strokeWidth="5" strokeLinecap="round" opacity="0.9" />
    </>
  ),
  snake: (
    <>
      <path d="M24 88h40a14 14 0 0 0 14-14V50a14 14 0 0 1 14-14h30" stroke={INK} strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.35" />
      <path d="M24 84h40a14 14 0 0 0 14-14V46a14 14 0 0 1 14-14h30" stroke="#b6ff9e" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="124" cy="28" r="3" fill={INK} />
      <circle cx="124" cy="37" r="3" fill={INK} />
      <path d="M131 32h10M138 32l4-3M138 32l4 3" stroke="#ff4f6d" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="130" cy="86" r="8" fill="#ff4f6d" />
      <path d="M130 78q3-6 8-6" stroke="#2c7a2c" strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  ),
  "brick-drop": (
    <>
      <g stroke={INK} strokeWidth="3" strokeOpacity="0.4">
        <rect x="40" y="84" width="16" height="16" fill="#3df2ff" />
        <rect x="56" y="84" width="16" height="16" fill="#3df2ff" />
        <rect x="72" y="84" width="16" height="16" fill="#ff4f6d" />
        <rect x="88" y="84" width="16" height="16" fill="#ff4f6d" />
        <rect x="104" y="84" width="16" height="16" fill="#7a2cff" />
        <rect x="40" y="68" width="16" height="16" fill="#3df2ff" />
        <rect x="88" y="68" width="16" height="16" fill="#ff4f6d" />
        <rect x="104" y="68" width="16" height="16" fill="#7a2cff" />
        <rect x="120" y="68" width="16" height="16" fill="#7a2cff" />
        <rect x="120" y="84" width="16" height="16" fill="#4dff9e" />
        <rect x="64" y="16" width="16" height="16" fill={W} />
        <rect x="64" y="32" width="16" height="16" fill={W} />
        <rect x="80" y="32" width="16" height="16" fill={W} />
        <rect x="64" y="48" width="16" height="16" fill={W} />
      </g>
      <g stroke={W} strokeWidth="2" strokeDasharray="3 3" fill="none" opacity="0.7">
        <rect x="56" y="52" width="16" height="16" />
        <rect x="72" y="52" width="16" height="16" />
      </g>
    </>
  ),
  "night-swarm": (
    <>
      <circle cx="122" cy="26" r="12" fill="#fff6cf" />
      <circle cx="80" cy="66" r="30" fill="#ffd23f" opacity="0.18" />
      <circle cx="80" cy="66" r="18" fill="none" stroke="#ffd23f" strokeWidth="3" strokeDasharray="6 6" />
      <circle cx="80" cy="66" r="8" fill={W} />
      {[
        [28, 30], [42, 98], [132, 90], [20, 66], [138, 60], [58, 22], [104, 104],
      ].map(([x, y], i) => (
        <path key={i} d={`M${x - 9} ${y}q4-6 9 0q5-6 9 0q-4 2-9 6q-5-4-9-6z`} fill={INK} />
      ))}
      <path d="M86 60l22-18M74 72l-22 16" stroke="#3df2ff" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  "neon-ricochet": (
    <>
      <g fill={W} opacity="0.95">
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={28 + i * 21} y="20" width="18" height="9" rx="3" fill={i % 2 ? "#3df2ff" : "#ffd23f"} />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={38 + i * 21} y="32" width="18" height="9" rx="3" fill={i % 2 ? "#ff4f6d" : W} />
        ))}
      </g>
      <path d="M70 100L104 62L84 44" stroke={W} strokeWidth="2.5" strokeDasharray="4 4" fill="none" opacity="0.8" />
      <circle cx="84" cy="44" r="6" fill={W} />
      <rect x="54" y="98" width="40" height="8" rx="4" fill="#3df2ff" />
    </>
  ),
  "cave-flyer": (
    <>
      <g fill="#8cc8ff" opacity="0.5">
        <circle cx="30" cy="48" r="1" /><circle cx="64" cy="40" r="1.3" /><circle cx="132" cy="54" r="1" /><circle cx="48" cy="78" r="1" /><circle cx="140" cy="76" r="1.3" />
      </g>
      <path d="M0 0h160v22l-14 10-16-6-18 12-20-8-18 14-20-6-20 10-20-6-14 6z" fill="#3a1f6e" />
      <path d="M0 120h160V92l-16 4-18-10-18 12-20-6-16 8-20-10-18 8-18-6-16 6z" fill="#3a1f6e" />
      <g stroke="#5ef0ff" strokeWidth="2.5" fill="none" strokeLinejoin="round">
        <path d="M0 28l14-6 20 6 20-10 20 6 18-14 20 8 18-12 16 6 14-10" />
        <path d="M0 100l16-6 18 6 18-8 20 10 16-8 20 6 18-12 18 10 16-4" />
      </g>
      <path d="M118 96l7-24 7 22z" fill="#ff5fa8" />
      <path d="M136 52l5 6-5 6-5-6z" fill="#ffe066" />
      <g fill="#ffd23f">
        <circle cx="26" cy="74" r="1.6" opacity="0.25" />
        <circle cx="36" cy="72" r="2.2" opacity="0.35" />
        <circle cx="46" cy="69" r="2.8" opacity="0.5" />
        <circle cx="56" cy="66" r="3.4" opacity="0.65" />
      </g>
      <g transform="translate(76 60) rotate(-14)">
        <ellipse cx="-2" cy="-9" rx="9" ry="4.5" fill="#c8f0ff" opacity="0.8" transform="rotate(-22)" />
        <circle r="17" fill="#ffd23f" opacity="0.18" />
        <ellipse rx="12" ry="8" fill="#ffd23f" />
        <circle cx="5" cy="-1.5" r="2.2" fill="#1b0d33" />
      </g>
    </>
  ),
  "critter-launch": (
    <>
      <path d="M0 104h160" stroke={INK} strokeWidth="4" opacity="0.4" />
      <g transform="translate(34 92) rotate(-35)">
        <rect x="-4" y="-10" width="38" height="20" rx="6" fill={INK} />
        <rect x="30" y="-12" width="8" height="24" rx="3" fill={INK} />
      </g>
      <circle cx="34" cy="96" r="10" fill={INK} opacity="0.85" />
      <path d="M58 70Q96 6 140 44" stroke={W} strokeWidth="2.5" strokeDasharray="4 5" fill="none" />
      <g transform="translate(116 30) rotate(25)">
        <ellipse cx="0" cy="0" rx="13" ry="10" fill="#ffd9a8" />
        <circle cx="-9" cy="-8" r="4" fill="#ffd9a8" />
        <circle cx="9" cy="-8" r="4" fill="#ffd9a8" />
        <circle cx="-4" cy="-1" r="2" fill={INK} />
        <circle cx="4" cy="-1" r="2" fill={INK} />
        <path d="M-3 4q3 3 6 0" stroke={INK} strokeWidth="1.5" fill="none" />
      </g>
    </>
  ),
  "stack-tower": (
    <>
      {[
        [44, 96, 72, "#ffd23f"], [46, 84, 68, W], [50, 72, 62, "#ffd23f"], [52, 60, 58, W], [56, 48, 52, "#ffd23f"],
      ].map(([x, y, w, c], i) => (
        <rect key={i} x={x} y={y} width={w} height="12" rx="2" fill={c} stroke={INK} strokeOpacity="0.25" strokeWidth="2" />
      ))}
      <rect x="74" y="22" width="52" height="12" rx="2" fill={W} />
      <path d="M134 28h12M64 28h-8" stroke={W} strokeWidth="3" strokeLinecap="round" opacity="0.7" />
      <rect x="114" y="52" width="10" height="12" rx="2" fill={W} opacity="0.6" transform="rotate(20 119 58)" />
    </>
  ),
  memory: (
    <>
      <g transform="rotate(-10 56 62)">
        <rect x="32" y="30" width="46" height="62" rx="8" fill={INK} opacity="0.85" />
        <text x="55" y="70" textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="26" fill="#ffd23f">?</text>
      </g>
      <g transform="rotate(8 104 60)">
        <rect x="80" y="28" width="46" height="62" rx="8" fill={W} />
        <path d="M103 46l5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1z" fill="#11998e" />
      </g>
    </>
  ),
  minefield: (
    <>
      <g>
        {[0, 1, 2, 3].map((r) =>
          [0, 1, 2, 3, 4].map((c) => (
            <rect
              key={`${r}${c}`}
              x={30 + c * 21}
              y={18 + r * 21}
              width="19"
              height="19"
              rx="3"
              fill={(r + c) % 3 === 0 ? INK : W}
              opacity={(r + c) % 3 === 0 ? 0.25 : 0.85}
            />
          )),
        )}
      </g>
      <text x="61" y="54" textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="14" fill="#0077c8">1</text>
      <text x="82" y="75" textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="14" fill="#e0244a">2</text>
      <circle cx="124" cy="92" r="11" fill={INK} />
      <path d="M124 76v-6M134 82l4-4M114 82l-4-4" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <path d="M104 22v14M104 22l10 4-10 4" stroke="#ff4f6d" strokeWidth="3" fill="#ff4f6d" strokeLinejoin="round" />
    </>
  ),
  "type-defense": (
    <>
      {[
        [46, 28, "zap"], [112, 48, "boom"],
      ].map(([x, y, word]) => (
        <g key={word}>
          <circle cx={x} cy={y} r="13" fill={INK} opacity="0.75" />
          <path d={`M${x - 6} ${y - 14}l-8 -12M${x + 4} ${y - 14}l-2 -14`} stroke="#ffd23f" strokeWidth="3" strokeLinecap="round" />
          <text x={x} y={y + 4} textAnchor="middle" fontFamily="Sono, monospace" fontWeight="700" fontSize="10" fill={W}>{word}</text>
        </g>
      ))}
      <rect x="28" y="88" width="104" height="22" rx="5" fill={W} />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect key={i} x={33 + i * 14} y="92" width="11" height="6" rx="1.5" fill={INK} opacity="0.5" />
      ))}
      <rect x="50" y="101" width="60" height="5" rx="1.5" fill={INK} opacity="0.5" />
      <path d="M80 86L104 58" stroke="#3df2ff" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  "tower-defense": (
    <>
      <path d="M0 40h56v40h48V28h56" stroke="#e8cfa6" strokeWidth="14" fill="none" strokeLinejoin="round" opacity="0.9" />
      <g fill={INK}>
        <rect x="68" y="44" width="22" height="26" />
        <rect x="66" y="38" width="6" height="8" />
        <rect x="76" y="38" width="6" height="8" />
        <rect x="86" y="38" width="6" height="8" />
      </g>
      <rect x="75" y="58" width="8" height="12" rx="4" fill="#ffd23f" />
      <circle cx="28" cy="40" r="6" fill="#ff4f6d" />
      <circle cx="44" cy="40" r="5" fill="#ff4f6d" />
      <path d="M78 42L34 38" stroke="#ffd23f" strokeWidth="2.5" strokeDasharray="4 3" />
      <rect x="116" y="84" width="16" height="20" fill={INK} opacity="0.7" />
      <circle cx="124" cy="80" r="7" fill={INK} opacity="0.7" />
    </>
  ),
  "rps-sim": (
    <>
      <path d="M40 34q12-14 26 0t-2 26q-14 8-26-4t2-22z" fill="#9aa1ad" stroke={INK} strokeWidth="2.5" strokeOpacity="0.4" />
      <g transform="rotate(10 104 44)">
        <rect x="88" y="24" width="34" height="42" rx="3" fill={W} />
        <path d="M94 34h22M94 42h22M94 50h14" stroke={INK} strokeWidth="2" opacity="0.35" />
      </g>
      <g transform="translate(78 88)">
        <circle cx="-10" cy="10" r="7" fill="none" stroke={W} strokeWidth="4" />
        <circle cx="10" cy="10" r="7" fill="none" stroke={W} strokeWidth="4" />
        <path d="M-5 4L14 -20M5 4L-14 -20" stroke={W} strokeWidth="4" strokeLinecap="round" />
      </g>
      <path d="M70 46l12 0M84 70l-8 10M114 74l-10 8" stroke={W} strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
    </>
  ),
  "living-garden": (
    <>
      {[
        [56, 44], [68, 44], [80, 44], [80, 32], [68, 20],
        [100, 68], [112, 68], [124, 68], [40, 80], [52, 80], [40, 92], [52, 92],
      ].map(([x, y], i) => (
        <rect key={i} x={x} y={y} width="11" height="11" rx="3" fill={i < 5 ? W : "#c6ffb4"} />
      ))}
      <path d="M118 96q0-14 10-20q2 12-10 20zM118 96q-2-12-12-16q0 12 12 16z" fill="#c6ffb4" />
      <path d="M118 96v10" stroke="#c6ffb4" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
};

export default function GameArt({ id, className, title }) {
  const scene = art[id];
  if (!scene) return null;
  return (
    <svg
      className={className}
      viewBox="0 0 160 120"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {/* a soft drop shadow under everything, like the old sticker-style thumbnails */}
      <g style={{ filter: `drop-shadow(0 4px 0 ${SHADOW})` }}>{scene}</g>
    </svg>
  );
}

// The game's art on its gradient, as a small square badge (title bars, lists, chips).
export function GameIcon({ game, size = 32 }) {
  return (
    <span
      className="game-icon"
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${game.colors[0]}, ${game.colors[1]})` }}
      aria-hidden="true"
    >
      <GameArt id={game.id} />
    </span>
  );
}
