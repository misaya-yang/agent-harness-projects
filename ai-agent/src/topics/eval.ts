import { clearPresetOnEdit } from "./play-presets";
import { bootTopic, initCalculator, initChoiceDetail, initStepper, barsSvg, fmt, pct, compact, esc } from "../modules/topic-kit";
import type { CalcResult, CalcValues, Detail, StepEvent } from "../modules/topic-kit";

// Agent 评测专题的实验。参数实验的 compute 都是纯函数，页面里的初始读数由同一组函数预先算出。
type Lab = { id: string; compute: (v: CalcValues) => CalcResult; formats?: Record<string, (x: number) => string> };

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
const range = (from: number, to: number, steps: number): number[] => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
const pts = (x: number): string => `±${fmt(x * 100, 1)} 点`;

/** 标准正态分布函数，Abramowitz–Stegun 7.1.26 近似（误差约 1e-7）。 */
export function phi(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}
const twoSided = (z: number): number => 2 * (1 - phi(Math.abs(z)));
const pval = (p: number): string => (p < 0.001 ? "< 0.001" : fmt(p, 3));

/** 简单折线图：x、y 都是线性轴。 */
function plot(opts: {
  series: Array<{ points: Array<[number, number]>; cls: "line-accent" | "line-mute" }>;
  x: [number, number]; y: [number, number]; xTicks: number[]; yTicks: number[];
  xFmt: (x: number) => string; yFmt: (y: number) => string; xLabel: string; aria: string;
  marker?: [number, number];
}): string {
  const W = 520, H = 230, L = 46, R = 14, T = 12, B = 36;
  const sx = (x: number) => L + ((x - opts.x[0]) / (opts.x[1] - opts.x[0])) * (W - L - R);
  const sy = (y: number) => T + (1 - (clamp(y, opts.y[0], opts.y[1]) - opts.y[0]) / (opts.y[1] - opts.y[0])) * (H - T - B);
  const grid = opts.yTicks.map((y) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${fmt(sy(y), 1)}" y2="${fmt(sy(y), 1)}"/><text class="tick" x="${L - 6}" y="${fmt(sy(y) + 4, 1)}" text-anchor="end">${esc(opts.yFmt(y))}</text>`).join("");
  const ticks = opts.xTicks.map((x) => `<text class="tick" x="${fmt(sx(x), 1)}" y="${H - B + 16}" text-anchor="${sx(x) > W - R - 24 ? "end" : "middle"}">${esc(opts.xFmt(x))}</text>`).join("");
  const lines = opts.series.map((s) => `<polyline class="${s.cls}" points="${s.points.map(([x, y]) => `${fmt(sx(x), 1)},${fmt(sy(y), 1)}`).join(" ")}"/>`).join("");
  const m = opts.marker ? `<circle class="mark-accent" cx="${fmt(sx(opts.marker[0]), 1)}" cy="${fmt(sy(opts.marker[1]), 1)}" r="5"/>` : "";
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.aria)}"><line class="axis" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>${grid}${ticks}${lines}${m}<text class="label" x="${W - R}" y="${H - 4}" text-anchor="end">${esc(opts.xLabel)}</text></svg>`;
}

/* ---------- 02 数据集：置信区间与所需题量 ---------- */
export function wilson(p: number, n: number, z: number): [number, number] {
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [center - half, center + half];
}
function ciLab(v: CalcValues): CalcResult {
  const wald = v.z * Math.sqrt((v.p * (1 - v.p)) / v.n);
  const [lo, hi] = wilson(v.p, v.n, v.z);
  const need = Math.ceil((v.z * v.z * v.p * (1 - v.p)) / (v.e * v.e));
  const ns = Math.max(1, Math.round(v.n * 0.1));
  const stratum = v.z * Math.sqrt((v.p * (1 - v.p)) / ns);
  const xs = range(10, 2000, 60);
  const view = plot({
    series: [
      { points: xs.map((x) => [x, v.z * Math.sqrt((v.p * (1 - v.p)) / x)]), cls: "line-accent" },
      { points: [[10, v.e], [2000, v.e]], cls: "line-mute" },
    ],
    x: [10, 2000], y: [0, 0.3], xTicks: [10, 500, 1000, 1500, 2000], yTicks: [0, 0.1, 0.2, 0.3],
    xFmt: (x) => fmt(x, 0), yFmt: (y) => `±${fmt(y * 100, 0)}`, xLabel: "题数 n（实线：半宽；虚线：目标误差）", aria: "置信区间半宽随题数变化",
    marker: [v.n, wald],
  });
  const note = wald <= v.e
    ? `${v.n} 题时半宽 ${pts(wald)}，已达到目标 ${pts(v.e)}。但只占 10% 的子场景只有约 ${ns} 题，半宽 ${pts(stratum)}，分场景的结论仍要谨慎。`
    : `${v.n} 题时半宽 ${pts(wald)}，比目标（${pts(v.e)}）宽。要达到目标约需 ${compact(need)} 题；半宽随 1/√n 缩小，题数翻 4 倍误差才减半。`;
  return {
    outputs: { wald: pts(wald), wilson: `[${pct(lo)}, ${pct(hi)}]`, need: compact(need), stratum: pts(stratum) },
    view, note, status: `n = ${v.n} · p = ${pct(v.p, 0)}`,
    verdict: wald <= v.e ? "ok" : wald <= 2 * v.e ? "warn" : "deny",
  };
}

/* ---------- 04 LLM 评审：与人工标签的一致性 ---------- */
export function agreement(tp: number, fn: number, fp: number, tn: number) {
  const n = tp + fn + fp + tn || 1;
  const po = (tp + tn) / n;
  const human = (tp + fn) / n; const judge = (tp + fp) / n;
  const pe = human * judge + (1 - human) * (1 - judge);
  const kappa = pe === 1 ? 0 : (po - pe) / (1 - pe);
  const tpr = tp + fn ? tp / (tp + fn) : 0; const tnr = tn + fp ? tn / (tn + fp) : 0;
  const j = tpr + tnr - 1;
  const corrected = j > 0 ? clamp((judge - (1 - tnr)) / j, 0, 1) : NaN;
  return { n, po, human, judge, pe, kappa, tpr, tnr, j, corrected };
}
function judgeLab(v: CalcValues): CalcResult {
  const a = agreement(v.tp, v.fn, v.fp, v.tn);
  const table = `<div class="table-wrap"><table class="mini-table"><thead><tr><th></th><th class="num">评审：通过</th><th class="num">评审：不通过</th></tr></thead><tbody><tr><td>人工：通过</td><td class="num">${v.tp}</td><td class="num">${v.fn}</td></tr><tr><td>人工：不通过</td><td class="num">${v.fp}</td><td class="num">${v.tn}</td></tr></tbody></table></div>`;
  const bars = barsSvg([
    { label: "一致率", value: a.po, tone: "mute", text: pct(a.po) },
    { label: "Cohen's κ", value: Math.max(0, a.kappa), tone: a.kappa >= 0.6 ? "ok" : a.kappa >= 0.4 ? "accent" : "deny", text: fmt(a.kappa, 3) },
    { label: "TPR 真通过判对", value: a.tpr, tone: "accent", text: pct(a.tpr) },
    { label: "TNR 真失败判对", value: a.tnr, tone: a.tnr < 0.7 ? "deny" : "accent", text: pct(a.tnr) },
  ], 1);
  const bias = a.judge - a.human;
  const note = a.j <= 0
    ? "TPR + TNR ≤ 1：这个评审和抛硬币没有区别，它的分数不携带任何信息。"
    : `评审给出 ${pct(a.judge)} 的通过率，人工是 ${pct(a.human)}，${bias >= 0 ? "偏宽" : "偏严"} ${fmt(Math.abs(bias) * 100, 1)} 个点。用 TPR、TNR 反推的真实通过率约 ${pct(a.corrected)}。真实提升 5 个点，在这个评审眼里只显示 ${fmt(5 * a.j, 1)} 个点。`;
  return {
    outputs: { po: pct(a.po), kappa: fmt(a.kappa, 3), tpr: pct(a.tpr), tnr: pct(a.tnr), rates: `${pct(a.judge, 0)} / ${pct(a.human, 0)}`, j: fmt(a.j, 3) },
    view: table + bars, note, status: `${a.n} 条对照`,
    verdict: a.kappa >= 0.6 ? "ok" : a.kappa >= 0.4 ? "warn" : "deny",
  };
}

/* ---------- 05 统计：pass@k 与 pass^k ---------- */
function passLab(v: CalcValues): CalcResult {
  const spread = Math.min(v.s, v.p, 1 - v.p);
  const ps = [v.p + spread, v.p - spread];
  const at = (k: number) => 1 - ps.reduce((s, p) => s + (1 - p) ** k, 0) / ps.length;
  const hat = (k: number) => ps.reduce((s, p) => s + p ** k, 0) / ps.length;
  const k = Math.round(v.k);
  let k50 = 0; for (let i = 1; i <= 100; i++) if (hat(i) < 0.5) { k50 = i; break; }
  const xs = Array.from({ length: 20 }, (_, i) => i + 1);
  const view = plot({
    series: [
      { points: xs.map((x) => [x, at(x)]), cls: "line-mute" },
      { points: xs.map((x) => [x, hat(x)]), cls: "line-accent" },
    ],
    x: [1, 20], y: [0, 1], xTicks: [1, 5, 10, 15, 20], yTicks: [0, 0.25, 0.5, 0.75, 1],
    xFmt: (x) => fmt(x, 0), yFmt: (y) => pct(y, 0), xLabel: "试验次数 k（虚线 pass@k，实线 pass^k）", aria: "pass@k 与 pass^k 随 k 变化",
    marker: [k, hat(k)],
  });
  const naive = v.p ** k;
  const note = v.s > 0
    ? `${spread < v.s - 1e-10 ? `为了让两组概率都在 0 到 1 之间，实际取 ${pts(spread)}。` : ""}两半题目的单次成功率分别是 ${pct(ps[0], 0)} 和 ${pct(ps[1], 0)}，平均仍是 ${pct(v.p, 0)}。pass^${k} = ${pct(hat(k))}。${k === 1 ? "只试一次，平均值就够了。" : `按平均值直接算是 ${pct(naive)}。先逐题求幂再平均，能保留不同题目的难度差异。`}`
    : `每题单次成功率 ${pct(v.p, 0)}：至少成功一次的 pass@${k} = ${pct(at(k))}，${k} 次全成功的 pass^${k} = ${pct(hat(k))}。${k50 ? `k = ${k50} 时 pass^k 跌破 50%。` : ""}`;
  return {
    outputs: { at: pct(at(k)), hat: pct(hat(k)), k50: k50 ? `k = ${k50}` : "> 100", gap: `${fmt((at(k) - hat(k)) * 100, 1)} 点` },
    view, note, status: `p = ${pct(v.p, 0)} · k = ${k}`,
    verdict: hat(k) >= 0.8 ? "ok" : hat(k) >= 0.5 ? "warn" : "deny",
  };
}

/* ---------- 05 统计：配对与非配对比较 ---------- */
const Z_A = 1.96, Z_B = 0.8416;
// 分歧不多时直接累加两侧尾概率，避免把 4 比 0 近似成显著。
function exactPairP(b: number, c: number): number {
  const m = b + c;
  let term = 2 ** -m, sum = term;
  for (let i = 1; i <= Math.min(b, c); i++) {
    term *= (m - i + 1) / i;
    sum += term;
  }
  return Math.min(1, 2 * sum);
}
export function compare(n: number, pa: number, pb: number, d: number) {
  const oldPass = Math.round(n * pa), newPass = Math.round(n * pb), net = newPass - oldPass;
  const delta = net / n;
  const pbar = (oldPass + newPass) / (2 * n);
  const zU = delta / Math.sqrt((pbar * (1 - pbar) * 2) / n);
  // b + c 接近 d·n，c − b 必须等于净增。四格表里不能有负数或半道题。
  const b = clamp(Math.round((d * n - net) / 2), Math.max(0, -net), Math.min(oldPass, n - newPass));
  const c = b + net, both = oldPass - b, neither = n - oldPass - c;
  const m = b + c, psi = m / n;
  const zP = m > 0 ? (c - b) / Math.sqrt(m) : 0;
  const exact = m < 25;
  const nU = delta ? Math.ceil(((Z_A + Z_B) ** 2 * 2 * pbar * (1 - pbar)) / delta ** 2) : Infinity;
  const nP = delta ? Math.ceil((Z_A * Math.sqrt(psi) + Z_B * Math.sqrt(psi - delta ** 2)) ** 2 / delta ** 2) : Infinity;
  return { delta, zU, pU: twoSided(zU), zP, pP: exact ? exactPairP(b, c) : twoSided(zP), exact, b, c, both, neither, nU, nP, psi };
}

function pairedGrid({ both, b, c, neither }: ReturnType<typeof compare>): string {
  const n = both + b + c + neither;
  const cols = Math.ceil(Math.sqrt(2 * n));
  const groups = [
    { count: both, cls: "both", label: "都过", mark: "●", path: "m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" },
    { count: b, cls: "lost", label: "仅旧版", mark: "−", path: "m-4 0h8" },
    { count: c, cls: "won", label: "仅新版", mark: "+", path: "m-4 0h8m-4 -4v8" },
    { count: neither, cls: "neither", label: "都没过", mark: "○", path: "m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" },
  ];
  let i = 0;
  const paths = groups.map(group => {
    let d = "";
    for (let j = 0; j < group.count; j++, i++) d += `M${(i % cols) * 12 + 6} ${Math.floor(i / cols) * 12 + 6}${group.path}`;
    return d ? `<path class="${group.cls}" d="${d}"/>` : "";
  }).join("");
  const legend = groups.map(g => `<span class="${g.cls}">${g.mark} ${g.label} ${g.count}</span>`).join("");
  return `<div class="paired-questions"><p>一格一题 · 旧版过 ${both + b} 题，新版过 ${both + c} 题</p>
    <svg aria-hidden="true" viewBox="0 0 ${cols * 12} ${Math.ceil(n / cols) * 12}">${paths}</svg>
    <div>${legend}</div></div>`;
}

export function diffLab(v: CalcValues): CalcResult {
  const r = compare(v.n, v.pa, v.pb, v.d);
  const finite = Number.isFinite(r.nU);
  const view = pairedGrid(r) + (finite ? barsSvg([
    { label: "当前题数", value: v.n, tone: "mute", text: compact(v.n) },
    { label: "配对所需", value: r.nP, tone: "accent", text: compact(r.nP) },
    { label: "非配对所需", value: r.nU, tone: "deny", text: compact(r.nU) },
  ]) : "");
  const adjusted = Math.abs(r.psi - v.d) > 1e-10 ? `按两版通过题数，可行的分歧比例已调整到 ${pct(r.psi, 2)}。` : "";
  const note = adjusted + (!r.psi ? "两版逐题结果完全相同。这批题没有可供配对检验的分歧。"
    : `新版救回 ${r.c} 题，又丢了 ${r.b} 题。总分${!finite ? "持平" : `净${r.delta > 0 ? "增" : "减"} ${Math.abs(r.c - r.b)} 题`}，却有 ${r.b + r.c} 题换了结果。配对检验只看这些分歧，用${r.exact ? "双侧精确二项检验" : "未校正的 McNemar 正态近似"}。${r.b ? "上线前，挑几道标着减号的题回放，看看丢掉的是哪类能力。" : ""}`);
  return {
    outputs: { delta: `${r.delta >= 0 ? "+" : ""}${fmt(r.delta * 100, 2)} 点`, pU: pval(r.pU), pP: r.psi ? pval(r.pP) : "—", nP: finite ? compact(r.nP) : "—", nU: finite ? compact(r.nU) : "—", changed: fmt(r.b + r.c, 0) },
    view, note, status: `n = ${v.n} · 不一致 ${pct(r.psi, 2)}`,
    verdict: !finite ? "warn" : r.pP < 0.05 ? "ok" : r.pP < 0.2 ? "warn" : "deny",
  };
}

/* ---------- 07 轨迹分析：标注失败轨迹并做帕累托 ---------- */
const categories = ["未分类", "工具误用", "过早停止", "虚报成功", "循环", "计划错误", "评分器 / 环境"];
const traces = [
  { size: 9, ref: 1, why: "第一个错误是参数：年份写错，后面的“没有航班”只是它的后果。" },
  { size: 5, ref: 3, why: "回复说已取消，轨迹里却没有取消调用。" },
  { size: 4, ref: 4, why: "同一调用、同一参数、同一结果重复 6 次。" },
  { size: 8, ref: 2, why: "用户的第二个诉求还没处理就结束了对话。" },
  { size: 3, ref: 5, why: "每个调用都成功，但先退款后验证，顺序违反政策。" },
  { size: 3, ref: 3, why: "工具返回 500，回复却说成功：第一个错误是对结果的虚假陈述。" },
  { size: 2, ref: 6, why: "参考答案写错了票数：这是评分器问题，不该算作 Agent 失败。" },
  { size: 6, ref: 1, why: "把邮编填进了城市字段。" },
];
function tracesLab(v: CalcValues): CalcResult {
  const labels = traces.map((_, i) => Math.round(v[`t${i + 1}`] ?? 0));
  const show = Boolean(v.ref);
  const use = show ? traces.map((t) => t.ref) : labels;
  const total = traces.reduce((s, t) => s + t.size, 0);
  const counts = new Map<number, number>();
  use.forEach((c, i) => counts.set(c, (counts.get(c) ?? 0) + traces[i].size));
  const sorted = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  let cum = 0;
  const rows = sorted.map(([c, n]) => { cum += n; return `<tr class="${c === sorted[0][0] && c !== 0 ? "is-hit" : ""}"><td>${esc(categories[c])}</td><td class="num">${n}</td><td class="num">${pct(n / total, 0)}</td><td class="num">${pct(cum / total, 0)}</td></tr>`; }).join("");
  const labeled = labels.filter((c) => c > 0).length;
  const agree = labels.filter((c, i) => c === traces[i].ref).length;
  const mismatches = show ? traces.map((t, i) => ({ t, i, mine: labels[i] })).filter((x) => x.mine !== x.t.ref) : [];
  const miss = mismatches.length ? `<div class="table-wrap"><table class="mini-table"><thead><tr><th>轨迹</th><th>你的标注</th><th>参考</th><th>依据</th></tr></thead><tbody>${mismatches.map(({ t, i, mine }) => `<tr><td>#${i + 1}</td><td>${esc(categories[mine])}</td><td>${esc(categories[t.ref])}</td><td>${esc(t.why)}</td></tr>`).join("")}</tbody></table></div>` : "";
  const view = `<div class="table-wrap"><table class="mini-table"><caption class="label-mono">${show ? "参考标注" : "你的标注"} · 共 ${total} 条失败</caption><thead><tr><th>类别</th><th class="num">条数</th><th class="num">占比</th><th class="num">累计</th></tr></thead><tbody>${rows}</tbody></table></div>${miss}`;
  const top = sorted[0];
  const top2 = sorted.filter(([c]) => c !== 0).slice(0, 2).reduce((s, [, n]) => s + n, 0);
  const note = !show && labeled === 0
    ? "先为每条轨迹选出“第一个出错步骤”的类别。每条代表一组相似失败，括号里是这组的条数。"
    : show
      ? `参考标注下，前两类占 ${pct(top2 / total, 1)}。你的标注与参考一致 ${agree} / 8；不一致的几条看“依据”列，多数分歧来自把后果当成了原因。`
      : `已标注 ${labeled} / 8。按你的标注，最大的一类是“${categories[top[0]]}”，${top[1]} 条；前两类合计 ${pct(top2 / total, 1)}。勾选“对照参考标注”核对。`;
  return {
    outputs: { labeled: `${labeled} / 8`, agree: show ? `${agree} / 8` : "—", top: top[0] === 0 ? "未分类" : `${categories[top[0]]} ${top[1]}`, top2: top2 ? pct(top2 / total, 1) : "—" },
    view, note, status: show ? "参考标注" : `${labeled} / 8 已标注`,
    verdict: show ? (agree >= 7 ? "ok" : agree >= 4 ? "warn" : "deny") : undefined,
  };
}

/* ---------- 08 线上闭环：A/B 样本量 ---------- */
export function abSampleSize(p: number, delta: number, za: number, zb: number): number {
  return Math.ceil(((za + zb) ** 2 * 2 * p * (1 - p)) / (delta * delta));
}
function abLab(v: CalcValues): CalcResult {
  const n = abSampleSize(v.p, v.delta, v.za, v.zb);
  const perDay = v.traffic * Math.min(v.share, 1 - v.share);
  const days = n / perDay;
  const weeks = Math.ceil(days / 7) * 7;
  const deltas = [0.01, 0.02, 0.03, 0.05, 0.1];
  const view = barsSvg(deltas.map((d) => {
    const nd = abSampleSize(v.p, d, v.za, v.zb);
    return { label: `检出 ${fmt(d * 100, 0)} 个点`, value: nd, tone: (Math.abs(d - v.delta) < 1e-9 ? "accent" : "mute") as "accent" | "mute", text: `${compact(nd)} · ${fmt(nd / perDay, 1)} 天` };
  }));
  const note = days > 28
    ? `每组需要 ${compact(n)} 次会话，按当前流量要 ${fmt(days, 1)} 天。要么接受只检出更大的差，要么把更多流量分给实验组，要么换一个方差更小的指标。`
    : `每组需要 ${compact(n)} 次会话，约 ${fmt(days, 1)} 天。建议跑满 ${weeks} 天，覆盖完整的星期周期。样本量提前定好，不要一看到显著就提前停。`;
  return {
    outputs: { n: compact(n), total: compact(2 * n), days: `${fmt(days, 1)} 天`, weeks: `${weeks} 天` },
    view, note, status: `基线 ${pct(v.p, 0)} · 检出 ${fmt(v.delta * 100, 1)} 点`,
    verdict: days <= 14 ? "ok" : days <= 28 ? "warn" : "deny",
  };
}

export const labs: Lab[] = [
  { id: "#ev-ci", compute: ciLab, formats: { n: (x) => fmt(x, 0), p: (x) => pct(x, 0), e: (x) => pts(x) } },
  { id: "#ev-judge", compute: judgeLab, formats: { tp: (x) => fmt(x, 0), fn: (x) => fmt(x, 0), fp: (x) => fmt(x, 0), tn: (x) => fmt(x, 0) } },
  { id: "#ev-passk", compute: passLab, formats: { p: (x) => pct(x, 0), k: (x) => fmt(x, 0), s: (x) => `±${fmt(x * 100, 0)} 点` } },
  { id: "#ev-diff", compute: diffLab, formats: { n: (x) => fmt(x, 0), pa: (x) => pct(x, 0), pb: (x) => pct(x, 0), d: (x) => pct(x, 0) } },
  { id: "#ev-traces", compute: tracesLab },
  { id: "#ev-ab", compute: abLab, formats: { p: (x) => pct(x, 0), delta: (x) => `${fmt(x * 100, 1)} 点`, traffic: (x) => compact(x), share: (x) => pct(x, 0) } },
];
const lab = (id: string): void => { const found = labs.find((item) => item.id === id); if (found) initCalculator(found.id, found.compute, found.formats); };

/* ---------- 01 评测对象：一条用例该评哪一层 ---------- */
const evalUnits: Record<string, Detail> = {
  toolchoice: {
    title: "单步：给定状态，下一步该调用什么",
    body: "固定对话和工具结果，只问下一步：用户说“改收货地址”，第一步应查订单而不是直接改。单步评测便宜、定位精确，适合做回归；缺点是会误判合理的替代路径，比如先问清楚订单号也说得通。",
    status: "step · 代码断言",
  },
  verify: {
    title: "轨迹：退款前是否先验证了身份",
    body: "最终状态可能正确（退款到账），过程却违反政策。用代码检查轨迹：<code>verify_identity</code> 的成功结果出现在 <code>issue_refund</code> 之前。这是硬约束，一票否决，属于回归集。",
    status: "trajectory · 策略检查",
  },
  steps: {
    title: "轨迹效率：30 步以内完成",
    body: "步数、token、耗时可以从轨迹直接统计。它适合作约束或次要指标；把它当主要目标，Agent 会学会过早结束。",
    status: "trajectory · 统计",
  },
  booking: {
    title: "最终状态：数据库里有一条正确的预订",
    body: "不读 Agent 的回复，只查环境：航班、日期、乘客、票数都对，且没有重复扣款。Agent 说“已为您预订”而数据库里没有，就是失败。",
    status: "outcome · 状态检查",
  },
  tests: {
    title: "最终状态：修复后测试全部通过",
    body: "在 issue 对应的代码快照上应用 Agent 的补丁，运行原本失败、修复后应通过的测试，再运行原本就通过的测试，确认没有改坏别处。SWE-bench 用的就是这种判定。",
    status: "outcome · 单元测试",
  },
  tone: {
    title: "单次输出质量：回复语气是否得体",
    body: "没有可执行的判定，交给模型评审，配一份二元 rubric（是否推卸责任、是否承诺做不到的事）。评审要先和人工标签对齐，见第 4 章。",
    status: "output · 模型评审",
  },
  legacy: {
    title: "回归集：旧版本能解决的 50 个工单",
    body: "能力评测的通过率应从低处起步，留出改进空间；回归评测的通过率应接近 100%，任何下降都要解释。能力集里稳定通过的题，可以“毕业”进回归集。",
    status: "regression · 每次改动必跑",
  },
  recontact: {
    title: "端到端：上线后 7 天内重复来电率",
    body: "最贴近用户结果，但只能在线上测，延迟一周才有数，还受季节和流量构成影响。它用来验证离线评测有没有测对东西，不能替代离线评测。",
    status: "end-to-end · 线上指标",
  },
};

/* ---------- 03 评分器：用例 → 评分器 → 失败方式 ---------- */
const graderChoice: Record<string, Detail> = {
  number: {
    title: "数值答案：先解析，再比较",
    body: "把“1,200 元”“1200元”“一千二百元”解析成数值 1200，再按容差比较（如 ±0.5%）。直接比字符串会误判；容差过宽会放过错误。单位不同的答案要先换算。",
    status: "code · 归一化匹配",
  },
  bugfix: {
    title: "修 bug：隐藏测试 + 原有测试",
    body: "用 Agent 看不到的测试判定修复，同时跑原有测试防止改坏别处。主要失败方式是 Agent 修改或跳过测试、只针对测试打补丁。对策：从原始快照恢复测试文件后再运行，并检查补丁是否触碰测试目录。",
    status: "code · 单元测试",
  },
  booking: {
    title: "订机票：查状态，不读回复",
    body: "查询预订表：航班、日期、乘客、票数正确，没有重复扣款。只看回复文本，会把“虚报成功”判成通过。",
    status: "code · 最终状态",
  },
  sql: {
    title: "写 SQL：比较执行结果",
    body: "在固定数据库上执行，比较结果集（忽略行序）。比 SQL 文本会误判等价写法；只在一份数据上比较，可能偶然相同，所以要准备几份测试数据，其中包括边界情况。",
    status: "code · 执行比对",
  },
  tone: {
    title: "客服语气：模型评审 + 二元 rubric",
    body: "每条标准单独判断通过与否：是否道歉得当，是否推卸责任，是否承诺做不到的事。主要风险是长度偏差和评审漂移；上线前和人工标签对齐，报告 κ。",
    status: "model · rubric",
  },
  research: {
    title: "研究报告：rubric 评审 + 抽样人工",
    body: "Anthropic 的多 Agent 研究系统用一个评审调用，按事实准确、引用准确、完整、来源质量、工具效率给出 0–1 分和通过与否。评审无法自己核实事实，要配合引用校验，并定期抽样给人看。",
    status: "model + human",
  },
  multistep: {
    title: "多步退款：分项得分 + 一票否决",
    body: "验证身份、找到订单、发起退款各是一个状态检查，按权重给部分分，团队能看到“卡在哪一步”。策略违规（未验证就退款）设为一票否决，否则跳过验证直接退款的轨迹反而可能拿高分。",
    status: "code · partial credit",
  },
};

/* ---------- 06 评测环境：一个 trial 的生命周期 ---------- */
const episodeSteps: StepEvent[] = [
  { event: "pull image@sha256 固定版本", note: "镜像按摘要而不是标签拉取：标签会移动，摘要不会。依赖、工具版本和评分脚本都在镜像里。", kind: "sys" },
  { event: "restore DB snapshot · seed=42 · 冻结时钟", note: "每个 trial 从同一份数据库快照开始，随机种子和“当前时间”都固定。否则“明天的航班”每天都指向不同日期。", kind: "sys" },
  { event: "mock payment (test mode) · 出网白名单", note: "支付走提供方的测试模式或本地模拟服务；网络出口只放行白名单。真实密钥根本不进环境。", kind: "warn" },
  { event: "simulated user · persona + 隐藏目标", note: "τ-bench 式的模拟用户：一个模型扮演用户，持有 Agent 看不到的目标，例如“想改签，但不愿加钱”。", kind: "model" },
  { event: "agent loop · 记录完整轨迹", note: "每次模型调用、工具调用、工具结果都写进轨迹，附时间戳和 token 计数。之后的分析全靠它。", kind: "model" },
  { event: "limit check · 23/40 步 · 61k/150k token", note: "步数、token、墙钟时间、费用都有上限。超限记为“超时 / 超预算”，和“答错”分开统计。", kind: "sys" },
  { event: "conversation ends", note: "模拟用户表示满意或放弃，或 Agent 主动结束。结束原因本身也是一个字段。", kind: "tool" },
  { event: "graders · 最终状态 + 策略检查", note: "查询数据库最终状态，与标注的目标状态比较；再在轨迹上跑策略检查（例如退款前已验证身份）。", kind: "ok" },
  { event: "write result row", note: "一行结果：任务、trial 编号、种子、模型与 harness 版本、各评分器得分、token、费用、耗时、结束原因。", kind: "sys" },
  { event: "destroy container · 核对零真实扣款", note: "销毁容器，不留缓存和文件给下一个 trial；再从支付提供方核对：本次运行没有任何真实交易。", kind: "ok" },
];

bootTopic({
  "why": () => initChoiceDetail("#ev-classify", evalUnits, "EVAL UNIT"),
  "datasets": () => lab("#ev-ci"),
  "graders": () => initChoiceDetail("#ev-grader", graderChoice, "GRADER"),
  "judge": () => lab("#ev-judge"),
  "stats": () => {
    clearPresetOnEdit("#ev-diff");
    lab("#ev-passk");
    lab("#ev-diff");
  },
  "environments": () => initStepper("#ev-episode", episodeSteps, "按“单步”走完一个评测 trial：从固定镜像到销毁环境。"),
  "trajectory": () => lab("#ev-traces"),
  "online": () => lab("#ev-ab"),
});
