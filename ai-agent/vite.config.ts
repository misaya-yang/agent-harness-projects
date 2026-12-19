import { defineConfig, loadEnv } from "vite";
import { sites } from "@openai/sites-vite-plugin";
import { reviewCategories } from "./src/review-catalog.ts";
import { addNotes } from "./scripts/reading-notes.ts";

export default defineConfig(({ mode }) => {
  const netlify = mode === "netlify";
  const origin = netlify ? new URL(loadEnv(mode, ".", "URL").URL || "https://misaya-agent-atlas.netlify.app").origin : "https://harness.lvy-u.chatgpt.site";
  return {
    plugins: [
      ...(netlify ? [] : [sites()]),
      {
        name: "atlas-canonical-origin",
        transformIndexHtml(html: string) {
          const academy = netlify ? "https://misaya-academy.netlify.app" : "https://ai-algorithm-academy.lvy-u.chatgpt.site";
          return addNotes(html, academy).replaceAll("/og.png", "/og.jpg").replaceAll("https://harness.lvy-u.chatgpt.site", origin)
            .replaceAll("https://misaya-academy.netlify.app", academy);
        },
      },
      {
        // 支持此规则的浏览器可在悬停或触摸链接时预渲染；是否执行由浏览器决定。
        // 不支持的浏览器忽略这段 JSON。
        name: "atlas-speculation-rules",
        transformIndexHtml(html: string) {
          if (html.includes('type="speculationrules"')) return html;
          const rules = {
            prerender: [{
              where: { and: [{ href_matches: "/*" }, { not: { selector_matches: "[href^='#'], [download], [target='_blank']" } }] },
              eagerness: "moderate",
            }],
          };
          return html.replace("</head>", `  <script type="speculationrules">${JSON.stringify(rules)}</script>\n</head>`);
        },
      },
    ],
    server: { port: 5173, strictPort: true, host: "127.0.0.1" },
    build: {
      outDir: netlify ? "dist-netlify" : "dist",
      target: "es2022",
      cssCodeSplit: true,
      rollupOptions: {
        preserveEntrySignatures: "strict",
        input: {
          app: "index.html", start: "start.html", night: "night.html", codex: "codex.html", grok: "grok.html", deepseek: "deepseek.html",
          pi: "pi.html", opencode: "opencode.html", openclaw: "openclaw.html", hermes: "hermes.html", dify: "dify.html",
          harness: "harness.html", tools: "tools.html", context: "context.html", memory: "memory.html",
          rag: "rag.html", eval: "eval.html", "multi-agent": "multi-agent.html", personal: "personal.html",
          reviews: "agent-applications/index.html",
          ...Object.fromEntries(reviewCategories.map(({ slug }) => [`review-${slug}`, `agent-applications/${slug}.html`])),
          ...(netlify ? {} : { "server/index": "src/worker.js" }),
        },
        output: { entryFileNames: chunk => chunk.name === "server/index" ? "server/index.js" : "assets/[name]-[hash].js" },
      },
    },
  };
});
