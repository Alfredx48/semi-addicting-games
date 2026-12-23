import { chances } from "./games/pixel-rally/config.js";

export const rallyPath = "/play/pixel-rally";
export const rallyImage = "/pixel-rally-gameplay.jpg";
export const rallyTitle = "Pixel Rally – Online Arcade Duel | Semi-Addicting Games";
export const rallyPitch = `Challenge a friend in online multiplayer, mix and match ${Object.keys(chances).length} stackable power-ups, and watch your best shots in instant replays.`;
const origin = "https://semi-addicting-games.netlify.app";
export const arcadeDescription = "Semi-Addicting Games offers free browser games inspired by the Flash arcades we grew up on.";
export const description = "Play Pixel Rally free in your browser. " + rallyPitch;
export const rallyTags = [
  ["link", { rel: "canonical", href: origin + rallyPath }],
  ["meta", { property: "og:type", content: "website" }],
  ["meta", { property: "og:title", content: rallyTitle }],
  ["meta", { property: "og:description", content: description }],
  ["meta", { property: "og:url", content: origin + rallyPath }],
  ["meta", { property: "og:image", content: origin + rallyImage }],
  ["meta", { property: "og:image:width", content: "1200" }],
  ["meta", { property: "og:image:height", content: "630" }],
  ["meta", { property: "og:image:alt", content: "Pixel Rally in play with neon goals and power-ups on the court" }],
  ["meta", { name: "twitter:card", content: "summary_large_image" }],
];

// The direct HTML entry and in-app navigation share the same social tags.
export function selectRallyMetadata(active) {
  document.head.querySelectorAll("[data-rally]").forEach((tag) => tag.remove());
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.content = active ? description : arcadeDescription;
  if (!active) return;
  for (const [name, attrs] of rallyTags) {
    const tag = document.createElement(name);
    tag.dataset.rally = "";
    for (const [key, value] of Object.entries(attrs)) tag.setAttribute(key, value);
    document.head.append(tag);
  }
}
