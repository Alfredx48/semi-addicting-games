import { useEffect, useLayoutEffect, useRef } from "react";
import { drawPreview, styles } from "./cosmetics";
import { isUnlocked, slotNames, slots, starsFor, targets } from "./unlocks";
import { levels } from "./volley";

// All previews share one 25 fps loop and skip drawing while scrolled out of view.
const previews = new Set();
let frame = 0,
  last = 0;
function loop(now) {
  if (now - last > 40) {
    last = now;
    for (const draw of previews) draw(now / 1000);
  }
  frame = previews.size ? requestAnimationFrame(loop) : 0;
}

export function Preview({ slot, style, width = 76, height = 48 }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const draw = (t) => {
      const box = canvas.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) return;
      ctx.setTransform(3, 0, 0, 3, 0, 0);
      ctx.clearRect(0, 0, width, height);
      drawPreview(ctx, slot, style, width, height, t);
    };
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return draw(0.4);
    previews.add(draw);
    frame ||= requestAnimationFrame(loop);
    return () => previews.delete(draw);
  }, [slot, style, width, height]);
  return <canvas ref={ref} width={width * 3} height={height * 3} style={{ width, height }} aria-hidden="true" />;
}

export function UnlockTile({ slot, style, best, all, equipped, onEquip }) {
  const open = isUnlocked(slot, style, best, all);
  const name = styles[style][slot];
  const goal = style ? targets[style - 1][slots.indexOf(slot)] : 0;
  const how = `Clear level ${style} in ${goal} volleys or fewer`;
  return (
    <button
      className="nv-tile"
      disabled={!open}
      aria-pressed={open ? equipped : undefined}
      aria-label={`${slotNames[slot]}: ${name}${open ? "" : `. Locked. ${how}`}`}
      title={open ? name : how}
      onClick={() => onEquip({ [slot]: style })}
    >
      <Preview slot={slot} style={style} />
      <span>{name}</span>
      {!open && (
        <small>
          {"★".repeat(slots.indexOf(slot) + 1)} ≤{goal}
        </small>
      )}
      {open && equipped && <small>On</small>}
    </button>
  );
}

export default function BallLocker({ best, all, equipped, onEquip, onToggleAll, onClose }) {
  const sheet = useRef(null);
  const close = useRef(null);
  const taps = useRef({ count: 0, last: 0 });
  // Hidden: seven quick taps on the title open every style, and seven more undo it.
  function secret() {
    const now = Date.now();
    taps.current = { count: now - taps.current.last < 800 ? taps.current.count + 1 : 1, last: now };
    if (taps.current.count < 7) return;
    taps.current.count = 0;
    onToggleAll();
  }
  const total = best.reduce((sum, volleys, i) => sum + starsFor(i, volleys), 0);
  // The browser's top layer covers the whole screen, in and out of fullscreen
  useLayoutEffect(() => {
    if (sheet.current.showModal) sheet.current.showModal();
    else sheet.current.setAttribute("open", "");
    close.current.focus({ preventScroll: true });
  }, []);
  return (
    <dialog
      className="nv-locker"
      ref={sheet}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label="Ball collection"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onClose();
      }}
    >
      <header>
        <div>
          <strong onClick={secret}>Collection</strong>
          <span>{all ? "Everything open" : `${total} of 45 unlocked`} · tap to equip</span>
        </div>
        <button className="btn" ref={close} onClick={onClose}>
          Done
        </button>
      </header>
      <div className="nv-sets">
        {styles.map((_, style) => (
          <section key={style} aria-label={style ? `Level ${style}` : "Starter set"}>
            <h3>
              {style ? `${style}. ${levels[style - 1]}` : "Starter set"}
              {style > 0 && <span>{best[style - 1] == null ? "Not cleared" : `Best ${best[style - 1]}`}</span>}
            </h3>
            <div>
              {slots.map((slot) => (
                <UnlockTile
                  key={slot}
                  slot={slot}
                  style={style}
                  best={best}
                  all={all}
                  equipped={equipped[slot] === style}
                  onEquip={onEquip}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </dialog>
  );
}
