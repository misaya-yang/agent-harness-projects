import { initTheme } from "./modules/theme";
import { initSeriesNav } from "./modules/series-nav";
import { getCourseProgress, isChapterCompleted } from "./modules/learning-progress";

initTheme();
initSeriesNav();

const topics = Array.from(document.querySelectorAll<HTMLDetailsElement>(".atlas-topic"));
const indexLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>(".atlas-topic-index a"));

function highlightTopic(id: string | undefined): void {
  indexLinks.forEach((link) => {
    if (link.hash === `#${id}`) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

function openTopic(id: string): void {
  const topic = topics.find((item) => item.id === id);
  if (!topic) return;
  topic.open = true;
  highlightTopic(id);
}

topics.forEach((topic) => {
  topic.addEventListener("toggle", () => {
    highlightTopic(topics.find(item => item.open)?.id);
  });
});

indexLinks.forEach((link) => {
  link.addEventListener("click", () => openTopic(link.hash.slice(1)));
});

window.addEventListener("hashchange", () => openTopic(location.hash.slice(1)));
openTopic(location.hash.slice(1) || "topic-loop");

const traceNotes: Record<string, string> = {
  model: "用户请求运行测试。宿主准备可用工具，模型据此提出一条测试命令。",
  tools: "测试退出码为 0。宿主用调用编号配对结果，再让模型根据这次结果作答。",
  finish: "模型给出最终答复，宿主检查停止条件并结束本回合。工具成功完成只是其中一步。",
};
const figure = document.querySelector<HTMLElement>("[data-run-figure]");
figure?.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>("[data-step-key]");
  if (!button) return;
  const key = button.dataset.stepKey!;
  figure.dataset.step = key;
  for (const step of figure.querySelectorAll("[data-step-key]")) step.setAttribute("aria-pressed", String(step === button));
  figure.querySelector(".run-explanation")!.textContent = traceNotes[key];
});

const query = document.querySelector<HTMLInputElement>("[data-case-search]");
query?.addEventListener("input", () => {
  const term = query.value.trim().toLowerCase();
  const entries = [...document.querySelectorAll<HTMLAnchorElement>(".project-card")];
  for (const entry of entries) entry.hidden = ![entry.textContent, entry.dataset.keywords].join(" ").toLowerCase().includes(term);
  document.querySelector(".atlas-case-list")?.classList.toggle("is-filtering", Boolean(term));
  document.querySelector<HTMLElement>("[data-case-empty]")!.hidden = entries.some(entry => !entry.hidden);
});

// 推荐路线：每一站说明“为什么现在学它”，状态来自各专题页的“标记学完”。
type RouteStep = { key: string; href: string; course: string; chapter?: string; source: string; title: string; why: string; branches?: Array<{ href: string; label: string }>; also?: Array<{ href: string; label: string }> };
const ACADEMY = "https://misaya-academy.netlify.app/lessons";
const routeSteps: RouteStep[] = [
  { key: "loop", href: "/harness#minimal-loop", course: "harness", chapter: "minimal-loop", source: "Harness 专题", title: "最小循环", why: "先把整件事看成一个循环：模型提议，宿主执行，再把结果交回模型。后面每一站，都是给这个循环补一个部件。" },
  { key: "tools", href: "/tools#anatomy", course: "tools", chapter: "anatomy", source: "工具专题", title: "工具", why: "循环能跑之后，最常见的故障是选错工具、传错参数。模型眼里的工具只有名字、描述和 schema，先把这三样看清。" },
  { key: "context", href: "/context#anatomy", course: "context", chapter: "anatomy", source: "上下文专题", title: "上下文", why: "工具结果会一轮轮堆进请求。先看清一次请求里到底装了什么、每一步花多少 token，再决定留什么、压什么。", branches: [{ href: `${ACADEMY}/1-3.html`, label: "1.3 KV Cache：缓存为什么只认前缀" }, { href: `${ACADEMY}/5-1.html`, label: "5.1 显存与 FLOPs 估算" }] },
  { key: "permissions", href: "/harness#permissions", course: "harness", chapter: "permissions", source: "Harness 专题", title: "权限与沙箱", why: "Agent 开始碰真实文件和网络之前，先分清两件事：审批管做不做，沙箱管能做到哪。用户点了允许，命令照样可能出不了沙箱。" },
  { key: "memory", href: "/memory#taxonomy", course: "memory", chapter: "taxonomy", source: "记忆专题", title: "记忆", why: "跨会话以后，问题从“这一次放什么”变成“什么值得留下”。记忆不是存档，写、取、改、忘各有各的规矩。", branches: [{ href: `${ACADEMY}/8-4.html`, label: "8.4 上下文工程与记忆" }], also: [{ href: "/rag#why", label: "RAG 专题：要用的知识不在记忆里，而在文档库里" }] },
  { key: "codex", href: "/codex", course: "codex", source: "项目课程", title: "对照 Codex", why: "到这里，循环、工具、上下文、权限、记忆都见过了。拿一个真实的开源 Harness 对照，看这些决定在代码里由谁来做。" },
  { key: "eval", href: "/eval#why", course: "eval", chapter: "why", source: "评测专题", title: "评测", why: "动过任何一处，都要能证明它真的变好了。先选评哪一层，再谈题量和统计。", branches: [{ href: `${ACADEMY}/5-4.html`, label: "5.4 评测与消融" }] },
  { key: "multi", href: "/multi-agent#when", course: "multi-agent", chapter: "when", source: "多 Agent 专题", title: "多 Agent", why: "单个 Agent 的上下文撑不住时才值得拆。先学会判断：能并行、少共享、值得花，三条都占才多开一个。" },
  { key: "personal", href: "/personal", course: "personal", source: "Personal Agent 专题", title: "Personal Agent", why: "最后把所有部件装到一个人身上：常驻后台、出现在你的聊天应用里、记得你、替你操作电脑。权限、确认和沙箱在这里变得最要紧。" },
];
const routeRoot = document.querySelector<HTMLElement>("#route");
if (routeRoot) {
  const done = (step: RouteStep): boolean => step.chapter
    ? isChapterCompleted(step.course, step.chapter)
    : getCourseProgress(step.course).percent >= 50;
  const nodes = Array.from(routeRoot.querySelectorAll<SVGAElement>("[data-route-key]"));
  // 窄屏用竖排列表代替路线图，两者共用同一份状态和详情面板。
  const items = Array.from(routeRoot.querySelectorAll<HTMLAnchorElement>("[data-route-item]"));
  const detail = routeRoot.querySelector<HTMLElement>("[data-route-detail]");
  const progress = routeRoot.querySelector<HTMLElement>("[data-route-progress]");
  const states = routeSteps.map(done);
  const next = states.indexOf(false);
  const finished = states.filter(Boolean).length;
  const esc = (value: string) => value.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
  const show = (index: number) => {
    const step = routeSteps[index]; if (!step || !detail) return;
    [nodes, items].forEach((group) => group.forEach((node, i) => { if (i === index) node.setAttribute("aria-current", "step"); else node.removeAttribute("aria-current"); }));
    const state = states[index] ? "已学完" : index === next ? "下一站" : "";
    const branches = step.branches?.length
      ? `<p class="route-branches"><span>算法课支线</span>${step.branches.map((b) => `<a href="${b.href}">${esc(b.label)} ↗</a>`).join("")}</p>` : "";
    const also = step.also?.length
      ? `<p class="route-branches"><span>顺路看</span>${step.also.map((b) => `<a href="${b.href}">${esc(b.label)} →</a>`).join("")}</p>` : "";
    detail.innerHTML = `<p class="route-step-no">第 ${index + 1} 站 · ${esc(step.source)}${state ? ` · <b>${state}</b>` : ""}</p><h3>${esc(step.title)}</h3><p>${esc(step.why)}</p>${also}${branches}<a class="atlas-primary" href="${step.href}">${states[index] ? "再读一遍" : "读这一章"} <span aria-hidden="true">→</span></a>`;
  };
  [...nodes, ...items].forEach((node, j) => {
    const i = j % routeSteps.length;
    node.classList.toggle("is-done", states[i]);
    node.classList.toggle("is-next", i === next);
    node.addEventListener("click", (event) => { event.preventDefault(); show(i); });
  });
  // 各站在路径上的位置（占全长的百分比），由 index.html 里路径的几何算出。
  const stops = [0, 11.6, 23.2, 34.8, 46.4, 60.4, 72.9, 85.4, 100];
  routeRoot.querySelector<SVGPathElement>(".route-done")?.setAttribute("stroke-dasharray", `${next < 0 ? 100 : stops[next]} 100`);
  if (progress) progress.textContent = finished ? `已学完 ${finished} / ${routeSteps.length} 站` : `${routeSteps.length} 站 · 进度记在本浏览器`;
  show(next < 0 ? routeSteps.length - 1 : next);
}
