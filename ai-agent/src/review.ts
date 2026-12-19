import { initTheme } from "./modules/theme";
import { initSeriesNav } from "./modules/series-nav";
import { initInterviewPractice, ratingsList as RATINGS, type Rating } from "./modules/interview-practice";
import { initInterviewScene } from "./modules/interview-scenes";

// 面试 QA：默认直接读答案；打开“自测”后先想再看。自评后可以只练没掌握的题。没有 JS 时页面照常显示全部答案。
initTheme();
initSeriesNav();

const STORE_KEY = "agent-qa-review-v1";
const RECALL_KEY = "agent-qa-recall-v1";

const readJson = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key: string, value: unknown): void => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 私密窗口等场景下不保存 */ }
};

// 用题目文字做键：题目顺序调整后，自评记录仍能对上。
const hashText = (text: string): string => {
  let h = 2166136261;
  for (const ch of text) { h ^= ch.codePointAt(0) ?? 0; h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
};

const slug = window.location.pathname.replace(/\/$/, "").split("/").pop()?.replace(/\.html$/, "") || "qa";
// Each category owns its progress, so a tab on another subject cannot overwrite it.
const progressKey = `${STORE_KEY}:${slug}`;
const previous = readJson<Record<string, unknown> | null>(STORE_KEY, null)?.[slug];
function readRatings(fallback: unknown): Record<string, Rating> {
  const saved = readJson<unknown>(progressKey, fallback);
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
  return Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, Rating] =>
    RATINGS.some(([value]) => value === entry[1])));
}
let ratings = readRatings(previous);
let recall = readJson<boolean>(RECALL_KEY, false);
let hideMastered = false;

type Card = { el: HTMLDetailsElement; key: string; group: HTMLElement; answer: HTMLElement | null; reveal: HTMLButtonElement | null; badge: HTMLElement };

const cards: Card[] = Array.from(document.querySelectorAll<HTMLDetailsElement>("details.atlas-topic")).map((el) => {
  const summary = el.querySelector("summary");
  const strong = summary?.querySelector("strong");
  const key = hashText(strong?.textContent?.trim() ?? "");
  const answer = el.querySelector<HTMLElement>(".qa-answer");
  const think = el.querySelector<HTMLElement>(".qa-think");
  const badge = document.createElement("span");
  badge.className = "qa-badge";
  summary?.insertBefore(badge, strong?.nextSibling ?? null);

  let reveal: HTMLButtonElement | null = null;
  if (answer && think) {
    reveal = document.createElement("button");
    reveal.type = "button";
    reveal.className = "qa-reveal";
    reveal.textContent = "想好了，看参考答案";
    think.after(reveal);
    reveal.addEventListener("click", () => {
      el.dataset.revealed = "1";
      applyRecall(card);
      answer.querySelector<HTMLElement>(".qa-anchor")?.focus({ preventScroll: true });
    });
    const anchor = answer.querySelector<HTMLElement>(".qa-anchor");
    if (anchor) anchor.tabIndex = -1;

    const rate = document.createElement("div");
    rate.className = "qa-rate";
    rate.setAttribute("role", "group");
    rate.setAttribute("aria-label", "自评");
    rate.innerHTML = `<span>和参考答案比，你答得怎样？</span>${RATINGS.map(([r, label]) => `<button type="button" data-r="${r}" aria-pressed="false">${label}</button>`).join("")}`;
    answer.append(rate);
    rate.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-r]");
      if (!button) return;
      const r = button.dataset.r as Rating;
      recordRating(card.key, r, true);
      if (card.el.hidden) {
        const next = cards.slice(cards.indexOf(card) + 1).find((item) => !item.el.hidden);
        (next?.el.querySelector("summary") ?? hideInput)?.focus();
      }
    });
  }
  const card: Card = { el, key, group: el.closest<HTMLElement>(".review-group") as HTMLElement, answer, reveal, badge };
  return card;
});

function applyRecall(card: Card): void {
  if (!card.answer || !card.reveal) return;
  const hidden = recall && card.el.dataset.revealed !== "1";
  card.answer.hidden = hidden;
  card.reveal.hidden = !hidden;
}

function paintCard(card: Card): void {
  const r = ratings[card.key];
  if (r) card.el.dataset.rating = r; else delete card.el.dataset.rating;
  card.badge.textContent = r ? RATINGS.find(([value]) => value === r)?.[1] ?? "" : "";
  card.badge.hidden = !r;
  card.el.querySelectorAll<HTMLButtonElement>(".qa-rate button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.r === r)));
}

// ---- 工具条：进度、模式与筛选 ----
const toolbar = document.createElement("div");
toolbar.id = "questions";
toolbar.className = "qa-toolbar";
toolbar.setAttribute("role", "region");
toolbar.setAttribute("aria-label", "复习进度与设置");
toolbar.innerHTML = `
  <div class="qa-progress">
    <div class="qa-progress-bar" aria-hidden="true"><span data-seg="got"></span><span data-seg="partial"></span><span data-seg="miss"></span></div>
    <p aria-live="polite"><b data-count="got">0</b> 答出来了 · <b data-count="partial">0</b> 说了一半 · <b data-count="miss">0</b> 没想到 · <b data-count="left">0</b> 还没练</p>
  </div>
  <div class="qa-switches">
    <label class="qa-switch"><input type="checkbox" data-qa-recall> 自测：先想再看答案</label>
    <label class="qa-switch"><input type="checkbox" data-qa-hide> 隐藏已答出的题</label>
    <button type="button" class="qa-reset" data-qa-reset>清空自评</button>
  </div>`;
const layout = document.querySelector(".review-layout");
layout?.before(toolbar);
const currentCase = initInterviewScene(slug);
const refreshPractice = initInterviewPractice(slug, cards, key => ratings[key], recordRating, currentCase);

const recallInput = toolbar.querySelector<HTMLInputElement>("[data-qa-recall]");
const hideInput = toolbar.querySelector<HTMLInputElement>("[data-qa-hide]");
if (recallInput) {
  recallInput.checked = recall;
  recallInput.addEventListener("change", () => {
    recall = recallInput.checked;
    writeJson(RECALL_KEY, recall);
    for (const card of cards) {
      if (recall) delete card.el.dataset.revealed;
      applyRecall(card);
    }
  });
}
hideInput?.addEventListener("change", () => { hideMastered = hideInput.checked; applyFilter(); });
toolbar.querySelector("[data-qa-reset]")?.addEventListener("click", () => {
  if (!Object.keys(ratings).length) return;
  if (!window.confirm("清空这一页的全部自评记录？")) return;
  ratings = {};
  writeJson(progressKey, ratings);
  refreshRatings();
});

function recordRating(key: string, value: Rating, toggle = false): void {
  ratings = readRatings(ratings);
  if (toggle && ratings[key] === value) delete ratings[key];
  else ratings[key] = value;
  writeJson(progressKey, ratings);
  refreshRatings();
}

function refreshRatings(): void {
  cards.forEach(paintCard);
  paintProgress();
  applyFilter();
  refreshPractice?.();
}

window.addEventListener("storage", (event) => {
  if (event.key !== progressKey && event.key !== null) return;
  ratings = readRatings({});
  refreshRatings();
});

function paintProgress(): void {
  const total = cards.length;
  const counts = { got: 0, partial: 0, miss: 0 };
  for (const card of cards) { const r = ratings[card.key]; if (r) counts[r] += 1; }
  const left = total - counts.got - counts.partial - counts.miss;
  for (const [name, value] of Object.entries({ ...counts, left })) {
    const node = toolbar.querySelector(`[data-count="${name}"]`);
    if (node) node.textContent = String(value);
  }
  for (const r of ["got", "partial", "miss"] as Rating[]) {
    const seg = toolbar.querySelector<HTMLElement>(`[data-seg="${r}"]`);
    if (seg) seg.style.inlineSize = `${total ? (counts[r] / total) * 100 : 0}%`;
  }
  // 心法总览里每题一个点
  document.querySelectorAll<HTMLElement>(".qa-meter[data-meter]").forEach((meter) => {
    const group = document.getElementById(meter.dataset.meter ?? "");
    const inGroup = cards.filter((card) => card.group === group);
    meter.innerHTML = inGroup.map((card) => `<i data-r="${ratings[card.key] ?? ""}"></i>`).join("");
  });
}

const refreshGroups: Array<() => void> = [];
function applyFilter(): void {
  for (const card of cards) card.el.hidden = hideMastered && ratings[card.key] === "got";
  document.querySelectorAll<HTMLElement>(".review-group").forEach((group) => {
    const visible = cards.some((card) => card.group === group && !card.el.hidden);
    let empty = group.querySelector<HTMLElement>(".qa-empty");
    if (!visible && !empty) {
      empty = document.createElement("p");
      empty.className = "qa-empty";
      empty.textContent = "这一条心法下的题都答出来了。";
      group.append(empty);
    }
    if (empty) empty.hidden = visible;
  });
  for (const refresh of refreshGroups) refresh();
}

cards.forEach((card) => { applyRecall(card); paintCard(card); });
paintProgress();

// ---- 目录高亮：当前阅读到哪条心法 ----
const menu = document.querySelector<HTMLElement>(".atlas-topic-index");
const links = menu ? Array.from(menu.querySelectorAll<HTMLAnchorElement>("a")) : [];
const groups = Array.from(document.querySelectorAll<HTMLElement>(".review-group"));
// A set of related questions can be read as one essay. Keep the self-test
// reveal state and each question's saved rating independent of this switch.
for (const group of groups) {
  const members = cards.filter(c => c.group === group);
  const read = document.createElement("button");
  read.type = "button";
  read.className = "qa-read-group";
  const sync = () => {
    const included = members.filter(c => !c.el.hidden);
    read.hidden = !included.length;
    const expanded = included.every(c => c.el.open);
    read.setAttribute("aria-expanded", String(expanded));
    read.textContent = expanded ? "收起本组" : "连读本组 " + included.length + " 题";
    group.classList.toggle("reading-group", expanded);
  };
  read.addEventListener("click", () => {
    const open = read.getAttribute("aria-expanded") !== "true";
    for (const c of members) if (!c.el.hidden) c.el.open = open;
    sync();
  });
  for (const c of members) c.el.addEventListener("toggle", sync);
  refreshGroups.push(sync);
  group.querySelector(".qa-principle-head > div")?.append(read);
  sync();
}
function setCurrent(id: string): void {
  for (const link of links) {
    const on = link.hash === `#${id}`;
    if (on) {
      link.setAttribute("aria-current", "location");
      if (menu && menu.scrollWidth > menu.clientWidth) {
        menu.scrollLeft += link.getBoundingClientRect().left - menu.getBoundingClientRect().left - 8;
      }
    } else {
      link.removeAttribute("aria-current");
    }
  }
}
if (groups.length && "IntersectionObserver" in window) {
  const visible = new Map<string, number>();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) visible.set(entry.target.id, entry.isIntersecting ? entry.boundingClientRect.top : Infinity);
    const current = groups.find((group) => (visible.get(group.id) ?? Infinity) !== Infinity);
    if (current) setCurrent(current.id);
  }, { rootMargin: "-110px 0px -55% 0px" });
  groups.forEach((group) => observer.observe(group));
}
if (groups[0]) setCurrent(window.location.hash.slice(1) || groups[0].id);
