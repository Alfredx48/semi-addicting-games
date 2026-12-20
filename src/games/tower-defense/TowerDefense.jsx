import { useEffect, useRef, useState } from "react";
import SoundToggle from "../../components/SoundToggle.jsx";
import { confetti } from "../../lib/confetti";
import { fitCanvas, useFrameLoop, usePauseOnHide } from "../../lib/gameLoop";
import { playSound } from "../../lib/sound";
import { useStageShape } from "../../lib/stageShape";
import { load, save } from "../../lib/storage";
import { toast } from "../../lib/toast";
import {
  ARMORY_BONUS,
  ARMORY_COST,
  armoryCost,
  build,
  buyArmory,
  buyPerk,
  canBuild,
  ENEMIES,
  MAX_TOWER_LEVEL,
  newGame,
  PERK_IDS,
  PERKS,
  perkCost,
  sell,
  sellValue,
  sendWave,
  SPECS,
  specialize,
  starsFor,
  stat,
  TOWER_IDS,
  TOWERS,
  turnGame,
  towerAt,
  update,
  upgrade,
  upgradeCost,
  waveList,
  waveReward,
  WAVES,
} from "./logic";
import "./tower-defense.css";

const isPortrait = () => typeof window !== "undefined" && window.innerWidth < 600;

function TowerIcon({ kind, size = 28 }) {
  const color = TOWERS[kind].color;
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect x="3" y="3" width="22" height="22" rx="5" fill="#3b3352" />
      {kind === "dart" && <path d="M14 5l3 9h-6z M12.5 14h3v8h-3z" fill={color} />}
      {kind === "cannon" && (
        <>
          <circle cx="14" cy="15" r="6" fill={color} />
          <rect x="12" y="4" width="4" height="9" rx="1.5" fill={color} />
        </>
      )}
      {kind === "frost" && (
        <path d="M14 5v18M6.2 9.5l15.6 9M6.2 18.5l15.6-9" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
      )}
    </svg>
  );
}

function draw(ctx, w, h, game, view) {
  const { map } = game;
  const tile = Math.min(w / map.cols, h / map.rows);
  const ox = (w - tile * map.cols) / 2;
  const oy = (h - tile * map.rows) / 2;
  view.tile = tile;
  view.ox = ox;
  view.oy = oy;
  ctx.fillStyle = "#1f3a24";
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(tile, tile);

  // Grass and road
  for (let c = 0; c < map.cols; c++)
    for (let r = 0; r < map.rows; r++) {
      const road = map.road.has(`${c},${r}`);
      ctx.fillStyle = road ? "#d8c08e" : (c + r) % 2 ? "#5ea84f" : "#67b257";
      ctx.fillRect(c, r, 1.01, 1.01);
    }
  ctx.strokeStyle = "#c4a970";
  ctx.lineWidth = 0.06;
  ctx.setLineDash([0.18, 0.2]);
  ctx.beginPath();
  map.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.setLineDash([]);

  // The castle at the end of the road
  const end = map.points.at(-1);
  const prev = map.points.at(-2);
  const cx = Math.min(map.cols - 0.5, Math.max(0.5, end.x - Math.sign(end.x - prev.x) * 1));
  const cy = Math.min(map.rows - 0.5, Math.max(0.5, end.y - Math.sign(end.y - prev.y) * 1));
  ctx.fillStyle = "#5a4e6e";
  ctx.fillRect(cx - 0.42, cy - 0.3, 0.84, 0.7);
  for (const dx of [-0.42, -0.08, 0.26]) ctx.fillRect(cx + dx, cy - 0.48, 0.16, 0.2);
  ctx.fillStyle = "#2a2238";
  ctx.beginPath();
  ctx.arc(cx, cy + 0.4, 0.17, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#ff4f6d";
  ctx.fillRect(cx - 0.02, cy - 0.85, 0.04, 0.4);
  ctx.beginPath();
  ctx.moveTo(cx + 0.02, cy - 0.85);
  ctx.lineTo(cx + 0.3, cy - 0.75);
  ctx.lineTo(cx + 0.02, cy - 0.65);
  ctx.fill();

  // Range rings for the chosen tower or the ghost
  const ring = (x, y, r, color) => {
    ctx.fillStyle = `${color}22`;
    ctx.strokeStyle = `${color}aa`;
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  const sel = game.towers.find((t) => t.id === view.selected);
  if (sel) ring(sel.c + 0.5, sel.r + 0.5, stat(sel, "range", game), "#ffffff");
  const ghost = view.ghost;
  if (ghost && !sel) {
    const ok = canBuild(game, ghost.c, ghost.r) && game.gold >= TOWERS[view.kind].cost[0];
    ring(ghost.c + 0.5, ghost.r + 0.5, stat({ kind: view.kind, level: 1 }, "range", game), ok ? "#ffffff" : "#ff4f6d");
    ctx.fillStyle = ok ? "rgb(255 255 255 / 0.35)" : "rgb(255 60 80 / 0.35)";
    ctx.fillRect(ghost.c + 0.08, ghost.r + 0.08, 0.84, 0.84);
  }

  // Towers
  for (const t of game.towers) {
    const def = TOWERS[t.kind];
    const x = t.c + 0.5;
    const y = t.r + 0.5;
    ctx.fillStyle = t.id === view.selected ? "#5b4f80" : "#3b3352";
    ctx.beginPath();
    ctx.roundRect(t.c + 0.1, t.r + 0.1, 0.8, 0.8, 0.16);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t.aim + Math.PI / 2);
    ctx.fillStyle = def.color;
    if (t.kind === "dart") {
      ctx.beginPath();
      ctx.moveTo(0, -0.38);
      ctx.lineTo(0.16, 0.05);
      ctx.lineTo(-0.16, 0.05);
      ctx.fill();
      ctx.fillRect(-0.06, 0, 0.12, 0.25);
    } else if (t.kind === "cannon") {
      ctx.beginPath();
      ctx.arc(0, 0.05, 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-0.08, -0.4, 0.16, 0.38);
    } else {
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 0.08;
      ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, -0.28);
        ctx.lineTo(0, 0.28);
        ctx.stroke();
      }
    }
    ctx.restore();
    // Level pips; a specialised tower gets a gold star instead
    if (t.spec) {
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? 0.06 : 0.14;
        ctx.lineTo(t.c + 0.22 + Math.cos(a) * rr, t.r + 0.78 + Math.sin(a) * rr);
      }
      ctx.fill();
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 0.05;
      ctx.strokeRect(t.c + 0.06, t.r + 0.06, 0.88, 0.88);
    } else {
      ctx.fillStyle = "#fff";
      for (let i = 0; i < t.level; i++) ctx.fillRect(t.c + 0.2 + i * 0.13, t.r + 0.76, 0.09, 0.09);
    }
  }

  // Enemies
  for (const e of game.enemies) {
    const def = ENEMIES[e.kind];
    ctx.fillStyle = "rgb(0 0 0 / 0.25)";
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + def.size * 0.8, def.size, def.size * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = e.frozen > 0 ? "#e6fbff" : e.slow < 1 ? "#9fe8ff" : def.color;
    ctx.beginPath();
    ctx.arc(e.x, e.y, def.size, 0, Math.PI * 2);
    ctx.fill();
    if (def.armor) {
      ctx.strokeStyle = "rgb(255 255 255 / 0.7)";
      ctx.lineWidth = 0.05;
      ctx.stroke();
    }
    ctx.fillStyle = "#1a1030";
    ctx.beginPath();
    ctx.arc(e.x - def.size * 0.3, e.y - def.size * 0.15, def.size * 0.15, 0, Math.PI * 2);
    ctx.arc(e.x + def.size * 0.3, e.y - def.size * 0.15, def.size * 0.15, 0, Math.PI * 2);
    ctx.fill();
    if (e.kind === "boss") {
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath();
      ctx.moveTo(e.x - 0.3, e.y - 0.4);
      ctx.lineTo(e.x - 0.3, e.y - 0.68);
      ctx.lineTo(e.x - 0.15, e.y - 0.52);
      ctx.lineTo(e.x, e.y - 0.72);
      ctx.lineTo(e.x + 0.15, e.y - 0.52);
      ctx.lineTo(e.x + 0.3, e.y - 0.68);
      ctx.lineTo(e.x + 0.3, e.y - 0.4);
      ctx.fill();
    }
    if (e.hp < e.maxHp) {
      const bw = Math.max(0.5, def.size * 2);
      ctx.fillStyle = "rgb(0 0 0 / 0.5)";
      ctx.fillRect(e.x - bw / 2, e.y - def.size - 0.2, bw, 0.08);
      ctx.fillStyle = e.hp / e.maxHp > 0.4 ? "#4dff9e" : "#ff4f6d";
      ctx.fillRect(e.x - bw / 2, e.y - def.size - 0.2, (bw * e.hp) / e.maxHp, 0.08);
    }
  }

  // Shells and explosions
  for (const s of game.shells) {
    ctx.fillStyle = s.kind === "cannon" ? "#2a2238" : TOWERS[s.kind].color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.kind === "cannon" ? (s.spec === "mortar" ? 0.14 : 0.1) : s.spec === "sniper" ? 0.09 : 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of game.booms) {
    ctx.strokeStyle = b.frost ? `rgb(127 220 255 / ${b.life * 0.8})` : `rgb(255 140 60 / ${b.life})`;
    ctx.fillStyle = b.frost ? `rgb(127 220 255 / ${b.life * 0.18})` : `rgb(255 200 80 / ${b.life * 0.35})`;
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * (1.1 - b.life * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export default function TowerDefense({ onScore }) {
  const canvasRef = useRef(null);
  const gameRef = useRef(null);
  const [bank, setBank] = useState(() => ({ stars: 0, perks: {}, ...load("tdl-bank", {}) }));
  const bankRef = useRef(bank);
  bankRef.current = bank;
  if (!gameRef.current) gameRef.current = newGame({ portrait: isPortrait(), perks: bank.perks });
  const view = useRef({ tile: 40, ox: 0, oy: 0, ghost: null, selected: null, kind: "dart" });
  const [kind, setKind] = useState("dart");
  const [selected, setSelected] = useState(null);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState(() => snapshot(gameRef.current));
  const [best, setBest] = useState(() => load("tdl-best", 0));
  const [result, setResult] = useState(null);
  const [shopOpen, setShopOpen] = useState(false); // the workshop, shown over the map
  const [armoryOpen, setArmoryOpen] = useState(false); // phones fold the armory into the dock
  const pending = useRef(null); // a tile tapped once on a touch screen, waiting for a second tap

  view.current.kind = kind;
  view.current.selected = selected;
  const game = gameRef.current;
  const portrait = game.map.rows > game.map.cols;

  function snapshot(g) {
    return { gold: g.gold, lives: g.lives, wave: g.wave, cleared: g.cleared, active: g.active, over: g.over, armory: { ...g.armory }, towers: g.towers.length };
  }
  const refresh = () => setHud(snapshot(gameRef.current));

  // In fullscreen the map lies down or stands up to match the screen, mid-game too
  const shape = useStageShape(canvasRef);
  useEffect(() => {
    const g = gameRef.current;
    if (!shape || g.map.rows > g.map.cols === (shape === "tall")) return;
    turnGame(g);
    view.current.ghost = null;
    pending.current = null;
    refresh();
    // `hud` too: a new game starts the way round a window would have it
  }, [shape, hud]);

  const restart = () => {
    gameRef.current = newGame({ portrait: isPortrait(), perks: bankRef.current.perks });
    setSelected(null);
    setResult(null);
    setPaused(false);
    refresh();
  };

  const send = () => {
    if (sendWave(gameRef.current)) {
      playSound("flip");
      setPaused(false);
      refresh();
    }
  };

  const finish = (g) => {
    const record = g.cleared > best;
    if (record) {
      setBest(g.cleared);
      save("tdl-best", g.cleared);
    }
    if (g.won) {
      confetti();
      playSound("win");
    } else playSound("lose");
    const stars = starsFor(g);
    if (stars) {
      const next = { ...bankRef.current, stars: bankRef.current.stars + stars };
      setBank(next);
      save("tdl-bank", next);
    }
    setResult({ won: g.won, cleared: g.cleared, lives: g.lives, kills: g.kills, stars, record: record && best > 0 });
    onScore?.(g.cleared);
  };

  const tileFrom = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const v = view.current;
    const c = Math.floor((e.clientX - rect.left - v.ox) / v.tile);
    const r = Math.floor((e.clientY - rect.top - v.oy) / v.tile);
    return { c, r };
  };

  const tryBuild = (c, r) => {
    const g = gameRef.current;
    const cost = TOWERS[kind].cost[0];
    if (!canBuild(g, c, r)) return;
    if (g.gold < cost) {
      toast(`A ${TOWERS[kind].label.toLowerCase()} tower costs $${cost}`);
      playSound("miss");
      return;
    }
    build(g, kind, c, r);
    playSound("place");
    refresh();
  };

  const onPointerDown = (e) => {
    const g = gameRef.current;
    if (g.over) return;
    const { c, r } = tileFrom(e);
    if (c < 0 || r < 0 || c >= g.map.cols || r >= g.map.rows) return;
    const tower = towerAt(g, c, r);
    if (tower) {
      setSelected(tower.id === selected ? null : tower.id);
      pending.current = null;
      view.current.ghost = null;
      return;
    }
    if (selected) {
      setSelected(null);
      if (e.pointerType !== "mouse") return;
    }
    if (!canBuild(g, c, r)) {
      view.current.ghost = null;
      pending.current = null;
      return;
    }
    // Mice build on a click; fingers tap once to see the range, then again to build
    if (e.pointerType === "mouse" || (pending.current && pending.current.c === c && pending.current.r === r)) {
      tryBuild(c, r);
      pending.current = null;
    } else {
      pending.current = { c, r };
      view.current.ghost = { c, r };
    }
  };

  const onPointerMove = (e) => {
    if (e.pointerType !== "mouse") return;
    view.current.ghost = tileFrom(e);
  };

  const selTower = game.towers.find((t) => t.id === selected) ?? null;

  const doUpgrade = () => {
    if (selTower && upgrade(gameRef.current, selTower)) {
      playSound("match");
      refresh();
    }
  };
  const doSpec = (spec) => {
    if (selTower && specialize(gameRef.current, selTower, spec)) {
      playSound("win");
      refresh();
    }
  };
  const doArmory = (k) => {
    if (buyArmory(gameRef.current, k)) {
      playSound("level");
      refresh();
    } else if (armoryCost(gameRef.current, k) != null) {
      toast(`The ${TOWERS[k].label.toLowerCase()} armory upgrade costs $${armoryCost(gameRef.current, k)}`);
      playSound("miss");
    }
  };
  // Workshop perks change the next game; before the first wave they apply at once
  const fresh = !hud.active && hud.wave === 0 && hud.towers === 0;
  const doPerk = (id) => {
    const next = { stars: bank.stars, perks: { ...bank.perks } };
    if (!buyPerk(next, id)) return;
    setBank(next);
    save("tdl-bank", next);
    playSound("match");
    if (fresh) {
      gameRef.current = newGame({ portrait: isPortrait(), perks: next.perks });
      refresh();
    }
  };
  const doSell = () => {
    if (selTower && sell(gameRef.current, selTower)) {
      playSound("pop");
      setSelected(null);
      refresh();
    }
  };

  // Keyboard: 1 2 3 pick a tower, Space sends a wave, U upgrades, S sells, F speed, P pause
  const keys = useRef({});
  keys.current = { send, doUpgrade, doSell };
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input,textarea,select")) return;
      const k = e.key.toLowerCase();
      const i = ["1", "2", "3"].indexOf(k);
      if (i >= 0) {
        setKind(TOWER_IDS[i]);
        setSelected(null);
      } else if ((k === " " || k === "enter") && !e.target.closest?.("button")) {
        e.preventDefault();
        keys.current.send();
      } else if (k === "u") keys.current.doUpgrade();
      else if (k === "s") keys.current.doSell();
      else if (k === "f") setSpeed((s) => (s === 1 ? 2 : 1));
      else if (k === "p") setPaused((p) => !p);
      else if (k === "escape") {
        setSelected(null);
        view.current.ghost = null;
        pending.current = null;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  usePauseOnHide(() => setPaused(true));

  useFrameLoop((dt) => {
    const g = gameRef.current;
    if (!paused && !g.over) {
      const steps = speed;
      let changed = false;
      for (let i = 0; i < steps; i++) {
        const events = update(g, dt);
        for (const ev of events) {
          changed = true;
          if (ev.type === "kill") playSound(ev.kind === "boss" ? "win" : "kill");
          else if (ev.type === "leak") {
            playSound("hurt");
            if (navigator.vibrate) navigator.vibrate(60);
          } else if (ev.type === "boom") playSound("tick");
          else if (ev.type === "cleared" && !g.won) {
            playSound("level");
            toast(`Wave ${ev.wave} cleared: +$${ev.reward}`);
          } else if (ev.type === "over" || ev.type === "won") finish(g);
        }
        if (g.over) break;
      }
      if (changed) refresh();
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { ctx, w, h } = fitCanvas(canvas);
    draw(ctx, w, h, g, view.current);
  });

  const next = hud.wave + 1;
  const nextList = next <= WAVES ? waveList(next) : [];
  const nextBoss = nextList.includes("boss");
  const canSend = !hud.active && !hud.over && hud.wave < WAVES;

  const workshop = (
    <section className="tdl-shop" aria-label="Workshop: permanent upgrades">
      <h2>
        Workshop <span>{bank.stars} ★</span>
      </h2>
      <p className="tdl-shop-sub">
        A star for every wave you hold, more for saving the castle. Upgrades last for every game
        {fresh ? " and apply right away." : ", starting with the next."}
      </p>
      <div className="tdl-perks">
        {PERK_IDS.map((id) => {
          const level = bank.perks[id] ?? 0;
          const cost = perkCost(id, level);
          return (
            <button key={id} className="tdl-perk" onClick={() => doPerk(id)} disabled={cost == null || bank.stars < cost}>
              <strong>{PERKS[id].label}</strong>
              <em>{PERKS[id].about}</em>
              <span>
                {Array.from({ length: PERKS[id].max }, (_, i) => (i < level ? "●" : "○")).join("")}{" "}
                {cost == null ? "maxed" : `${cost} ★`}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
  const showShop = shopOpen && (fresh || hud.over);

  return (
    <div className="tdl fs-stack">
      <div className="fs-side">
      <div className="game-row">
        <button className="btn primary" onClick={send} disabled={!canSend}>
          {hud.over ? "Game over" : hud.active ? `Wave ${hud.wave} coming…` : `Send wave ${next}`}
        </button>
        {(fresh || hud.over) && (
          <button className="btn small" aria-pressed={showShop} onClick={() => setShopOpen((o) => !o)}>
            Workshop {bank.stars} ★
          </button>
        )}
        <button className="btn small" onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))} aria-pressed={speed === 2}>
          {speed}× speed
        </button>
        <button className="btn small" onClick={() => setPaused((p) => !p)} disabled={hud.over}>
          {paused ? "Resume" : "Pause"}
        </button>
        <SoundToggle />
      </div>
      <div className="tdl-hud">
        <div>
          <span>Wave</span>
          {hud.wave}/{WAVES}
        </div>
        <div className="tdl-lives">
          <span>Lives</span>
          {hud.lives}
        </div>
        <div className="tdl-gold">
          <span>Gold</span>${hud.gold}
        </div>
        <div>
          <span>Best</span>
          {best}
        </div>
      </div>
      {canSend && nextBoss && (
        <p className="tdl-warn">Wave {next} has a boss. If it gets through, it costs 10 lives.</p>
      )}

      </div>

      <div className="fs-fit">
      <div style={{ "--shape": game.map.cols / game.map.rows }} className={`tdl-board${portrait ? " tall" : ""}`}>
        <canvas
          ref={canvasRef}
          style={{ aspectRatio: `${game.map.cols} / ${game.map.rows}` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerLeave={() => {
            if (!pending.current) view.current.ghost = null;
          }}
          aria-label="Tower Defense: the map, with the road and your towers"
        />
        {paused && !hud.over && (
          <div className="tdl-overlay fs-grow">
            <p className="banner">Paused</p>
            <button className="btn primary" onClick={() => setPaused(false)}>
              Resume
            </button>
          </div>
        )}
        {result && (
          <div className="tdl-overlay fs-grow">
            <p className={`banner${result.won ? "" : " lose"}`}>
              {result.won ? "The castle stands!" : "The castle fell"}
            </p>
            <p className="tdl-sub">
              {result.won
                ? `All ${WAVES} waves beaten with ${result.lives} ${result.lives === 1 ? "life" : "lives"} to spare.`
                : result.cleared === 0
                  ? "The first wave broke through."
                  : `You held out for ${result.cleared} ${result.cleared === 1 ? "wave" : "waves"}.`}{" "}
              {result.kills} enemies stopped.
            </p>
            {result.record && <p className="tdl-best">New best!</p>}
            {result.stars > 0 && <p className="tdl-stars">+{result.stars} ★ earned</p>}
            <div className="game-row">
              <button className="btn primary" onClick={restart}>
                Play again
              </button>
              <button className="btn" onClick={() => setShopOpen(true)}>
                Workshop {bank.stars} ★
              </button>
            </div>
          </div>
        )}
        {showShop && (
          <div className="tdl-overlay tdl-shop-over fs-grow">
            {workshop}
            <button className="btn primary" onClick={() => setShopOpen(false)}>
              Done
            </button>
          </div>
        )}
      </div>

      </div>

      <div className="fs-side">
      {/* On phones this dock stays pinned to the bottom of the screen, under the map */}
      <div className="tdl-dock">
      {selTower ? (
        <div className="tdl-panel" aria-live="polite">
          <TowerIcon kind={selTower.kind} size={36} />
          <div className="tdl-info">
            <strong>
              {selTower.spec
                ? `${SPECS[selTower.kind][selTower.spec].label} · fully upgraded`
                : `${TOWERS[selTower.kind].label} tower · level ${selTower.level}`}
            </strong>
            <span>
              Damage {Math.round(stat(selTower, "damage", game))} · range {stat(selTower, "range", game).toFixed(1)} ·{" "}
              {(1 / stat(selTower, "rate")).toFixed(1)} shots/s · {selTower.kills} kills
            </span>
          </div>
          {selTower.level < MAX_TOWER_LEVEL && (
            <button className="btn small" onClick={doUpgrade} disabled={hud.gold < upgradeCost(selTower)}>
              Upgrade ${upgradeCost(selTower)}
            </button>
          )}
          <button className="btn small" onClick={doSell}>
            Sell +${sellValue(selTower)}
          </button>
          {selTower.level === MAX_TOWER_LEVEL && (
            <div className="tdl-specs" role="group" aria-label="Choose a specialisation">
              <p>Level 3 reached: pick a specialisation</p>
              {Object.entries(SPECS[selTower.kind]).map(([id, sp]) => (
                <button key={id} className="tdl-spec" onClick={() => doSpec(id)} disabled={hud.gold < sp.cost}>
                  <strong>
                    {sp.label} <b>${sp.cost}</b>
                  </strong>
                  <em>{sp.about}</em>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="tdl-picker" role="radiogroup" aria-label="Tower to build">
          {TOWER_IDS.map((id, i) => (
            <button
              key={id}
              role="radio"
              aria-checked={kind === id}
              className={`tdl-pick${kind === id ? " on" : ""}`}
              disabled={hud.over}
              onClick={() => setKind(id)}
            >
              <TowerIcon kind={id} />
              <span>
                <strong>
                  {TOWERS[id].label} ${TOWERS[id].cost[0]}
                </strong>
                <em>{TOWERS[id].about}</em>
              </span>
              <kbd>{i + 1}</kbd>
            </button>
          ))}
          <button
            className={`tdl-pick tdl-arm-toggle${armoryOpen ? " on" : ""}`}
            aria-expanded={armoryOpen}
            disabled={hud.over}
            onClick={() => setArmoryOpen((o) => !o)}
          >
            <span>
              <strong>Armory</strong>
            </span>
          </button>
        </div>
      )}
      {!hud.over && (
        <div className={`tdl-armory${armoryOpen && !selTower ? " open" : ""}`} role="group" aria-label="Armory: upgrade every tower of a kind">
          <span className="tdl-armory-title" title="Makes every tower of that kind hit harder, built or not">Armory</span>
          {TOWER_IDS.map((id) => {
            const rank = hud.armory[id];
            const cost = ARMORY_COST[rank];
            return (
              <button key={id} className="tdl-arm" onClick={() => doArmory(id)} disabled={cost == null || hud.gold < cost}>
                <TowerIcon kind={id} size={22} />
                <span>
                  <strong>
                    {{ dart: "Darts", cannon: "Cannons", frost: "Frost" }[id]} +{Math.round(ARMORY_BONUS * 100)}%
                  </strong>
                  <em>
                    <span className="tdl-pips" aria-label={`rank ${rank} of ${ARMORY_COST.length}`}>
                      {ARMORY_COST.map((_, i) => (i < rank ? "●" : "○")).join("")}
                    </span>{" "}
                    {cost == null ? "maxed" : `$${cost}`}
                  </em>
                </span>
              </button>
            );
          })}
        </div>
      )}
      </div>
      <p className="tdl-help">
        {portrait || window.matchMedia?.("(hover: none)").matches
          ? "Tap grass to see a tower's range, tap again to build. Tap a tower to upgrade or sell it."
          : "Click grass to build. Click a tower to upgrade (U) or sell (S) it. Space sends the next wave."}
        {!hud.active && !hud.over && hud.wave > 0 && ` Clearing wave ${next} pays $${waveReward(next)}.`}
      </p>
      </div>
    </div>
  );
}
