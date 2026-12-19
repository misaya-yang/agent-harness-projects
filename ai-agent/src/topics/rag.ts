import { bootTopic, initCalculator, initChoiceDetail, initStepper, barsSvg, fmt, pct, compact, esc } from "../modules/topic-kit";
import type { CalcResult, CalcValues, Detail, StepEvent } from "../modules/topic-kit";

// RAG 专题的实验。参数实验的 compute 都是纯函数，页面里的初始读数由同一组函数预先算出。
type Lab = { id: string; compute: (v: CalcValues) => CalcResult; formats?: Record<string, (x: number) => string> };

const money = (x: number): string => (x >= 100 ? `$${fmt(x, 0)}` : x >= 1 ? `$${fmt(x, 2)}` : `$${fmt(x, 4)}`);
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** 简单折线图：x、y 都是线性轴，返回放进 [data-view] 的 SVG。 */
function plot(opts: {
  series: Array<{ points: Array<[number, number]>; cls: "line-accent" | "line-mute" }>;
  x: [number, number]; y: [number, number]; xTicks: number[]; yTicks: number[];
  xFmt: (x: number) => string; yFmt: (y: number) => string; xLabel: string; aria: string;
  marker?: [number, number]; vlines?: number[];
}): string {
  const W = 520, H = 230, L = 46, R = 14, T = 12, B = 36;
  const sx = (x: number) => L + ((x - opts.x[0]) / (opts.x[1] - opts.x[0])) * (W - L - R);
  const sy = (y: number) => T + (1 - (y - opts.y[0]) / (opts.y[1] - opts.y[0])) * (H - T - B);
  const grid = opts.yTicks.map((y) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${fmt(sy(y), 1)}" y2="${fmt(sy(y), 1)}"/><text class="tick" x="${L - 6}" y="${fmt(sy(y) + 4, 1)}" text-anchor="end">${esc(opts.yFmt(y))}</text>`).join("");
  const ticks = opts.xTicks.map((x) => `<text class="tick" x="${fmt(sx(x), 1)}" y="${H - B + 16}" text-anchor="middle">${esc(opts.xFmt(x))}</text>`).join("");
  const lines = opts.series.map((s) => `<polyline class="${s.cls}" points="${s.points.map(([x, y]) => `${fmt(sx(x), 1)},${fmt(sy(clamp(y, opts.y[0], opts.y[1])), 1)}`).join(" ")}"/>`).join("");
  const v = (opts.vlines ?? []).map((x) => `<line class="line-mute" x1="${fmt(sx(x), 1)}" x2="${fmt(sx(x), 1)}" y1="${T}" y2="${H - B}"/>`).join("");
  const m = opts.marker ? `<circle class="mark-accent" cx="${fmt(sx(opts.marker[0]), 1)}" cy="${fmt(sy(clamp(opts.marker[1], opts.y[0], opts.y[1])), 1)}" r="5"/>` : "";
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.aria)}"><line class="axis" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>${grid}${ticks}${v}${lines}${m}<text class="label" x="${W - R}" y="${H - 4}" text-anchor="end">${esc(opts.xLabel)}</text></svg>`;
}
const range = (from: number, to: number, steps: number): number[] => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);

/* ---------- 01 何时检索：长上下文整库塞入 vs RAG 的 token 与成本 ---------- */
function costLab(v: CalcValues): CalcResult {
  const overhead = 600;
  const corpus = v.corpus * 1000;
  const stuffTok = corpus + overhead;
  const ragTok = v.k * v.chunk + overhead;
  const fits = stuffTok <= v.window * 1000;
  const stuffQ = ((v.cache ? corpus * 0.1 : corpus) + overhead) * v.price / 1e6;
  const ragQ = ragTok * v.price / 1e6;
  const stuffDay = stuffQ * v.qpd; const ragDay = ragQ * v.qpd;
  const ratio = stuffDay / ragDay;
  const view = barsSvg([
    { label: "长上下文 tokens", value: stuffTok, tone: fits ? "mute" : "deny", text: compact(stuffTok) },
    { label: "RAG tokens", value: ragTok, tone: "accent", text: compact(ragTok) },
  ]) + barsSvg([
    { label: "长上下文 $/日", value: stuffDay, tone: fits ? "mute" : "deny", text: fits ? money(stuffDay) : "装不下" },
    { label: "RAG $/日", value: ragDay, tone: "accent", text: money(ragDay) },
  ]);
  const note = !fits
    ? `语料 ${compact(corpus)} token 超过 ${fmt(v.window, 0)}k 窗口，整库塞入不可行，只能检索或分批处理。`
    : ratio > 10
      ? `装得下，但每次查询要多付 ${fmt(ratio, 1)} 倍的输入成本。语料越大、查询越多，差距越大；先确认长上下文的准确率是否值这个价。`
      : `差距在 ${fmt(ratio, 1)} 倍以内。语料小、改动少时，整库放入并缓存前缀是更简单的起点，没有“检索漏召回”这类故障。`;
  return {
    outputs: { stuffTok: compact(stuffTok), ragTok: compact(ragTok), stuffDay: fits ? money(stuffDay) : "装不下", ragDay: money(ragDay), ratio: fits ? `${fmt(ratio, 1)}×` : "—" },
    view, note, status: fits ? `窗口 ${fmt(v.window, 0)}k · 装得下` : `窗口 ${fmt(v.window, 0)}k · 装不下`,
    verdict: !fits ? "deny" : ratio > 10 ? "warn" : "ok",
  };
}

/* ---------- 02 切块：块数、重叠开销与答案被切断的概率 ---------- */
export function splitProbability(span: number, size: number, overlap: number): number {
  if (span > size) return 1;
  return clamp((span - overlap) / (size - overlap), 0, 1);
}
function chunkLab(v: CalcValues): CalcResult {
  const o = Math.min(v.o, v.s - 32);
  const L = v.L * 1000; const stride = v.s - o;
  const count = L <= v.s ? 1 : Math.ceil((L - o) / stride);
  const p = splitProbability(v.span, v.s, o);
  const overheadX = v.s / stride;
  const mb = (count * 1024 * 4) / 1e6;
  const xs = range(0, v.s / 2, 32);
  const view = plot({
    series: [
      { points: xs.map((x) => [x, splitProbability(v.span, v.s, x)]), cls: "line-accent" },
      { points: xs.map((x) => [x, v.s / (v.s - x) - 1]), cls: "line-mute" },
    ],
    x: [0, v.s / 2], y: [0, 1], xTicks: range(0, v.s / 2, 4).map((x) => Math.round(x)), yTicks: [0, 0.25, 0.5, 0.75, 1],
    xFmt: (x) => fmt(x, 0), yFmt: (y) => pct(y, 0), xLabel: "重叠 token 数（实线：切断概率；虚线：额外索引）", aria: `块大小 ${v.s} 时，切断概率与额外索引随重叠变化`,
    marker: [o, p],
  });
  const note = v.span > v.s
    ? `答案片段 ${v.span} token 比块（${v.s}）还长：任何重叠都救不了，要么增大块，要么按章节结构切分。`
    : p === 0
      ? `重叠 ${o} ≥ 答案长度 ${v.span}：均匀落点下不会被切断，代价是索引多出 ${pct(overheadX - 1, 0)}。`
      : `每 100 个长 ${v.span} token 的答案约有 ${fmt(p * 100, 1)} 个被切到两块。把重叠加到 ${v.span} 可降到 0，索引会多出 ${pct(v.s / (v.s - Math.min(v.span, v.s - 32)) - 1, 0)}。`;
  return {
    outputs: { count: fmt(count, 0), overhead: `${fmt(overheadX, 2)}×`, split: pct(p), index: `${fmt(mb, 2)} MB` },
    view, note, status: `${v.s} / ${o}`,
    verdict: p > 0.2 ? "deny" : p > 0.05 ? "warn" : "ok",
  };
}

/* ---------- 03 向量与索引：内存占用 ---------- */
function indexLab(v: CalcValues): CalcResult {
  const N = v.n * 1e6;
  const bytes = (bits: number) => (N * v.d * bits) / 8;
  const raw = bytes(v.bits);
  const graph = N * 2 * v.m * 4;
  const total = raw + graph;
  const gb = (b: number) => `${fmt(b / 1e9, b / 1e9 < 10 ? 2 : 1)} GB`;
  const scan = bytes(32) / 20e9;
  const names: Array<[number, string]> = [[32, "fp32"], [16, "fp16"], [8, "int8"], [1, "binary"]];
  const view = barsSvg([
    ...names.map(([bits, name]) => ({ label: `${name} 向量`, value: bytes(bits) / 1e9, tone: (bits === v.bits ? "accent" : "mute") as "accent" | "mute", text: gb(bytes(bits)) })),
    { label: `HNSW 图 M=${v.m}`, value: graph / 1e9, tone: "ok", text: gb(graph) },
  ]);
  const t = total / 1e9;
  const note = t < 16
    ? `合计约 ${gb(total)}，一台普通服务器的内存就放得下（以 16 GB 作教学分界）。`
    : t < 128
      ? `合计约 ${gb(total)}：需要大内存机器或分片。降到 int8 或二值向量再用全精度重打分，是常见的折中。`
      : `合计约 ${gb(total)}：单机内存不现实，考虑分片、磁盘索引或 PQ 压缩。`;
  return {
    outputs: { raw: gb(raw), graph: gb(graph), total: gb(total), scan: `${fmt(scan, 2)} s` },
    view, note, status: `${fmt(v.n, 1)}M × ${v.d}`,
    verdict: t < 16 ? "ok" : t < 128 ? "warn" : "deny",
  };
}

/* ---------- 04 混合检索：RRF 融合 ---------- */
type Doc = { id: string; title: string };
type Scenario = { docs: Doc[]; dense: string[]; sparse: string[]; target: string; query: string };
const scenarios: Scenario[] = [
  {
    query: "E-4012 怎么解决",
    docs: [
      { id: "D1", title: "网络连接失败的排查步骤" }, { id: "D2", title: "常见错误汇总（无错误码）" },
      { id: "D3", title: "支付失败的处理流程" }, { id: "D4", title: "客户端重试与退避" },
      { id: "D5", title: "E-4012：令牌过期导致支付被拒" }, { id: "D6", title: "错误码对照表 E-4000 起" },
      { id: "D7", title: "支付 SDK 发布说明" },
    ],
    dense: ["D1", "D2", "D3", "D4", "D6", "D7"], sparse: ["D5", "D6", "D3", "D7", "D1"], target: "D5",
  },
  {
    query: "怎么退款",
    docs: [
      { id: "R1", title: "退货与返还政策" }, { id: "R2", title: "订单取消流程" }, { id: "R3", title: "退款到账时间说明" },
      { id: "R4", title: "发票开具与作废" }, { id: "R5", title: "会员自动续费扣款" }, { id: "R6", title: "物流异常赔付" },
    ],
    dense: ["R1", "R2", "R3", "R6"], sparse: ["R3", "R5", "R4"], target: "R1",
  },
  {
    query: "如何配置单点登录",
    docs: [
      { id: "S1", title: "SSO 配置指南（SAML）" }, { id: "S2", title: "SSO 常见问题" }, { id: "S3", title: "身份提供方对接清单" },
      { id: "S4", title: "账号与权限总览" }, { id: "S5", title: "登录失败排查" },
    ],
    dense: ["S1", "S3", "S2", "S4"], sparse: ["S1", "S2", "S5", "S3"], target: "S1",
  },
];
export function rrf(lists: Array<{ ids: string[]; weight: number }>, k: number): Map<string, number> {
  const scores = new Map<string, number>();
  for (const { ids, weight } of lists) ids.forEach((id, i) => scores.set(id, (scores.get(id) ?? 0) + weight / (k + i + 1)));
  return scores;
}
function rrfLab(v: CalcValues): CalcResult {
  const sc = scenarios[clamp(Math.round(v.sc), 0, scenarios.length - 1)];
  const scores = rrf([{ ids: sc.dense, weight: v.wd }, { ids: sc.sparse, weight: v.ws }], v.k);
  const ranked = sc.docs.filter((d) => scores.has(d.id)).sort((a, b) => (scores.get(b.id)! - scores.get(a.id)!) || a.id.localeCompare(b.id));
  const targetRank = ranked.findIndex((d) => d.id === sc.target) + 1;
  const cell = (list: string[], id: string) => { const r = list.indexOf(id); return r < 0 ? "—" : String(r + 1); };
  const part = (list: string[], id: string, w: number) => { const r = list.indexOf(id); return r < 0 ? "0" : fmt(w / (v.k + r + 1), 4); };
  const rows = ranked.map((d, i) => `<tr class="${d.id === sc.target ? "is-hit" : i >= v.cut ? "is-drop" : ""}"><td>${i + 1}</td><td>${d.id} ${esc(d.title)}</td><td class="num">${cell(sc.dense, d.id)}</td><td class="num">${cell(sc.sparse, d.id)}</td><td class="num">${part(sc.dense, d.id, v.wd)}</td><td class="num">${part(sc.sparse, d.id, v.ws)}</td><td class="num">${fmt(scores.get(d.id)!, 4)}</td></tr>`).join("");
  const view = `<div class="table-wrap"><table class="mini-table"><caption class="label-mono">查询：${esc(sc.query)} · 目标 ${sc.target}</caption><thead><tr><th>融合</th><th>文档</th><th class="num">向量名次</th><th class="num">BM25 名次</th><th class="num">向量贡献</th><th class="num">BM25 贡献</th><th class="num">RRF</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const inTop = targetRank > 0 && targetRank <= v.cut;
  const onlyOne = !sc.dense.includes(sc.target) || !sc.sparse.includes(sc.target);
  const note = inTop
    ? `目标 ${sc.target} 排第 ${targetRank}，进入前 ${v.cut}。${targetRank === 1 ? "" : "它仍排在两路都命中的文档之后。"}`
    : `目标 ${sc.target} 排第 ${targetRank}，被截在前 ${v.cut} 之外。${onlyOne ? "它只出现在一路结果里，单路贡献抵不过两路都命中的文档。只加大那一路的权重不够，两路都命中的文档同样受益；试试同时调小 k，或扩大截断。" : ""}`;
  return {
    outputs: { top: `${ranked[0].id}`, target: `第 ${targetRank} 名`, inTop: inTop ? "进入" : "落选" },
    view, note, status: `k = ${fmt(v.k, 0)} · 前 ${v.cut}`,
    verdict: inTop ? (targetRank === 1 ? "ok" : "warn") : "deny",
  };
}

/* ---------- 05 重排：延迟与（教学）命中率曲线 ---------- */
// 教学曲线：形状示意，不是测量值。first(n) 是首轮召回把正确段落放进前 n 的概率，
// keep(n) 是它在场时重排把它留在前 5 的概率（候选越多，干扰越多）。
const first = (n: number) => Math.min(0.99, 0.469 + 0.094 * Math.log(n));
const keep = (n: number) => Math.max(0.5, 0.97 - 0.03 * Math.log(n / 5));
const hit5 = (n: number) => first(n) * keep(n);
function rerankLab(v: CalcValues): CalcResult {
  const batches = Math.ceil(v.n / v.b);
  const latency = Math.ceil(batches / v.rep) * v.tb;
  const maxN = Math.floor(v.budget / v.tb) * v.rep * v.b;
  const xs = range(10, 300, 29);
  const view = plot({
    series: [
      { points: xs.map((x) => [x, first(x)]), cls: "line-mute" },
      { points: xs.map((x) => [x, hit5(x)]), cls: "line-accent" },
    ],
    x: [10, 300], y: [0.5, 1], xTicks: [10, 50, 100, 150, 200, 250, 300], yTicks: [0.5, 0.6, 0.7, 0.8, 0.9, 1],
    xFmt: (x) => fmt(x, 0), yFmt: (y) => pct(y, 0), xLabel: "候选数 n（实线：重排后前 5 命中；虚线：首轮前 n 召回）", aria: "教学曲线：候选数与命中率",
    marker: [v.n, hit5(v.n)], vlines: maxN <= 300 ? [maxN] : [],
  });
  const over = latency > v.budget;
  const note = over
    ? `${v.n} 个候选要 ${batches} 批、约 ${fmt(latency, 0)} ms，超出 ${fmt(v.budget, 0)} ms 预算。预算内最多约 ${maxN} 个候选（竖线）。`
    : `${v.n} 个候选分 ${batches} 批，约 ${fmt(latency, 0)} ms。教学曲线上，前 5 命中从不重排的 ${pct(first(5), 0)} 升到 ${pct(hit5(v.n), 0)}；候选再翻倍，收益递减。`;
  return {
    outputs: { latency: `${fmt(latency, 0)} ms`, batches: fmt(batches, 0), hit: pct(hit5(v.n), 1), maxN: fmt(maxN, 0) },
    view, note, status: `${v.n} → 5`,
    verdict: over ? "deny" : latency > 0.8 * v.budget ? "warn" : "ok",
  };
}

/* ---------- 07 组装：过期过滤、去重、预算装箱与摆放 ---------- */
type Cand = { id: string; title: string; tokens: number; score: number; stale?: boolean; dupOf?: string };
const cands: Cand[] = [
  { id: "C1", title: "退货政策 v3（2025 生效）§2 时限", tokens: 420, score: 0.91 },
  { id: "C2", title: "退货政策 v2（已废止）§2 时限", tokens: 410, score: 0.9, stale: true },
  { id: "C3", title: "退货政策 v3 §2 相邻块（与 C1 重叠）", tokens: 400, score: 0.88, dupOf: "C1" },
  { id: "C4", title: "FAQ：退款多久到账", tokens: 300, score: 0.74 },
  { id: "C5", title: "退货政策 v3 §5 例外商品", tokens: 380, score: 0.69 },
  { id: "C6", title: "门店退货流程", tokens: 350, score: 0.61 },
  { id: "C7", title: "会员条款 §9 积分退还", tokens: 330, score: 0.55 },
];
export function packContext(list: Cand[], budget: number, dropStale: boolean, dedupe: boolean, endsFirst: boolean) {
  const dropped: Array<{ c: Cand; why: string }> = [];
  const pool = list.filter((c) => {
    if (dropStale && c.stale) { dropped.push({ c, why: "过期" }); return false; }
    if (dedupe && c.dupOf) { dropped.push({ c, why: "重复" }); return false; }
    return true;
  }).sort((a, b) => b.score - a.score);
  const kept: Cand[] = []; let used = 0;
  for (const c of pool) { if (used + c.tokens <= budget) { kept.push(c); used += c.tokens; } else dropped.push({ c, why: "超预算" }); }
  let order = kept;
  if (endsFirst) { // 第 1、3、5… 名放前面，第 2、4… 名从末尾往回放：最强的片段落在两端。
    const head: Cand[] = []; const tail: Cand[] = [];
    kept.forEach((c, i) => (i % 2 === 0 ? head : tail).push(c));
    order = [...head, ...tail.reverse()];
  }
  return { order, dropped, used };
}
function assemblyLab(v: CalcValues): CalcResult {
  const { order, dropped, used } = packContext(cands, v.budget, Boolean(v.stale), Boolean(v.dedupe), v.order === 1);
  const n = order.length;
  const zone = (i: number) => (i === 0 || i < n * 0.25 ? "头部" : i === n - 1 || i >= n * 0.75 ? "尾部" : "中段");
  const staleIn = order.some((c) => c.stale); const dupIn = order.some((c) => c.dupOf);
  const best = order.findIndex((c) => c.id === "C1");
  const rows = order.map((c, i) => `<tr class="${c.id === "C1" ? "is-hit" : ""}"><td>[S${i + 1}]</td><td>${c.id} ${esc(c.title)}</td><td class="num">${c.tokens}</td><td class="num">${fmt(c.score, 2)}</td><td>${c.stale ? "过期" : c.dupOf ? "重复" : "现行"}</td><td>${zone(i)}</td></tr>`).join("")
    + dropped.map(({ c, why }) => `<tr class="is-drop"><td>—</td><td>${c.id} ${esc(c.title)}</td><td class="num">${c.tokens}</td><td class="num">${fmt(c.score, 2)}</td><td>${why}</td><td>未进入</td></tr>`).join("");
  const view = `<div class="table-wrap"><table class="mini-table"><thead><tr><th>来源号</th><th>片段</th><th class="num">tokens</th><th class="num">分数</th><th>状态</th><th>位置</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const notes: string[] = [];
  if (staleIn) notes.push("新旧两版条款同时进入上下文：模型可能用 v3 的内容、却引用 v2 的来源号");
  if (dupIn) notes.push("重叠块占掉约 400 token，挤走了后面不同的信息");
  if (best >= 0 && zone(best) === "中段") notes.push("最相关的 C1 落在中段，长上下文里最容易被忽略");
  if (!notes.length) notes.push(`只保留现行版本、无重复，${n} 段共 ${used} token；最相关的 C1 在${best >= 0 ? zone(best) : "上下文之外"}`);
  return {
    outputs: { count: `${n} 段`, used: `${used}`, stale: staleIn ? "混入" : "无", best: best >= 0 ? `S${best + 1} · ${zone(best)}` : "未进入" },
    view, note: `${notes.join("；")}。`, status: `预算 ${fmt(v.budget, 0)}`,
    verdict: staleIn ? "deny" : dupIn || (best >= 0 && zone(best) === "中段") ? "warn" : "ok",
  };
}

/* ---------- 09 评测：recall@k、RR、nDCG@k ---------- */
export function rankMetrics(rels: number[], relevantTotal: number, k: number) {
  const top = rels.slice(0, k);
  const hits = top.filter((r) => r > 0).length;
  const inList = rels.filter((r) => r > 0);
  const total = Math.max(relevantTotal, inList.length);
  const firstHit = top.findIndex((r) => r > 0);
  const gain = (r: number) => 2 ** r - 1; const disc = (i: number) => 1 / Math.log2(i + 2);
  const dcg = top.reduce((s, r, i) => s + gain(r) * disc(i), 0);
  // 未被检索到的相关文档等级未知，教学上按 1 级计入理想排序。
  const ideal = [...inList, ...Array(total - inList.length).fill(1)].sort((a, b) => b - a).slice(0, k);
  const idcg = ideal.reduce((s, r, i) => s + gain(r) * disc(i), 0);
  return { recall: hits / total, precision: hits / k, rr: firstHit < 0 ? 0 : 1 / (firstHit + 1), ndcg: idcg ? dcg / idcg : 0, dcg, idcg, total };
}
function metricsLab(v: CalcValues): CalcResult {
  const rels = Array.from({ length: 10 }, (_, i) => v[`r${i + 1}`] ?? 0);
  const k = Math.round(v.k);
  const m = rankMetrics(rels, Math.round(v.R), k);
  const rows = rels.map((r, i) => {
    const inK = i < k; const g = 2 ** r - 1; const d = 1 / Math.log2(i + 2);
    return `<tr class="${inK && r > 0 ? "is-hit" : inK ? "" : "is-drop"}"><td>${i + 1}</td><td class="num">${r}</td><td class="num">${g}</td><td class="num">${fmt(d, 3)}</td><td class="num">${inK ? fmt(g * d, 3) : "—"}</td></tr>`;
  }).join("");
  const view = `<div class="table-wrap"><table class="mini-table"><thead><tr><th>名次</th><th class="num">相关度</th><th class="num">增益 2^rel−1</th><th class="num">折扣 1/log₂(i+1)</th><th class="num">DCG 贡献</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const note = m.rr === 0
    ? `前 ${k} 名没有相关结果：这条查询是检索失败，先查切块、向量与混合检索，不要去调生成。`
    : `DCG ${fmt(m.dcg, 3)} ÷ 理想 DCG ${fmt(m.idcg, 3)} = ${fmt(m.ndcg, 3)}。第一个相关结果在第 ${fmt(1 / m.rr, 0)} 名；${m.recall < 1 ? `还有 ${m.total - Math.round(m.recall * m.total)} 个相关文档不在前 ${k}。` : `相关文档全部进入前 ${k}。`}`;
  return {
    outputs: { recall: fmt(m.recall, 3), precision: fmt(m.precision, 2), rr: fmt(m.rr, 3), ndcg: fmt(m.ndcg, 3) },
    view, note, status: `k = ${k}`,
    verdict: m.ndcg < 0.5 ? "deny" : m.ndcg < 0.8 ? "warn" : "ok",
  };
}

export const labs: Lab[] = [
  { id: "#rg-cost", compute: costLab, formats: { corpus: (x) => `${compact(x * 1000)}`, qpd: (x) => compact(x), price: (x) => `$${fmt(x, 2)}`, chunk: (x) => fmt(x, 0), k: (x) => fmt(x, 0) } },
  { id: "#rg-chunk", compute: chunkLab, formats: { L: (x) => compact(x * 1000), s: (x) => fmt(x, 0), o: (x) => fmt(x, 0), span: (x) => fmt(x, 0) } },
  { id: "#rg-index", compute: indexLab, formats: { n: (x) => `${fmt(x, 1)}M`, m: (x) => fmt(x, 0) } },
  { id: "#rg-rrf", compute: rrfLab, formats: { k: (x) => fmt(x, 0), wd: (x) => fmt(x, 1), ws: (x) => fmt(x, 1), cut: (x) => fmt(x, 0) } },
  { id: "#rg-rerank", compute: rerankLab, formats: { n: (x) => fmt(x, 0), b: (x) => fmt(x, 0), tb: (x) => `${fmt(x, 0)} ms`, budget: (x) => `${fmt(x, 0)} ms`, rep: (x) => fmt(x, 0) } },
  { id: "#rg-assembly", compute: assemblyLab, formats: { budget: (x) => fmt(x, 0) } },
  { id: "#rg-metrics", compute: metricsLab, formats: { R: (x) => fmt(x, 0), k: (x) => fmt(x, 0) } },
];
const lab = (id: string): void => { const found = labs.find((item) => item.id === id); if (found) initCalculator(found.id, found.compute, found.formats); };

/* ---------- 06 查询改写：按查询类型选择改写方式 ---------- */
const queryKinds: Record<string, Detail> = {
  coref: {
    title: "指代消解：先把问题补成独立查询",
    body: "上一轮在讨论“企业版 SSO 插件”。改写为 <code>企业版 SSO 插件 价格 计费方式</code>。改写器要看最近几轮对话；如果最近同时提到两个产品，“它”有歧义，宁可反问用户，也不要猜一个去检索。",
    status: "conversational rewrite",
  },
  code: {
    title: "错误码：保留原词，不要生成假设文档",
    body: "<code>E-4012</code> 的信号就在这个记号本身。BM25 分支用原查询；向量分支可以补成 <code>E-4012 错误 原因 处理</code>。HyDE 会编出一段“像是”错误说明的文字，把向量拉向泛泛的错误文章。",
    status: "keep exact token",
  },
  multihop: {
    title: "多跳：拆成有依赖的子查询",
    body: "“支付网关团队现任 on-call 是谁”需要先查团队，再用团队名查排班。第二个查询依赖第一个的结果，不能一次并行发出，要交给第 8 章的迭代检索。",
    status: "decomposition · sequential",
  },
  compare: {
    title: "比较：拆成互不依赖的并行查询",
    body: "“2023 和 2024 年报的研发投入占比”拆成两条带年份过滤的查询，可以并行检索；计算占比是生成阶段的事，不要指望某个片段里正好写着差值。",
    status: "decomposition · parallel",
  },
  vague: {
    title: "口语描述：多查询或假设文档",
    body: "“开机就嘀嘀叫”在手册里写作“开机自检蜂鸣报警”。生成 3–4 个改写（<code>开机 蜂鸣 报警</code>、<code>POST 自检 失败 声音</code>）分别检索，再用 RRF 融合；或用 HyDE 写一段手册风格的假设段落去做向量检索。检索次数按改写数成倍增加。",
    status: "multi-query / HyDE",
  },
  specific: {
    title: "过于具体：退一步问更一般的问题",
    body: "“X1 Pro 2022 款能不能装 64GB 内存”很可能没有现成段落。先检索 <code>X1 Pro 2022 内存规格 最大容量</code> 拿到规格表，再由模型判断。这就是 step-back：先取回原理或规格，再回答具体问题。",
    status: "step-back",
  },
};

/* ---------- 08 Agentic RAG：两跳检索的轨迹 ---------- */
const hopSteps: StepEvent[] = [
  { event: "plan · 识别依赖：团队 → 排班", note: "模型判断问题需要两条事实：谁负责支付网关、这个团队本周谁值班。第二条查询要用第一条的结果。", kind: "model" },
  { event: "search(\"支付网关 负责团队\") → S7", note: "第一跳检索返回 S7：“支付网关由 Payments-Core 团队维护”。", kind: "tool" },
  { event: "extract · team = Payments-Core [S7]", note: "只把抽出的事实和来源号带进下一步，不把整段原文反复塞回上下文。", kind: "model" },
  { event: "search(\"Payments-Core on-call\") → S12（上月）", note: "第二跳返回的是上个月的排班表。内容相关，但时间不对；这一步如果直接回答，就是有出处的错误答案。", kind: "warn" },
  { event: "search(…, effective ≥ 本周) → S15", note: "加上生效日期过滤重新检索，拿到本周排班 S15。改写查询或加过滤，比换措辞重搜更有效。", kind: "tool" },
  { event: "verify · 两条事实都有来源支持", note: "逐条核对：团队归属由 S7 支持，值班人由 S15 支持，日期覆盖今天。", kind: "sys" },
  { event: "stop · 证据充分，不再检索", note: "停止条件满足：每条需要的事实都有来源。继续检索只会增加 token 和噪声。", kind: "ok" },
  { event: "answer · 引用 [S7][S15]", note: "回答“本周 on-call 是 Payments-Core 的某位工程师”，并附两条引用。全程 3 次检索，其中一次是带过滤的重查。", kind: "ok" },
];

type EvidenceRow = "header" | "token" | "document";
type Claim = "single" | "median" | "tail" | "all";
const evidenceRows: Record<EvidenceRow, string> = { header: "表头", token: "对照行", document: "文档行" };
const evidenceColumns = { single: [1], median: [1], tail: [2], all: [1, 2] };
export function checkClaim(claim: Claim, present: Set<EvidenceRow>) {
  const required: EvidenceRow[] = claim === "single" ? ["header", "document"] : ["header", "token", "document"];
  const missing = required.filter(id => !present.has(id));
  const supported = !missing.length && claim !== "all";
  return { required, missing, supported, columns: evidenceColumns[claim] };
}

function evidenceLab(): void {
  const root = document.querySelector<HTMLElement>("#rg-evidence");
  if (!root) return;
  const rows = Array.from(root.querySelectorAll<HTMLTableRowElement>("[data-part]")).map(row => ({
    id: row.dataset.part as EvidenceRow,
    row, cells: Array.from(row.cells, cell => cell.innerHTML),
    kept: root.querySelector<HTMLInputElement>(`[data-keep="${row.dataset.part}"]`)!,
  }));
  const claims = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-claim]"));
  const recover = root.querySelector<HTMLButtonElement>("[data-recover]")!;
  const note = root.querySelector("[data-note]")!;
  const status = root.querySelector("[data-status]")!;
  const explanations = {
    single: "只看文档行和表头就能写 415 ms。拿走对照行，试试第二句还能不能写。",
    median: note.textContent,
    tail: "现在看右边一列，477 − 459 = 18 ms。文档法在这个分位上等得更久。两句话可以同时成立。",
    all: "补齐表格也推不出“每个请求”。P95 的变化方向甚至相反。要核对每一次，需要相同请求逐一配对的计时记录。",
  };
  let current: Claim = "median";
  const available = () => new Set(rows.filter(x => x.kept.checked).map(x => x.id));
  const render = () => {
    const present = available();
    let supportedCount = 0;
    for (const button of claims) {
      const claim = button.dataset.claim as Claim;
      const { supported } = checkClaim(claim, present);
      if (supported) supportedCount++;
      button.setAttribute("aria-pressed", String(claim === current));
      button.toggleAttribute("data-supported", supported);
      button.querySelector("small")!.textContent = claim === "all" ? "越界" : supported ? "有据" : "缺证";
    }
    const { required, missing, columns } = checkClaim(current, present);
    for (const { row, id, cells } of rows) {
      row.toggleAttribute("data-omitted", !present.has(id));
      Array.from(row.cells).forEach((cell, i) => {
        cell.toggleAttribute("data-used", required.includes(id) && (i === 0 || columns.includes(i)));
        cell.innerHTML = present.has(id) ? cells[i] : i === 0 ? `缺${evidenceRows[id]}` : "—";
      });
    }
    recover.disabled = !missing.length || current === "all";
    status.textContent = `可写 ${supportedCount} / ${claims.length} 句`;
    note.textContent = current === "all" || !missing.length ? explanations[current]
      : `这句还缺${missing.map(id => evidenceRows[id]).join("、")}。${missing.includes("header") ? "哪列是中位数？单位是秒还是毫秒？单看数字分不出来。" : current === "single" ? "对照组的数值不能填进文档行。" : "要比较两种方法，得把同一列的两行都找回来。"}`;
  };
  for (const button of claims) button.addEventListener("click", () => {
    current = button.dataset.claim as Claim;
    render();
  });
  for (const { kept } of rows) kept.addEventListener("change", render);
  recover.addEventListener("click", () => {
    const { missing } = checkClaim(current, available());
    for (const { id, kept } of rows) if (missing.includes(id)) kept.checked = true;
    render();
  });
  root.querySelector("[data-reset]")!.addEventListener("click", () => {
    for (const { kept } of rows) kept.checked = true;
    current = "median";
    render();
  });
  render();
}

bootTopic({
  "why": () => lab("#rg-cost"),
  "chunking": () => lab("#rg-chunk"),
  "embedding": () => lab("#rg-index"),
  "hybrid": () => lab("#rg-rrf"),
  "rerank": () => lab("#rg-rerank"),
  "query": () => initChoiceDetail("#rg-query", queryKinds, "REWRITE"),
  "assembly": () => { lab("#rg-assembly"); evidenceLab(); },
  "agentic": () => initStepper("#rg-hop", hopSteps, "按“单步”沿一个两跳问题查看每次检索、抽取与停止判断。"),
  "practice": () => lab("#rg-metrics"),
});
