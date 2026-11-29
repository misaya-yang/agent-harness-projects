import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { describe, it } from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const pages = ["codex.html", "grok.html", "deepseek.html", "pi.html", "opencode.html", "openclaw.html", "hermes.html"];
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

describe("published course contract", () => {
  for (const page of pages) {
    it(`${page} keeps modules, unique ids, and resolved hashes`, () => {
      const html = read(page);
      assert.ok((html.match(/<section class="chapter\b/g) ?? []).length >= 6);
      const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
      assert.equal(new Set(ids).size, ids.length);
      const hashes = [...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
      const machineCount = (html.match(/class="machine" id=/g) ?? []).length;
      assert.deepEqual(hashes.filter((hash) => !ids.includes(hash)), []);
      assert.match(html, new RegExp(`0?${machineCount} 个(?:交互)?实验`));
      assert.doesNotMatch(html, /<button(?![^>]*\btype="button")/);
    });
  }

  it("aliases every course route in the production worker", () => {
    const source = read("scripts/embed-worker.mjs");
    const expected = ["/", ...pages.map((p) => `/${p.replace(/\.html$/, "")}`)];
    for (const alias of expected) {
      const target = alias === "/" ? "/index.html" : `${alias}.html`;
      assert.match(source, new RegExp(`"${alias}": "${target}"`), `missing production route alias ${alias}`);
    }
  });

  it("offers a topic-first path with interview transfer and compatible old Codex links", () => {
    const home = read("index.html");
    const courseHtml = pages.map(read).join("\n");
    assert.equal((home.match(/class="atlas-topic"/g) ?? []).length, 10);
    assert.equal((home.match(/class="topic-interview"/g) ?? []).length, 10);
    assert.equal((home.match(/class="topic-transfer"/g) ?? []).length, 10);
    assert.equal((home.match(/class="topic-contrast"/g) ?? []).length, 10);
    assert.match(home, /oldCodexHashes/);
    for (const [, route, hash] of home.matchAll(/href="\/(codex|grok|deepseek|pi|opencode|openclaw|hermes)#([^"]+)"/g)) {
      const page = route === "codex" ? "codex.html" : `${route}.html`;
      assert.match(read(page), new RegExp(`id="${hash}"`), `broken topic link to ${route}#${hash}`);
    }
    assert.ok((courseHtml.match(/class="course-update"/g) ?? []).length >= 7);
    assert.doesNotMatch(read("pi.html"), /shouldStopAfterTurn/);
  });

  it("teaches from engineering scenarios without turning source locations into the lesson", () => {
    const snapshots = {
      "codex.html": "6fd58416e313",
      "grok.html": "2bdd1d6a6369",
      "deepseek.html": "2e39e70496aa",
      "pi.html": "9c4652688590",
      "opencode.html": "73a0eae88de4",
      "openclaw.html": "3c8c7bf781fb",
      "hermes.html": "c7a3fe245d6b",
    };
    const entries = ["src/main.ts", "src/grok.ts", "src/deepseek.ts", "src/pi.ts", "src/opencode.ts", "src/openclaw.ts", "src/hermes.ts"];
    const html = ["index.html", ...pages].map((page) => {
      const source = read(page);
      if (page === "index.html") return source.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
      const hero = source.match(/<ul class="hero-outcomes"[\s\S]*?<\/ul>/)?.[0] ?? "";
      assert.ok((hero.match(/<li>/g) ?? []).length >= 3, `${page} needs concrete learning outcomes`);
      assert.ok((source.match(/lesson-result|CHAPTER CHECK|CHECKPOINT \d+|本章小结|小结 ·|本章过关|课程完成|毕业练习/g) ?? []).length >= 10, `${page} needs chapter checks`);
      assert.match(source, new RegExp(snapshots[page]), `${page} needs its reviewed snapshot`);
      assert.match(source, /https:\/\/harness\.lvy-u\.chatgpt\.site/, `${page} needs the current canonical host`);
      return source.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
    }).join("\n");
    const interactiveCopy = entries.map(read).join("\n");
    const publishedCopy = `${html}\n${interactiveCopy}`;
    assert.doesNotMatch(publishedCopy, /SOURCE ROUTE|源码路线|真实入口请查|MINIMAL RUNNABLE|SOURCE-ALIGNED TEACHING SKELETON/i);
    assert.doesNotMatch(publishedCopy, /白话理解|白话|先解决：/);
    assert.doesNotMatch(publishedCopy, /\b(?:codex-rs|packages|crates|src|tests|tools|agent|gateway)\/[\w./-]+\.(?:rs|ts|tsx|py|md|json|jsonl|toml)\b/i);
    assert.doesNotMatch(publishedCopy, /\b[\w.-]+\.(?:rs|ts|tsx|py|md|json|jsonl):\d+\b/i);
  });

  it("keeps the Codex curriculum modular and preserves its context-memory boundaries", () => {
    const html = read("codex.html");
    const contextMeter = read("src/modules/context-meter.ts");
    assert.equal((html.match(/>MODULE \d{2} ·/g) ?? []).length, 12);
    for (const concept of [
      "Base Instructions",
      "Dynamic Context",
      "Active History",
      "Tool Specs",
      "Output Schema",
      "Thread Rollout",
      "Review History",
      "Verified Answers",
      "Long-term Memories",
      "replacement history",
      "20k token",
      "64k",
    ]) {
      assert.match(html, new RegExp(concept, "i"), `Codex course must teach ${concept}`);
    }
    assert.match(contextMeter, /checkpoint \$\{compactCount\} replaces/);
    assert.match(contextMeter, /transcript remains/);
    assert.doesNotMatch(contextMeter, /summaryTok\s*\+=/);
  });

  it("uses native fullscreen without claiming a false modal", () => {
    const source = read("src/modules/machine-fullscreen.ts");
    assert.match(source, /requestFullscreen/);
    assert.match(source, /fullscreenchange/);
    assert.doesNotMatch(source, /aria-modal|role", "dialog"|modal-open/);
  });

  it("keeps the no-JS document and enables the shared reader once", () => {
    const entries = ["src/main.ts", "src/grok.ts", "src/deepseek.ts", "src/pi.ts", "src/opencode.ts", "src/openclaw.ts", "src/hermes.ts"].map(read);
    entries.forEach((source) => {
      assert.equal((source.match(/\binitChapterReader\(/g) ?? []).length, 1);
      assert.doesNotMatch(source, /initSpy/);
    });
    assert.doesNotMatch(pages.map(read).join("\n"), /class="reader-mode"|class="reader-view"/);
  });

  it("keeps source notes portable and snapshot-pinned", () => {
    const sourceNotes = fs.readdirSync(path.join(root, "docs"))
      .filter((file) => file.endsWith(".md"))
      .map((file) => read(path.join("docs", file)))
      .join("\n");
    assert.doesNotMatch(sourceNotes, /\/Users\//);
    assert.doesNotMatch(`${sourceNotes}\n${pages.map(read).join("\n")}`, /github\.com\/openclaw\/openclaw\/(?:blob|tree)\/main\//);
  });
});

describe("independent Agent site", () => {
  it("shows every course in the searchable catalogue and exposes each reviewed revision", () => {
    const home = read("index.html");
    for (const page of pages) {
      const course = page.replace(/\.html$/, "");
      const card = home.match(new RegExp('<a class="project-card" href="/' + course + '"[\\s\\S]*?</a>'))?.[0];
      assert.ok(card, course);
      const revision = card.match(/<code>([a-f0-9]{10})<\/code>/)?.[1];
      assert.ok(revision && read(page).includes(revision), page);
    }
    assert.equal((home.match(/data-step-key=/g) ?? []).length, 3);
  });
});

describe("reviewed teaching paths", () => {
  it("links from every named comparison to its project chapter", () => {
    const names = { Codex: "codex", Grok: "grok", DeepSeek: "deepseek", Pi: "pi", OpenCode: "opencode", OpenClaw: "openclaw", Hermes: "hermes" };
    const topics = [...read("index.html").matchAll(/<details class="atlas-topic" id="([^"]+)"[\s\S]*?<p class="topic-contrast">([\s\S]*?)<\/p>[\s\S]*?<div class="topic-links">([\s\S]*?)<\/div>/g)];
    assert.equal(topics.length, 10);
    for (const [, topic, contrast, links] of topics) {
      for (const [name, route] of Object.entries(names)) {
        if (contrast.includes(name)) assert.ok(links.includes(`href="/${route}#`), `${topic} needs its ${name} evidence`);
      }
    }
  });

  it("resolves shared Sites course URLs with trailing slashes", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-route-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "scripts"));
    fs.mkdirSync(path.join(dir, "dist/server"), { recursive: true });
    const script = path.join(dir, "scripts/embed-worker.mjs");
    fs.copyFileSync(path.join(root, "scripts/embed-worker.mjs"), script);
    fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
    for (const page of pages) fs.writeFileSync(path.join(dir, "dist", page), page);
    execFileSync(process.execPath, [script]);
    const { default: worker } = await import(pathToFileURL(path.join(dir, "dist/server/index.js")).href);
    for (const page of pages) {
      const canonical = "https://example.org/" + page.replace(".html", "") + "?from=course";
      const request = canonical.replace("?", "/?");
      const redirect = await worker.fetch(new Request(request));
      assert.equal(redirect.status, 308);
      assert.equal(redirect.headers.get("location"), canonical);
      assert.equal(await (await worker.fetch(new Request(canonical))).text(), page);
    }
    assert.equal((await worker.fetch(new Request("https://example.org/unknown/"))).status, 404);
  });
});

describe("technique topic track", () => {
  const catalog = read("src/topic-catalog.ts");
  const topics = [...catalog.matchAll(/id: "([a-z-]+)",\n\s+name: "([^"]+)"/g)].map(([, id, name]) => ({ id, name }));
  const chaptersOf = (id) => {
    const block = catalog.slice(catalog.indexOf(`id: "${id}"`));
    const list = block.match(/chapters: \[(.*?)\],\n/s)?.[1] ?? "";
    return [...list.matchAll(/\["([a-z-]+)", "[^"]+"\]/g)].map((match) => match[1]);
  };

  it("lists seven topics in the catalog, routes and home page", () => {
    assert.equal(topics.length, 7);
    const worker = read("scripts/embed-worker.mjs");
    const vite = read("vite.config.ts");
    const home = read("index.html");
    for (const { id } of topics) {
      assert.match(worker, new RegExp(`"/${id}": "/${id}\\.html"`), `worker alias for ${id}`);
      assert.match(vite, new RegExp(`"${id}\\.html"`), `vite input for ${id}`);
      assert.match(home, new RegExp(`class="topic-card" href="/${id}"`), `home card for ${id}`);
    }
    for (const [, route, hash] of home.matchAll(/href="\/(harness|tools|context|memory|rag|eval|multi-agent)#([^"]+)"/g)) {
      assert.match(read(`${route}.html`), new RegExp(`id="${hash}"`), `broken home link to ${route}#${hash}`);
    }
  });

  for (const { id } of [...read("src/topic-catalog.ts").matchAll(/id: "([a-z-]+)",\n\s+name:/g)].map(([, id]) => ({ id }))) {
    it(`${id}.html teaches every catalog chapter with labs, worked numbers and checks`, () => {
      const html = read(`${id}.html`);
      const text = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
      const sections = [...html.matchAll(/<section class="chapter\b[^"]*" id="([^"]+)"/g)].map((match) => match[1]);
      assert.deepEqual(sections, chaptersOf(id), "chapter ids follow topic-catalog.ts");
      assert.doesNotMatch(html, /TODO/);
      const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
      assert.equal(new Set(ids).size, ids.length, "unique ids");
      const hashes = [...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
      assert.deepEqual(hashes.filter((hash) => !ids.includes(hash)), []);
      const machines = (html.match(/class="machine" id=/g) ?? []).length;
      assert.ok(machines >= 6, `${id} needs at least six labs, has ${machines}`);
      assert.match(html, new RegExp(`0?${machines} 个交互实验`));
      assert.doesNotMatch(html, /<button(?![^>]*\btype="button")/);
      const hero = html.match(/<ul class="hero-outcomes"[\s\S]*?<\/ul>/)?.[0] ?? "";
      assert.ok((hero.match(/<li>/g) ?? []).length >= 4, "hero outcomes");
      assert.ok((html.match(/CHAPTER CHECK/g) ?? []).length >= sections.length, "one chapter check per chapter");
      assert.ok((html.match(/class="code-sketch"/g) ?? []).length >= 4, "code sketches");
      assert.ok((html.match(/class="worked"/g) ?? []).length >= 3, "worked calculations");
      assert.ok((html.match(/class="course-evidence"/g) ?? []).length >= sections.length, "references per chapter");
      assert.ok((html.match(/class="interview"/g) ?? []).length >= 3, "self checks");
      assert.match(html, /class="cross-links"/);
      assert.match(html, new RegExp(`https://harness\\.lvy-u\\.chatgpt\\.site/${id}`));
      assert.doesNotMatch(text, /白话|先解决：|SOURCE ROUTE|MINIMAL RUNNABLE/);
      assert.doesNotMatch(text, /\b(?:codex-rs|packages|crates|src|tests|tools|agent|gateway)\/[\w./-]+\.(?:rs|ts|tsx|py|md|json|jsonl|toml)\b/i);
      for (const [, route, hash] of html.matchAll(/href="\/(codex|grok|deepseek|pi|opencode|openclaw|hermes|harness|tools|context|memory|rag|eval|multi-agent)#([^"]+)"/g)) {
        const page = `${route}.html`;
        assert.match(read(page), new RegExp(`id="${hash}"`), `broken cross link to ${route}#${hash}`);
      }
      const entry = read(`src/topics/${id}.ts`);
      assert.equal((entry.match(/\bbootTopic\(/g) ?? []).length, 1);
      for (const [, key] of entry.matchAll(/^\s{2}"([a-z-]+)":/gm)) assert.ok(sections.includes(key), `${id}.ts starts lab for unknown chapter ${key}`);
    });
  }
});
