// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { GAMES, gameById } from "./games/registry";
import { powers } from "./games/pixel-rally/powers";
import { chances } from "./games/pixel-rally/config";
import { arcadeDescription, rallyImage, rallyPath, selectRallyMetadata } from "./rallyMetadata";

it("keeps the arcade, power definitions, and documented counts in sync", () => {
  expect(Object.keys(chances).sort()).toEqual(powers.map((p) => p.id).sort());
  expect(gameById("pixel-rally").blurb).toContain(`${powers.length} stackable power-ups`);
  const readme = readFileSync("README.md", "utf8");
  expect(readme).toContain(`${GAMES.filter((g) => g.status === "play").length} playable games`);
  expect(readme).toContain(`${powers.length} power-ups`);
  const roadmap = readFileSync("ROADMAP.md", "utf8");
  for (const game of GAMES) expect(roadmap).toContain(`| ${game.title} |`);
});

it("sets one share preview without the invitation code and removes it on exit", () => {
  document.head.innerHTML = '<meta name="description">';
  history.replaceState(null, "", rallyPath + "?room=ABC234");
  selectRallyMetadata(true);
  selectRallyMetadata(true);
  const links = document.querySelectorAll("link[rel=canonical]");
  expect(links).toHaveLength(1);
  expect(links[0].href).toBe("https://semi-addicting-games.netlify.app" + rallyPath);
  expect(document.querySelector('[property="og:url"]').content).toBe(links[0].href);
  expect(document.querySelector('[property="og:image"]').content).toBe(new URL(rallyImage, links[0].href).href);
  expect(document.querySelector('[name="description"]').content).toContain(gameById("pixel-rally").blurb);
  selectRallyMetadata(false);
  expect(document.querySelector("link[rel=canonical], [property^='og:']")).toBeNull();
  expect(document.querySelector('[name="description"]').content).toBe(arcadeDescription);
});
