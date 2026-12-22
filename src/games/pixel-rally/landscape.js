// Render once at low resolution. The sky and foreground drift independently.
export function landscape(canvas) {
  const c = canvas.getContext("2d"),
    w = (canvas.width = 576),
    h = (canvas.height = 320);
  let seed = 72;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function rect(x, y, a, b, color) {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), Math.round(a), Math.round(b));
  }
  const sky = c.createLinearGradient(0, 0, 0, 229);
  ["#060622", "#151047", "#391572", "#99308f", "#ff527d", "#ff9961"].forEach((v, i) =>
    sky.addColorStop(i / 5, v),
  );
  rect(0, 0, w, h, sky);
  for (let i = 0; i < 340; i++) {
    const x = rand() * w,
      y = rand() * 185;
    rect(x, y, 1, 1, rand() > 0.6 ? "#dfbfff" : "#8e75ca");
    if (i % 16 === 0) {
      rect(x - 2, y, 5, 1, "#ac80fe");
      rect(x, y - 2, 1, 5, "#ac80fe");
      rect(x, y, 1, 1, "white");
    }
  }
  const sun = 425,
    cy = 167,
    r = 56;
  const glow = c.createRadialGradient(sun, cy, 30, sun, cy, 115);
  glow.addColorStop(0, "#ff7949aa");
  glow.addColorStop(1, "#ff397000");
  rect(0, 0, w, h, glow);
  for (let j = -r; j <= r; j++) {
    if (j > -15 && (j + 15) % 9 < 1 + Math.floor((j + 15) / 17)) continue;
    const a = Math.sqrt(r * r - j * j);
    rect(sun - a, cy + j, a * 2, 1, "rgb(255," + (232 - (j + r) * 1.65) + "," + (118 - j * 0.45) + ")");
  }
  for (let i = 0; i < 53; i++) {
    let x = rand() * w,
      y = 130 + rand() * 70;
    for (let j = 0; j < 6; j++) rect(x + rand() * 30, y + rand() * 4, rand() * 32, 1, "#ff96a444");
  }
  for (let layer = 0; layer < 3; layer++) {
    let points = [],
      jitter = 0;
    const base = ["#853087", "#411763", "#170e40"][layer],
      light = ["#ff729c", "#c44fa0", "#6935a2"][layer];
    for (let x = -40; x < 650; x += 22 + rand() * 56) points.push([x, 215 - rand() * 75 + layer * 14]);
    for (let k = 1; k < points.length; k++) {
      const [x0, y0] = points[k - 1],
        [x1, y1] = points[k];
      for (let x = Math.ceil(x0); x < x1; x++) {
        jitter = jitter * 0.8 + rand() * 3 - 1.5;
        const y = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) + jitter;
        rect(x, y, 1, 242 - y, base);
        rect(x, y, 1, y1 > y0 === x < sun ? 4 + rand() * 7 : 1, light);
        for (let j = 0; j < 5; j++) rect(x, y + rand() * 25, 1, 2, rand() > 0.7 ? light : base);
      }
    }
  }
  for (let x = 0; x < w;) {
    const a = 4 + Math.floor(rand() * 11),
      y = 204 + Math.floor(rand() * 28);
    rect(x, y, a, 40, "#100d34");
    rect(x + 1, y - 3, a / 2, 5, "#100d34");
    if (rand() > 0.6) rect(x + 2, y - 9, 1, 10, "#150c38");
    for (let i = x + 1; i < x + a - 1; i += 3)
      for (let j = y + 2; j < 233; j += 4)
        if (rand() > 0.58) rect(i, j, 1, 2, rand() > 0.5 ? "#ff5789" : "#6e58ef");
    x += a + 1;
  }
  rect(0, 232, w, 88, "#100827");
  for (let y = 232; y < h; y++) {
    const gap = 9 + (y - 232) * 1.02;
    for (let j = -32; j <= 32; j++) rect(w / 2 + j * gap, y, 1, 1, "#6929a3");
  }
  for (const y of [232, 235, 239, 245, 254, 268, 289, 318])
    rect(0, y, w, 1, y === 232 ? "#ff5ec5" : "#9933b1");
  function palm(x, y, scale, s) {
    const ink = "#090821";
    const block = (a, b, l, m) => rect(x + a * scale * s, y + b * scale, l * scale, m * scale, ink);
    for (let j = 0; j < 145; j++) block((-j * j) / 580, j, 4 + j * 0.032, 1.5);
    for (let f = 0; f < 11; f++) {
      const side = f % 2 ? 1 : -1,
        len = 26 + rand() * 38,
        rise = rand() * 65 - 10;
      for (let j = 0; j < len; j++) {
        const t = j / len,
          a = side * j,
          b = -rise * t + 49 * t * t;
        block(a, b, 2, 2 + 6 * (1 - t));
        if (j % 3 === 0)
          for (let k = 0; k < rand() * 8 + 9 * (1 - t); k++) block(a + side * k * 0.4, b + k, 2, 2);
      }
    }
  }
  for (const s of [1, -1]) {
    const x = s === 1 ? 0 : w;
    palm(x + s * 88, 184, 0.68, s);
    palm(x + s * 43, 114, 1.32, s);
    for (let i = 0; i < 135; i++) rect(x + s * i, 245 + i * 0.25 - rand() * 9, 2, 85, "#090821");
  }
}
