import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { describe, it } from "node:test";
import { projectReferences } from "../scripts/check-project-sources.mjs";

const root = path.resolve(import.meta.dirname, "..");
const pages = ["codex.html", "grok.html", "deepseek.html", "pi.html", "opencode.html", "openclaw.html", "hermes.html", "dify.html"];
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

it("pins the catalogue, lectures and current evidence notes to the same reviewed commits", () => {
  const citations = projectReferences();
  assert.deepEqual([...citations.keys()].map(slug => slug + ".html"), pages);
  const nav = read("src/modules/series-nav.ts");
  const build = read("vite.config.ts");
  for (const slug of citations.keys()) {
    assert.ok(nav.includes(`path: "/${slug}"`), slug);
    assert.ok(build.includes(`"${slug}.html"`), slug);
  }
});

it("links every interview group to a real chapter, including the project comparisons", () => {
  const source = read("src/interview-links.ts");
  const groups = [...source.matchAll(/group: "([\w-]+#[\w-]+)"/g)].map(match => match[1]);
  const expected = [...read("src/review-catalog.ts").matchAll(/slug: "([^"]+)"/g)].flatMap(([, slug]) =>
    [...read(`agent-applications/${slug}.html`).matchAll(/<section id="([^"]+)" class="review-group"/g)]
      .map(([, group]) => slug + "#" + group));
  assert.deepEqual(groups.sort(), expected.sort());
  for (const [, slug, id] of source.matchAll(/(?:concept|project): \["([\w-]+)#([\w-]+)"/g)) {
    assert.match(read(slug + ".html"), new RegExp(`<section class="chapter[^"]*" id="${id}"`), slug + "#" + id);
  }
});

it("publishes the ticket tutorial with working course, interview and step links", () => {
  const start = read("start.html");
  assert.ok(read("scripts/embed-worker.mjs").includes('"/start": "/start.html"'));
  assert.ok(read("vite.config.ts").includes('"start.html"'));
  assert.ok(read("index.html").includes('href="/start"'));
  for (const [, route, hash] of start.matchAll(/href="(\/[\w/-]+)?#([\w-]+)"/g)) {
    assert.ok((route ? read(route.slice(1) + ".html") : start).includes(`id="${hash}"`), route + "#" + hash);
  }
});

it("keeps the interview QA cards, build catalogue and question counts in sync", () => {
  const section = read("index.html").match(/<section[^>]* id="interview-qa"[\s\S]*?<\/section>/)?.[0] ?? "";
  const cards = [...section.matchAll(/<a class="topic-card" href="\/agent-applications\/([^"]+)">([\s\S]*?)<\/a>/g)];
  const slugs = [...read("src/review-catalog.ts").matchAll(/slug: "([^"]+)"/g)].map((match) => match[1]);
  assert.ok(slugs.length > 0);
  assert.deepEqual(cards.map((match) => match[1]), slugs);
  for (const [, slug, card] of cards) {
    const page = read(`agent-applications/${slug}.html`);
    const count = (page.match(/<details class="atlas-topic">/g) ?? []).length;
    const title = page.match(/<h1>([^<]+)<\/h1>/)?.[1];
    assert.ok(title && card.includes(`<strong>${title}</strong>`), slug);
    const questions = [...page.matchAll(/<summary><strong>(.*?)<\/strong><\/summary>/g)]
      .map(([, heading]) => heading.replace(/<[^>]+>/g, "").trim());
    assert.ok(count >= 20, `${slug} needs at least 20 interview questions`);
    assert.equal(questions.length, count, slug);
    assert.equal(new Set(questions).size, count, `duplicate question in ${slug}`);
    assert.equal(Number(card.match(/(\d+) 道问答/)?.[1]), count, slug);
    assert.equal(Number(page.match(/class="atlas-lede">(\d+) 道/)?.[1]), count, slug);
    assert.ok(page.includes('href="/#interview-qa"'), slug);

    // 教学层：每题都有先想、一句话记住、常见误答和追问；心法总览与分组一一对应。
    const bodies = [...page.matchAll(/<details class="atlas-topic">([\s\S]*?)<\/details>\s*(?=<details class="atlas-topic">|<\/section>)/g)].map((match) => match[1]);
    assert.equal(bodies.length, count, `${slug} question bodies`);
    for (const body of bodies) {
      for (const layer of ["qa-think", "qa-anchor", "qa-trap", "qa-follow", "qa-answer"]) assert.ok(body.includes(`class="${layer}"`), `${slug} missing ${layer}`);
    }
    const groups = [...page.matchAll(/<section id="([^"]+)" class="review-group"/g)].map((match) => match[1]);
    const overview = [...page.matchAll(/<li><a href="#([^"]+)"><span class="qa-no">/g)].map((match) => match[1]);
    assert.deepEqual(overview, groups, `${slug} overview matches principles`);
    assert.equal(Number(card.match(/(\d+) 条心法/)?.[1]), groups.length, `${slug} principle count on card`);
    assert.equal((page.match(/class="qa-principle-head"/g) ?? []).length, groups.length, `${slug} principle headers`);
    assert.ok(!/原回答|沿用对话|对话里提到|对话里的|对话中将|学习对话|<strong>校订<\/strong>/.test(page), `${slug} still refers to the source conversation`);
    // 顶栏下拉里的题数与心法数来自 review-catalog.ts，必须和页面一致；页头要挂全站导航。
    const entry = read("src/review-catalog.ts").match(new RegExp(`slug: "${slug}"[^}]*questions: (\\d+), principles: (\\d+)`));
    assert.equal(Number(entry?.[1]), count, `${slug} catalog question count`);
    assert.equal(Number(entry?.[2]), groups.length, `${slug} catalog principle count`);
    assert.match(page, /<header class="atlas-head">[\s\S]*?data-series-nav[\s\S]*?<\/header>/, `${slug} site navigation`);
  }
});

it("opens chapters with a scene and a plain question, not a fixed prompt label", () => {
  for (const file of [...pages, ...[...read("src/topic-catalog.ts").matchAll(/id: "([a-z-]+)",\n\s+name:/g)].map(([, id]) => `${id}.html`)]) {
    const ledes = [...read(file).matchAll(/<p class="lede">([\s\S]*?)<\/p>/g)].map((match) => match[1]);
    assert.deepEqual(ledes.filter((lede) => /先(?:猜一猜|猜|判断)：/.test(lede)), [], file);
  }
});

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
    for (const [, route, hash] of home.matchAll(/href="\/(codex|grok|deepseek|pi|opencode|openclaw|hermes|dify)#([^"]+)"/g)) {
      const page = route === "codex" ? "codex.html" : `${route}.html`;
      assert.match(read(page), new RegExp(`id="${hash}"`), `broken topic link to ${route}#${hash}`);
    }
    assert.ok((courseHtml.match(/class="course-update"/g) ?? []).length >= 7);
    assert.doesNotMatch(read("pi.html"), /shouldStopAfterTurn/);
  });

  it("teaches from engineering scenarios without turning source locations into the lesson", () => {
    const snapshots = JSON.parse(read("scripts/source-snapshots.json"));
    assert.deepEqual(Object.keys(snapshots).map(slug => slug + ".html"), pages);
    const entries = ["src/main.ts", "src/grok.ts", "src/deepseek.ts", "src/pi.ts", "src/opencode.ts", "src/openclaw.ts", "src/hermes.ts", "src/dify.ts"];
    const html = ["index.html", ...pages].map((page) => {
      const source = read(page);
      if (page === "index.html") return source.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
      const hero = source.match(/<ul class="hero-outcomes"[\s\S]*?<\/ul>/)?.[0] ?? "";
      assert.ok((hero.match(/<li>/g) ?? []).length >= 3, `${page} needs concrete learning outcomes`);
      assert.ok((source.match(/lesson-result|CHAPTER CHECK|CHECKPOINT \d+|本章小结|小结 ·|本章过关|课程完成|毕业练习/g) ?? []).length >= 10, `${page} needs chapter checks`);
      assert.match(source, new RegExp(snapshots[page.slice(0, -5)].sha.slice(0, 12)), `${page} needs its reviewed snapshot`);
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
    assert.equal((html.match(/<section class="chapter\b[^"]*" id="/g) ?? []).length, 8);
    assert.equal((html.match(/>DESIGN \d{2} ·/g) ?? []).length, 6);
    for (const anchor of ["protocol", "state", "extensions", "surfaces", "environments", "kernel-atlas"]) {
      assert.match(html, new RegExp(`id="${anchor}"`), `old Codex anchor #${anchor} must still resolve`);
    }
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
    const entries = ["src/main.ts", "src/grok.ts", "src/deepseek.ts", "src/pi.ts", "src/opencode.ts", "src/openclaw.ts", "src/hermes.ts", "src/dify.ts"].map(read);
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
    const names = { Codex: "codex", Grok: "grok", DeepSeek: "deepseek", Pi: "pi", OpenCode: "opencode", OpenClaw: "openclaw", Hermes: "hermes", Dify: "dify" };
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

  it("lists eight topics in the catalog, routes and home page", () => {
    assert.equal(topics.length, 8);
    const worker = read("scripts/embed-worker.mjs");
    const vite = read("vite.config.ts");
    const home = read("index.html");
    for (const { id } of topics) {
      assert.match(worker, new RegExp(`"/${id}": "/${id}\\.html"`), `worker alias for ${id}`);
      assert.match(vite, new RegExp(`"${id}\\.html"`), `vite input for ${id}`);
      assert.match(home, new RegExp(`class="topic-card" href="/${id}"`), `home card for ${id}`);
    }
    for (const [, route, hash] of home.matchAll(/href="\/(harness|tools|context|memory|rag|eval|multi-agent|personal)#([^"]+)"/g)) {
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
      for (const [, route, hash] of html.matchAll(/href="\/(codex|grok|deepseek|pi|opencode|openclaw|hermes|dify|harness|tools|context|memory|rag|eval|multi-agent|personal)#([^"]+)"/g)) {
        const page = `${route}.html`;
        assert.match(read(page), new RegExp(`id="${hash}"`), `broken cross link to ${route}#${hash}`);
      }
      const entry = read(`src/topics/${id}.ts`);
      assert.equal((entry.match(/\bbootTopic\(/g) ?? []).length, 1);
      for (const [, key] of entry.matchAll(/^\s{2}"([a-z-]+)":/gm)) assert.ok(sections.includes(key), `${id}.ts starts lab for unknown chapter ${key}`);
    });
  }
});

describe("chapter maxims", () => {
  const topicPages = [...read("src/topic-catalog.ts").matchAll(/id: "([a-z-]+)",\n\s+name:/g)].map(([, id]) => `${id}.html`);
  for (const file of [...topicPages, ...pages]) {
    it(`${file} opens each chapter with a numbered maxim and lists them all in the hero`, () => {
      const html = read(file);
      const chapters = [...html.matchAll(/<section class="chapter\b[^"]*" id="([^"]+)"/g)].map((match) => match[1]);
      const heads = [...html.matchAll(/<header class="chapter-head[^"]*"[^>]*>([\s\S]*?)<\/header>/g)].map((match) => match[1]);
      assert.equal(heads.length, chapters.length, "one chapter head per chapter");
      heads.forEach((head, index) => {
        const no = String(index + 1).padStart(2, "0");
        assert.match(head, new RegExp(`<p class="chapter-maxim"><span class="maxim-no">心法 ${no}</span><span class="maxim-text">[^<]{4,}</span></p><h2`), `${chapters[index]} maxim`);
      });
      const heroStart = html.search(/<section class="hero\b/);
      const hero = html.slice(heroStart, html.search(/<section class="chapter\b/));
      const board = [...hero.matchAll(/<li><a href="#([^"]+)"><span class="maxim-no">(\d+)<\/span><span class="maxim-text">([^<]+)<\/span><\/a><\/li>/g)];
      assert.deepEqual(board.map((match) => match[1]), chapters, "hero overview links every chapter in order");
      const inline = heads.map((head) => head.match(/<span class="maxim-text">([^<]+)<\/span>/)?.[1]);
      assert.deepEqual(board.map((match) => match[3]), inline, "overview and chapter maxims match");
      assert.ok(new Set(inline).size === inline.length, "maxims are distinct");
    });
  }
});
