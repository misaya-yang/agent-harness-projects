import {
  initLearningProgress,
  isChapterCompleted,
  toggleChapterCompletion,
  getCurrentCourseId,
} from "./learning-progress";
import { initMachineFullscreen } from "./machine-fullscreen";
import { topicCourses } from "../topic-catalog";

type Chapter = {
  id: string;
  no: string;
  label: string;
  title: string;
  coverage: string[];
  maxim?: string;
  view: HTMLElement;
};

type ModuleGroup = { title: string; note: string; ids: string[] };

const courseGroups: Record<string, ModuleGroup[]> = {
  codex: [
    { title: "全局", note: "Codex 在模型外面加了什么，四层各自拥有什么事实。", ids: ["overview"] },
    { title: "内核的三个押注", note: "谁判停，模型看到什么，命令碰得到什么。", ids: ["loop", "context", "safety"] },
    { title: "把内核接进真实世界", note: "工具怎样公布，界面怎样接入，扩展和子代理怎样收紧。", ids: ["tools", "platform", "customization"] },
    { title: "收束", note: "失败时信什么，再回到全局图。", ids: ["practice"] },
  ],
  grok: [
    { title: "全局", note: "Grok Build 在模型外面加了什么，为什么每份状态只有一个写者。", ids: ["architecture"] },
    { title: "回合与工具", note: "谁宣布一轮结束，一批工具怎样按顺序问、并行地跑。", ids: ["turn", "tools"] },
    { title: "副作用与边界", note: "“成功”要到哪里取证，审批和沙箱各管什么。", ids: ["workspace", "safety"] },
    { title: "长时间运行", note: "会话怎样只追加、可压缩，子代理完成后父代理何时醒来。", ids: ["sessions", "agents"] },
    { title: "收束", note: "失败时先分类，再回到全局图。", ids: ["practice"] },
  ],
  deepseek: [
    { title: "全局图", note: "最小循环会在哪里坏，dsh 用哪一部分接住？", ids: ["overview"] },
    { title: "组装与控制", note: "插件树怎样叠出来，插话在哪个边界生效？", ids: ["composition", "loop"] },
    { title: "事实与执行", note: "日志怎样变成请求，工具怎样按序提交、受谁约束？", ids: ["session", "tools", "capabilities"] },
    { title: "长任务", note: "压缩事务与可续联子代理。", ids: ["context", "extensions"] },
    { title: "失败与全貌", note: "崩溃后信哪条事实，回到全局图。", ids: ["practice"] },
  ],
  pi: [
    { title: "全局", note: "Pi 在模型外面加了什么，小内核守住哪几条不变量。", ids: ["layers"] },
    { title: "内核的三个押注", note: "谁决定停，调用和结果怎样配对，模型差异关在哪里。", ids: ["loop", "tools", "providers"] },
    { title: "把内核接进真实世界", note: "会话树怎样只追加，边界画在哪里，外壳等哪个信号。", ids: ["sessions", "extensions", "protocol"] },
    { title: "收束", note: "失败时各归其位，再回到全局图。", ids: ["practice"] },
  ],
  opencode: [
    { title: "全局与输入", note: "会话放在哪里，输入什么时候被模型看到？", ids: ["overview", "loop"] },
    { title: "状态与工具", note: "服务端投影、每步工具快照与审批顺序。", ids: ["server", "tools", "permission"] },
    { title: "长会话与协作", note: "指令基线、压缩书签与子代理会话。", ids: ["system", "subagent"] },
    { title: "失败与全貌", note: "重启恢复、预算与排障。", ids: ["practice"] },
  ],
  openclaw: [
    { title: "全局", note: "常驻助理会在哪几处坏掉，OpenClaw 用哪一部分接住？", ids: ["overview"] },
    { title: "常驻与运行", note: "谁定同一会话的先后，谁叫醒助理，谁按继续键。", ids: ["gateway", "loop-stack"] },
    { title: "跨过重启的东西", note: "进度从已提交的记录里读；记住过去是四件事。", ids: ["state", "memory"] },
    { title: "边界与协作", note: "命令凭什么放行，子代理的结果怎样才算送到。", ids: ["approval", "soul"] },
    { title: "收束", note: "重试之前信什么，再回到全局。", ids: ["practice"] },
  ],
  hermes: [
    { title: "全局", note: "Hermes 在模型外面加了哪几层，它自己写下的两条不变量。", ids: ["overview"] },
    { title: "回合内核的三个押注", note: "回合归谁，崩溃后信什么，一批工具怎么排。", ids: ["loop", "state", "tools"] },
    { title: "常驻的代价", note: "前缀不改写，学习不阻塞。", ids: ["compaction", "learning"] },
    { title: "多入口与后台", note: "一个会话权威多扇窗，后台结果等空闲回流。", ids: ["gateway", "cron"] },
    { title: "收束", note: "失败时信什么，再回到全局图。", ids: ["practice"] },
  ],
};

for (const course of topicCourses) courseGroups[course.id] = course.groups;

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
