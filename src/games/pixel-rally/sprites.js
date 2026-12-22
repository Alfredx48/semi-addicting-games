// Pixel art is painted on an integer grid. Compile each pose only once, including
// its one-pixel keyline, so menus and the canvas use the exact same artwork.
import { defs } from "./powers";
const halos = new Map();
export function halo(id) {
  if (halos.has(id)) return halos.get(id);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d");
  const gradient = c.createRadialGradient(32, 32, 6, 32, 32, 32);
  gradient.addColorStop(0, defs[id].color + "7a");
  gradient.addColorStop(1, defs[id].color + "00");
  c.fillStyle = gradient;
  c.fillRect(0, 0, 64, 64);
  halos.set(id, canvas);
  return canvas;
}
const cache = new Map(),
  urls = new Map();
const ink = "#15112d",
  white = "#fffce7",
  silver = "#a4badf",
  steel = "#54609b",
  gold = "#ffd448",
  orange = "#fa7525",
  red = "#f0444a",
  blue = "#3783f2",
  aqua = "#63ffff",
  pink = "#ff57ad",
  green = "#65ea55",
  forest = "#188357",
  purple = "#954bfc";
export function sprite(id, frame = 0) {
  const key = id + frame;
  if (cache.has(key)) return cache.get(key);
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = 24;
  const ctx = sheet.getContext("2d");
  const grid = new Array(576);
  const tone = defs[id]?.color || white,
    beat = [0, 1, 0, -1][frame];
  function px(x, y, c) {
    if (x >= 1 && x <= 22 && y >= 1 && y <= 22) grid[y * 24 + x] = c;
  }
  function box(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c);
  }
  function line(x, y, a, b, c, n = 1) {
    const steps = Math.max(1, Math.abs(a - x), Math.abs(b - y));
    for (let i = 0; i <= steps; i++)
      box(Math.round(x + ((a - x) * i) / steps), Math.round(y + ((b - y) * i) / steps), n, n, c);
  }
  function path(points, c, n = 1) {
    for (let i = 2; i < points.length; i += 2)
      line(points[i - 2], points[i - 1], points[i], points[i + 1], c, n);
  }
  function disk(x, y, r, c) {
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) if (i * i + j * j <= r * r + r * 0.35) px(x + i, y + j, c);
  }
  function orb(x, y, r, base = tone, shade = steel) {
    disk(x, y, r, shade);
    disk(x, y - 1, r - 1, base);
    box(x - Math.floor(r * 0.55), y - Math.floor(r * 0.6), Math.max(1, r >> 1), Math.max(1, r >> 2), white);
  }
  function glint(x, y, c = white) {
    box(x - 1, y, 3, 1, c);
    box(x, y - 2, 1, 5, c);
    px(x, y, white);
  }
  function arrow(x, y, d, c = gold) {
    const [a, b] = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ][d];
    for (let i = 0; i < 4; i++)
      line(x - a * i + b * i, y - b * i - a * i, x - a * i - b * i, y - b * i + a * i, c);
    line(x, y, x - 6 * a, y - 6 * b, c, 1);
  }
  switch (id) {
    case "boom":
      path([2, 5, 11, 3, 17, 4, 18, 7, 15, 19], "#a55622", 4);
      path([2, 5, 12, 3, 17, 4, 18, 7, 15, 18], gold, 3);
      path([2, 5, 12, 3, 17, 4, 18, 6], white);
      box(6, 4, 2, 4, red);
      box(16, 15, 4, 2, red);
      box(10, 4, 2, 3, orange);
      break;
    case "cloud":
      for (const [x, y, r] of [
        [6, 14, 4],
        [11, 10, 6],
        [17, 13, 5],
      ])
        disk(x, y, r, blue);
      box(5, 14, 14, 5, blue);
      for (const [x, y, r] of [
        [6, 13, 4],
        [11, 9, 5],
        [17, 12, 4],
      ])
        disk(x, y, r, "#a7e4ff");
      box(5, 13, 14, 4, "#a7e4ff");
      disk(10, 8, 4, white);
      disk(6, 12, 3, white);
      disk(16, 11, 3, white);
      box(6, 10, 11, 5, white);
      px(6 + beat, 21, aqua);
      px(15 + beat, 20, white);
      break;
    case "corner":
      disk(10, 13, 8, blue);
      disk(10, 13, 7, aqua);
      disk(10, 13, 5, ink);
      line(1, 13, 19, 13, white);
      line(10, 5, 10, 22, white);
      line(10, 12, 19, 3, gold, 2);
      path([14, 2, 20, 2, 20, 8], orange, 2);
      line(14, 2, 20, 2, white);
      break;
    case "curve":
      path([2, 15, 3, 9, 7, 5, 14, 3], forest, 3);
      path([1, 13, 4, 7, 11, 3, 18, 3], green, 2);
      orb(14, 14, 8, white, silver);
      disk(14, 14, 3, ink);
      for (const [x, y] of [
        [9, 10],
        [18, 9],
        [20, 16],
        [13, 21],
        [7, 16],
      ]) {
        line(14, 14, x, y, steel);
        disk(x, y, 2, ink);
      }
      disk(14, 14, 2, ink);
      break;
    case "fake":
      orb(6, 10 + beat, 5, "#7649bc", "#533b90");
      orb(12, 12, 6, "#ae67ff", "#6437aa");
      orb(17, 14 - beat, 5, "#efbaff", purple);
      break;
    case "fire":
      for (let j = 0; j < 3; j++) {
        const x = 4 + j * 5,
          y = [9 + beat, 2 - beat, 7 + beat][j];
        line(x, y, x + 1, 14, red, 3);
        line(x + 1, y + 3, x + 2, 15, orange, 2);
      }
      disk(12, 14, 8, red);
      disk(12, 15, 6, orange);
      disk(12, 16, 4, gold);
      line(11, 9 + beat, 13, 16, gold, 2);
      disk(11, 17, 2, white);
      px(6, 4, gold);
      break;
    case "flash":
      box(8, 2, 8, 5, steel);
      box(10, 2, 5, 2, white);
      path([15, 3, 19, 4, 20, 11], silver, 2);
      box(6, 6, 12, 15, steel);
      box(7, 7, 9, 12, silver);
      box(8, 7, 2, 12, white);
      for (const y of [8, 15]) {
        box(6, y, 12, 4, gold);
        for (let x = 6; x < 16; x += 5) line(x, y + 3, x + 2, y, ink, 2);
      }
      glint(5, 5, frame % 2 ? gold : orange);
      break;
    case "ice":
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        line(11, 11, 11 + dx * 9, 11 + dy * 9, blue, 2);
        for (const d of [-3, 3])
          line(11 + dx * 5, 11 + dy * 5, 11 + dx * 8 + dy * d, 11 + dy * 8 + dx * d, aqua, 2);
        line(11, 11, 11 + dx * 10, 11 + dy * 10, white);
      }
      line(5, 5, 18, 18, aqua, 2);
      line(18, 5, 5, 18, aqua, 2);
      orb(12, 12, 4, white, blue);
      break;
    case "big":
    case "tiny": {
      const big = id === "big";
      orb(12, 12, big ? 6 + beat : 3, big ? white : aqua, big ? blue : forest);
      for (const d of [0, 1, 2, 3]) {
        const r = big ? 10 : 5;
        arrow(12 + [r, 0, -r, 0][d], 12 + [0, r, 0, -r][d], big ? d : (d + 2) % 4, big ? "#85bbff" : aqua);
      }
      break;
    }
    case "rush":
      for (const x of [6, 17]) {
        disk(x, 7, 4, "#ce712c");
        disk(x, 7, 2, pink);
        box(x - 1, 19 + (x === 6 ? beat : -beat), 4, 2, "#ffbc86");
      }
      orb(12, 12, 8, "#f5a04a", "#b95429");
      disk(12, 14, 6, white);
      disk(12, 9, 3, "#f5a04a");
      for (const x of [7, 15]) {
        box(x, 10, 2, 3, ink);
        px(x, 10, white);
        box(x, 15, 2, 1, pink);
      }
      box(11, 13, 3, 2, "#a53446");
      px(12, 15, ink);
      break;
    case "zig":
      orb(12, 12, 9, white, silver);
      for (const d of [-1, 1])
        for (let j = -6; j <= 6; j++) {
          const x = 12 + d * (4 + Math.floor((j * j) / 16));
          box(x, 12 + j, j % 2 ? 1 : 2, 1, red);
          if (!(j % 2)) px(x - 1, 12 + j, red);
        }
      break;
    case "dark":
      disk(11, 12, 9, purple);
      disk(11, 11, 8, "#e6afff");
      for (let x = 5; x <= 22; x++)
        for (let y = 1; y <= 21; y++) if ((x - 15) ** 2 + (y - 8) ** 2 < 68) px(x, y, undefined);
      glint(16, 7 + beat, gold);
      glint(20, 13, white);
      px(11, 4, white);
      break;
    case "long":
      box(2, 5, 20, 14, forest);
      box(2, 5, 20, 12, aqua);
      box(4, 7, 16, 9, "#185774");
      for (let y = 7; y < 17; y += 3) box(11, y, 2, 2, white);
      arrow(2 - beat, 11, 2);
      arrow(21 + beat, 11, 0);
      break;
    case "magnet":
      disk(12, 13, 9, blue);
      disk(12, 13, 4, undefined);
      box(2, 3, 21, 10, undefined);
      box(3, 4, 6, 11, red);
      box(4, 4, 2, 11, "#ff9788");
      box(16, 4, 6, 11, blue);
      box(17, 4, 2, 11, aqua);
      for (const x of [3, 16]) {
        box(x, 3, 6, 4, silver);
        box(x, 3, 6, 2, white);
      }
      glint(12, 6 + beat, gold);
      break;
    case "mega":
    case "swarm": {
      const many = id === "mega";
      for (const [x, y] of many
        ? [
            [4, 9],
            [11, 5],
            [19, 7],
            [7, 17],
            [16, 18],
            [12, 12],
            [20, 13],
          ]
        : [
            [6, 14],
            [13, 6],
            [18, 16],
          ]) {
        line(x - 3, y + 3, x, y, many ? "#aa1855" : orange, 2);
        orb(x, y, many ? 3 : 4, many ? "#ff6174" : gold, many ? "#dc163e" : "#e36714");
      }
      break;
    }
    case "moving":
      for (let i = 0; i < 4; i++) {
        line(3 + i * 3, 5, 3 + i * 3, 18, steel);
        line(3, 6 + i * 4, 12, 6 + i * 4, silver);
      }
      path([3, 4, 12, 4, 12, 18, 3, 18], tone, 2);
      line(12, 4, 12, 18, white);
      arrow(18, 2 + beat, 3, aqua);
      arrow(18, 21 + beat, 1, pink);
      break;
    case "power":
      path([12, 3, 5, 12, 13, 12, 9, 20], pink, 3);
      for (let j = 0; j < 9; j++) {
        box(12 - j, 2 + j, 7, 1, gold);
        box(11 - Math.floor(j / 3), 12 + j, 9 - j, 1, orange);
      }
      box(4, 10, 15, 3, gold);
      line(13, 3, 6, 11, white, 2);
      line(15, 12, 9, 20, gold);
      glint(20, 6 + beat, pink);
      break;
    case "shield":
      for (let y = 3; y <= 21; y++) {
        const r = 9 - Math.max(0, Math.floor((y - 12) * 0.95));
        box(12 - r, y, r * 2 + 1, 1, y < 5 ? white : silver);
        if (y > 4 && r > 2) {
          box(14 - r, y, r * 2 - 3, 1, "#b81d49");
          box(14 - r, y, r - 1, 1, red);
        }
      }
      path([8, 12, 12, 8, 16, 12], gold, 2);
      box(12, 10, 2, 6, white);
      px(5, 7, white);
      break;
    case "arm":
      box(2, 18, 12, 4, steel);
      box(3, 18, 10, 2, green);
      path([6, 16, 11, 9, 6, 5], silver, 4);
      line(7, 16, 12, 10, white);
      for (const [x, y] of [
        [7, 17],
        [13, 10],
        [8, 6],
      ])
        orb(x, y, 3, steel, ink);
      path([9, 5, 15, 3, 19, 5 + beat], green, 2);
      path([9, 6, 16, 10, 20, 9 - beat], forest, 2);
      glint(19, 7, gold);
      break;
    case "rocket":
      line(3, 19, 9, 14, red, 3);
      line(3 + beat, 20 - beat, 10, 13, gold, 2);
      path([3, 11, 12, 9, 14, 19], red, 3);
      line(8, 12, 15, 5, silver, 6);
      line(8, 11, 15, 4, white, 4);
      line(15, 4, 19, 3, red, 3);
      box(18, 2, 4, 5, red);
      orb(14, 9, 3, aqua, steel);
      break;
    case "shrink":
      box(7, 8 + beat, 10, 8 - beat * 2, purple);
      box(8, 8 + beat, 8, 7 - beat * 2, pink);
      box(9, 9 + beat, 2, 5 - beat * 2, white);
      arrow(12, 6 + beat, 1, gold);
      arrow(12, 17 - beat, 3, gold);
      glint(19, 10 + beat);
      break;
    case "sticky":
      for (let i = 0; i < 4; i++) {
        const y = [5, 2, 4, 7][i] + beat;
        box(6 + i * 4, y, 3, 12, "#f66fb5");
        box(6 + i * 4, y, 2, 2, white);
      }
      disk(13, 14, 7, "#c92885");
      disk(13, 13, 6, pink);
      line(3, 11, 8, 16, pink, 3);
      line(4, 11, 8, 15, white);
      box(10, 18, 7, 3 + beat, "#ff9bd4");
      glint(13, 13, white);
      break;
    case "stun":
      path([8, 7, 9, 3, 16, 3, 20, 9], silver, 2);
      box(8, 5, 7, 3, steel);
      disk(11, 14, 7, forest);
      for (const y of [9, 13, 17])
        for (const x of [6, 10, 14]) {
          box(x, y, 3, 3, x === 14 ? "#72ac29" : "#a4e442");
          px(x, y, white);
        }
      path([20, 12, 18, 16, 21, 16, 19, 20 + beat], aqua);
      break;
    case "slow":
      for (const x of [5, 13]) box(x, 16 + (x === 5 ? beat : -beat), 4, 4, forest);
      disk(10, 12, 8, forest);
      disk(10, 12, 6, green);
      disk(10, 12, 3, "#40893b");
      for (const [x, y] of [
        [4, 12],
        [8, 7],
        [13, 8],
        [15, 13],
      ])
        disk(x, y, 2, "#2c9b47");
      box(2, 15, 15, 3, gold);
      orb(19, 12, 4, "#aae751", forest);
      box(20, 10, 2, 2, ink);
      break;
    case "swords":
      for (const d of [-1, 1]) {
        const x = 12 - 9 * d;
        line(x, 3, 12 + 4 * d, 16, steel, 3);
        line(x, 2, 12 + 4 * d, 15, white, 2);
        line(12 + 4 * d, 16, 12 + 7 * d, 19, d === 1 ? pink : aqua, 3);
        line(12 + d, 19, 12 + 7 * d, 13, gold, 2);
      }
      break;
    case "split":
      for (const d of [-1, 1]) {
        const x = 12 + d * (6 + beat);
        line(12, 17, x, 7, orange, 2);
        orb(x, 6, 4, white, gold);
      }
      orb(12, 17, 5, gold, orange);
      break;
    default:
      throw new Error("Unknown collectible " + id);
  }
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const k = y * 24 + x,
        c = grid[k];
      if (c || grid[k + 1] || grid[k - 1] || grid[k + 24] || grid[k - 24]) {
        ctx.fillStyle = c || ink;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  cache.set(key, sheet);
  return sheet;
}
export function spriteUrl(id) {
  if (!urls.has(id)) urls.set(id, sprite(id).toDataURL());
  return urls.get(id);
}
