// Balls, aim lines and flight trails for Brick Volley. styles[0] is the starter
// set and styles[n] belongs to level n. Later sets layer on more light and motion.
const TAU = 2 * Math.PI;
const wave = (v) => 0.5 + 0.5 * Math.sin(TAU * v);
const noise = (n) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

/* ---------- drawing helpers, all in units of the ball's radius ---------- */
function disc(c, r, fill, x = 0, y = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function glow(c, r, color, x = 0, y = 0, strength = 0.75) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  c.save();
  c.globalAlpha *= strength;
  disc(c, r, g, x, y);
  c.restore();
}
function sphere(c, light, mid, dark, r = 1, x = 0, y = 0) {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, light);
  g.addColorStop(0.5, mid);
  g.addColorStop(1, dark);
  disc(c, r, g, x, y);
}
function path(c, points, close = true) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
}
function line(c, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = "round";
  c.stroke();
}
function star(c, points, outer, inner, turn = 0) {
  path(
    c,
    Array.from({ length: points * 2 }, (_, i) => {
      const a = turn - Math.PI / 2 + (i * Math.PI) / points,
        r = i % 2 ? inner : outer;
      return [r * Math.cos(a), r * Math.sin(a)];
    }),
  );
}
function ellipse(c, rx, ry, turn, from = 0, to = TAU) {
  c.beginPath();
  c.ellipse(0, 0, rx, ry, turn, from, to);
}
function bolt(c, from, to, seed, spread) {
  c.beginPath();
  for (let i = 0; i <= 5; i++) {
    const u = i / 5,
      off = i % 5 ? (noise(seed + i * 3.7) - 0.5) * spread : 0;
    const x = from[0] + (to[0] - from[0]) * u + off,
      y = from[1] + (to[1] - from[1]) * u + (i % 5 ? (noise(seed + i * 9.1) - 0.5) * spread : 0);
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  }
}
const rainbow = (v, light = 65) => `hsl(${((v % 1) + 1) * 360} 100% ${light}%)`;

/* ---------- balls: draw(c, f) where f runs 0 to 1 and loops ---------- */
const balls = [
  function starter(c) {
    disc(c, 1, "#ffda68");
    disc(c, 0.4, "#fff", -0.2, -0.2);
  },
  function moonlet(c) {
    glow(c, 1.5, "#cfd8ff", 0, 0, 0.35);
    sphere(c, "#ffffff", "#c4cbe0", "#6d7597");
    for (const [x, y, r] of [
      [-0.35, 0.1, 0.24],
      [0.38, -0.32, 0.18],
      [0.25, 0.45, 0.2],
    ])
      disc(c, r, "#7e87a8aa", x, y);
  },
  function arrowhead(c, f) {
    glow(c, 1.6, "#4bd8ff", 0, 0, 0.45);
    sphere(c, "#a9f0ff", "#1d8bd8", "#0b2f7a");
    for (const at of [0, 0.5]) {
      const y = 0.75 - 1.1 * ((f + at) % 1);
      c.globalAlpha = Math.sin(Math.PI * ((f + at) % 1));
      path(
        c,
        [
          [-0.45, y],
          [0, y - 0.45],
          [0.45, y],
        ],
        false,
      );
      line(c, "#fff", 0.2);
    }
  },
  function twinSuns(c, f) {
    glow(c, 1.8, "#ff9a3d", 0, 0, 0.55);
    for (const [turn, light, mid, dark] of [
      [0, "#fffbe0", "#ffc83d", "#ff7a1a"],
      [0.5, "#ffe9e0", "#ff7a4d", "#d42a5b"],
    ]) {
      const a = TAU * (f + turn);
      sphere(c, light, mid, dark, 0.66, 0.44 * Math.cos(a), 0.44 * Math.sin(a));
    }
  },
  function diamond(c, f) {
    glow(c, 1.8, "#7df3ff", 0, 0, 0.5);
    const p = [
      [-0.6, -0.72],
      [0.6, -0.72],
      [1.08, -0.2],
      [0, 1.1],
      [-1.08, -0.2],
    ];
    path(c, p);
    c.fillStyle = "#5fd8f5";
    c.fill();
    const facets = [
      [p[0], [0, -0.2], p[4]],
      [p[0], p[1], [0, -0.2]],
      [p[1], p[2], [0, -0.2]],
      [p[4], [0, -0.2], p[3]],
      [[0, -0.2], p[2], p[3]],
    ];
    facets.forEach((points, i) => {
      path(c, points);
      c.fillStyle = `rgb(255 255 255 / ${0.12 + 0.7 * wave(f + i * 0.21)})`;
      c.fill();
    });
    path(c, p);
    line(c, "#e9fdff", 0.09);
  },
  function turbine(c, f) {
    glow(c, 1.8, "#2dffd0", 0, 0, 0.5);
    sphere(c, "#d5fff5", "#12b9a4", "#04455a");
    c.rotate(TAU * f);
    for (let i = 0; i < 5; i++) {
      c.rotate(TAU / 5);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(0.65, -0.15, 0.5, -0.8);
      c.quadraticCurveTo(0.1, -0.6, 0, 0);
      c.fillStyle = "#e6fffaee";
      c.fill();
    }
    disc(c, 0.2, "#043a4a");
  },
  function starcore(c, f) {
    glow(c, 2.1, "#5b7bff", 0, 0, 0.7);
    sphere(c, "#7f9dff", "#2c3fd0", "#120f52");
    star(c, 5, 0.95, 0.42, (TAU * f) / 5);
    c.fillStyle = "#ffe27a";
    c.fill();
    c.beginPath();
    c.arc(0, 0, 1.3, 0, TAU);
    line(c, "#9fc0ff", 0.1);
    for (let i = 0; i < 3; i++) {
      const a = -TAU * (f / 3 + i / 3);
      disc(c, 0.2, "#fff", 1.3 * Math.cos(a), 1.3 * Math.sin(a));
    }
  },
  function bit(c, f) {
    glow(c, 2, "#24ff72", 0, 0, 0.6);
    sphere(c, "#1f6b3b", "#07331a", "#021207");
    c.beginPath();
    c.arc(0, 0, 1, 0, TAU);
    line(c, "#3dff86", 0.13);
    const side = Math.cos(TAU * f);
    c.scale(Math.max(0.08, Math.abs(side)), 1);
    c.fillStyle = "#a8ffc6";
    c.font = "900 1.5px ui-monospace, monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(side > 0 ? "1" : "0", 0, 0.08);
  },
  function cyclone(c, f) {
    glow(c, 2.1, "#9ad0ff", 0, 0, 0.55);
    c.rotate(-TAU * f);
    for (let i = 0; i < 4; i++) {
      c.rotate(TAU / 4);
      c.beginPath();
      c.moveTo(0.15, -0.3);
      c.quadraticCurveTo(1.35, -1.1, 1.5, 0.25);
      c.quadraticCurveTo(0.9, -0.2, 0.3, 0.3);
      c.closePath();
      c.fillStyle = i % 2 ? "#4fb0ff" : "#ff6fc8";
      c.fill();
    }
    sphere(c, "#ffffff", "#c9e4ff", "#4a5fc4", 0.62);
  },
  function ember(c, f) {
    for (let i = 0; i < 7; i++) {
      const a = (TAU * i) / 7,
        reach = 1 + 0.5 * wave(f + noise(i));
      glow(c, 0.95, i % 2 ? "#ff5a1f" : "#ff2f6d", reach * 0.7 * Math.cos(a), reach * 0.7 * Math.sin(a), 0.65);
    }
    sphere(c, "#fffbd0", "#ff9326", "#a3123f");
    for (let i = 0; i < 4; i++) {
      const a = 1.2 + i * 1.7;
      bolt(c, [0.1, 0.05], [0.9 * Math.cos(a), 0.9 * Math.sin(a)], i, 0.35);
      c.globalAlpha = 0.45 + 0.55 * wave(f + i / 4);
      line(c, "#fff3a1", 0.1);
    }
  },
  function galaxy(c, f) {
    glow(c, 2.3, "#a05bff", 0, 0, 0.7);
    sphere(c, "#5a3fb0", "#1c1259", "#090423", 1.15);
    c.rotate(-TAU * f);
    for (let arm = 0; arm < 3; arm++)
      for (let i = 1; i < 13; i++) {
        const a = (TAU * arm) / 3 + i * 0.27,
          r = 0.1 * i;
        disc(c, 0.19 - i * 0.009, ["#ff9bea", "#8fd0ff", "#ffe9a8"][arm], r * Math.cos(a), r * Math.sin(a));
      }
    glow(c, 0.6, "#ffffff", 0, 0, 1);
    disc(c, 0.22, "#fff");
  },
  function atom(c, f) {
    glow(c, 2.2, "#39ffc7", 0, 0, 0.55);
    for (let i = 0; i < 3; i++) {
      const turn = (i * Math.PI) / 3;
      ellipse(c, 1.65, 0.55, turn);
      line(c, ["#5dffd1", "#ff72c6", "#8ea6ff"][i], 0.11);
    }
    sphere(c, "#ffffff", "#4df0c0", "#0d6b77", 0.72);
    for (let i = 0; i < 3; i++) {
      const turn = (i * Math.PI) / 3,
        a = TAU * (f + i / 3);
      const x = 1.65 * Math.cos(a),
        y = 0.55 * Math.sin(a);
      const px = x * Math.cos(turn) - y * Math.sin(turn),
        py = x * Math.sin(turn) + y * Math.cos(turn);
      glow(c, 0.5, "#ffffff", px, py, 0.8);
      disc(c, 0.2, "#fff", px, py);
    }
  },
  function royal(c, f) {
    c.save();
    c.rotate((TAU * f) / 12);
    for (let i = 0; i < 12; i++) {
      c.rotate(TAU / 12);
      path(c, [
        [-0.13, -1],
        [0, i % 2 ? -1.65 : -2.05],
        [0.13, -1],
      ]);
      c.fillStyle = "#ffd65aaa";
      c.fill();
    }
    c.restore();
    glow(c, 2, "#ffc53d", 0, 0, 0.6);
    sphere(c, "#fffbe0", "#f2b52a", "#8a4708", 1.1);
    path(c, [
      [-0.72, 0.42],
      [-0.78, -0.42],
      [-0.34, -0.02],
      [0, -0.68],
      [0.34, -0.02],
      [0.78, -0.42],
      [0.72, 0.42],
    ]);
    c.fillStyle = "#7c1fd1";
    c.fill();
    line(c, "#fff4bf", 0.09);
    ["#ff4d6d", "#4dfff0", "#ff4d6d"].forEach((color, i) => disc(c, 0.13, color, (i - 1) * 0.4, 0.2));
    c.globalAlpha = wave(f) ** 3;
    c.translate(0.6, -0.65);
    star(c, 4, 0.6, 0.1);
    c.fillStyle = "#fff";
    c.fill();
  },
  function blackHole(c, f) {
    glow(c, 2.4, "#ff7a2f", 0, 0, 0.65);
    c.rotate(-0.42);
    // Far half of the disk, then the hole, then the near half in front of it
    const disk = (from, to) => {
      for (let i = 0; i < 4; i++) {
        ellipse(c, 2.1 - i * 0.24, 0.72 - i * 0.1, 0, from, to);
        line(c, ["#ff3d7f", "#ff8a2b", "#ffd36b", "#fffbe0"][i], 0.24);
      }
    };
    disk(Math.PI, TAU);
    disc(c, 1.12, "#ffe2a3");
    disc(c, 1, "#04010c");
    disk(0.12, Math.PI - 0.12);
    for (let i = 0; i < 5; i++) {
      const a = TAU * (f + i / 5);
      if (Math.sin(a) > -0.2) disc(c, 0.13, "#fff", 1.8 * Math.cos(a), 0.6 * Math.sin(a));
    }
  },
  function plasma(c, f) {
    const step = Math.floor(f * 12);
    glow(c, 2.4, "#5a4dff", 0, 0, 0.8);
    for (let i = 0; i < 6; i++) {
      const a = (TAU * i) / 6 + noise(step + i * 5) * 0.9,
        r = 1.5 + 0.7 * noise(step * 3 + i);
      bolt(c, [0.7 * Math.cos(a), 0.7 * Math.sin(a)], [r * Math.cos(a), r * Math.sin(a)], step * 7 + i, 0.5);
      line(c, i % 2 ? "#7ef9ff" : "#e08bff", 0.13);
    }
    sphere(c, "#d9e6ff", "#4a2fd0", "#12063f", 1.05);
    for (let i = 0; i < 4; i++) {
      const a = noise(step * 2 + i * 11) * TAU;
      bolt(c, [0, 0], [Math.cos(a), Math.sin(a)], step * 5 + i * 13, 0.55);
      line(c, "#c9fbff", 0.11);
    }
    glow(c, 0.7, "#ffffff", 0, 0, 1);
  },
  function infinity(c, f) {
    for (let i = 0; i < 6; i++) {
      const a = TAU * (f + i / 6);
      glow(c, 1.5, rainbow(i / 6), 0.95 * Math.cos(a), 0.95 * Math.sin(a), 0.6);
    }
    for (let i = 0; i < 24; i++) {
      c.beginPath();
      c.arc(0, 0, 1.55, (TAU * i) / 24, (TAU * (i + 1.2)) / 24);
      line(c, rainbow(i / 24 + f, 68), 0.17);
    }
    sphere(c, "#ffffff", "#5b3bb5", "#0b0427", 1.12);
    for (let i = 0; i < 40; i++) {
      const at = (u) => {
        const a = TAU * u,
          d = 1 + Math.sin(a) ** 2;
        return [(0.92 * Math.cos(a)) / d, (1.15 * Math.sin(a) * Math.cos(a)) / d];
      };
      path(c, [at(i / 40), at((i + 1) / 40)], false);
      line(c, rainbow(i / 40 - f, 75), 0.23);
    }
    const a = TAU * f,
      d = 1 + Math.sin(a) ** 2;
    glow(c, 0.5, "#ffffff", (0.92 * Math.cos(a)) / d, (1.15 * Math.sin(a) * Math.cos(a)) / d, 1);
  },
];
const loops = [1, 1, 0.8, 1.2, 1.8, 0.8, 3, 1.4, 0.6, 0.9, 3, 1.4, 4, 1.6, 1, 2.4]; // seconds

/* ---------- little pictures stamped along a line ---------- */
const pictures = {
  dot: (c, color) => disc(c, 0.55, color),
  puff: (c, color) => glow(c, 1, color, 0, 0, 1),
  spark(c, color) {
    glow(c, 0.9, color, 0, 0, 0.6);
    star(c, 4, 1, 0.16);
    c.fillStyle = "#fff";
    c.fill();
  },
  star(c, color) {
    star(c, 5, 0.95, 0.42);
    c.fillStyle = color;
    c.fill();
  },
  chevron(c, color) {
    path(
      c,
      [
        [-0.7, 0.35],
        [0, -0.35],
        [0.7, 0.35],
      ],
      false,
    );
    line(c, color, 0.32);
  },
  gem(c, color) {
    path(c, [
      [0, -0.95],
      [0.62, 0],
      [0, 0.95],
      [-0.62, 0],
    ]);
    c.fillStyle = color;
    c.fill();
    path(c, [
      [0, -0.95],
      [0.62, 0],
      [0, 0],
    ]);
    c.fillStyle = "#ffffffb0";
    c.fill();
  },
  zero: (c, color) => digit(c, color, "0"),
  one: (c, color) => digit(c, color, "1"),
  crown(c, color) {
    path(c, [
      [-0.8, 0.6],
      [-0.9, -0.45],
      [-0.4, 0],
      [0, -0.8],
      [0.4, 0],
      [0.9, -0.45],
      [0.8, 0.6],
    ]);
    c.fillStyle = color;
    c.fill();
    disc(c, 0.17, "#ff4d8d", 0, 0.22);
  },
  ring(c, color) {
    c.beginPath();
    c.arc(0, 0, 0.75, 0, TAU);
    line(c, color, 0.2);
  },
  hole(c, color) {
    glow(c, 1, color, 0, 0, 1);
    disc(c, 0.42, "#04010c");
  },
};
function digit(c, color, text) {
  c.fillStyle = color;
  c.font = "900 1.9px ui-monospace, monospace";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, 0, 0.1);
}

/* ---------- aim lines and trails ----------
   strands: continuous lines. amp/freq/phase make waves and jag makes lightning.
   stamps: pictures placed every so many game units, optionally spinning or facing forward. */
const twin = (a, b, rest) => [
  { color: a, phase: 0, ...rest },
  { color: b, phase: Math.PI, ...rest },
];
// Wavy styles get a thin straight core, so the exact path is always visible.
const core = { color: "#ffffff", w: 0.8, alpha: 0.75 };
const aims = [
  {
    strands: [{ color: "#ffda68", w: 1, alpha: 0.28 }],
    stamps: [{ pic: "dot", color: "#ffda68", every: 12, size: 4.5 }],
  },
  {
    stamps: [
      { pic: "dot", color: "#e8edff", every: 24, size: 6, speed: 16 },
      { pic: "dot", color: "#8f9cd0", every: 24, shift: 12, size: 3, speed: 16 },
    ],
  },
  { stamps: [{ pic: "chevron", color: "#5fe0ff", every: 14, size: 6, face: true, speed: 40 }] },
  {
    strands: [
      { color: "#ffb52e", w: 1.6, shift: 3 },
      { color: "#ff6a4d", w: 1.6, shift: -3 },
    ],
    stamps: [{ pic: "puff", color: "#fff0a8", every: 40, size: 9, speed: 70 }],
  },
  {
    strands: [{ color: "#9af2ff", w: 0.8, alpha: 0.6 }],
    stamps: [{ pic: "gem", color: "#39cdf2", every: 19, size: 6.5, face: true, speed: 14, twinkle: true }],
  },
  {
    strands: [
      { color: "#2dffd0", w: 1.7, amp: 4, freq: 0.1, speed: -5 },
      { color: "#b4fff0", w: 1, amp: 4, freq: 0.1, phase: 1.3, speed: -5, alpha: 0.6 },
      core,
    ],
  },
  {
    strands: [{ color: "#6f8dff", w: 3.5, alpha: 0.35 }],
    stamps: [{ pic: "star", color: "#ffe27a", every: 21, size: 6.5, spin: 1.6, speed: 24 }],
  },
  {
    strands: [{ color: "#0aff66", w: 7, alpha: 0.13 }],
    stamps: [
      { pic: "one", color: "#5dff9b", every: 24, size: 6.5, speed: 30 },
      { pic: "zero", color: "#1fc45f", every: 24, shift: 12, size: 6.5, speed: 30 },
    ],
  },
  {
    strands: [core, ...twin("#4fb0ff", "#ff6fc8", { w: 2, amp: 5, freq: 0.075, speed: -6 })],
    stamps: [{ pic: "puff", color: "#ffffff", every: 42, size: 8, speed: 75 }],
  },
  {
    strands: [
      { color: (u) => `hsl(${50 - 110 * u} 100% 55%)`, w: 8, alpha: 0.3, amp: 1.5, freq: 0.15, speed: -9 },
      { color: (u) => `hsl(${55 - 110 * u} 100% 68%)`, w: 2.6 },
    ],
    stamps: [{ pic: "puff", color: "#ffcf5a", every: 27, size: 7, speed: 60, jitter: 9 }],
  },
  {
    strands: [
      { color: "#b77bff", w: 9, alpha: 0.16 },
      { color: "#dcc6ff", w: 1, amp: 5, freq: 0.045 },
    ],
    stamps: [
      { pic: "spark", color: "#c78bff", every: 34, size: 9, spin: 0.7, twinkle: true },
      { pic: "dot", color: "#8fd0ff", every: 13, size: 2.6, jitter: 16, twinkle: true },
    ],
  },
  {
    rungs: { color: "#c9fff0", every: 9, amp: 6, freq: 0.09, speed: -4 },
    strands: [core, ...twin("#39ffc7", "#ff72c6", { w: 2.3, amp: 6, freq: 0.09, speed: -4 })],
  },
  {
    strands: [
      { color: "#ffb91f", w: 8, alpha: 0.22 },
      ...twin("#ffd65a", "#fff3b8", { w: 1.7, amp: 2.6, freq: 0.24, speed: -5 }),
    ],
    stamps: [
      { pic: "crown", color: "#ffd23f", every: 44, size: 8.5, speed: 26 },
      { pic: "spark", color: "#ffe9a0", every: 44, shift: 22, size: 7, speed: 26, twinkle: true },
    ],
  },
  {
    strands: [
      { color: "#ff7a2f", w: 11, alpha: 0.2 },
      { color: "#ff3d9a", w: 5 },
      { color: "#07020f", w: 3 },
      core,
      ...twin("#ffb45c", "#a45bff", { w: 1.2, amp: 6.5, freq: 0.12, speed: 9 }),
    ],
    stamps: [
      { pic: "ring", color: "#ffe2a3", every: 48, size: 10, speed: -60 },
      { pic: "hole", color: "#ff8a2b", every: 48, shift: 24, size: 9, speed: -60 },
    ],
  },
  {
    strands: [
      { color: "#5a4dff", w: 12, alpha: 0.24 },
      { color: "#c06bff", w: 1.5, jag: 13 },
      { color: "#62f3ff", w: 1.5, jag: 11, seed: 40 },
      { color: "#ffffff", w: 2.2, jag: 4, seed: 80 },
    ],
    stamps: [{ pic: "spark", color: "#7ef9ff", every: 55, size: 11, speed: 130, spin: 6 }],
  },
  {
    strands: [
      ...[-6, -3.6, -1.2, 1.2, 3.6, 6].map((shift, i) => ({
        color: (u, t) => rainbow(i / 6 + u * 1.5 - t * 0.5),
        w: 2.6,
        shift,
        amp: 1.6,
        freq: 0.05,
        speed: -4,
        alpha: 0.85,
      })),
      { color: "#ffffff", w: 1.3 },
    ],
    stamps: [{ pic: "spark", color: "#ffffff", every: 38, size: 11, speed: 70, spin: 1.5, twinkle: true }],
  },
];
// `length` is how far behind the ball the trail reaches, in game units.
const trails = [
  { length: 7, strands: [{ color: "#ffaa33", w: 7, alpha: 0.4 }] },
  { length: 34, strands: [{ color: "#cfd8ff", w: 5, alpha: 0.5 }] },
  {
    length: 44,
    strands: [{ color: "#1d8bd8", w: 4, alpha: 0.35 }],
    stamps: [{ pic: "chevron", color: "#7ee9ff", every: 11, size: 7, face: true }],
  },
  {
    length: 44,
    strands: [
      { color: "#ffc23d", w: 3.4, shift: 2.6 },
      { color: "#ff5a4d", w: 3.4, shift: -2.6 },
    ],
  },
  {
    length: 50,
    strands: [{ color: "#59dcff", w: 3, alpha: 0.4 }],
    stamps: [{ pic: "gem", color: "#48d6fa", every: 11, size: 5, jitter: 7, twinkle: true }],
  },
  {
    length: 58,
    strands: [
      { color: "#2dffd0", w: 7, alpha: 0.25 },
      ...twin("#2dffd0", "#d7fff7", { w: 1.7, amp: 5, freq: 0.16 }),
    ],
  },
  {
    length: 60,
    strands: [{ color: "#5b7bff", w: 6, alpha: 0.4 }],
    stamps: [{ pic: "star", color: "#ffe27a", every: 10, size: 5.5, jitter: 9, spin: 3 }],
  },
  {
    length: 66,
    strands: [{ color: "#0aff66", w: 6, alpha: 0.25 }],
    stamps: [
      { pic: "one", color: "#a8ffc6", every: 18, size: 6 },
      { pic: "zero", color: "#2fe27a", every: 18, shift: 9, size: 6 },
    ],
  },
  {
    length: 72,
    strands: [{ color: "#ffffff", w: 2, alpha: 0.5 }, ...twin("#4fb0ff", "#ff6fc8", { w: 3, amp: 6, freq: 0.11 })],
  },
  {
    length: 72,
    strands: [
      { color: (u) => `hsl(${52 - 90 * u} 100% 56%)`, w: 10, alpha: 0.7 },
      { color: "#fff6c9", w: 4 },
    ],
    stamps: [{ pic: "puff", color: "#ff5a1f", every: 9, size: 8, jitter: 8 }],
  },
  {
    length: 80,
    strands: [{ color: "#7c4dff", w: 7, alpha: 0.4 }],
    stamps: [
      { pic: "puff", color: "#ff6fd8", every: 18, size: 13, jitter: 8 },
      { pic: "puff", color: "#5aa8ff", every: 18, shift: 9, size: 13, jitter: 8 },
      { pic: "spark", color: "#ffffff", every: 21, size: 6, jitter: 12, twinkle: true },
    ],
  },
  {
    length: 84,
    rungs: { color: "#c9fff0", every: 9, amp: 6.5, freq: 0.13 },
    strands: twin("#39ffc7", "#ff72c6", { w: 2.6, amp: 6.5, freq: 0.13 }),
  },
  {
    length: 90,
    strands: [
      { color: "#ffb91f", w: 9, alpha: 0.5 },
      { color: "#fff3b8", w: 3 },
    ],
    stamps: [
      { pic: "gem", color: "#ff3d6e", every: 27, size: 5.5, jitter: 10 },
      { pic: "gem", color: "#38e8ff", every: 27, shift: 13, size: 5.5, jitter: 10 },
      { pic: "spark", color: "#ffd65a", every: 14, size: 7, jitter: 13, twinkle: true },
    ],
  },
  {
    length: 96,
    strands: [
      { color: "#ff7a2f", w: 13, alpha: 0.35 },
      { color: "#ff3d9a", w: 9, alpha: 0.9 },
      { color: "#07020f", w: 6 },
      ...twin("#ffcf7a", "#a45bff", { w: 1.5, amp: 7.5, freq: 0.14 }),
    ],
  },
  {
    length: 100,
    strands: [
      { color: "#5a4dff", w: 12, alpha: 0.4 },
      { color: "#c06bff", w: 1.8, jag: 15 },
      { color: "#62f3ff", w: 1.8, jag: 13, seed: 40 },
      { color: "#ffffff", w: 2.6, jag: 5, seed: 80 },
    ],
  },
  {
    length: 125,
    strands: [
      ...[-5, -3, -1, 1, 3, 5].map((shift, i) => ({
        color: (u, t) => rainbow(i / 6 + u * 0.6 - t * 0.6, 62),
        w: 2.6,
        shift,
        amp: 2,
        freq: 0.07,
      })),
      { color: "#ffffff", w: 1.5 },
    ],
    stamps: [{ pic: "spark", color: "#ffffff", every: 17, size: 8, jitter: 15, twinkle: true }],
  },
];
const names = [
  ["Starter Ball", "Starter Dots", "Starter Glow"],
  ["Moonlet", "Orbit Beads", "Moondust"],
  ["Arrowhead", "Fast Lane", "Arrow Wake"],
  ["Twin Suns", "Twin Beams", "Solar Streaks"],
  ["Diamond", "Gem Line", "Diamond Dust"],
  ["Turbine", "Airflow", "Jet Wash"],
  ["Starcore", "Star Path", "Stardust"],
  ["The Bit", "Data Stream", "Code Rain"],
  ["Cyclone", "Crossing Winds", "Storm Ribbon"],
  ["Ember", "Heatwave", "Afterburner"],
  ["Pocket Galaxy", "Constellation", "Nebula"],
  ["Atom", "Double Helix", "Living Strand"],
  ["Royal Crest", "Gold Chain", "Crown Jewels"],
  ["Black Hole", "Gravity Well", "Singularity"],
  ["Plasma Core", "Live Wire", "Arc Flash"],
  ["Infinity", "Rainbow Road", "Aurora"],
];
export const styles = names.map(([ball, aim, trail], i) => ({ ball, aim, trail, draw: balls[i], loop: loops[i] }));

/* ---------- cached sprites: up to 306 balls fly at once ---------- */
const EDGE = 2.5; // the widest ball reaches 2.4 radii
const cache = new Map();
function sprite(id, size, draw) {
  if (!cache.has(id)) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const c = canvas.getContext("2d");
    c.translate(size / 2, size / 2);
    draw(c, size / 2);
    cache.set(id, canvas);
  }
  return cache.get(id);
}
const picture = (name, color) =>
  sprite(name + color, 48, (c, half) => {
    c.scale(half, half);
    pictures[name](c, color);
  });

// Vector version for menus, where each ball is large and drawn once per frame.
export function drawBall(ctx, style, x, y, r, t) {
  const { draw, loop } = styles[style];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  draw(ctx, (t / loop) % 1);
  ctx.restore();
}
const FRAMES = 24;
function flyBall(ctx, style, p, t) {
  const frame = style ? Math.floor(((t / styles[style].loop) % 1) * FRAMES) : 0;
  const image = sprite(`ball${style}.${frame}`, 96, (c, half) => {
    c.scale(half / EDGE, half / EDGE);
    styles[style].draw(c, frame / FRAMES);
  });
  const r = p.radius * EDGE;
  if (style !== 2) return ctx.drawImage(image, p.x - r, p.y - r, 2 * r, 2 * r);
  // The arrowhead points where it is going
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.dx, -p.dy));
  ctx.drawImage(image, -r, -r, 2 * r, 2 * r);
  ctx.restore();
}

/* ---------- lines: arrays of [x, y, distance] ---------- */
function normal(points, i) {
  const a = points[Math.max(0, i - 1)],
    b = points[Math.min(points.length - 1, i + 1)];
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(a[1] - b[1]) / d, (b[0] - a[0]) / d];
}
function offset(s, distance, t) {
  let v = s.shift ?? 0;
  if (s.amp) v += s.amp * Math.sin(distance * s.freq + (s.phase ?? 0) + t * (s.speed ?? 0));
  if (s.jag) v += s.jag * (noise(Math.round(distance) + (s.seed ?? 0) + Math.floor(t * 18) * 0.37) - 0.5);
  return v;
}
// Every line is `length` long and fades along it. Short runs of all lines share
// one stroke, so the cost depends on trail length rather than on ball count.
function drawLines(ctx, lines, effect, t, { length, run, alpha, taper, gap }) {
  ctx.save();
  // Butt caps: round ones would overlap and bead on translucent strands
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
  const steps = Math.ceil(length / gap);
  const shade = (u) => alpha * (taper ? 1 - u : 1 - 0.7 * u);
  const bends = effect.rungs || effect.strands?.some((s) => s.amp || s.jag || s.shift);
  const normals =
    bends && lines.map((points) => points.slice(0, steps + run + 1).map((_, i) => normal(points, i)));
  if (effect.rungs) {
    const s = effect.rungs;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 0.9;
    ctx.globalAlpha = 0.5 * alpha;
    ctx.beginPath();
    lines.forEach((points, l) =>
      points.slice(0, steps).forEach((p, i) => {
        if (Math.round(p[2] / gap) % Math.round(s.every / gap)) return;
        const [nx, ny] = normals[l][i],
          v = offset(s, p[2], t);
        ctx.moveTo(p[0] + nx * v, p[1] + ny * v);
        ctx.lineTo(p[0] - nx * v, p[1] - ny * v);
      }),
    );
    ctx.stroke();
  }
  for (const s of effect.strands ?? []) {
    const wavy = s.amp || s.jag || s.shift;
    const hop = typeof s.color === "function" && !taper ? 2 : run;
    for (let from = 0; from < steps; from += hop) {
      const u = from / steps;
      ctx.strokeStyle = typeof s.color === "function" ? s.color(u, t) : s.color;
      ctx.globalAlpha = shade(u) * (s.alpha ?? 1);
      ctx.lineWidth = s.w * (taper ? 1 - 0.75 * u : 1);
      ctx.beginPath();
      for (let l = 0; l < lines.length; l++) {
        const points = lines[l];
        const to = Math.min(points.length - 1, from + hop);
        for (let i = from; i <= to && from < to; i++) {
          let [x, y] = points[i];
          if (wavy) {
            const [nx, ny] = normals[l][i],
              v = offset(s, points[i][2], t);
            x += nx * v;
            y += ny * v;
          }
          i === from ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }
  }
  for (const s of effect.stamps ?? []) {
    const image = picture(s.pic, s.color);
    for (const points of lines) {
      if (points.length < 2) continue;
      // Aim stamps march along the path. Trail stamps stay where they were dropped.
      const start = points[0][2],
        sign = points[1][2] < start ? -1 : 1;
      const every = s.every,
        at = (((s.shift ?? 0) + t * (s.speed ?? 0) - start) * sign) % every;
      for (let d = (at + every) % every; d < length; d += every) {
        const index = d / gap,
          i = Math.floor(index);
        if (i >= points.length - 1) break;
        const a = points[i],
          b = points[i + 1],
          k = index - i,
          u = d / length;
        const id = Math.round((a[2] + sign * k * gap - t * (s.speed ?? 0)) / every);
        const wobble = s.jitter ?? 0;
        const x = a[0] + (b[0] - a[0]) * k + (noise(id) - 0.5) * wobble,
          y = a[1] + (b[1] - a[1]) * k + (noise(id + 50) - 0.5) * wobble;
        const shine = s.twinkle ? 0.55 + 0.45 * Math.sin(t * 7 + id * 2.1) : 1;
        const half = s.size * (taper ? 1 - 0.55 * u : 1) * (0.7 + 0.3 * shine);
        ctx.globalAlpha = shade(u) * shine;
        if (s.face || s.spin) {
          ctx.save();
          ctx.translate(x, y);
          // Trails run backwards, so flip them to face the way the ball is moving
          ctx.rotate(s.face ? Math.atan2((b[0] - a[0]) * sign, (a[1] - b[1]) * sign) : t * s.spin + id);
          ctx.drawImage(image, -half, -half, 2 * half, 2 * half);
          ctx.restore();
        } else ctx.drawImage(image, x - half, y - half, 2 * half, 2 * half);
      }
    }
  }
  ctx.restore();
}

// `points` come from guide(): one every 3 units.
export function drawAim(ctx, style, points, t, alpha = 1, length = 900) {
  const marked = points.map(([x, y], i) => [x, y, i * 3]);
  drawLines(ctx, [marked], aims[style], t, { length, run: 6, alpha, taper: false, gap: 3 });
}

const GAP = 5;
const history = new WeakMap();
function follow(p) {
  let h = history.get(p);
  if (!h) history.set(p, (h = { points: [[p.x, p.y, 0]], total: 0 }));
  const [x, y] = h.points[0];
  const d = Math.hypot(p.x - x, p.y - y);
  // Frames can be further apart than GAP, so fill in evenly spaced points
  for (let k = 1; k <= Math.floor(d / GAP); k++) {
    h.total += GAP;
    h.points.unshift([x + ((p.x - x) * k * GAP) / d, y + ((p.y - y) * k * GAP) / d, h.total]);
  }
  return h;
}
export function drawVolley(ctx, balls, style, t, tint) {
  const { length } = trails[style.trail];
  // A crowded board gets shorter trails, which keeps phones smooth and bricks readable
  const reach = Math.max(7, length * Math.min(1, 40 / Math.max(1, balls.length)) ** 0.7);
  const lines = balls.map((p) => {
    const h = follow(p);
    h.points.length = Math.min(h.points.length, Math.ceil(length / GAP) + 2);
    return h.points;
  });
  drawLines(ctx, lines, trails[style.trail], t, {
    length: reach,
    run: balls.length > 60 ? 2 : 1,
    alpha: 0.85,
    taper: true,
    gap: GAP,
  });
  for (const p of balls) {
    // Phase Shot balls stay see-through until they turn solid at the ceiling
    if (p.ghost) ctx.globalAlpha = 0.45;
    flyBall(ctx, style.ball, p, t);
    ctx.globalAlpha = 1;
    if (tint) {
      // A thin ring marks the active boost without muddying the ball's own colors
      ctx.strokeStyle = tint;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 1, 0, TAU);
      ctx.stroke();
    }
  }
}

// Menu picture of one unlock, filling a w by h box.
export function drawPreview(ctx, slot, style, w, h, t) {
  if (slot === "ball") return drawBall(ctx, style, w / 2, h / 2, Math.min(w, h) / 5, t);
  const curve = (gap, count) =>
    Array.from({ length: count }, (_, i) => {
      const u = i / (count - 1);
      return [6 + u * (w - 16), h * (0.72 - 0.44 * u) + 4 * Math.sin(u * 5), i * gap];
    });
  const span = Math.hypot(w - 16, h * 0.44);
  if (slot === "aim") return drawAim(ctx, style, curve(3, Math.ceil(span / 3)), t, 1, span);
  const points = curve(GAP, Math.ceil(span / GAP)).reverse();
  drawLines(ctx, [points], trails[style], t, { length: span, run: 1, alpha: 0.95, taper: true, gap: GAP });
  const [x, y] = points[0];
  disc(ctx, 3.2, "#fff", x, y);
}
