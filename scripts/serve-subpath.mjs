import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const prefix = (process.env.SUBPATH ?? "/calculator").replace(/\/$/, "") || "";
const port = Number(process.env.PORT ?? 4174);

const isolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
};

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".zip": "application/zip",
  ".csv": "text/csv; charset=utf-8",
};

function send(res, status, body, extra = {}) {
  res.writeHead(status, { ...isolationHeaders, ...extra });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
  let pathname = decodeURIComponent(url.pathname);
  if (prefix && (pathname === prefix || pathname === `${prefix}/`)) {
    pathname = `${prefix}/index.html`;
  }
  if (prefix && !pathname.startsWith(`${prefix}/`)) {
    send(res, 404, "not in subpath\n", { "Content-Type": "text/plain" });
    return;
  }
  const rel = prefix ? pathname.slice(prefix.length + 1) : pathname.replace(/^\//, "");
  const filePath = path.normalize(path.join(dist, rel || "index.html"));
  if (!filePath.startsWith(dist)) {
    send(res, 403, "forbidden\n", { "Content-Type": "text/plain" });
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      send(res, 404, "not found\n", { "Content-Type": "text/plain" });
      return;
    }
    const ext = path.extname(filePath);
    send(res, 200, data, { "Content-Type": types[ext] ?? "application/octet-stream" });
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`subpath static server http://127.0.0.1:${port}${prefix}/`);
});
