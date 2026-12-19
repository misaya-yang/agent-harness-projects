import { bootTopic, initCalculator, initChoiceDetail, initStepper, barsSvg, fmt, pct, compact, esc } from "../modules/topic-kit";
import type { CalcResult, CalcValues, Detail, StepEvent } from "../modules/topic-kit";

// 多 Agent 专题的实验。参数实验的 compute 都是纯函数，页面里的初始读数由同一组函数预先算出。
type Lab = { id: string; compute: (v: CalcValues) => CalcResult; formats?: Record<string, (x: number) => string> };

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
const money = (x: number): string => `${x < 0 ? "−" : ""}$${fmt(Math.abs(x), Math.abs(x) >= 100 ? 0 : 2)}`;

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
  const ticks = opts.xTicks.map((x) => `<text class="tick" x="${fmt(sx(x), 1)}" y="${H - B + 16}" text-anchor="middle">${esc(opts.xFmt(x))}</text>`).join("");
  const lines = opts.series.map((s) => `<polyline class="${s.cls}" points="${s.points.map(([x, y]) => `${fmt(sx(x), 1)},${fmt(sy(y), 1)}`).join(" ")}"/>`).join("");
  const m = opts.marker ? `<circle class="mark-accent" cx="${fmt(sx(opts.marker[0]), 1)}" cy="${fmt(sy(opts.marker[1]), 1)}" r="5"/>` : "";
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.aria)}"><line class="axis" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>${grid}${ticks}${lines}${m}<text class="label" x="${W - R}" y="${H - 4}" text-anchor="end">${esc(opts.xLabel)}</text></svg>`;
}

/* ---------- 01 何时拆分：成本、成功率与墙钟时间 ---------- */
function roiLab(v: CalcValues): CalcResult {
  const costS = (v.tok * 1000 * v.price) / 1e6;
  const costM = costS * v.m;
  const evS = v.value * v.ps - costS;
  const evM = v.value * v.pm - costM;
  const lift = v.pm - v.ps;
  const breakeven = lift > 0 ? (costM - costS) / lift : Infinity;
  const timeM = v.t * ((1 - v.f) + v.f / v.n);
  const view = barsSvg([
    { label: "单 Agent 期望净值", value: Math.max(0, evS), tone: evS >= 0 ? "mute" : "deny", text: money(evS) },
    { label: "多 Agent 期望净值", value: Math.max(0, evM), tone: evM >= evS ? "ok" : "deny", text: money(evM) },
  ]) + barsSvg([
    { label: "单 Agent 耗时", value: v.t, tone: "mute", text: `${fmt(v.t, 0)} 分钟` },
    { label: "多 Agent 耗时", value: timeM, tone: "accent", text: `${fmt(timeM, 1)} 分钟` },
  ]);
  const note = Math.abs(evM - evS) < 1e-9
    ? `两种方案每次的期望净值都是 ${money(evS)}。这时可以单独比较交付时间和返工风险。`
    : lift <= 0
    ? "成功率没有提高，成本也没有下降。若想靠缩短等待时间说服团队，还要单独给省下的时间定价。"
    : evM > evS
      ? `任务价值 ${money(v.value)} 高于盈亏平衡点 ${money(breakeven)}：成功率多出的 ${fmt(lift * 100, 0)} 个点，抵得过 ${fmt(v.m, 2)} 倍的 token。墙钟时间从 ${fmt(v.t, 0)} 分钟降到约 ${fmt(timeM, 1)} 分钟。`
      : `任务价值 ${money(v.value)} 低于盈亏平衡点 ${money(breakeven)}：成功率多出的 ${fmt(lift * 100, 0)} 个点，抵不上 ${fmt(v.m, 2)} 倍的 token。除非时间本身值钱，否则不该拆。`;
  return {
    outputs: { costS: money(costS), costM: money(costM), evS: money(evS), evM: money(evM), breakeven: Number.isFinite(breakeven) ? money(breakeven) : "不存在", time: `${fmt(timeM, 1)} 分钟` },
    view, note, status: `${fmt(v.m, 2)}× token · ${v.n} 个子 Agent`,
    verdict: lift <= 0 ? "deny" : evM > evS * 1.1 ? "ok" : evM > evS ? "warn" : "deny",
  };
}

/* ---------- 03 任务委派：简报字段与返工风险 ---------- */
// 风险权重与 token 数都是教学假设，用来比较“缺哪一项更伤”，不是测量值。
const briefFields = [
  { key: "goal", name: "目标与完成标准", tokens: 60, risk: 0.35, fail: "不知道做到什么程度算完：要么浅尝即止，要么无限展开。" },
  { key: "format", name: "输出格式", tokens: 80, risk: 0.2, fail: "交回一段散文，父 Agent 还得再读一遍、再抽一遍。" },
  { key: "tools", name: "工具与来源", tokens: 60, risk: 0.15, fail: "用了父 Agent 已经判定不可信的来源，或者用错工具。" },
  { key: "bounds", name: "边界：做过什么、不做什么", tokens: 120, risk: 0.3, fail: "重做父 Agent 已经完成的搜索，或者和另一个子 Agent 撞车。" },
  { key: "budget", name: "努力预算", tokens: 30, risk: 0.1, fail: "简单问题查了 40 次，或者复杂问题查 2 次就交差。" },
  { key: "constraints", name: "来自对话的用户约束", tokens: 50, risk: 0.25, fail: "违反用户早先说过的限制，比如“只看 2024 年以后”。" },
];
function briefLab(v: CalcValues): CalcResult {
  const present = briefFields.filter((f) => v[f.key]);
  const missing = briefFields.filter((f) => !v[f.key]);
  const rework = 1 - missing.reduce((s, f) => s * (1 - f.risk), 1);
  const tokens = 80 + present.reduce((s, f) => s + f.tokens, 0);
  const worst = [...missing].sort((a, b) => b.risk - a.risk)[0];
  const rows = briefFields.map((f) => `<tr class="${v[f.key] ? "" : "is-hit"}"><td>${esc(f.name)}</td><td>${v[f.key] ? "已写" : "缺失"}</td><td>${v[f.key] ? "—" : esc(f.fail)}</td></tr>`).join("");
  const view = `<div class="table-wrap"><table class="mini-table"><thead><tr><th>字段</th><th>状态</th><th>缺失时的典型失败</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const note = missing.length === 0
    ? `六项齐全，简报约 ${tokens} token。和派生整段父上下文（动辄数万 token）相比，这点篇幅几乎不花钱。`
    : `缺 ${missing.length} 项，按教学权重估计返工概率约 ${pct(rework, 0)}；补上“${worst.name}”收益最大。整份简报也只有约 ${tokens + missing.reduce((s, f) => s + f.tokens, 0)} token。`;
  return {
    outputs: { done: `${present.length} / 6`, tokens: `${tokens}`, rework: pct(rework, 0), worst: worst ? worst.name : "无" },
    view, note, status: `${present.length} / 6 字段`,
    verdict: rework < 0.15 ? "ok" : rework < 0.4 ? "warn" : "deny",
  };
}

/* ---------- 04 通信：逐跳转述 vs 工件交接 ---------- */
function relayLab(v: CalcValues): CalcResult {
  const keep = v.r ** v.h;
  const relay = v.facts * keep;
  const artifact = v.facts * v.a;
  const hops = Array.from({ length: 8 }, (_, i) => i + 1);
  const view = plot({
    series: [
      { points: hops.map((h) => [h, v.a]), cls: "line-mute" },
      { points: hops.map((h) => [h, v.r ** h]), cls: "line-accent" },
    ],
    x: [1, 8], y: [0, 1], xTicks: hops, yTicks: [0, 0.25, 0.5, 0.75, 1],
    xFmt: (x) => fmt(x, 0), yFmt: (y) => pct(y, 0), xLabel: "转述次数（实线：逐跳转述；虚线：读原始工件）", aria: "信息保留率随转述次数变化",
    marker: [v.h, keep],
  });
  const note = `${fmt(v.facts, 0)} 条事实经过 ${v.h} 次转述，平均剩 ${fmt(relay, 1)} 条；下游直接读原始工件，剩 ${fmt(artifact, 1)} 条。某一条关键细节（比如“只看 2024 年以后”）活到最后的概率是 ${pct(keep, 0)}。`;
  return {
    outputs: { relay: fmt(relay, 1), artifact: fmt(artifact, 1), keep: pct(keep, 1), gap: `${fmt(artifact - relay, 1)} 条` },
    view, note, status: `r = ${fmt(v.r, 2)} · ${v.h} 跳`,
    verdict: keep >= 0.9 ? "ok" : keep >= 0.7 ? "warn" : "deny",
  };
}

/* ---------- 06 并发：n 个 Agent 各改 k 个文件的冲突概率 ---------- */
/** C(a, k) / C(b, k)，a < k 时为 0。 */
export function chooseRatio(a: number, b: number, k: number): number {
  if (a < k) return 0;
  let r = 1;
  for (let j = 0; j < k; j++) r *= (a - j) / (b - j);
  return r;
}
export function disjointProbability(n: number, k: number, m: number): number {
  let p = 1;
  for (let i = 1; i < n; i++) p *= chooseRatio(m - i * k, m, k);
  return p;
}
const hotOk = (n: number, h: number): number => (1 - h) ** n + n * h * (1 - h) ** (n - 1);
function conflictLab(v: CalcValues): CalcResult {
  const conflict = (n: number) => 1 - disjointProbability(n, v.k, v.m) * hotOk(n, v.h);
  const p = conflict(v.n);
  const uniform = 1 - disjointProbability(v.n, v.k, v.m);
  const hot = 1 - hotOk(v.n, v.h);
  const pairs = (v.n * (v.n - 1)) / 2 * conflict(2);
  let maxN = 1; for (let n = 2; n <= 50; n++) { if (conflict(n) < 0.1) maxN = n; else break; }
  const ns = Array.from({ length: 11 }, (_, i) => i + 2);
  const view = plot({
    series: [
      { points: ns.map((n) => [n, 1 - disjointProbability(n, v.k, v.m)]), cls: "line-mute" },
      { points: ns.map((n) => [n, conflict(n)]), cls: "line-accent" },
    ],
    x: [2, 12], y: [0, 1], xTicks: [2, 4, 6, 8, 10, 12], yTicks: [0, 0.25, 0.5, 0.75, 1],
    xFmt: (x) => fmt(x, 0), yFmt: (y) => pct(y, 0), xLabel: "并行 Agent 数（实线：含热点文件；虚线：只算均匀分布）", aria: "写冲突概率随 Agent 数变化",
    marker: [v.n, p],
  });
  const note = `${v.n} 个 Agent 各改 ${v.k} 个文件（共 ${v.m} 个）：至少两个改到同一文件的概率 ${pct(p)}。${v.h > 0 ? `其中热点文件（每个任务以 ${pct(v.h, 0)} 的概率要改它）单独贡献 ${pct(hot)}。` : "文件被均匀选中时就已如此；现实里 package.json、路由表这类热点文件会让它更高。"}${maxN < 2 ? "连两个 Agent 并行都超过 10%。" : `冲突率低于 10% 时最多并行 ${maxN} 个。`}`;
  return {
    outputs: { p: pct(p), uniform: pct(uniform), hot: pct(hot), pairs: fmt(pairs, 2), maxN: maxN < 2 ? "不到 2" : `${maxN}` },
    view, note, status: `n = ${v.n} · k = ${v.k} · m = ${v.m}`,
    verdict: p < 0.1 ? "ok" : p < 0.3 ? "warn" : "deny",
  };
}

/* ---------- 07 聚合：多数投票与相关错误 ---------- */
export function majority(n: number, p: number): number {
  let total = 0; let c = 1; // c = C(n, i)
  for (let i = 0; i <= n; i++) {
    if (i > 0) c = (c * (n - i + 1)) / i;
    if (2 * i > n) total += c * p ** i * (1 - p) ** (n - i);
    else if (2 * i === n) total += 0.5 * c * p ** i * (1 - p) ** (n - i); // 偶数票平局：抛硬币
  }
  return total;
}
function voteLab(v: CalcValues): CalcResult {
  const n = Math.round(v.n);
  const ind = majority(n, v.p);
  // 教学模型：以概率 ρ 所有投票者共享同一个结果（同一批搜索结果、同一个盲点），否则各自独立。
  const corr = v.rho * v.p + (1 - v.rho) * ind;
  // 等效独立票数：独立多数正确率最接近当前结果的奇数票数
  let nEff = 1; for (let m = 3; m <= 99; m += 2) { if (Math.abs(majority(m, v.p) - corr) < Math.abs(majority(nEff, v.p) - corr)) nEff = m; }
  const ns = Array.from({ length: 8 }, (_, i) => 2 * i + 1);
  const view = plot({
    series: [
      { points: ns.map((m) => [m, majority(m, v.p)]), cls: "line-mute" },
      { points: ns.map((m) => [m, v.rho * v.p + (1 - v.rho) * majority(m, v.p)]), cls: "line-accent" },
    ],
    x: [1, 15], y: [0, 1], xTicks: ns, yTicks: [0, 0.25, 0.5, 0.75, 1],
    xFmt: (x) => fmt(x, 0), yFmt: (y) => pct(y, 0), xLabel: "投票者数（虚线：完全独立；实线：当前相关度）", aria: "多数投票准确率随投票者数变化",
    marker: [n, corr],
  });
  const note = n === 1 ? "只有一票，没有第二个判断可以比较。增加票数，再改变共同犯错的比例。"
    : v.p === 0.5 ? "每一票都像抛一枚公平的硬币。无论投几票，在这个模型里多数判对的概率仍是 50%。"
    : v.rho === 1 ? "所有人都抄同一份答案。这时增加票数，准确率仍等于单票准确率。"
    : v.p < 0.5 ? `单票准确率只有 ${pct(v.p, 0)}。独立的那部分题目里，多数投票反而会放大错误。`
    : `单票准确率 ${pct(v.p, 0)}。如果各票独立，${n} 票多数正确率为 ${pct(ind)}。换成 ${pct(v.rho, 0)} 的题目共享同一答案，多数正确率为 ${pct(corr)}，接近 ${nEff} 个独立投票者。`;
  return {
    outputs: { single: pct(v.p), ind: pct(ind), corr: pct(corr), gain: `${corr >= v.p ? "+" : ""}${fmt((corr - v.p) * 100, 1)} 点`, neff: v.p === 0.5 ? "不唯一" : `${nEff}` },
    view, note, status: `n = ${n} · ρ = ${fmt(v.rho, 2)}`,
    verdict: v.p < 0.5 ? "deny" : corr - v.p >= 0.05 ? "ok" : "warn",
  };
}

/* ---------- 08 失败与成本：递归委派的规模 ---------- */
export function treeSize(f: number, d: number): number {
  return f === 1 ? d + 1 : (f ** (d + 1) - 1) / (f - 1);
}
function treeLab(v: CalcValues): CalcResult {
  const f = Math.round(v.f); const d = Math.round(v.d);
  const agents = treeSize(f, d);
  const tokens = agents * v.t * 1000;
  const cost = (tokens * v.price) / 1e6;
  const share = tokens / (v.budget * 1e6);
  let maxDepth = -1; for (let i = 0; i <= 12; i++) { if (treeSize(f, i) * v.t * 1000 <= v.budget * 1e6) maxDepth = i; else break; }
  const levels = Array.from({ length: d + 1 }, (_, i) => f ** i);
  const view = barsSvg(levels.map((n, i) => ({ label: `第 ${i} 层`, value: n, tone: (i > maxDepth ? "deny" : "accent") as "deny" | "accent", text: `${compact(n)} 个 · ${compact(n * v.t * 1000)} tok` })));
  const leaf = f ** d / agents;
  const count = agents < 1e6 ? fmt(agents, 0) : compact(agents);
  const depthText = maxDepth >= 12 ? "12 以上" : `${maxDepth}`;
  const note = `扇出 ${f}、深度 ${d}：共 ${count} 个 Agent，其中叶子占 ${pct(leaf, 0)}，花掉 ${compact(tokens)} token（约 ${money(cost)}）。${share > 1 ? `是预算的 ${fmt(share, 1)} 倍；` : "在预算内；"}${maxDepth < 0 ? "预算连根 Agent 一个都不够。" : `这个扇出下，预算最多撑到深度 ${depthText}。`}`;
  return {
    outputs: { agents: count, tokens: compact(tokens), cost: money(cost), share: pct(share, 0), maxDepth: maxDepth < 0 ? "—" : depthText },
    view, note, status: `f = ${f} · d = ${d}`,
    verdict: share <= 1 ? "ok" : share <= 2 ? "warn" : "deny",
  };
}

/* Same marginal pass counts, different regressions on the very same 20 tasks. */
function pairedLab(v: CalcValues): CalcResult {
  const gained = 14 - v.both;
  const lost = 11 - v.both;
  const neither = 20 - v.both - gained - lost;
  return {
    outputs: { gained: `${gained} 份`, lost: `${lost} 份`, net: `+${gained - lost} 份` },
    view: `<table class="mini-table"><thead><tr><th>20 个问题</th><th>新版过</th><th>新版未过</th></tr></thead><tbody>
      <tr><th>原版过</th><td>${v.both}</td><td>${lost}</td></tr>
      <tr><th>原版未过</th><td>${gained}</td><td>${neither}</td></tr>
      </tbody></table>`,
    note: lost
      ? `补上 ${gained} 份，又丢了 ${lost} 份，净增仍是 3 份。翻开退步的 ${lost} 份，查是否集中在同一个地区，或都遗漏了生效日期。`
      : "原来做对的 11 份全部保住了，另有 3 份从不合格变为合格。把滑杆往左拉，观察同样的提升还能藏下多少退步。",
    status: "55% → 70%",
  };
}

export const labs: Lab[] = [
  { id: "#ma-paired", compute: pairedLab, formats: { both: x => `${x} 份` } },
  { id: "#ma-roi", compute: roiLab, formats: { tok: (x) => compact(x * 1000), price: (x) => `$${fmt(x, 2)}`, m: (x) => `${fmt(x, 2)}×`, ps: (x) => pct(x, 0), pm: (x) => pct(x, 0), value: (x) => `$${fmt(x, 1)}`, f: (x) => pct(x, 0), n: (x) => fmt(x, 0), t: (x) => `${fmt(x, 0)} 分钟` } },
  { id: "#ma-brief", compute: briefLab },
  { id: "#ma-relay", compute: relayLab, formats: { r: (x) => fmt(x, 2), h: (x) => fmt(x, 0), facts: (x) => fmt(x, 0), a: (x) => fmt(x, 2) } },
  { id: "#ma-conflict", compute: conflictLab, formats: { n: (x) => fmt(x, 0), k: (x) => fmt(x, 0), m: (x) => fmt(x, 0), h: (x) => pct(x, 0) } },
  { id: "#ma-vote", compute: voteLab, formats: { n: (x) => fmt(x, 0), p: (x) => pct(x, 0), rho: (x) => fmt(x, 2) } },
  { id: "#ma-tree", compute: treeLab, formats: { f: (x) => fmt(x, 0), d: (x) => fmt(x, 0), t: (x) => compact(x * 1000), price: (x) => `$${fmt(x, 2)}`, budget: (x) => `${fmt(x, 1)}M` } },
];
const lab = (id: string): void => { const found = labs.find((item) => item.id === id); if (found) initCalculator(found.id, found.compute, found.formats); };

/* ---------- 02 编排模式：任务 → 拓扑（附小图） ---------- */
type TopoNode = { label: string; x: number; y: number };
function topo(nodes: TopoNode[], edges: Array<[number, number, boolean?]>, aria: string): string {
  const w = 74, h = 26;
  const lines = edges.map(([a, b, dashed]) => {
    const p = nodes[a], q = nodes[b];
    const x1 = p.x + w / 2, y1 = p.y, x2 = q.x - w / 2, y2 = q.y;
    const back = x2 < x1; // 反向边（评估 → 生成）走下方弧线
    const d = back ? `M${p.x} ${p.y + h / 2} Q${(p.x + q.x) / 2} ${p.y + 46} ${q.x} ${q.y + h / 2}` : `M${x1} ${y1} L${x2} ${y2}`;
    const end = back ? [q.x, q.y + h / 2] : [x2, y2];
    return `<path class="${dashed ? "dash" : ""}" d="${d}"/><circle class="dot" cx="${end[0]}" cy="${end[1]}" r="3"/>`;
  }).join("");
  const boxes = nodes.map((n) => `<rect x="${n.x - w / 2}" y="${n.y - h / 2}" width="${w}" height="${h}" rx="6"/><text x="${n.x}" y="${n.y + 4}" text-anchor="middle">${esc(n.label)}</text>`).join("");
  return `<svg class="ma-topo" viewBox="0 0 400 130" role="img" aria-label="${esc(aria)}">${lines}${boxes}</svg>`;
}
const fan = (from: string, workers: string[], to: string, aria: string) => topo(
  [{ label: from, x: 50, y: 65 }, ...workers.map((label, i) => ({ label, x: 200, y: 20 + i * (90 / Math.max(1, workers.length - 1)) })), { label: to, x: 350, y: 65 }],
  [...workers.map((_, i) => [0, i + 1] as [number, number]), ...workers.map((_, i) => [i + 1, workers.length + 1] as [number, number])],
  aria,
);
const patterns: Record<string, Detail> = {
  chain: {
    title: "提示链 (prompt chaining)：步骤固定，逐个传递",
    body: topo([{ label: "写文案", x: 50, y: 65 }, { label: "检查格式", x: 150, y: 65 }, { label: "翻译", x: 250, y: 65 }, { label: "合规检查", x: 350, y: 65 }], [[0, 1], [1, 2], [2, 3]], "提示链：写文案、检查格式、翻译、合规检查")
      + "步骤事先已知且固定，每一步的输出是下一步的输入；中间可以插入代码检查（格式不对就不往下走）。用延迟换准确率。不需要多 Agent，一个程序顺序调用模型即可。",
    status: "prompt chaining",
  },
  route: {
    title: "路由 (routing)：先分类，再交给专门的处理",
    body: topo([{ label: "用户问题", x: 50, y: 65 }, { label: "分类", x: 160, y: 65 }, { label: "账单", x: 330, y: 20 }, { label: "技术", x: 330, y: 65 }, { label: "销售", x: 330, y: 110 }], [[0, 1], [1, 2], [1, 3], [1, 4]], "路由：分类后分到账单、技术、销售")
      + "输入有几类差别明显的类型，分开处理效果更好，而且分类本身可靠。每条分支可以有自己的提示词、工具和模型（简单问题走便宜模型）。分类错误会把用户送进错误的分支，要单独评测分类准确率。",
    status: "routing",
  },
  section: {
    title: "并行·分段 (sectioning)：独立子任务同时做",
    body: fan("合同全文", ["付款风险", "违约风险", "知识产权"], "汇总", "并行分段：合同的三类风险同时检查后汇总")
      + "子任务互相独立，可以同时跑；每个子任务只关注一个方面，注意力更集中。汇总由代码或一次模型调用完成。子任务事先已知，所以不需要“编排者”来规划。",
    status: "parallelization · sectioning",
  },
  vote: {
    title: "并行·投票 (voting)：同一任务做几遍",
    body: fan("一段代码", ["审查 1", "审查 2", "审查 3"], "投票", "并行投票：三次独立审查后投票")
      + "三次里有两次发现同一问题就报告。三人都抄了同一份过期说明时，三票只能算一条证据。把第 7 章的相关度从 0 慢慢调高，观察收益怎样变化。",
    status: "parallelization · voting",
  },
  orch: {
    title: "编排者-工作者 (orchestrator-workers)：子任务事先不可知",
    body: fan("编排者", ["改 A 文件", "改 B 文件", "补测试"], "综合", "编排者-工作者：编排者动态拆分子任务，工作者执行后综合")
      + "编排者读完任务才决定拆成哪些子任务，比如修一个跨文件的 bug，事先不知道要动哪些文件。它比并行分段灵活，代价是多一次规划调用和更难预测的行为。写操作的子任务要处理并发冲突，见第 6 章。",
    status: "orchestrator-workers",
  },
  evalopt: {
    title: "评估-优化 (evaluator-optimizer)：生成、评估、再改",
    body: topo([{ label: "生成者", x: 90, y: 50 }, { label: "评估者", x: 260, y: 50 }], [[0, 1], [1, 0]], "评估-优化：生成者产出，评估者反馈，循环")
      + "一个模型生成，另一个按明确标准给反馈，循环到达标或到上限。前提是评价标准清楚，而且反馈确实能带来可测的改进，比如按风格指南润色译文。没有轮数上限时它会无限打磨。",
    status: "evaluator-optimizer",
  },
  handoff: {
    title: "交接 (handoff)：把对话的控制权交给另一个 Agent",
    body: topo([{ label: "分诊 Agent", x: 60, y: 65 }, { label: "退款专员", x: 210, y: 65 }, { label: "用户", x: 350, y: 65 }], [[0, 1], [1, 2]], "交接：分诊 Agent 把对话交给退款专员，由专员继续和用户对话")
      + "与“调用子 Agent 再拿回结果”不同，交接后由接手的 Agent 直接和用户对话。OpenAI Agents SDK 把交接表示成一个工具（如 <code>transfer_to_refund_agent</code>），默认把之前的对话历史一并交给接手方，也可以用过滤器裁剪。适合按专长分工的客服流程。",
    status: "handoff",
  },
  research: {
    title: "研究型编排：宽度优先，结果压缩后回来",
    body: fan("主 Agent", ["子 Agent 1", "子 Agent 2", "子 Agent 3"], "引用 Agent", "研究型编排：主 Agent 并行派出子 Agent，再交给引用 Agent")
      + "Anthropic 的研究系统：主 Agent 规划并行派出 3–5 个子 Agent，各自在独立上下文里搜索，把要点压缩后交回；最后由一个引用 Agent 给报告里的论断找出处。它适合可以并行探索的宽问题，当时主 Agent 要等一批子 Agent 全部结束才继续。",
    status: "orchestrator-workers · research",
  },
};

/* ---------- 05 子任务生命周期 ---------- */
const lifeSteps: StepEvent[] = [
  { event: "created · 任务 T-17：简报、预算、截止时间", note: "父 Agent 先写一条任务记录：编号、简报、token 预算、截止时间、结果要交给谁。之后所有状态变化都挂在这条记录上。", kind: "sys" },
  { event: "accepted · spawn 返回句柄", note: "运行时受理了任务，返回句柄。这只说明任务被接住了，不说明做成了什么。此刻告诉用户“已完成”，就是本章开头的事故。", kind: "warn" },
  { event: "running · 每 30 s 心跳", note: "距离上一次心跳满 90 秒，连续漏掉三次，父任务就会告警。告警说明可能失联，重试前仍需查清原任务有没有产生外部影响。", kind: "tool" },
  { event: "completed · 写入工件与结构化结果", note: "子 Agent 把完整产出写成工件，再生成结构化结果：状态、摘要、发现及其证据引用、未解决的问题。终态还可能是 failed、cancelled 或 timed_out。", kind: "ok" },
  { event: "deliver #1 · 父 Agent 正在回复 → 进收件箱", note: "结果到达时父 Agent 正在生成一条回复，不能把结果插进正在进行的消息序列。通知先进父 Agent 的收件箱排队。", kind: "sys" },
  { event: "parent idle · 唤醒并投递", note: "父 Agent 这一轮结束后，收件箱里的通知触发新的一轮，结果作为新输入进入上下文。", kind: "tool" },
  { event: "deliver #2 · 确认丢失后重投 → 按通知 id 去重", note: "第一次投递的确认丢了，投递方又发了一次。父方按通知 id 去重，同一结果不会被处理两遍。至少一次投递 + 幂等消费，是比“恰好一次”更现实的保证。", kind: "warn" },
  { event: "consumed · 父 Agent 读取并引用 T-17 的工件", note: "结果真正进入了父 Agent 的决策：它读了工件、在推理里引用了 T-17。记录一条 consumed 事件；只有到这一步，委派才算闭环。", kind: "ok" },
  { event: "report · 带证据回复用户", note: "父 Agent 向用户报告结果，并附上工件链接或证据。用户看到的“完成”，对应的是 consumed，而不是 accepted。", kind: "ok" },
];

bootTopic({
  "when": () => lab("#ma-roi"),
  "patterns": () => initChoiceDetail("#ma-pattern", patterns, "TOPOLOGY"),
  "delegation": () => lab("#ma-brief"),
  "communication": () => lab("#ma-relay"),
  "lifecycle": () => initStepper("#ma-life", lifeSteps, "按“单步”跟踪一个子任务，从创建一直走到结果被父 Agent 用上。"),
  "concurrency": () => lab("#ma-conflict"),
  "aggregation": () => lab("#ma-vote"),
  "failure": () => lab("#ma-tree"),
  "practice": () => lab("#ma-paired"),
});
