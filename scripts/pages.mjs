import { readFileSync } from "node:fs";
import { lessonTopics } from "./lesson-topics.mjs";
import { labAnchor, labDefinitions } from "./lesson-labs.mjs";
import { lessonSources, sourceSection } from "./lesson-sources.mjs";
import { atlasLinks, atlasOrigin, atlasSection } from "./atlas-links.mjs";
import { available, lessons, lessonById, modules, learningOrder, stages } from "./curriculum.mjs";
import { prerequisites, techMapSection } from "./tech-map.mjs";
import { primerBody } from "./primer.mjs";
import { roseContent, roseOutline } from "./rose.mjs";
import { albumContent, albumOutline } from "./album.mjs";
import { workshopShelf, moduleExperiment, openExperiment } from "./experiences.mjs";
import { readings } from "./research.mjs";
import { regimes, compareWindow } from "../web/paired-study.mjs";
import { recap } from "./prerequisite-notes.mjs";

const themeScript = readFileSync(new URL("../web/theme.js", import.meta.url), "utf8");
const title = "Misaya Academy";
const description = "从大模型架构到后训练、多模态、生成模型与训练工程，沿着讲义、推导、代码和自测系统学习 AI 算法。";
export const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]
);
const icons = new Map();
function icon(name, size = 18) {
  if (!icons.has(name)) {
    const url = new URL(`../node_modules/lucide-static/icons/${name}.svg`, import.meta.url);
    icons.set(name, readFileSync(url, "utf8").replace(/^[\s\S]*?(?=<svg)/, ""));
  }
  return icons.get(name).replace("<svg", '<svg aria-hidden="true" focusable="false"').replace(/(height|width)="24"/g, `$1="${size}"`);
}

function courseLinks(activeModule, showResume) {
  return `<div class="course-links"><a href="/rose.html">${icon("sparkles", 16)}流匹配 · 让星星开花</a>
    <a href="/album.html">${icon("images", 16)}图文检索 · 星空相册</a>
    <a href="/start.html">${icon("notebook-pen", 16)}入门算例 · 从一句话开始</a>
    <a href="/research.html">${icon("book-open", 16)}前沿研读</a>${modules.map(module =>
    `<a href="${module.url}"${module === activeModule ? ' class="current-module"' : ""}><span class="module-code">${module.id}</span>${module.title}</a>`
  ).join("")}<a class="all-courses" href="/#modules">${icon("library-big", 16)}全部课程${icon("arrow-right", 14)}</a>
    ${showResume ? `<a class="resume-course" data-resume href="${learningOrder[0].url}">${icon("book-open", 16)}<span>开始学习</span></a>` : ""}</div>`;
}

function studyNav(current) {
  return [["/roadmap.html", "route", "学习路线"], ["/review.html", "layers", "复习卡"], ["/progress.html", "chart-no-axes-column", "我的学习"]].map(([url, glyph, label]) =>
    `<a class="nav-link" href="${url}"${url === current ? ' aria-current="page"' : ""}>${icon(glyph, 16)}${label}</a>`
  ).join("") + `<a class="nav-link nav-external" href="${atlasOrigin}/" title="Agent 应用站：Harness、工具、上下文、记忆等工程专题">${icon("bot", 16)}Agent 应用</a>`;
}

const themeControl = `<button class="nav-icon-button nav-theme-toggle" data-theme-toggle type="button" aria-label="切换浅色模式" aria-pressed="true"><span data-sun>${icon("sun", 17)}</span><span data-moon hidden>${icon("moon", 17)}</span></button>`;
const motionControl = `<button class="starfield-toggle" type="button" data-sky-toggle aria-pressed="false" aria-label="暂停星场动画" aria-describedby="starfield-keys" hidden><span data-pause>${icon("pause", 14)}</span><span data-play hidden>${icon("play", 14)}</span><span class="starfield-toggle-label">暂停星场动画</span></button>`;

function shell({ name, summary = description, url, type = "public", activeModule, body, id, outline = "", hasLabs = false, math = false }) {
  const canonicalOrigin = process.env.SITE_URL || "https://ai-algorithm-academy.lvy-u.chatgpt.site";
  const pageTitle = name ? `${name} · ${title}` : `${title} · AI 算法研习`;
  return `<!doctype html>
<html lang="zh-CN" class="dark" data-route-kind="${type}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark light">
  <title>${escape(pageTitle)}</title>
  <meta name="description" content="${escape(summary)}">
  <link rel="canonical" href="${escape(canonicalOrigin + url)}">
  <link rel="icon" href="/assets/academy.svg" type="image/svg+xml">
  <script>${themeScript}</script>
  ${type === "home" ? '<link rel="stylesheet" href="/misaya/starfield.css">' : ""}
  ${math ? '<link rel="stylesheet" href="/katex/katex.min.css">' : ""}
  <link rel="stylesheet" href="/academy.css">
  ${id ? '<link rel="stylesheet" href="/labs.css">' : ""}
  ${type === "roadmap" ? '<link rel="stylesheet" href="/tech-map.css">' : ""}
  ${type === "primer" ? '<link rel="stylesheet" href="/primer.css"><script type="module" src="/primer.js"></script>' : ""}
  ${type === "research" ? '<link rel="stylesheet" href="/paired-study.css"><script type="module" src="/paired-study.js"></script>' : ""}
  ${type === "rose" || type === "album" ? `<link rel="stylesheet" href="/${type}.css"><script type="module" src="/${type}.js"></script>` : ""}
  ${hasLabs ? `<link rel="modulepreload" href="/labs/client.js"><script type="module" src="/labs/lesson-${id}.js"></script>` : ""}
  <script type="module" src="/app.js"></script>
  ${type === "roadmap" ? '<script type="module" src="/tech-map.js"></script>' : ""}
</head>
<body data-study-order="${learningOrder.map(lesson => lesson.id).join(" ")}"${id ? ` data-lesson="${id}"` : ""}>
  <a class="skip-link" href="#main">跳到正文</a>
  <div class="public-universe">
    ${type === "home" ? '<div class="starfield" aria-hidden="true"></div>' : ""}
    ${type === "home" ? `<span id="starfield-keys" class="sr-only">方向键转动玫瑰，Escape 恢复姿态。</span>
    <div class="starfield-desktop-control">${motionControl}</div>` : ""}
    <div class="space-page ${type === "home" ? "observatory-home" : ""}">
      <header class="site-header">
        <div class="academy-header">
          <div class="academy-brand">
            ${outline ? `<details class="nav-disclosure reader-header-outline">
              <summary class="nav-icon-button" aria-label="本课目录" title="本课目录">${icon("panel-left", 19)}</summary>
              <div class="nav-panel">
                ${outline}
                <nav class="reader-mobile-navigation" aria-label="移动学习导航">${studyNav(url)}${courseLinks(activeModule, false)}</nav>
              </div>
            </details>` : ""}
            <a href="/" class="brand-wordmark" lang="en" aria-label="Misaya Academy 首页"><img src="/assets/academy.svg" width="32" height="32" alt="">${title}</a>
          </div>
          <nav aria-label="学习导航" class="academy-primary-nav">
            <details class="course-switcher nav-disclosure">
              <summary class="nav-link${activeModule ? " is-current" : ""}">${icon("library-big", 16)}课程库${icon("chevron-down", 13)}</summary>
              <div class="nav-panel">${courseLinks(activeModule, !id)}</div>
            </details>
            ${studyNav(url)}
          </nav>
          <div class="nav-tools">
            <button class="search-trigger" type="button" data-search aria-label="搜索课程">${icon("search", 16)}<span>搜索课程</span><kbd data-search-key>⌘ K</kbd></button>
            ${themeControl}
            ${!outline ? `<details class="academy-menu nav-disclosure">
              <summary class="nav-icon-button" aria-label="学习导航">${icon("menu", 19)}</summary>
              <div class="nav-panel">
                <nav aria-label="移动学习导航">${studyNav(url)}${courseLinks(activeModule, !id)}</nav>
                ${type === "home" ? `<div class="starfield-menu-control">${motionControl}</div>` : ""}
              </div>
            </details>` : ""}
          </div>
        </div>
      </header>
      ${body}
      <footer class="observatory-footer">
        <div class="observatory-container"><span>Misaya Academy · AI 算法研习</span><span class="footer-links"><a href="${atlasOrigin}/">Agent 应用站</a><a href="https://misaya.online/">Misaya Notes</a></span></div>
      </footer>
    </div>
  </div>
  <dialog class="search-dialog" aria-labelledby="search-title">
    <div class="search-heading"><h2 id="search-title">搜索课程</h2><button class="nav-icon-button" type="button" data-search-close aria-label="关闭搜索">${icon("x")}</button></div>
    <label class="sr-only" for="search-term">课程名称或关键词</label>
    <input id="search-term" type="search" autocomplete="off" placeholder="例如 RoPE、KL 散度、显存" autofocus>
    <p data-search-status role="status"></p>
    <ul data-search-suggestions>${(activeModule ? liveLessons(activeModule.lessons) : modules.map(module => liveLessons(module.lessons)[0]).filter(Boolean)).filter(item => item.id !== id).slice(0, 4).map(item => `<li><a href="${item.url}">${item.id}　${escape(item.name)}<small>${escape(lessonTopics(item.id)?.problem ?? item.module.title)}</small></a></li>`).join("")}</ul>
    <ul data-search-results></ul>
  </dialog>
</body>
</html>`;
}

export const hoursLabel = number => `约 ${number} 小时`;
const priorityLabel = lesson => lesson.priority === "P0" ? "核心课" : "拓展课";
const status = lesson => `<span class="lesson-check" data-done="${lesson.id}" aria-label="已学完" hidden>${icon("check", 16)}</span>`;
const softLink = (url, label) => `<a href="${url}" class="cosmos-link">${label}</a>`;
const start = (link, label, attr = "") => `<a href="${link}" class="cosmos-cta" ${attr}>${label}</a>`;
const breadcrumb = () => `<nav class="breadcrumb" aria-label="面包屑"><a href="/#modules">课程库</a></nav>`;
const pageHeading = (heading, lead) => `<header class="academy-page-heading"><h1>${escape(heading)}</h1><p>${escape(lead)}</p></header>`;
const liveLessons = items => items.filter(lesson => lesson.url);
const studyHours = items => items.reduce((sum, item) => sum + item.hours, 0);
const lessonIds = items => items.map(item => item.id).join(" ");

function lessonList(items, { questions = false, study = false } = {}) {
  return `<ol class="lesson-list">${items.map(lesson => {
    const prompt = questions && lesson.url ? lessonTopics(lesson.id)?.problem : "";
    const detail = `<span class="row-id">${lesson.id}</span><span class="row-content"><strong>${escape(lesson.name)}</strong>${prompt ? `<small>${escape(prompt)}</small>` : ""}</span>`;
    if (!lesson.url) return `<li><div class="lesson-pending">${detail}<span class="row-meta">规划中</span></div></li>`;
    const info = study ? `<span data-lesson-status="${lesson.id}">未开始</span>` : `<span>${priorityLabel(lesson)}</span>`;
    return `<li><a href="${lesson.url}">${detail}<span class="row-meta">${info}<span>${hoursLabel(lesson.hours)}</span>${status(lesson)}</span></a></li>`;
  }).join("")}</ol>`;
}

function collection(items, { title, label, open = false, study = false }) {
  const live = liveLessons(items);
  const count = live.length ? `${live.length} 篇课文` : "规划中";
  return `<details class="study-collection" data-collection="${lessonIds(live)}"${open ? " open" : ""}>
    <summary><span class="collection-label">${escape(label)}</span><span class="collection-title">${escape(title)}</span><span class="collection-meta" data-collection-count>${count}</span>${icon("chevron-down", 16)}</summary>
    ${lessonList(items, { study })}
  </details>`;
}

export function homePage() {
  return shell({ url: "/", type: "home", body: `<main id="main" class="study-home">
    <section class="study-hero" aria-labelledby="hero-title">
      <div class="study-hero-copy">
        <h1 id="hero-title">AI 算法研习</h1>
        <p>把这朵玫瑰吹散，挑一颗星跟着它走。它从没见过整朵花，怎么知道该落在哪片花瓣上？</p>
        <div class="study-actions">${start("/rose.html", "让星星开花")}${softLink("#workshops", "换个问题")}<a class="cosmos-link" href="/start.html" data-resume data-intro>从算例开始</a></div>
        <p class="hero-facts">${modules.length} 个模块 · ${available.length} 篇课文 · ${Object.keys(labDefinitions).length} 个互动实验</p>
      </div>
      <div class="rose-anchor rose-anchor--home" data-rose-anchor data-rose-follow="0.8" aria-hidden="true"></div>
    </section>
    ${workshopShelf()}
    <section class="catalog-section" id="modules" aria-labelledby="modules-title" data-rose-quiet>
      <div class="catalog-heading"><h2 id="modules-title">课程库</h2><nav aria-label="按主题阅读">${softLink("/roadmap.html", "学习路线")}${softLink("/research.html", "前沿研读")}</nav></div>
      <ol class="module-directory">${modules.map(module => {
        const items = liveLessons(module.lessons);
        return `<li><a href="${module.url}"><span class="row-id">${module.id}</span><span class="directory-text"><strong>${module.title}</strong><small>${module.description}</small></span><span class="directory-count">${items.length} 篇课文</span></a></li>`;
      }).join("")}</ol>
    </section>
  </main>` });
}

export function primerPage() {
  return shell({ name: "从一句话算到注意力", url: "/start.html", type: "primer",
    summary: "用退票咨询串起向量、注意力、交叉熵与参数更新，最后算一算长对话的缓存开销。",
    body: primerBody(atlasOrigin) });
}

export const studios = [
  { type: "rose", url: "/rose.html", title: "这颗星知道自己要去哪儿吗？", keywords: "流匹配 · Flow Matching",
    summary: "吹散星点，追踪一颗星。看同一批噪声走 1、4、16 步怎样变成玫瑰，再亲手算出速度场。",
    lesson: "4.2", content: roseContent, outline: roseOutline },
  { type: "album", url: "/album.html", title: "照片里没写「夏夜」，怎么也能搜到？", keywords: "图文检索 · CLIP",
    summary: "用一句话从星空相册里找照片。转动向量，比较点积和余弦，给自己留一张明信片。",
    lesson: "3.1", content: albumContent, outline: albumOutline },
];

export function studioPage(studio) {
  return shell({ name: studio.title, summary: studio.summary, url: studio.url, type: studio.type,
    activeModule: lessonById.get(studio.lesson).module, outline: studio.outline(), body: studio.content() });
}

function readingLink(reading) {
  return `<a href="/research.html#${reading.id}">${escape(reading.title)}</a>`;
}

function pairedStudy() {
  return `<p>先在原文表 4 里找分母。最初有 187 道 SWE-bench Verified 任务，双方都在 480 秒上限内得到完整配对结果的有 169 道。这里的“通过”指一次尝试把整道任务解决，修好一部分测试仍算未通过。下面只读 Qwen3.6-35B-A3B 的这一组。</p>
  <figure class="paired-study">
    <figcaption>同一批 169 道题，三个窗口下的成绩有什么不同？</figcaption>
    <div class="pair-tabs" role="group" aria-label="切换上下文窗口大小">
      ${regimes.map((r,i)=>`<button disabled type="button" data-regime="${i}" aria-pressed="${i===0}">${r.window}</button>`).join("")}
    </div>
    <div data-grid>${compareWindow(regimes[0])}</div>
    <small>窗口大小以 token 计。一个格子代表一道题，按结果分组重排，切换后相同位置不代表同一题。数据取自表 6、7。</small>
  </figure>
  <p>看 20,480 和 43,008 两行。原版的成绩从 43 题增到 76 题，改版从 72 题增到 87 题。<strong>两版的总分都高了，它们之间的差距却从 29 题缩到 11 题。</strong>比较改版带来的额外收益，先在同一窗口内做减法。</p>
  <p>这里有一个很容易误读的地方。虽然每行用的是同一组题，三个窗口的实验却是先后跑的。论文在图 6 和表 5 特意提醒，批次之间的其他变化也可能影响结果。仅凭这三行，还无法把差距缩小的原因归结为窗口变长。</p>
  <p>再看最宽的窗口。差距只有一道题的情况下，假如抽到的任务换了，领先的一方也可能换。图中的区间来自论文的重复抽样计算。作者每次抽取的是任务，把它在两套系统里的结果一起带走，避免把一道难题拆成两次互不相关的观测。</p>
  <p>这还不能证明“压缩旧输出就够了”。改版同时干预了停滞行为。假如要知道哪一步值得保留，下一轮应固定模型、任务和时间预算，把压缩和停滞干预分别打开、同时打开，再加上都关闭的基线。对每种设置保留逐题记录，才分得清两种做法有没有互相依赖。</p>`;
}

export function researchPage() {
  const overview = readings.map(item => `<li><span>${escape(item.topic)}</span>${readingLink(item)}</li>`).join("");
  const essays = readings.map(item => {
    const [example, action] = item.practice ?? [];
    const practice = example ? `<a href="${example.startsWith("/lessons/") ? "" : atlasOrigin}${example}">${escape(action)} →</a>` : "";
    const sources = item.refs.map(([ref, label]) => `<a href="https://arxiv.org/abs/${ref}" target="_blank" rel="noreferrer">${escape(label)} ↗</a>`);
    const courses = item.lessons.map(id => {
      const lesson = lessonById.get(id);
      return `<a href="${lesson.url}">${id} ${escape(lesson.name)}</a>`;
    });
    return `<article class="research-essay article-prose" id="${item.id}">
      <h2>${escape(item.title)}</h2><p>${escape(item.observation)}</p><p>${escape(item.finding)}</p>
      ${item.study ? pairedStudy() : ""}
      <p class="research-refs">${sources.join(" · ")}</p>
      <details><summary>${escape(item.question)} ${icon("chevron-down", 16)}</summary><p>${escape(item.answer)}</p></details>
      <div class="research-courses">${practice}相关课程 ${courses.join("")}</div>
      <a class="research-back" href="#contents">↑ 返回选题</a>
    </article>`;
  }).join("");
  return shell({ name: "前沿研读", summary: "用可以手算的反例和对照实验读懂 AI 研究，辨别论文结论的适用条件。",
    url: "/research.html", type: "research", body: `<main class="academy-page research-page" id="main">
    ${pageHeading("前沿研读", "选一个问题，先读研究发现，再做一道边界题。题目用教学算例检验推理，论文数据可从原文核对。")}
    <nav aria-label="选题目录" id="contents"><ol>${overview}</ol></nav>${essays}
  </main>` });
}

export function modulePage(module) {
  const items = liveLessons(module.lessons);
  const pending = module.lessons.length - items.length;
  return shell({ name: module.title, summary: module.description, url: module.url, type: "module", activeModule: module,
    body: `<main class="academy-page" id="main">
      ${breadcrumb()}
      ${pageHeading(module.title, module.description)}
      ${moduleExperiment(module)}
      <div class="module-study-bar"><p class="study-facts">${module.id} · ${items.length} 篇课文 · 约 ${studyHours(items)} 小时${pending ? ` · ${pending} 篇规划中` : ""}</p>
      ${items.length ? start(items[0].url, "开始本模块", `data-resume data-scope="${lessonIds(items)}"`) : ""}</div>
      ${lessonList(module.lessons, { questions: true })}
    </main>` });
}

export function roadmapPage(rendered) {
  return shell({ name: "学习路线", url: "/roadmap.html", type: "roadmap", math: true, body: `<main class="academy-page" id="main">
    ${pageHeading("学习路线", "从模型怎样读一句话开始，遇到新算法前先补用得上的数学。学到一半也可以从下面任一问题进入。")}
    <div class="study-actions">${start(learningOrder[0].url, "开始学习", "data-resume")}${softLink("/start.html", "入门算例")}${softLink("#map", "查前置关系")}</div>
    <section class="collection-list" aria-label="学习阶段">${stages.map((stage, i) => collection(stage.lessons, { title: stage.title, label: stage.label, open: i === 0 })).join("")}</section>
    <div id="map">
    ${techMapSection({ labTitles: Object.entries(labDefinitions).reduce((titles, [labId, lab]) => {
      (titles[labId.split("-")[0]] ??= []).push(lab.title);
      return titles;
    }, {}) })}
    </div>
    <details class="roadmap-original"><summary>完整路线图与术语约定</summary><div class="article-prose">${rendered.html}</div></details>
  </main>` });
}

export function progressPage() {
  const first = learningOrder[0];
  return shell({ name: "我的学习", url: "/progress.html", type: "progress", body: `<main class="academy-page" id="main">
    ${pageHeading("我的学习", "从上次读到的位置继续。完成状态、节内位置和自测记录保存在当前浏览器。")}
    <section class="progress-panel" aria-labelledby="progress-title">
      <div class="progress-numbers"><h2 id="progress-title">课程进度</h2><span><strong data-total>0</strong> / ${available.length} 篇已学完</span></div>
      <progress id="course-progress" aria-label="课程总进度" max="${available.length}" value="0"></progress>
      <div class="resume-line"><strong data-resume-title>${first.id}　${escape(first.name)}</strong>${start(first.url, "开始学习", "data-resume")}</div>
    </section>
    <section class="collection-list" aria-label="各模块学习记录">${modules.map(module => collection(liveLessons(module.lessons), { title: module.title, label: module.id, study: true })).join("")}</section>
  </main>` });
}

// 复习卡：每个课文实验都带一道“迁移检验”题，这里把它们按学习顺序做成一副卡。
export function reviewDeck() {
  const order = new Map(learningOrder.map((lesson, i) => [lesson.id, i]));
  const lessonOf = id => lessons.find(lesson => lesson.id === id.split("-")[0]);
  return Object.entries(labDefinitions)
    .map(([id, lab]) => ({ id, lesson: lessonOf(id), lab }))
    .filter(({ lesson, lab }) => lesson?.url && lab.check)
    .sort((a, b) => (order.get(a.lesson.id) ?? 999) - (order.get(b.lesson.id) ?? 999))
    .map(({ id, lesson, lab }) => ({
      id, lesson: lesson.id, title: lesson.name, lab: lab.title,
      q: lab.check.question, a: lab.check.answer, url: `${lesson.url}#${labAnchor(id)}`,
    }));
}

export function reviewPage() {
  const deck = reviewDeck();
  const lessonCount = new Set(deck.map(card => card.lesson)).size;
  const boxes = ["第 1 盒", "第 2 盒", "第 3 盒", "第 4 盒", "第 5 盒"];
  const browse = modules.map(module => {
    const cards = deck.filter(card => card.lesson.split(".")[0] === String(module.number));
    if (!cards.length) return "";
    return `<details class="study-collection review-browse"><summary><span class="collection-label">${module.id}</span><span class="collection-title">${escape(module.title)}</span><span class="collection-meta">${cards.length} 张卡</span>${icon("chevron-down", 16)}</summary>
      <ol class="review-list">${cards.map(card => `<li><details><summary><span class="row-id">${card.lesson}</span><span>${escape(card.q)}</span></summary><p>${escape(card.a)}</p><a class="cosmos-link" href="${card.url}">${escape(card.lab)}</a></details></li>`).join("")}</ol>
    </details>`;
  }).join("");
  const json = JSON.stringify(deck).replace(/</g, "\\u003c");
  return shell({ name: "复习卡", summary: "把每个互动实验的迁移检验题做成间隔重复卡片，隔几天考一次，答错的卡更早再见。", url: "/review.html", type: "review", body: `<main class="academy-page review-page" id="main" data-review>
    ${pageHeading("复习卡", "先用自己的话讲一遍。说不清的地方，回到实验里换个条件再试。")}
    <section class="review-panel" aria-label="复习概况">
      <details class="review-record"><summary>查看复习记录</summary>
      <dl class="review-stats">
        <div><dt>本轮待练</dt><dd data-due>—</dd></div>
        <div><dt>已掌握</dt><dd><span data-mastered>0</span><small> / ${deck.length}</small></dd></div>
        <div><dt>连续天数</dt><dd data-streak>0</dd></div>
      </dl>
      <div class="review-boxes" aria-label="各盒卡片数">
        ${boxes.map((label, i) => `<div class="review-box" data-box="${i + 1}"><span>${label}</span><i aria-hidden="true"></i><output>0</output></div>`).join("")}
        <div class="review-box is-fresh"><span>未见过</span><i aria-hidden="true"></i><output data-fresh>${deck.length}</output></div>
      </div>
      </details>
      <fieldset class="review-scope"><legend>出题范围</legend>
        <label><input type="radio" name="review-scope" value="done" checked><span>已学完的课</span></label>
        <label><input type="radio" name="review-scope" value="all"><span>全部课程</span></label>
      </fieldset>
      <p class="review-note" data-scope-note>共 ${deck.length} 张卡，来自 ${lessonCount} 篇课文的互动实验。</p>
    </section>
    <section class="review-card" data-card hidden aria-live="polite">
      <p class="review-source" data-card-source></p>
      <h2 data-card-question></h2>
      <button type="button" class="cosmos-cta review-reveal" data-reveal-answer>${icon("eye", 16)}显示答案<kbd>空格</kbd></button>
      <div class="review-answer" data-card-answer hidden><p></p><a class="cosmos-link" data-card-link href="/">回到这个实验动手试一下</a></div>
      <div class="review-grades" data-grades hidden>
        <button type="button" data-grade="0">${icon("circle-x", 16)}没想起来<kbd>1</kbd></button>
        <button type="button" data-grade="1">${icon("circle-check", 16)}想起来了<kbd>2</kbd></button>
      </div>
      <p class="review-remaining" data-remaining></p>
    </section>
    <section class="review-card review-empty" data-review-empty hidden>
      <h2>${icon("sparkles", 20)}今天的复习完成了</h2>
      <p data-session></p>
      <div class="study-actions"><button type="button" class="cosmos-cta" data-review-more>${icon("shuffle", 16)}再练 5 张</button><a class="cosmos-link" href="/progress.html">查看学习进度</a></div>
    </section>
    <noscript><p class="review-note">复习排程需要 JavaScript。下面可以直接浏览全部卡片和答案。</p></noscript>
    <details class="review-how"><summary>怎么排程</summary><div class="article-prose"><p>采用 Leitner 五盒法。新卡答对进第 1 盒，之后每答对一次升一盒，各盒间隔分别为 <span data-intervals>1 / 2 / 4 / 8 / 16</span> 天；答错一律回到第 1 盒，并在本轮末尾再出现一次。升到第 <span data-mastered-box>4</span> 盒及以上算“已掌握”。每天最多引入 8 张新卡，避免一次铺得太开。</p><p>先自己回想再看答案，比反复重读记得更久：Roediger 与 Karpicke（2006）的实验里，延迟测验时做过测试的一组保持得明显更好，反复阅读只让人对记忆更有信心。复习间隔也不是越密越好：Cepeda 等（2006）汇总了 317 个实验，发现想记得越久，最合适的间隔也越长，这也是盒子间隔逐级翻倍的原因。记录只保存在当前浏览器。</p><p><a href="https://doi.org/10.1111/j.1467-9280.2006.01693.x">Roediger &amp; Karpicke, 2006 · Test-Enhanced Learning</a> · <a href="https://doi.org/10.1037/0033-2909.132.3.354">Cepeda et al., 2006 · Distributed Practice in Verbal Recall Tasks</a></p></div></details>
    <section class="collection-list" aria-label="浏览全部卡片"><h2 class="review-browse-title">浏览全部卡片</h2>${browse}</section>
    <script type="application/json" id="review-deck">${json}</script>
  </main>` });
}

export function lessonPage(lesson, rendered) {
  const index = learningOrder.indexOf(lesson);
  const sequence = [learningOrder[index - 1], learningOrder[index + 1]];
  const support = prerequisites[lesson.id].map(ref => {
    const item = lessonById.get(ref.replace("~", ""));
    if (!recap[item.id]) throw new Error(`前置知识缺少回顾材料：${item.id}`);
    return `<div><a href="${item.url}">${escape(item.name)}${ref.startsWith("~") ? "（选读）" : ""}</a>
      <p>${escape(recap[item.id])}</p></div>`;
  }).join("");
  const completed = `<button type="button" class="study-button" data-complete aria-pressed="false">${icon("check", 16)}<span>标记学完</span></button>`;
  const topic = lessonTopics(lesson.id);
  const labs = rendered.labs.map(id=>({ id: labAnchor(id), title: labDefinitions[id].title }));
  const experiment = openExperiment(lesson, labs);
  const sources = lessonSources[lesson.id] ?? [];
  const related = readings.filter(item => item.lessons.includes(lesson.id));
  const outline = `<nav class="lesson-outline" aria-label="本课目录"><h2>本课目录</h2><ol>${rendered.parts.map(part =>
    `<li><a href="#${part.id}">${escape(part.title)}</a></li>`
  ).join("")}</ol>${labs.length ? '<h2 class="outline-lab-title">互动实验</h2>' : ""}<ol>${labs.map(lab=>`<li><a href="#${lab.id}">${escape(lab.title)}</a></li>`).join("")}
    ${atlasLinks[lesson.id] ? `<li><a href="#atlas">放进 Agent 里看</a></li>` : ""}
    ${sources.length ? `<li><a href="#sources">参考来源 · ${sources.length}</a></li>` : ""}</ol>
    ${related.length ? `<h2 class="outline-lab-title">前沿研读</h2><ol>${related.map(item => `<li>${readingLink(item)}</li>`).join("")}</ol>` : ""}</nav>`;
  const sections = rendered.parts.map(part => {
    const heading = escape(part.title);
    // Keep the author's order. Proofs and applications belong in the argument.
    const html = part.groups ? part.groups.map(group =>
      `<h3 id="${group.id}">${escape(group.label)}</h3>${group.html}`).join("") : part.html;
    const body = `<div class="article-prose">${html}</div>`;
    if (part.kind === "code") return `<details open class="lesson-supplement lesson-code" data-part="${part.id}">
      <summary id="${part.id}"><h2>${heading}</h2>${icon("chevron-down", 16)}</summary>${body}
    </details>`;
    return `<section class="lesson-section" data-part="${part.id}"><h2 id="${part.id}">${heading}</h2>${body}</section>`;
  }).join("");

  return shell({ name: lesson.title, summary: lesson.summary, url: lesson.url, id: lesson.id, type: "reader", activeModule: lesson.module, math: true, outline, hasLabs: labs.length > 0, body: `<main class="paper-reader-container" id="main">
    <aside class="reader-margin">${outline}</aside>
    <article class="paper-reader-main">
      <header class="article-reading-header" data-part="lesson-intro" id="lesson-intro">
        <nav class="reader-breadcrumb" aria-label="面包屑"><a href="/#modules">课程库</a>${icon("chevron-right", 12)}<a href="${lesson.module.url}">${lesson.module.title}</a>${icon("chevron-right", 12)}<span>${lesson.id}</span></nav>
        <h1 class="article-page-title">${escape(lesson.title)}</h1>
        ${topic ? `<p class="lesson-lead">${escape(topic.lead)}</p>` : ""}
        <div class="lesson-meta"><span>${priorityLabel(lesson)} · ${hoursLabel(lesson.hours)}</span>
        ${experiment ? `<a class="lab-skip" href="${experiment[0]}">${icon("sliders-horizontal",14)}${experiment[1]}</a>` : ""}
        ${rendered.intro && topic ? `<details class="intro-notes"><summary id="course-notes">课前笔记${icon("chevron-down", 13)}</summary><div class="article-prose lesson-intro">${rendered.intro}</div></details>` : ""}</div>
        ${!topic ? `<div class="article-prose lesson-intro" id="course-notes">${rendered.intro}</div>` : ""}
        ${support ? `<details class="lesson-support"><summary>用到的前置知识</summary>${support}</details>` : ""}
      </header>
      <div class="reading-switch" data-reading-switch hidden>
        <span data-reading-place></span>
        <div role="group" aria-label="阅读方式"><button type="button" data-mode="all">连贯读</button><button type="button" data-mode="step">分节读</button></div>
      </div>
      ${sections}
      ${rendered.notes ?? ""}
      ${atlasSection(lesson.id)}
      ${sourceSection(lesson.id)}
      <nav class="reading-turn" data-reading-turn aria-label="本课翻节" hidden><a data-before></a><a data-after></a></nav>
      <div class="lesson-end">${completed}<a class="cosmos-link" href="/review.html?lesson=${lesson.id}">练本课复习卡</a><a class="cosmos-link" href="${lesson.module.url}">返回模块</a>
        ${related.length ? `<div class="lesson-research">前沿研读 ${related.map(readingLink).join("")}</div>` : ""}
      </div>
      <nav aria-label="前后课文" class="lesson-sequence">${sequence.map((other, i) => other
        ? `<a href="${other.url}"><span>学习路线 · ${i ? "下一课" : "上一课"}</span><strong>${other.id} ${escape(other.name)}</strong></a>`
        : "<span></span>").join("")}</nav>
    </article>
  </main>` });
}

export const allPaths = ["/", "/start.html", ...studios.map(item => item.url), "/research.html", "/roadmap.html", "/review.html", "/progress.html", ...modules.map(module => module.url), ...lessons.filter(lesson => lesson.url).map(lesson => lesson.url)];
