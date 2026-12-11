import {
  initLearningProgress,
  isChapterCompleted,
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
  map.id = "reader-map";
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
    start();
    pending.delete(chapterId);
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

  hero.append(buildCourseMap(chapters.slice(1), getCurrentCourseId()));

  const toolbar = document.createElement("div");
  toolbar.className = "reader-toolbar shell";
  toolbar.innerHTML = `
    <a class="reader-map-link" href="#reader-map"><span class="label-mono">课程</span><strong>模块目录</strong></a>
    <div class="reader-current" aria-live="polite">
      <span class="label-mono" data-reader-position>00 / ${sections.length}</span>
      <strong data-reader-title>课程地图</strong>
      <span data-reader-coverage>全景 · 学习路径</span>
      <i aria-hidden="true"><b data-reader-progress></b></i>
    </div>
    <div class="reader-actions">
      <button class="cbtn reader-complete-btn" type="button" data-reader-complete aria-label="标记当前章节完成">
        <span class="chk-box" aria-hidden="true">✓</span>
        <span class="btn-text">完成这一节</span>
      </button>
      <button type="button" data-reader-prev>← <span>上一章</span></button>
      <button type="button" data-reader-next><span>下一章</span> →</button>
    </div>`;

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

  const position = toolbar.querySelector<HTMLElement>("[data-reader-position]");
  const title = toolbar.querySelector<HTMLElement>("[data-reader-title]");
  const coverage = toolbar.querySelector<HTMLElement>("[data-reader-coverage]");
  const progress = toolbar.querySelector<HTMLElement>("[data-reader-progress]");
  const completeBtn = toolbar.querySelector<HTMLButtonElement>("[data-reader-complete]");
  const prev = toolbar.querySelector<HTMLButtonElement>("[data-reader-prev]");
  const next = toolbar.querySelector<HTMLButtonElement>("[data-reader-next]");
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

  // 绑定工具栏打卡完成按钮
  completeBtn?.addEventListener("click", () => {
    if (current > 0 && current < chapters.length) {
      const activeChapter = chapters[current];
      toggleChapterCompletion(currentCourseId, activeChapter.id);
    }
  });

  const indexFromHash = (): { index: number; target?: HTMLElement } => {
    let requestedId: string;
    try {
      requestedId = decodeURIComponent(location.hash.slice(1)) || "top";
    } catch {
      return { index: 0 };
    }
    const id = requestedId === "kernel-atlas" ? "reader-map" : requestedId;
    const direct = chapters.findIndex((chapter) => chapter.id === id);
    if (direct >= 0) return { index: direct };
    const target = document.getElementById(id);
    const owner = target?.closest<HTMLElement>(".reader-view");
    const nested = chapters.findIndex((chapter) => chapter.view === owner);
    return nested >= 0 ? { index: nested, target: target ?? undefined } : { index: 0 };
  };

  const activate = (index: number, push = false, nestedTarget?: HTMLElement, focus = false): void => {
    const nextIndex = Math.max(0, Math.min(chapters.length - 1, index));
    const chapter = chapters[nextIndex];
    if (push) history.pushState(null, "", `#${nestedTarget?.id || chapter.id}`);
    startExperiments(chapter.id);
    if (current !== nextIndex) {
      chapters.forEach((item, itemIndex) => {
        const active = itemIndex === nextIndex;
        item.view.hidden = !active;
        item.view.inert = !active;
        item.view.classList.toggle("is-active", active);
      });
      current = nextIndex;
    }
    chapter.view.append(toolbar);
    const forward = chapter.view.querySelector<HTMLAnchorElement>(".reader-route a:last-child");
    toolbar.querySelector(".reader-route-next")?.remove();
    if (forward) {
      const bottomLink = forward.cloneNode(true) as HTMLAnchorElement;
      bottomLink.className = "reader-route-next";
      toolbar.append(bottomLink);
    }
    stage.scrollTop = 0;
    if (!nestedTarget) chapter.view.scrollTop = 0;

    document.querySelectorAll<HTMLAnchorElement>("a[data-spy-link]").forEach((link) => {
      if (link.getAttribute("href") === `#${chapter.id}`) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    if (position) position.textContent = `${chapter.no} / ${sections.length}`;
    if (title) title.textContent = chapter.label;
    if (coverage) coverage.textContent = chapter.coverage.join(" · ");
    if (progress) progress.style.inlineSize = `${Math.max(2, (nextIndex / (chapters.length - 1)) * 100)}%`;

    // 更新工具栏完成按钮状态
    if (completeBtn) {
      const isTop = nextIndex === 0;
      completeBtn.disabled = isTop;
      if (isTop) {
        completeBtn.setAttribute("aria-pressed", "false");
        completeBtn.classList.remove("primary");
        const txt = completeBtn.querySelector(".btn-text");
        if (txt) txt.textContent = "完成这一节";
      } else {
        const isDone = isChapterCompleted(currentCourseId, chapter.id);
        completeBtn.setAttribute("aria-pressed", String(isDone));
        completeBtn.classList.toggle("primary", isDone);
        const txt = completeBtn.querySelector(".btn-text");
        if (txt) txt.textContent = isDone ? "已学完" : "完成这一节";
      }
    }

    if (prev) {
      prev.disabled = nextIndex === 0;
      prev.setAttribute("aria-label", nextIndex === 0 ? "已经在课程地图" : `上一章：${chapters[nextIndex - 1].label}`);
    }
    if (next) {
      next.disabled = nextIndex === chapters.length - 1;
      next.setAttribute("aria-label", nextIndex === chapters.length - 1 ? "已经是最后一章" : `下一章：${chapters[nextIndex + 1].label}`);
    }

    requestAnimationFrame(() => {
      if (nestedTarget) {
        const targetTop = nestedTarget.getBoundingClientRect().top;
        const viewTop = chapter.view.getBoundingClientRect().top;
        chapter.view.scrollTo({
          top: Math.max(0, chapter.view.scrollTop + targetTop - viewTop - 16),
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
      }
      if (!focus) return;
      const heading = chapter.view.querySelector<HTMLElement>("h1, h2");
      heading?.setAttribute("tabindex", "-1");
      heading?.focus({ preventScroll: true });
    });
  };

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link) return;
    const requestedId = link.getAttribute("href")?.slice(1);
    const id = requestedId === "kernel-atlas" ? "reader-map" : requestedId;
    const target = id ? document.getElementById(id) : null;
    const owner = target?.closest<HTMLElement>(".reader-view");
    const index = chapters.findIndex((chapter) => chapter.view === target || chapter.view === owner);
    if (index < 0) return;
    event.preventDefault();
    activate(index, true, target && target !== chapters[index].view ? target : undefined, true);
  });
  prev?.addEventListener("click", () => activate(current - 1, true, undefined, true));
  next?.addEventListener("click", () => activate(current + 1, true, undefined, true));
  window.addEventListener("popstate", () => {
    const state = indexFromHash();
    activate(state.index, false, state.target);
  });

  const initial = indexFromHash();
  activate(initial.index, false, initial.target);

  // 初始化学习进度与全屏模块
  initLearningProgress();
  initMachineFullscreen();
}
