import { readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const serverEntry = fileURLToPath(new URL("../dist/server/index.js", import.meta.url));
const textAssets = {};
const binaryAssets = {};

async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const key = `/${relative(dist, path).split(sep).join("/")}`;
    // Share previews use the web-sized JPEG. Keep the original PNG in the
    // source tree without embedding another 1.5 MB of base64 in the Worker.
    if (key === "/og.png" || key === "/_headers" || key.startsWith("/server/") || key.startsWith("/.openai/")) continue;
    if (entry.isDirectory()) {
      await collect(path);
      continue;
    }
    const extension = extname(entry.name).toLowerCase();
    if ([".html", ".css", ".js", ".json", ".svg", ".txt"].includes(extension)) {
      textAssets[key] = await readFile(path, "utf8");
    } else {
      binaryAssets[key] = (await readFile(path)).toString("base64");
    }
  }
}

await collect(dist);

// Vite keeps the review collection's directory layout in its static output.
const reviewRoutes = Object.fromEntries(Object.keys(textAssets)
  .filter((path) => path.startsWith("/agent-applications/") && path.endsWith(".html"))
  .map((path) => [path.replace(/\/index\.html$/, "/").replace(/\.html$/, ""), path]));

const source = `
const textAssets = ${JSON.stringify(textAssets)};
const binaryAssets = ${JSON.stringify(binaryAssets)};
const types = ${JSON.stringify({
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml; charset=utf-8",
})};

function contentType(path) {
  const dot = path.lastIndexOf(".");
  return types[dot >= 0 ? path.slice(dot) : ""] || "application/octet-stream";
}

function decodeBase64(value) {
  const raw = atob(value);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/og.png") return Response.redirect(new URL("/og.jpg", url).href, 308);
    const routeAliases = { "/": "/index.html", "/start": "/start.html", "/codex": "/codex.html", "/grok": "/grok.html", "/deepseek": "/deepseek.html", "/pi": "/pi.html", "/opencode": "/opencode.html", "/openclaw": "/openclaw.html", "/hermes": "/hermes.html", "/dify": "/dify.html", "/harness": "/harness.html", "/tools": "/tools.html", "/context": "/context.html", "/memory": "/memory.html", "/rag": "/rag.html", "/eval": "/eval.html", "/multi-agent": "/multi-agent.html", "/personal": "/personal.html" };
    Object.assign(routeAliases, { "/night": "/night.html" }, ${JSON.stringify(reviewRoutes)});
    if (Object.hasOwn(routeAliases, url.pathname + "/")) {
      url.pathname += "/";
      return Response.redirect(url.toString(), 308);
    }
    if (url.pathname.endsWith("/") && url.pathname.length > 1) {
      const clean = url.pathname.slice(0, -1);
      if (Object.hasOwn(routeAliases, clean)) {
        url.pathname = clean;
        return Response.redirect(url.toString(), 308);
      }
    }
    const path = routeAliases[url.pathname] || url.pathname;
    const headers = {
      "content-type": contentType(path),
      "x-content-type-options": "nosniff",
      "cache-control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=60",
    };
    if (Object.hasOwn(textAssets, path)) return new Response(textAssets[path], { headers });
    if (Object.hasOwn(binaryAssets, path)) return new Response(decodeBase64(binaryAssets[path]), { headers });
    return new Response("Not Found", { status: 404 });
  },
};
`;

await writeFile(serverEntry, source.trimStart());
