import { routeHref, routeSteps } from "./route";
import { initTheme } from "./modules/theme";
import { initSeriesNav } from "./modules/series-nav";
import { isChapterCompleted } from "./modules/learning-progress";

initTheme();
initSeriesNav();

const caseLink = document.querySelector<HTMLAnchorElement>("[data-case-start]");
try {
  const step = localStorage.getItem("agent-ticket-step");
  if (step && caseLink && ["intent", "evidence", "recovery", "grading"].includes(step)) {
    caseLink.href = "/start#" + step;
    caseLink.textContent = "继续退票案例";
  }
} catch { /* Keep the first step available. */ }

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
  model: "“只查退票费，先别退票。”用户允许查询费用，还要保留原票。",
  tools: "宿主拦下退款操作。模型改为请求查价，票务系统返回手续费 20 元。",
  finish: "用户收到“退票费 20 元，车票仍有效”。用订单状态核实，查询没有改动原票。",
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

const routeRoot = document.querySelector<HTMLElement>("#route");
if (routeRoot) {
  const nodes = routeSteps.map(step => routeRoot.querySelector<SVGAElement>(`[data-route-key="${step.key}"]`)!);
  const detail = routeRoot.querySelector<HTMLElement>("[data-route-detail]");
  const progress = routeRoot.querySelector<HTMLElement>("[data-route-progress]");
  const list = document.createElement("div");
  list.className = "route-options";
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "推荐路线");
  const choices = routeSteps.map((step, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = step.title;
    button.addEventListener("click", () => show(i));
    list.append(button);
    return button;
  });
  routeRoot.querySelector(".route-map")?.append(list);
  let states: boolean[] = [];
  let next = 0;
  let selected = 0;
  const esc = (value: string) => value.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
  const show = (index: number) => {
    const step = routeSteps[index]; if (!step || !detail) return;
    selected = index;
    for (const group of [nodes, choices]) {
      group.forEach((node, i) => {
        if (i === index) node.setAttribute("aria-current", "step");
        else node.removeAttribute("aria-current");
      });
    }
    const state = states[index] ? "已学完" : index === next ? "下一站" : "";
    const branches = step.branches?.length
      ? `<p class="route-branches"><span>算法课支线</span>${step.branches.map((b) => `<a href="${b.href}">${esc(b.label)} ↗</a>`).join("")}</p>` : "";
    const also = step.also?.length
      ? `<p class="route-branches"><span>顺路看</span>${step.also.map((b) => `<a href="${b.href}">${esc(b.label)} →</a>`).join("")}</p>` : "";
    detail.innerHTML = `<p class="route-step-no">第 ${index + 1} 站 · ${esc(step.source)}${state ? ` · <b>${state}</b>` : ""}</p><h3>${esc(step.title)}</h3><p>${esc(step.why)}</p>${also}${branches}<a class="atlas-primary" href="${routeHref(step)}">${states[index] ? "再读一遍" : "读这一章"} <span aria-hidden="true">→</span></a>`;
  };
  nodes.forEach((node, i) => {
    node.setAttribute("href", routeHref(routeSteps[i]));
    node.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      show(i);
    });
  });
  // 各站在路径上的位置（占全长的百分比），由 index.html 里路径的几何算出。
  const stops = [0, 11.6, 23.2, 34.8, 46.4, 60.4, 72.9, 85.4, 100];
  function updateRoute(advance: boolean): void {
    states = routeSteps.map(step => isChapterCompleted(step.course, step.chapter));
    next = states.indexOf(false);
    const finished = states.filter(Boolean).length;
    nodes.forEach((node, i) => {
      node.classList.toggle("is-done", states[i]);
      node.classList.toggle("is-next", i === next);
      choices[i].classList.toggle("is-done", states[i]);
    });
    routeRoot?.querySelector<SVGPathElement>(".route-done")?.setAttribute("stroke-dasharray", `${next < 0 ? 100 : stops[next]} 100`);
    if (progress) progress.textContent = finished ? `已学完 ${finished} / ${routeSteps.length} 站` : `${routeSteps.length} 站 · 进度记在本浏览器`;
    show(advance ? (next < 0 ? routeSteps.length - 1 : next) : selected);
  }
  updateRoute(true);
  window.addEventListener("pageshow", event => { if (event.persisted) updateRoute(true); });
  window.addEventListener("storage", event => {
    if (event.key === "agent-learning-progress-v1" || event.key === null) updateRoute(false);
  });
}
