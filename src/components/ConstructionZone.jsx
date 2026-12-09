import { useState } from "react";

// The 2022 "Click here to see backend" joke, preserved.
const CREW = [
  { name: "Cameron", src: "https://media.tenor.com/-qI_wQRqfzUAAAAC/cat-angy.gif" },
  { name: "Alfred", src: "https://media.tenor.com/bCfpwMjfAi0AAAAC/cat-typing.gif" },
  { name: "John", src: "https://media.tenor.com/pankkhRsjKAAAAAd/computer-retribution.gif" },
];

export default function ConstructionZone({ title = "Work In Progress", children }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="cz">
      <div className="cz-tape" />
      <h2 className="fx font-effect-anaglyph">{title}</h2>
      {children}
      <button className="btn primary" onClick={() => setShown((s) => !s)} aria-expanded={shown}>
        {shown ? "Hide the backend" : "Click here to see backend"}
      </button>
      {shown && (
        <div className="cz-cats">
          {CREW.map((c, i) => (
            <figure key={c.name} style={{ animationDelay: `${i * 0.3}s` }}>
              <img src={c.src} alt={`${c.name}, hard at work`} />
              <figcaption>{c.name}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
