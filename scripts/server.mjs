import http from "node:http";
import { readFile, realpath } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const root = path.resolve(
  fileURLToPath(new URL("../", import.meta.url)),
);
const publicPaths = new Set([
  "index.html",
  "src/app.js",
  "src/model.js",
  "src/storage.js",
  "src/analysis.js",
  "src/study-ui.js",
  "src/capabilities.js",
  "src/game-bridge.js",
  "src/style.css",
  "sw.js",
  "icon.svg",
  "manifest.webmanifest",
]);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};
export function createAppServer() {
  return http.createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405, { Allow: "GET, HEAD" });
      res.end();
      return;
    }
    try {
      const parsed = new URL(req.url, "http://localhost");
      const requested =
        decodeURIComponent(parsed.pathname).replace(/^\//, "") || "index.html";
      if (!publicPaths.has(requested)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const filename = await realpath(path.join(root, requested));
      if (filename !== path.join(root, requested)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const bytes = await readFile(filename);
      res.writeHead(200, {
        "Content-Type":
          types[path.extname(filename)] || "application/octet-stream",
        "Content-Length": bytes.length,
      });
      res.end(req.method === "HEAD" ? undefined : bytes);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  });
}
