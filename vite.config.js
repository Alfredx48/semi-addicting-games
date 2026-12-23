import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { arcadeDescription, description, rallyPath, rallyTags, rallyTitle } from "./src/rallyMetadata.js";

// Link unfurlers need the route's head before React runs. Keep the same
// hashed application bundle and precache both HTML entries.
function rallyEntry() {
  const isRally = (url) => url?.split("?")[0].replace(/\/$/, "") === rallyPath;
  const escape = (value) => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  function gamePage(html) {
    const tags = rallyTags.map(([tag, attrs]) => {
      const fields = Object.entries(attrs).map(([key, val]) => `${key}="${escape(val)}"`);
      return `<${tag} data-rally ${fields.join(" ")}>`;
    });
    return html.replace("<title>Semi-Addicting Games</title>", `<title>${escape(rallyTitle)}</title>`)
      .replace(arcadeDescription, escape(description))
      .replace("</head>", tags.join("\n    ") + "\n  </head>");
  }
  return {
    name: "pixel-rally-entry",
    transformIndexHtml(html, context) {
      const page = html.replace("__ARCADE_DESCRIPTION__", arcadeDescription);
      return isRally(context.originalUrl) ? gamePage(page) : page;
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (isRally(req.url)) req.url = "/pixel-rally.html";
        next();
      });
    },
    writeBundle: {
      order: "pre",
      sequential: true,
      handler({ dir }) {
        const html = readFileSync(join(dir, "index.html"), "utf8");
        writeFileSync(join(dir, "pixel-rally.html"), gamePage(html));
      },
    },
  };
}

// Builds dist/sw.js from src/sw.js: lists every built file for the service
// worker to save, and names the cache after a hash of their contents, so each
// deploy that changes anything installs fresh.
function serviceWorker() {
  let outDir;
  return {
    name: "service-worker",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    writeBundle() {
      const walk = (dir) =>
        readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
          e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
        );
      const files = walk(outDir)
        .map((f) => relative(outDir, f).split(sep).join("/"))
        .filter((f) => f !== "sw.js" && !f.endsWith(".map"))
        .sort();
      const hash = createHash("sha256");
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      const precache = ["/", ...files.map((f) => `/${f}`)];
      const source = readFileSync("src/sw.js", "utf8")
        .replace("__VERSION__", hash.digest("hex").slice(0, 12))
        .replace("__PRECACHE__", JSON.stringify(precache));
      writeFileSync(join(outDir, "sw.js"), source);
    },
  };
}

export default defineConfig({
  plugins: [react(), rallyEntry(), serviceWorker()],
  server: { port: 5173 },
  test: { environment: "node" },
});
