import {
  initLearningProgress,
  toggleChapterCompletion,
  getCurrentCourseId,
} from "./learning-progress";
import { initMachineFullscreen } from "./machine-fullscreen";
import { courseGroups } from "../course-groups";
import { routeHref, routeSteps } from "../route";
import { interviewLinks } from "../interview-links";

type Chapter = {
  id: string;
  no: string;
  label: string;
  title: string;
  coverage: string[];
  maxim?: string;
  view: HTMLElement;
};

function coverageFor(view: HTMLElement): string[] {
  const coverage = ["概念"];
  if (view.querySelector(".lesson-brief")) coverage.push("案例");
  if (view.querySelector(".code-sketch")) coverage.push("代码");
  if (view.querySelector(".machine")) coverage.push("实验");
  if (view.querySelector(".decision, .fact-boundary, .environment-matrix")) coverage.push("权衡");
  if (view.querySelector(".interview")) coverage.push("自测");
  return coverage;
}

function chapterLabel(id: string): string {
  const link =
    document.querySelector<HTMLAnchorElement>(`.rail a[href="#${id}"]`) ??
    document.querySelector<HTMLAnchorElement>(`.chapter-nav a[href="#${id}"]`);
  const no = link?.querySelector(".no")?.textContent ?? "";
  return link?.textContent?.replace(no, "").trim() || id;
}

function buildCourseMap(chapters: Chapter[], courseId: string): HTMLElement {
  const groups = courseGroups[courseId] ?? [{ title: "全部模块", note: "按自己的问题选择入口。", ids: chapters.map((chapter) => chapter.id) }];
  const structure = courseId === "codex"
    ? `${chapters.length} CHAPTERS · ${groups.length} PARTS`
    : `${groups.length} MODULES · ${chapters.length} LESSONS`;
  // 页面里的“心法”总览在阅读模式下并入目录：每一章的入口直接带着它的那句心法。
  const board = document.querySelector<HTMLElement>(".maxim-board");
  const maximLabel = board?.querySelector(".maxim-board-head .label-mono")?.textContent?.trim() ?? "";
  const maximNote = board?.querySelector(".maxim-board-head p")?.textContent?.trim() ?? "";
  const map = document.createElement("section");
  map.className = "reader-map";
  map.setAttribute("aria-labelledby", "reader-map-title");
  map.innerHTML = `
    <header class="reader-map-head">
      <span class="label-mono">${document.body.dataset.track === "topic" ? "TOPIC" : "PROJECT CASE"} · ${structure}${maximLabel ? ` · ${maximLabel}` : ""}</span>
      <h2 id="reader-map-title">本课学习目录</h2>
      <p>${maximNote || "可以按顺序阅读，也可以从最接近当前问题的一章开始。"}</p>
    </header>`;
  groups.forEach((group) => {
    const members = group.ids.map((id) => chapters.find((chapter) => chapter.id === id)).filter((chapter): chapter is Chapter => Boolean(chapter));
    if (!members.length) return;
    const phase = document.createElement("article");
    phase.className = "reader-phase";
    phase.innerHTML = `<span class="label-mono">${members[0].no}—${members[members.length - 1].no}</span><div class="reader-phase-title-wrap"><h3>${group.title}</h3><span class="phase-completion-tag label-mono">0/${members.length} 完成</span></div><p>${group.note}</p>`;
    const list = document.createElement("div");
    list.className = "reader-phase-list";
    members.forEach((chapter) => {
      const link = document.createElement("a");
      link.href = `#${chapter.id}`;
      link.title = chapter.title;
      if (chapter.maxim) link.classList.add("has-maxim");
      link.innerHTML = `<span>${chapter.no}</span><strong>${chapter.label}</strong>${chapter.maxim ? `<em class="reader-maxim">${chapter.maxim}</em>` : ""}<small>${chapter.coverage.join(" · ")}</small>`;
      list.append(link);
    });
    phase.append(list);
    map.append(phase);
  });
  return map;
}

export function initChapterReader(experiments: Record<string, () => void>): void {
  const main = document.querySelector<HTMLElement>("main");
  const tabs = main?.querySelector<HTMLElement>(":scope > .series-nav-tabs");
  const hero = main?.querySelector<HTMLElement>(":scope > .hero#top");
  const sections = main ? Array.from(main.querySelectorAll<HTMLElement>(":scope > section.chapter")) : [];
  if (!main || !tabs || !hero || sections.length === 0) {
    Object.values(experiments).forEach(start => start());
    return;
  }
  const pending = new Map(Object.entries(experiments));
  function startExperiments(chapterId: string): void {
    const start = pending.get(chapterId);
    if (!start) return;
    pending.delete(chapterId);
    start();
  }
  window.addEventListener("beforeprint", () => {
    for (const id of pending.keys()) startExperiments(id);
  }, { once: true });

  const chapters: Chapter[] = [
    {
      id: "top",
      no: "00",
      label: "课程地图",
      title: hero.querySelector("h1")?.textContent?.trim() ?? "课程地图",
      coverage: ["全景", "学习路径"],
      view: hero,
    },
    ...sections.map((view, index) => ({
      id: view.id,
      no: String(index + 1).padStart(2, "0"),
      label: chapterLabel(view.id),
      title: view.querySelector("h2")?.textContent?.trim() ?? chapterLabel(view.id),
      coverage: coverageFor(view),
      maxim: view.querySelector(".chapter-maxim .maxim-text")?.innerHTML.trim(),
      view,
    })),
  ];

  const map = document.createElement("details");
  map.className = "course-outline";
  map.id = "reader-map";
  map.innerHTML = `<summary>全课脉络 <span>${sections.length} 章</span></summary>`;
  const guidance = document.createElement("div");
  guidance.className = "course-guide";
  for (const piece of hero.querySelectorAll(".hero-outcomes, .hero-loop")) guidance.append(piece);
  map.append(guidance);
  map.append(buildCourseMap(chapters.slice(1), getCurrentCourseId()));
  hero.append(map);

  const switcher = () => {
    const el = document.createElement("div");
    el.className = "reader-choice";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "阅读方式");
    el.innerHTML = '<button type="button" data-read-as="all">连贯读</button><button type="button" data-read-as="chapter">分章读</button>';
    return el;
  };
  const rail = document.querySelector(".rail");
  if (rail) rail.insertBefore(switcher(), rail.querySelector(":scope > a[data-spy-link]"));
  document.querySelector("[data-menu-panel]")?.prepend(switcher());

  const stage = document.createElement("div");
  stage.className = "reader-stage";
  stage.id = "reader-stage";
  chapters.forEach((chapter) => {
    chapter.view.classList.add("reader-view");
    stage.append(chapter.view);
  });
  tabs.after(stage);
  main.classList.add("reader-main");
  document.body.classList.add("reader-mode");

  let current = -1;

  const currentCourseId = getCurrentCourseId();
  if (new URLSearchParams(location.search).get("route") === "1") {
    for (const [i, step] of routeSteps.entries()) {
      if (step.course !== currentCourseId) continue;
      const chapter = sections.find(section => section.id === step.chapter);
      if (!chapter) continue;
      const block = document.createElement("nav");
      block.className = "reader-route";
      block.setAttribute("aria-label", "推荐路线");
      const back = document.createElement("a");
      back.href = "/#route";
      back.textContent = `推荐路线 · 第 ${i + 1} / ${routeSteps.length} 站`;
      const nextStep = routeSteps[i + 1];
      const forward = document.createElement("a");
      forward.href = nextStep ? routeHref(nextStep) : "/#interview-qa";
      forward.textContent = nextStep ? `下一站 · ${nextStep.title} →` : "进入面试练习 →";
      block.append(back, forward);
      (chapter.querySelector(":scope > .shell") ?? chapter).prepend(block);
    }
  }
  for (const chapter of sections) {
    const key = currentCourseId + "#" + chapter.id;
    const related = interviewLinks.filter(item => item.concept[0] === key || item.project?.[0] === key);
    if (!related.length) continue;
    const block = document.createElement("nav");
    block.className = "chapter-interview";
    block.setAttribute("aria-label", "本章面试练习");
    block.append("面试练习");
    for (const item of related) {
      const link = document.createElement("a");
      const [slug, group] = item.group.split("#");
      link.href = `/agent-applications/${slug}?practice=1#${group}`;
      link.textContent = item.prompt;
      block.append(link);
    }
    (chapter.querySelector(":scope > .shell") ?? chapter).append(block);
  }

  // Reading and jumping between chapters share the same DOM. A simulator can
  // keep its inputs, focus, local history and event handlers as the reader moves.
  const key = "agent-handbook:reading-mode";
  let single = false;
  try { single = localStorage.getItem(key) === "chapter"; } catch { /* optional */ }
  const nav = [...document.querySelectorAll<HTMLAnchorElement>("a[data-spy-link]")];
  const modes = [...document.querySelectorAll<HTMLButtonElement>("[data-read-as]")];
  const memoryKey = "agent-handbook:bookmark:" + currentCourseId;
  let lastVisited = "";
  try { lastVisited = localStorage.getItem(memoryKey) || ""; } catch { /* optional */ }
  const last = chapters.find(c => c.id === lastVisited && c.id !== "top");
  if (last) {
    const link = document.createElement("a");
    link.href = "#" + last.id;
    link.className = "reader-continue";
    link.textContent = "接着读 · " + last.label;
    hero.querySelector(".hero-cta")?.prepend(link);
  }

  const footer = (chapter: Chapter, i: number) => {
    const row = document.createElement("nav");
    row.className = "chapter-end";
    row.setAttribute("aria-label", chapter.label + " · 章节导航");
    const previous = chapters[i - 1];
    const next = chapters[i + 1];
    if (i) {
      const done = document.createElement("button");
      done.type = "button";
      done.dataset.readerComplete = chapter.id;
      done.setAttribute("aria-label", chapter.label + " · 标记学完");
      done.innerHTML = '<span aria-hidden="true" class="done-check">✓</span><span class="btn-text">标记学完</span>';
      done.addEventListener("click", () => toggleChapterCompletion(currentCourseId, chapter.id));
      row.append(done);
    }
    if (previous) {
      const back = document.createElement("a");
      back.href = "#" + previous.id;
      back.setAttribute("data-reader-prev", "");
      back.textContent = i > 1 ? "← 上一章" : "← 开篇";
      row.append(back);
    }
    const onwards = document.createElement("a");
    onwards.href = next ? "#" + next.id : "#reader-map";
    onwards.setAttribute("data-reader-next", "");
    onwards.textContent = next ? (i ? "" : "开始读 · ") + next.label + " →" : "回顾全课 ↑";
    row.append(onwards);
    const route = chapter.view.querySelector<HTMLAnchorElement>(".reader-route a:last-child");
    if (route) {
      const link = route.cloneNode(true) as HTMLAnchorElement;
      link.className = "reader-route-next";
      row.append(link);
    }
    (chapter.view.querySelector(":scope > .shell") ?? chapter.view).append(row);
  };
  chapters.forEach(footer);

  const mark = (index: number) => {
    if (current === index) return;
    chapters[current]?.view.classList.remove("is-active");
    current = index;
    const chapter = chapters[index];
    chapter.view.classList.add("is-active");
    for (const link of nav) {
      if (link.hash === "#" + chapter.id) {
        link.setAttribute("aria-current", "true");
        const margin = link.closest<HTMLElement>(".rail");
        if (margin && margin.clientHeight && !margin.matches(":hover, :focus-within")) {
          const y = link.getBoundingClientRect().top - margin.getBoundingClientRect().top;
          if (y < 0 || y + link.offsetHeight > margin.clientHeight) margin.scrollTop += y - 50;
        }
      } else link.removeAttribute("aria-current");
    }
    if (index > 0) {
      try { localStorage.setItem(memoryKey, chapter.id); } catch { /* optional */ }
    }
  };

  const layout = (index: number) => {
    main.classList.toggle("by-chapter", single);
    for (const button of modes) button.setAttribute("aria-pressed", String((button.dataset.readAs === "chapter") === single));
    chapters.forEach(({ view }, i) => { view.hidden = single && i !== index; });
    mark(index);
  };

  const destination = (fragment: string) => {
    let id = "";
    try { id = decodeURIComponent(fragment.slice(1)); } catch { return; }
    const el = document.getElementById(id === "kernel-atlas" ? "reader-map" : id || "top");
    if (!el) return;
    const owner = el.closest(".reader-view");
    const index = chapters.findIndex(ch => ch.view === owner);
    if (index >= 0) return { el, index };
  };

  const visit = ({ el, index }: {el: HTMLElement; index: number}, focus = false) => {
    layout(index);
    // The viewport's look-ahead also reaches the preceding chapter. Its
    // simulator can insert a readout above this target, so size it before
    // scrolling on engines that do not automatically anchor the viewport.
    if (!single && index > 1) startExperiments(chapters[index - 1].id);
    startExperiments(chapters[index].id);
    if (el === map || map.contains(el)) map.open = true;
    for (let d = el.closest("details"); d; d = d.parentElement?.closest("details") ?? null) d.open = true;
    const target = chapters[index].view === el ? el.querySelector<HTMLElement>("h1, h2") ?? el : el;
    if (focus) {
      if (target.tabIndex < 0) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
    el.scrollIntoView({ block: "start", behavior: "instant" });
  };

  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link) return;
    const dest = destination(link.hash);
    if (!dest) return;
    event.preventDefault();
    if (link.hash !== location.hash) history.pushState(null, "", link.hash);
    visit(dest, true);
  });

  let frame = 0;
  const track = () => {
    frame = 0;
    if (single) return;
    const cursor = Math.min(220, Math.max(95, innerHeight * .24));
    let index = 0;
    while (index + 1 < chapters.length && chapters[index + 1].view.getBoundingClientRect().top <= cursor) index++;
    mark(index);
  };
  const schedule = () => { if (!single && !frame) frame = requestAnimationFrame(track); };
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule);
  addEventListener("hashchange", () => {
    const dest = destination(location.hash);
    if (dest) visit(dest);
  });
  for (const mode of modes) mode.addEventListener("click", () => {
    const step = mode.dataset.readAs === "chapter";
    if (single === step) return;
    track();
    const view = chapters[current].view;
    const top = view.getBoundingClientRect().top;
    single = step;
    layout(current);
    try { localStorage.setItem(key, step ? "chapter" : "all"); } catch { /* optional */ }
    const panel = mode.closest<HTMLElement>("[data-menu-panel]");
    if (panel) {
      panel.hidden = true;
      const btn = document.querySelector<HTMLButtonElement>("[data-menu-btn]");
      btn?.setAttribute("aria-expanded", "false");
      btn?.focus({ preventScroll: true });
    }
    // Preserve the place on the page, including when the reader followed a
    // deep link into a chapter without its predecessors mounted.
    scrollBy({ top: view.getBoundingClientRect().top - top, behavior: "instant" });
    if (destination(location.hash)?.index !== current) history.replaceState(null, "", "#" + chapters[current].id);
    startExperiments(chapters[current].id);
  });

  const dest = destination(location.hash);
  layout(dest?.index ?? 0);
  initLearningProgress();
  initMachineFullscreen();

  // Eagerly start direct targets, then wake only chapters near the viewport.
  // The source HTML already includes all explanations and initial results.
  const near = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      near.unobserve(entry.target);
      startExperiments(entry.target.id);
    }
  }, { rootMargin: "320px 0px" });
  for (const { view } of chapters) if (pending.has(view.id)) near.observe(view);
  const prepare = (event: Event) => {
    const chapter = (event.target as Element | null)?.closest(".reader-view");
    if (chapter) startExperiments(chapter.id);
  };
  stage.addEventListener("pointerdown", prepare, true);
  stage.addEventListener("focusin", prepare, true);
  if (dest && location.hash) visit(dest);
  else schedule();
}
