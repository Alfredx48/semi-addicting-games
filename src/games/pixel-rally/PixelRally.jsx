import { rallyTitle, selectRallyMetadata } from "../../rallyMetadata";
import { spriteUrl } from "./sprites";
import InstallGuide from "./InstallGuide";
import { useDisplay } from "./useDisplay";
import { useRoom } from "./useRoom";
import RoomPanel from "./RoomPanel";
import ReadyPanel, { OnlineReady, useCourtView, courtView } from "./ReadyPanel";
import { roomCode } from "./room";
import { broadcast } from "./online";
import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { defs, powers } from "./powers";
import { levels, C, clamp } from "./config";
import { controls } from "./input";
import { Match } from "./engine";
import { render, pixels, indicators } from "./render";
import { landscape } from "./landscape";
import { tracks } from "./music/scores";
import { synth } from "./audio";
import "./rally.css";

const all = powers.map((d) => d.id);
const defaults = () => ({
  music: true,
  preferred: "random",
  shuffle: true,
  sound: true,
  musicVolume: 0.35,
  soundVolume: 0.65,
  sensitivity: 1.5,
  left: false,
  shake: true,
  scan: true,
  motion: false,
  reduced: false,
  replay: true,
  immersive: matchMedia("(pointer: coarse)").matches,
});
function load() {
  const data = { ...defaults(), waveSettings: true, target: 5, cpu: 1, enabled: all };
  try {
    const saved = JSON.parse(localStorage.getItem("rally-v1"));
    if (
      saved?.enabled?.length === all.length - 1 &&
      all.every((id) => id === "shrink" || saved.enabled.includes(id)) &&
      !saved.waveSettings
    )
      saved.enabled = all;
    return Object.assign(data, saved, { waveSettings: true });
  } catch {
    return data;
  }
}
const icons = {
  solo: "1c3e3e1c003e7f",
  local: "36361400777f77",
  online: "1c2a497f492a1c",
  help: "3e63060c080008",
  settings: "08553e773e5508",
  music: "0f090909397b32",
  sound: "050d3575750d05",
  pause: "36363636363636",
  restart: "1e21405f41023c",
  full: "77634100416377",
  back: "0810207f201008",
  up: "081c3e7f1c1c1c",
  down: "1c1c1c7f3e1c08",
};
function Icon({ name, item }) {
  if (item) return <img className="pr-sprite" alt="" src={spriteUrl(item.id)} />;
  let path = "";
  pixels(icons[name], (x, y) => (path += "M" + x + " " + y + "h1v1h-1z"));
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 7 7"
      fill={item?.color || "currentColor"}
      shapeRendering="crispEdges"
    >
      <path d={path} />
    </svg>
  );
}
const hint = "Slide one finger to steer. Keep it down and tap with a second finger on contact to boost.";
function Logo() {
  return (
    <div className="pr-logo" aria-label="Pixel Rally">
      <span>PIXEL</span>
      <span>RALLY</span>
    </div>
  );
}
function QuickStart({ local, dismiss }) {
  const touch = matchMedia("(pointer: coarse)").matches;
  const boost = touch
    ? "Slide to steer. Tap a second finger on contact."
    : local
      ? "Press D (P1) or ← (P2) on contact."
      : "Click or press Space on contact.";
  return (
    <aside className="pr-tips" aria-label="Quick start">
      <div>
        <div><b>Score</b> Send the ball into the other net.</div>
        <div><b>Boost</b> {boost}</div>
        <div><b>Power up</b> Hit icons with your shot. The last hitter collects them.</div>
      </div>
      <button onClick={dismiss}>Got it</button>
    </aside>
  );
}
function Guide({ tab, setTab }) {
  return (
    <>
      <div className="pr-line">
        {["Game Rules", "Controls", "Power-ups"].map((v, i) => (
          <button key={v} className={tab === i ? "on" : ""} onClick={() => setTab(i)}>
            {v}
          </button>
        ))}
      </div>
      <div className="pr-scroll pr-guide" key={tab}>
        {tab === 0 ? (
          <>
            <h3>Protect the net</h3>Return the ball through the other side’s net. The walls above and below it
            bounce shots back into play. Aim with your paddle edges and movement. Time a boost just as the
            ball hits. Paddles are solid on all sides. A rebound off the back can score an own goal.
            <h3>Perfect returns</h3>Boost within {Math.round(C.window * 1000)} ms before or after a front hit.
            Each consecutive perfect return adds {C.comboStep * 100}% to that boosted shot, up to{" "}
            {C.comboLimit * 100}%. A normal front return breaks your streak after the timing window. A goal
            resets both streaks. Automatic defenses, edges, rear contacts and swarm pellets do not build
            combos.
            <h3>Pick your match</h3>Classic, Local and Online Multiplayer end at your chosen score. In
            Endless, win first-to-five matches against a faster CPU each level until you lose.
            <h3>Online Multiplayer</h3>Choose Create Room and share the code or invite link. Your friend
            enters the code and taps Join Room. The host opens the ready screen. Rotate both devices to
            landscape and tap Ready on each. Both players must also agree to resume or rematch.
            <h3>Collect power-ups</h3>The last hitter claims any icon the ball touches. The server owns the
            opening shot. Defenses and court effects can stack. Giant and Tiny replace each other. Fireball
            charges stay available when you collect a special shot. Q1 and Q2 mark conflicting shots saved for
            later returns. Blocked pickups stay on the court. All effects reset after each point. Pickups
            refresh in waves every {C.waveSeconds} seconds of play. The encyclopedia shows each type’s chance
            per wave with all powers enabled. Common items appear most often and Legendary items are the
            rarest.
            <h3>Immersive Mode</h3>Turn it on in Settings to hide secondary controls. Pause to reach settings
            and help.
          </>
        ) : tab === 1 ? (
          <>
            <div className="pr-demo">
              <i />
              <i />
            </div>
            {hint} In local play, stay on your half. In solo play either hand works. Tap Lefty or Righty
            during play to swap the controls between sides. Your paddle stays on its side.
            <h3>Single Player & Online</h3>The room host is cyan on the left. The friend is pink on the right.
            Use the whole court on your own device. Move with W/S, arrows or the mouse. Press Space or click
            to boost.
            <h3>Local Multiplayer</h3>P1 moves with W/S and boosts with D. P2 moves with ↑/↓ and boosts with
            ←. Escape pauses. Enter selects.
          </>
        ) : (
          powers.map((d) => (
            <div className="pr-entry" key={d.id}>
              <Icon item={d} />
              <div>
                <b style={{ color: d.color }}>{d.name}</b>{" "}
                <small>
                  {d.rarity} · {Number((d.chance * 100).toFixed(1))}% per wave{" "}
                </small>
                {d.time > 0 && (
                  <small>
                    {d.time}s {["rocket", "stun", "corner", "power"].includes(d.id) ? "aim" : ""}
                  </small>
                )}
                <br />
                {d.description}
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
function Setup({ prefs, set, local, start, hosting, sound }) {
  const [value, change] = useState(prefs.target);
  function score(x) {
    change(x);
    set("target", clamp(Math.round(+x) || 1, 1, 100));
  }
  const repeat = useRef(null);
  function stop() {
    clearTimeout(repeat.current);
    repeat.current = null;
  }
  useEffect(() => {
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      stop();
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, []);
  function arrow(delta) {
    const up = delta > 0;
    const limit = up ? 100 : 1;
    function step(repeating = false) {
      if (prefs.target === limit) return;
      score(Number(prefs.target) + delta);
      sound(repeating ? "repeatPress" : "press");
    }
    function press(e) {
      if (e.button !== 0 || e.isPrimary === false) return;
      stop();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      step();
      function tick() {
        step(true);
        repeat.current = prefs.target === limit ? null : setTimeout(tick, 85);
      }
      if (prefs.target !== limit) repeat.current = setTimeout(tick, 360);
    }
    return (
      <button
        type="button"
        aria-label={up ? "Increase winning score" : "Decrease winning score"}
        disabled={prefs.target === limit}
        onPointerDown={press}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation(); // Each step already plays its own button sound.
          // Pointer presses already stepped. Keyboard and assistive clicks have no click count.
          if (e.detail === 0) step();
        }}
      >
        <Icon name={up ? "up" : "down"} />
      </button>
    );
  }
  return (
    <>
      <div className="pr-line">
        <div className="pr-target">
          <b>First to</b>
          {arrow(-1)}
          <input
            aria-label="Winning score"
            type="number"
            inputMode="numeric"
            min="1"
            max="100"
            value={value}
            onChange={(e) => score(e.target.value)}
            onBlur={() => change(prefs.target)}
          />
          {arrow(1)}
        </div>
        {!local && (
          <select aria-label="CPU difficulty" value={prefs.cpu} onChange={(e) => set("cpu", +e.target.value)}>
            {levels.map((l, i) => (
              <option key={l} value={i}>
                {l} CPU
              </option>
            ))}
          </select>
        )}
        <button className="go" onClick={() => start(local ? "local" : "classic")}>
          {hosting ? "Create Room" : "Start Game"}
        </button>
      </div>
      <div className="pr-line">
        <b>
          Power-ups · {prefs.enabled.length} / {powers.length}
        </b>
        <button onClick={() => set("enabled", all)}>Enable All</button>
        <button onClick={() => set("enabled", [])}>Disable All</button>
      </div>
      <div className="pr-scroll pr-grid">
        {powers.map((d) => {
          const on = prefs.enabled.includes(d.id);
          return (
            <button
              key={d.id}
              aria-pressed={on}
              className={on ? "on" : ""}
              onClick={() =>
                set("enabled", on ? prefs.enabled.filter((k) => k !== d.id) : [...prefs.enabled, d.id])
              }
            >
              <Icon item={d} />
              {d.name}
              <span>{on ? "✓" : "–"}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
export default function PixelRally() {
  const [screen, show] = useState(() =>
      roomCode(new URLSearchParams(location.search).get("room")) ? "online" : "home",
    ),
    [tab, setTab] = useState(0),
    [, refresh] = useState(0);
  const [prefs] = useState(load),
    [audio] = useState(() => synth(prefs, () => refresh((x) => x + 1)));
  const sky = useRef(),
    board = useRef(),
    root = useRef(),
    [game, setGame] = useState(null);
  const display = useDisplay(root);
  const [guide, setGuide] = useState(false);
  function explainInstall() {
    if (playing) pause();
    setGuide(true);
  }
  const room = useRoom(prefs, audio, setGame, show);
  const online = game?.mode === "online";
  const view = useCourtView();
  const [pending, setPending] = useState(null);
  const mode = room.check && !room.check.resume ? "online" : pending?.mode;
  useEffect(() => {
    if (room.check?.resume) room.report(screen === "pause" ? view : "away");
  }, [view, room.check?.round, screen]);
  function resume() {
    if (online) {
      if (room.check?.theirs === "landscape" || room.check?.theirs === "ready") room.confirm();
    } else if (game.mode !== "local" && courtView() === "landscape") show("play");
    else {
      setPending({ mode: game.mode, from: "pause", resume: true });
      show("ready");
    }
  }
  const playing = screen === "play",
    local = game?.mode === "local";
  function set(key, val) {
    if (key) prefs[key] = val;
    if ((key === "preferred" || !key) && audio.music.previewing()) audio.music.preview();
    audio.music.update();
    try {
      localStorage.setItem("rally-v1", JSON.stringify(prefs));
    } catch {}
    refresh((x) => x + 1);
  }
  function start(mode) {
    if (mode === "local" || courtView() !== "landscape") {
      setPending({ mode, from: screen });
      show("ready");
    } else launch(mode);
  }
  function launch(mode) {
    const g = new Match(mode, prefs, audio.sound, () => show("results"));
    setGame(g);
    show("play");
  }
  function pause(next = "pause") {
    if (online) {
      room.hold();
      if (next !== "pause") show(next);
      return;
    }
    if (game) {
      game.paused = true;
      game.resetInput?.();
    }
    show(next);
  }
  function home() {
    room.leave();
    setGame(null);
    show("home");
  }
  function back() {
    if (screen === "ready") {
      if (mode === "online") home();
      else show(pending.from);
    } else if (screen === "hosting") show("online");
    else if (screen === "classic") show("single");
    else if (game) show("pause");
    else home();
  }
  useEffect(() => {
    selectRallyMetadata(true);
    const viewport = document.querySelector('meta[name="viewport"]');
    const originalViewport = viewport.content;
    viewport.content = originalViewport + ", viewport-fit=cover";
    document.title = rallyTitle;
    landscape(sky.current);
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("touchend", unlock);
    document.addEventListener("visibilitychange", audio.visibility);
    window.addEventListener("pageshow", audio.visibility);
    window.addEventListener("pagehide", audio.visibility);
    window.addEventListener("keydown", unlock);
    return () => {
      document.title = "Semi-Addicting Games";
      selectRallyMetadata(false);
      viewport.content = originalViewport;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchend", unlock);
      document.removeEventListener("visibilitychange", audio.visibility);
      window.removeEventListener("pageshow", audio.visibility);
      window.removeEventListener("pagehide", audio.visibility);
      window.removeEventListener("keydown", unlock);
      audio.close();
    };
  }, []);
  useEffect(() => {
    function keys(e) {
      if (guide || playing || e.repeat || e.target.matches("input, select")) return;
      if (e.key === "Escape" && screen === "pause") return resume();
      if (e.key === "Escape" && screen !== "results" && screen !== "home") back();
      if (e.key === "Enter" && !root.current.contains(document.activeElement))
        (
          root.current.querySelector(".go,.pr-choices button,.pr-menu button") ??
          root.current.querySelector(".pr-panel button")
        )?.click();
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [screen, game, guide, room.check]);
  useEffect(() => {
    if (!game || !playing) return;
    game.paused = false;
    document.activeElement?.blur();
    const canvas = board.current;
    let frame,
      last = performance.now(),
      acc = 0,
      signature = "";
    const disconnect = controls(canvas, game, prefs, () => pause());
    function resize() {
      if (courtView() !== "landscape") pause();
      const d = Math.min(devicePixelRatio, 2, 2200 / Math.max(canvas.clientWidth, 1));
      canvas.width = Math.round(canvas.clientWidth * d);
      canvas.height = Math.round(canvas.clientHeight * d);
    }
    function loop(now) {
      acc += Math.min(0.08, Math.max(0, (now - last) / 1000));
      last = now;
      while (acc >= C.step) {
        if (!game.guest) game.step();
        acc -= C.step;
      }
      audio.music.follow(game);
      if (online && !game.paused && game.phase !== "done") broadcast(room.ref.current, game, now);
      if (canvas.width && canvas.height) render(canvas, game);
      const id = [
        game.phase,
        ...game.players.map((p) => p.combo),
        ...game.score,
        game.level,
        Math.floor(game.clock * 4),
      ].join();
      if (signature !== id) {
        signature = id;
        refresh((x) => x + 1);
      }
      frame = requestAnimationFrame(loop);
    }
    const blur = () => pause();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.visualViewport?.addEventListener("resize", resize);
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", resize);
    resize();
    frame = requestAnimationFrame(loop);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      disconnect();
      window.visualViewport?.removeEventListener("resize", resize);
      window.removeEventListener("resize", resize);
      window.removeEventListener("orientationchange", resize);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", resize);
    };
  }, [playing, game]);
  const toggle = (k) => set(k, !prefs[k]);
  const icon = (k, label, action) => (
    <button
      title={label}
      aria-label={label}
      className={"icon " + (!action && !prefs[k] ? "off" : "")}
      onClick={action || (() => toggle(k))}
    >
      <Icon name={k} />
    </button>
  );
  const handSwitch = (
    <button
      className="pr-hand"
      title={prefs.left ? "Switch to right-handed mode" : "Switch to left-handed mode"}
      aria-label={prefs.left ? "Switch to right-handed mode" : "Switch to left-handed mode"}
      onClick={() => toggle("left")}
    >
      {prefs.left ? "Lefty" : "Righty"}
    </button>
  );
  const full =
    (!display.installed || display.full) &&
    icon("full", display.full ? "Exit fullscreen" : "Fullscreen", () => display.toggle(explainInstall));
  const installButton = (
    <button className="installGame" onClick={explainInstall}>
      {display.installed ? (display.saved ? "Offline ready" : "Offline play") : "Install app"}
    </button>
  );
  const audioButtons = (
    <>
      {icon("music", "Music")}
      {icon("sound", "Sound")}
    </>
  );
  const titles = {
    online: "Online Multiplayer",
    hosting: "Room Settings",
    classic: "Classic Mode",
    local: "Local Multiplayer",
    single: "Single Player",
    help: "How to Play",
    settings: "Settings",
    pause: "Paused",
    restart: "Restart match?",
    exit: "Leave match?",
  };
  const names = [
    local || game?.guest ? "P1" : "YOU",
    local || (online && !game?.guest) ? "P2" : online ? "YOU" : "CPU",
  ];
  const info = playing ? indicators(game) : [];
  const effects = info.map((list, i) => (
    <aside
      className="pr-effects"
      key={i}
      aria-label={names[i]}
      style={{ "--team": i ? "var(--pr-p)" : "var(--pr-a)" }}
    >
      {list.map(({ id, value, remaining }, j) => (
        <small
          key={id + j}
          title={defs[id].name}
          className={remaining == null ? "" : "timed"}
          style={remaining == null ? undefined : { "--remaining": remaining }}
        >
          <Icon item={{ id }} />
          {value !== "" && <i>{value}</i>}
        </small>
      ))}
    </aside>
  ));
  const won = game?.guest ? game.score[1] > game.score[0] : game?.score[0] > game?.score[1];
  useEffect(() => audio.music.scene(screen, game, won || local), [audio, screen, game, won, local]);
  return (
    <div
      ref={root}
      className={
        "rally " +
        (prefs.immersive && playing ? "pr-immersive " : "") +
        (prefs.scan ? "scan " : "") +
        (prefs.motion ? "still " : "") +
        (prefs.left ? "lefty " : "") +
        (playing ? (game.phase === "replay" ? "live replay" : "live") : "")
      }
      onClick={(e) => {
        if (e.target.closest("button")) audio.sound("press");
      }}
      onPointerOver={(e) => {
        if (e.pointerType === "mouse" && e.target.tagName === "BUTTON") audio.sound("select");
      }}
    >
      {guide && <InstallGuide display={display} close={() => setGuide(false)} />}
      <canvas className="pr-sky" ref={sky} />
      <div className="pr-stars" />
      <section className="pr-stage">
        {screen === "home" ? (
          <>
            <div className="pr-tools">
              <Link to="/">◀ Arcade</Link>
              {installButton}
              {audioButtons}
              {full}
            </div>
            <div className="pr-menu">
              <Logo />
              <div className="racket">
                <i />
                <b />
                <i />
              </div>
              {["Single Player", "Local Multiplayer", "Online Multiplayer", "How to Play", "Settings"].map(
                (name, i) => (
                  <button
                    key={name}
                    disabled={i === 2 && display.offline}
                    onClick={() => {
                      setTab(0);
                      show(["single", "local", "online", "help", "settings"][i]);
                    }}
                  >
                    <Icon name={["solo", "local", "online", "help", "settings"][i]} />
                    {name}
                    <span>▶</span>
                  </button>
                ),
              )}
            </div>
            <small className="saveStatus" role="status">
              {display.saved === null
                ? "Saving for offline play…"
                : display.saved
                  ? display.offline
                    ? "Offline · Room codes unavailable"
                    : "Offline ready"
                  : "Offline files unavailable"}
            </small>
          </>
        ) : playing ? (
          <>
            <header>
              <Logo />
              {prefs.immersive && handSwitch}
              <div className="pr-readout">
                {prefs.immersive && effects[0]}
                <div className="pr-score" key={game.score.join()}>
                  <b>
                    {names[0]}
                    <strong>{game.score[0]}</strong>
                    {game.players[0].combo > 0 && (
                      <em key={game.players[0].combo} aria-label={game.players[0].combo + " hit combo"}>
                        ×{game.players[0].combo}
                      </em>
                    )}
                  </b>{" "}
                  :{" "}
                  <b>
                    {names[1]}
                    <strong>{game.score[1]}</strong>
                    {game.players[1].combo > 0 && (
                      <em key={game.players[1].combo} aria-label={game.players[1].combo + " hit combo"}>
                        ×{game.players[1].combo}
                      </em>
                    )}
                  </b>
                </div>
                {prefs.immersive && effects[1]}
              </div>
              <div>
                {!prefs.immersive && audioButtons}
                {icon("pause", "Pause", () => pause())}
                {!prefs.immersive && !online && icon("restart", "Restart", () => pause("restart"))}
                {!prefs.immersive && full}
              </div>
            </header>
            <canvas className="pr-court" ref={board} />
            {game.phase === "replay" && (
              <button className="pr-skip go" onClick={() => game.skip()}>
                Skip ▶
              </button>
            )}
            <footer>
              <b>
                First to {game.target}
                {game.mode === "endless" && " · Level " + game.level + " · Streak " + (game.level - 1)}
              </b>
              <div>
                {info.some((list) => list.length) ? (
                  !prefs.immersive && effects
                ) : (
                  <span
                    className="pr-hint"
                    style={{
                      opacity:
                        game.stats.rallies > 0 ||
                        game.clock > 12 ||
                        (game.steered && game.totals[+!!game.guest].boosts)
                          ? 0
                          : 1,
                    }}
                  >
                    {local
                      ? "Slide on your half · Tap to boost"
                      : matchMedia("(pointer:coarse)").matches
                        ? "Slide to steer · Second tap boosts"
                        : "W/S or mouse · Space to boost"}
                  </span>
                )}
              </div>
              {!prefs.immersive && handSwitch}
              <button
                onClick={() => {
                  setTab(2);
                  pause("help");
                }}
              >
                Power-ups
              </button>
            </footer>
          </>
        ) : (
          <article className={"pr-panel pr-" + screen} key={screen}>
            {screen === "ready" && (
              <ReadyPanel
                mode={mode}
                room={room}
                view={view}
                cancel={back}
                begin={() => (pending?.resume ? show("play") : launch(mode))}
              />
            )}
            {titles[screen] && (
              <h2>
                {screen !== "pause" && (
                  <button aria-label="Back" onClick={back}>
                    <Icon name="back" />
                  </button>
                )}
                {titles[screen]}
              </h2>
            )}
            {!prefs.tipsDismissed &&
              (screen === "single" || screen === "local" ||
                (screen === "online" && !room.status && !display.offline)) && (
                <QuickStart local={screen === "local"} dismiss={() => set("tipsDismissed", true)} />
              )}
            {(screen === "online" || screen === "hosting") && display.offline ? (
              <div className="roomBox">
                <p>Room codes require internet. You can still play solo or on one device.</p>
                <button className="go" onClick={home}>
                  Main Menu
                </button>
              </div>
            ) : (
              screen === "online" && <RoomPanel room={room} setup={() => show("hosting")} />
            )}
            {screen === "hosting" && !display.offline && (
              <Setup sound={audio.sound} prefs={prefs} set={set} local hosting start={() => room.connect(true)} />
            )}
            {screen === "single" && (
              <div className="pr-choices">
                <button onClick={() => show("classic")}>
                  <Icon name="solo" />
                  Classic Mode<small>Choose a score, CPU and power-ups</small>
                </button>
                <button onClick={() => start("endless")}>
                  <strong>∞</strong>Endless<small>Win first to 5 and climb the levels</small>
                </button>
              </div>
            )}
            {["classic", "local"].includes(screen) && (
              <Setup sound={audio.sound} {...{ prefs, set, start }} local={screen === "local"} />
            )}
            {screen === "help" && <Guide {...{ tab, setTab }} />}
            {screen === "settings" && (
              <div className="pr-scroll settingsList">
                <label className="pr-track-select">
                  Preferred gameplay track
                  <select value={prefs.preferred} onChange={(e) => set("preferred", e.target.value)}>
                    <option value="random">Random</option>
                    {tracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button disabled={!prefs.music || !prefs.musicVolume} onClick={() => audio.music.preview()}>
                  {audio.music.previewing()
                    ? "Stop preview"
                    : "Preview " + (tracks.find((t) => t.id === prefs.preferred) ?? tracks[0]).name}
                </button>
                <label>
                  Shuffle music
                  <input type="checkbox" checked={prefs.shuffle} onChange={() => toggle("shuffle")} />
                </label>
                {Object.entries({
                  musicVolume: "Music volume",
                  soundVolume: "Sound effects volume",
                  sensitivity: "Touch sensitivity",
                  immersive: "Immersive Mode",
                  left: "Left-handed mode",
                  shake: "Screen shake",
                  scan: "CRT scanlines",
                  motion: "Reduced motion",
                  reduced: "Reduced effects",
                  replay: "Instant replay",
                }).map(([k, v]) => (
                  <label key={k}>
                    {v}
                    {k === "replay" ? (
                      <select
                        value={String(prefs.replay)}
                        onChange={(e) =>
                          set(k, e.target.value === "winning" ? "winning" : e.target.value === "true")
                        }
                      >
                        <option value="true">All goals</option>
                        <option value="winning">Winning goals</option>
                        <option value="false">Off</option>
                      </select>
                    ) : typeof prefs[k] === "boolean" ? (
                      <input type="checkbox" checked={prefs[k]} onChange={() => toggle(k)} />
                    ) : (
                      <input
                        type="range"
                        min={k === "sensitivity" ? 0.5 : 0}
                        max={k === "sensitivity" ? 3 : 1}
                        step=".05"
                        value={prefs[k]}
                        onChange={(e) => set(k, +e.target.value)}
                      />
                    )}
                  </label>
                ))}
                <div>
                  {audioButtons}
                  {full}
                </div>
                <button
                  onClick={() => {
                    Object.assign(prefs, defaults());
                    set();
                  }}
                >
                  Restore defaults
                </button>
              </div>
            )}
            {screen === "pause" && (
              <>
                {online && room.check ? (
                  <OnlineReady room={room} resume />
                ) : (
                  <button className="go" onClick={resume}>
                    Resume
                  </button>
                )}
                <section className="pr-radio" aria-label="Match music">
                  <button
                    onClick={() => audio.music.skip(-1)}
                    aria-label="Previous Track"
                    title="Previous Track"
                  >
                    ◀◀
                  </button>
                  <strong aria-live="polite">{audio.music.track().name}</strong>
                  <button onClick={() => audio.music.skip(1)} aria-label="Next Track" title="Next Track">
                    ▶▶
                  </button>
                  <div className="pr-volume">
                    <button aria-pressed={prefs.music} onClick={() => toggle("music")}>
                      Music {prefs.music ? "on" : "off"}
                    </button>
                    <input
                      aria-label="Music volume"
                      type="range"
                      min="0"
                      max="1"
                      step=".05"
                      value={prefs.musicVolume}
                      onChange={(e) => set("musicVolume", +e.target.value)}
                    />
                  </div>
                </section>
                {handSwitch}
                {!online && <button onClick={() => show("restart")}>Restart Match</button>}
                <button onClick={() => show("settings")}>Settings</button>
                <button
                  onClick={() => {
                    setTab(0);
                    show("help");
                  }}
                >
                  How to Play
                </button>
                <button onClick={() => show("exit")}>Exit to Main Menu</button>
              </>
            )}
            {["restart", "exit"].includes(screen) && (
              <>
                <p>Current progress will be lost.</p>
                <button className="go" onClick={() => (online ? show("pause") : resume())}>
                  Keep playing
                </button>
                <button onClick={() => (screen === "exit" ? home() : start(game.mode))}>
                  {screen === "exit" ? "Leave" : "Restart"}
                </button>
              </>
            )}
            {screen === "results" && (
              <>
                <h2 className={won || local ? "pr-victory" : "pr-loss"}>
                  {local ? (won ? "P1" : "P2") + " Victory" : won ? "Victory" : "Game Over"}
                </h2>
                <strong>{game.score.join(" : ")}</strong>
                {game.mode === "endless" && (
                  <b>
                    Level {game.level} · {game.level - 1} matches won
                  </b>
                )}
                <div className="pr-stats">
                  {[
                    [
                      ["goals", "Goals"],
                      ["returns", "Returns"],
                      ["saves", "Saves"],
                      ["pickups", "Pickups"],
                      ["banks", "Bank goals"],
                      ["perfect", "Perfect returns"],
                    ],
                    [
                      ["boosts", "Boosts"],
                      ["attempts", "Attempts"],
                      ["accuracy", "Boost accuracy"],
                      ["bestCombo", "Best combo"],
                      ["enhanced", "Enhanced"],
                      ["fastest", "Fastest (units/s)"],
                    ],
                  ].map((rows, i) => (
                    <section key={i}>
                      <div>
                        {" "}
                        <span />
                        {names.map((n) => (
                          <b key={n}>{n}</b>
                        ))}
                      </div>
                      {rows.map(([key, label]) => (
                        <div key={key}>
                          <span>{label}</span>
                          {game.totals.map((p, j) => (
                            <b key={j}>
                              {key === "accuracy"
                                ? p.attempts
                                  ? Math.round((100 * p.boosts) / p.attempts) + "%"
                                  : "—"
                                : Math.round(p[key])}
                            </b>
                          ))}
                        </div>
                      ))}
                    </section>
                  ))}
                </div>
                <small>
                  {game.stats.rallies} {game.stats.rallies === 1 ? "rally" : "rallies"} · Longest{" "}
                  {game.stats.longest} {game.stats.longest === 1 ? "return" : "returns"} · {game.stats.goals}{" "}
                  {game.stats.goals === 1 ? "goal" : "goals"} · {Math.floor(game.stats.seconds / 60)}:
                  {String(Math.floor(game.stats.seconds % 60)).padStart(2, "0")} played
                </small>
                <div className="pr-line">
                  <button
                    className="go"
                    disabled={online && room.ready}
                    onClick={() => (online ? room.rematch() : start(game.mode))}
                  >
                    {online && room.ready
                      ? "Waiting for friend…"
                      : game.mode === "endless"
                        ? "Restart Run"
                        : "Rematch"}
                  </button>
                  <button onClick={home}>Main Menu</button>
                </div>
              </>
            )}
          </article>
        )}
      </section>
    </div>
  );
}
