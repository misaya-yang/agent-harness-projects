// 技术专题共用的交互件。每个函数都只增强已经写在 HTML 里的静态内容：
// JS 失效时题目、初始读数和说明仍然可读。
import { initNavMenu } from "./navmenu";
import { initReveal } from "./reveal";
import { initSeriesNav } from "./series-nav";
import { initChapterReader } from "./chapter-reader";
import { initTheme } from "./theme";
import { initHeroPause } from "./hero-pause";

export const qs = <T extends Element>(root: ParentNode, selector: string): T | null => root.querySelector<T>(selector);
export const qsa = <T extends Element>(root: ParentNode, selector: string): T[] => Array.from(root.querySelectorAll<T>(selector));

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (value: unknown): string => String(value).replace(/[&<>"']/g, (ch) => escapes[ch]);

/** 固定小数位并去掉多余的 0：fmt(0.1250, 3) → "0.125"。 */
export function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return Number(value.toFixed(digits)).toLocaleString("en-US", { maximumFractionDigits: digits });
}
/** 百分比：pct(0.4567) → "45.7%"。 */
export const pct = (value: number, digits = 1): string => `${fmt(value * 100, digits)}%`;
/** token / 金额等大数：compact(12800) → "12.8k"。 */
export function compact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${fmt(value / 1e6, 2)}M`;
  if (abs >= 1e3) return `${fmt(value / 1e3, 1)}k`;
  return fmt(value, 0);
}

export type Detail = { title: string; body: string; status?: string; label?: string };

/**
 * 按钮选择题：root 内的 [data-key] 按钮切换 [data-detail] 中的解释。
 * body 可以包含受信任的 HTML（只来自课程源码）。
 */
export function initChoiceDetail(selector: string, data: Record<string, Detail>, label = "WHY"): void {
  const root = document.querySelector(selector); if (!root) return;
  const detail = qs<HTMLElement>(root, "[data-detail]"); const status = qs<HTMLElement>(root, "[data-status]");
  const buttons = qsa<HTMLButtonElement>(root, "[data-key]");
  buttons.forEach((button) => button.addEventListener("click", () => {
    const item = data[button.dataset.key ?? ""]; if (!item || !detail) return;
    buttons.forEach((candidate) => candidate.setAttribute("aria-pressed", String(candidate === button)));
    detail.innerHTML = `<span class="label-mono">${esc(item.label ?? label)}</span><h3>${item.title}</h3><p>${item.body}</p>`;
    if (status) status.textContent = item.status ?? button.textContent ?? "selected";
  }));
}

export type StepEvent = { event: string; note: string; kind?: "sys" | "model" | "tool" | "warn" | "ok" };

/**
 * 步进机：root 内的 [data-steps] li 与 steps 一一对应。
 * 需要 [data-run]、[data-step]、[data-reset] 按钮，以及 [data-log]、[data-note]、[data-phase]、[data-led]。
 */
export function initStepper(selector: string, steps: StepEvent[], intro: string): void {
  const root = document.querySelector(selector); if (!root) return;
  const items = qsa<HTMLElement>(root, "[data-steps] li");
  const log = qs<HTMLElement>(root, "[data-log]"); const note = qs<HTMLElement>(root, "[data-note]");
  const phase = qs<HTMLElement>(root, "[data-phase]"); const led = qs<HTMLElement>(root, "[data-led]");
  let index = -1; let timer = 0;
  const last = steps.length - 1;
  const draw = () => {
    items.forEach((item, i) => { item.classList.toggle("is-now", i === index); item.classList.toggle("is-done", i < index); });
    if (index >= 0) {
      const step = steps[index];
      log?.insertAdjacentHTML("beforeend", `<span class="ev"><span class="t">${String(index + 1).padStart(2, "0")}</span> <span class="k-${step.kind ?? "sys"}">${esc(step.event)}</span></span>`);
      if (log) log.scrollTop = log.scrollHeight;
      if (note) note.textContent = step.note;
    }
    if (phase) phase.textContent = index < 0 ? "idle" : index === last ? "done" : `step ${index + 1}/${steps.length}`;
    led?.classList.toggle("is-run", index >= 0 && index < last);
    led?.classList.toggle("is-done", index === last);
  };
  const reset = () => { clearInterval(timer); index = -1; if (log) log.innerHTML = ""; if (note) note.textContent = intro; draw(); };
  const step = () => { if (index < last) { index += 1; draw(); } else clearInterval(timer); };
  qs<HTMLButtonElement>(root, "[data-step]")?.addEventListener("click", () => { clearInterval(timer); step(); });
  qs<HTMLButtonElement>(root, "[data-run]")?.addEventListener("click", () => {
    clearInterval(timer); if (index === last) reset(); step();
    timer = window.setInterval(step, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 900 : 560);
  });
  qs<HTMLButtonElement>(root, "[data-reset]")?.addEventListener("click", reset);
  window.addEventListener("pagehide", () => clearInterval(timer), { once: true });
}

export type CalcValues = Record<string, number>;
export type CalcResult = {
  /** 写入 [data-out="name"] 的文字。 */
  outputs?: Record<string, string>;
  /** 整块替换 [data-view] 的受信任 HTML（例如 SVG 或表格）。 */
  view?: string;
  /** 写入 [data-note] 的解读。 */
  note?: string;
  status?: string;
  /** "ok" / "warn" / "deny" 会写到 root 的 data-verdict 上，供样式着色。 */
  verdict?: "ok" | "warn" | "deny";
};

/**
 * 参数实验：root 内带 data-var 的 input[type=range|number]、select 或 radio/checkbox 组构成参数；
 * 每次变化调用 compute，并把结果写回。滑杆旁的 [data-show="name"] 自动显示当前值。
 * [data-preset] 按钮可以一次设定多个参数，格式为 data-preset='{"k":5,"rrf":60}'。
 */
export function initCalculator(selector: string, compute: (values: CalcValues) => CalcResult, formatters: Record<string, (value: number) => string> = {}): void {
  const root = document.querySelector<HTMLElement>(selector); if (!root) return;
  const inputs = qsa<HTMLInputElement | HTMLSelectElement>(root, "[data-var]");
  const read = (): CalcValues => {
    const values: CalcValues = {};
    for (const input of inputs) {
      const name = input.dataset.var!;
      if (input instanceof HTMLInputElement && (input.type === "radio")) { if (input.checked) values[name] = Number(input.value); continue; }
      if (input instanceof HTMLInputElement && input.type === "checkbox") { values[name] = input.checked ? 1 : 0; continue; }
      values[name] = Number(input.value);
    }
    return values;
  };
  const render = () => {
    const values = read();
    for (const [name, value] of Object.entries(values)) {
      qsa<HTMLElement>(root, `[data-show="${name}"]`).forEach((el) => { el.textContent = formatters[name] ? formatters[name](value) : fmt(value, 2); });
    }
    const result = compute(values);
    for (const [name, text] of Object.entries(result.outputs ?? {})) qsa<HTMLElement>(root, `[data-out="${name}"]`).forEach((el) => { el.textContent = text; });
    const view = qs<HTMLElement>(root, "[data-view]"); if (view && result.view !== undefined) view.innerHTML = result.view;
    const note = qs<HTMLElement>(root, "[data-note]"); if (note && result.note !== undefined) note.textContent = result.note;
    const status = qs<HTMLElement>(root, "[data-status]"); if (status && result.status !== undefined) status.textContent = result.status;
    if (result.verdict) root.dataset.verdict = result.verdict; else delete root.dataset.verdict;
  };
  inputs.forEach((input) => input.addEventListener("input", render));
  inputs.forEach((input) => input.addEventListener("change", render));
  qsa<HTMLButtonElement>(root, "[data-preset]").forEach((button) => button.addEventListener("click", () => {
    let preset: Record<string, number> = {};
    try { preset = JSON.parse(button.dataset.preset ?? "{}"); } catch { return; }
    for (const input of inputs) {
      const name = input.dataset.var!; if (!(name in preset)) continue;
      if (input instanceof HTMLInputElement && input.type === "radio") input.checked = Number(input.value) === preset[name];
      else if (input instanceof HTMLInputElement && input.type === "checkbox") input.checked = Boolean(preset[name]);
      else input.value = String(preset[name]);
    }
    qsa<HTMLButtonElement>(root, "[data-preset]").forEach((candidate) => candidate.setAttribute("aria-pressed", String(candidate === button)));
    render();
  }));
  render();
}

/** 横向条形图（SVG 字符串），rows 的 value 已按同一单位给出。 */
export function barsSvg(rows: Array<{ label: string; value: number; tone?: "accent" | "mute" | "ok" | "deny"; text?: string }>, max = Math.max(...rows.map((row) => row.value), 1)): string {
  // 标签单独占一行、条形下方跟数值：长标签不再挤出左边。条形长度给最长的数值留出位置。
  // 宽 360 单位：窄屏缩放后字仍有约 10px，宽屏由 CSS 限制最大宽度。
  const width = 360; const rowH = 40; const fs = 12;
  const textW = (s: string) => [...s].reduce((sum, ch) => sum + (/[⺀-￿]/.test(ch) ? fs : fs * 0.62), 0);
  const valueW = Math.min(width * 0.55, Math.max(...rows.map((row) => textW(row.text ?? fmt(row.value, 2)))) + 10);
  const barW = width - valueW;
  const body = rows.map((row, i) => {
    const w = Math.max(2, (row.value / max) * barW); const y = i * rowH;
    return `<g transform="translate(0 ${y})"><text class="bar-label" x="0" y="13">${esc(row.label)}</text><rect class="bar bar-${row.tone ?? "accent"}" x="0" y="19" width="${fmt(w, 1)}" height="12" rx="3"/><text class="bar-value" x="${fmt(w + 6, 1)}" y="29.5">${esc(row.text ?? fmt(row.value, 2))}</text></g>`;
  }).join("");
  return `<svg class="topic-bars" viewBox="0 0 ${width} ${rows.length * rowH}" role="img" aria-label="${esc(rows.map((row) => `${row.label} ${row.text ?? fmt(row.value, 2)}`).join("，"))}">${body}</svg>`;
}

/** 每个专题页面的统一入口：主题、导航、渐显、Hero 暂停与按章节懒启动的实验。 */
export function bootTopic(experiments: Record<string, () => void>): void {
  const boot = () => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    initTheme();
    initSeriesNav();
    initReveal(reduced.matches);
    initNavMenu();
    initHeroPause();
    initChapterReader(experiments);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true }); else boot();
}
