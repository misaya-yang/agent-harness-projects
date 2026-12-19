import { clearPresetOnEdit } from "./play-presets";
import { bootTopic, initStepper, initCalculator, initChoiceDetail, barsSvg, fmt, pct, compact, esc, type CalcValues, type CalcResult } from "../modules/topic-kit";

// 工具管理专题的交互实验。计算器的默认读数由同一套函数预先写进 HTML。

const usd = (value: number): string => `$${value >= 100 ? fmt(value, 0) : fmt(value, 2)}`;

/* ---------- 01 描述对比 ---------- */
function descLab(): void {
  initChoiceDetail("#tl-desc", {
    v1: { title: "原版：各一行，几乎无法区分", status: "ambiguous", label: "VERDICT · 区分不了", body: "<code>search_docs: Search documents.</code> 与 <code>search_code: Search the codebase.</code> 都只说了“搜索”。用户问“退款逻辑在哪”，“文档”和“代码库”都说得通，模型只能靠名字猜。参数都叫 <code>query</code>，也没有给出线索。" },
    v2: { title: "加上“何时使用”", status: "better", label: "VERDICT · 好一些", body: "<code>search_code</code> 补了一句“用户问实现、函数、报错位置时使用”，<code>search_docs</code> 补了“问产品用法、配置说明、发布说明时使用”。模型第一次有了按意图选择的依据。" },
    v3: { title: "再加反例与返回格式", status: "clear", label: "VERDICT · 能区分", body: "两边都写明“不要用于……”：<code>search_docs</code> 写“不包含源代码，找函数请用 search_code”，并说明返回格式（<code>path:line</code> 片段，或文档标题加链接）。反例最能消除重叠，因为它直接回答了“两个都像时选哪个”。" },
    v4: { title: "合并成一个 search(scope)", status: "merged", label: "VERDICT · 换个思路", body: "只保留一个工具，加一个枚举参数 <code>scope: \"code\" | \"docs\" | \"both\"</code>，并在 description 里解释每个取值。选择问题从“选哪个工具”变成“填哪个参数”，<code>both</code> 也给了模型兜底。代价是结果格式要统一，权限也要按 scope 区分。" },
  }, "VERDICT");
}

/* ---------- 02 粒度：细粒度 vs 合并 ---------- */
export function granularityCalc(v: CalcValues): CalcResult {
  const L = Math.round(v.depth), E = v.entries, K = Math.round(v.reads), F = v.file;
  const base = 6000, callCost = 60;
  const fine: number[] = [...Array(L).fill(E * 8 + callCost), ...Array(K).fill(F + callCost)];
  const merged = [8 * 40 + callCost, 1200 + callCost];
  const total = (adds: number[]) => { let ctx = base, sum = 0; for (const a of adds) { sum += ctx; ctx += a; } return { sum: sum + ctx, peak: ctx, trips: adds.length + 1 }; };
  const f = total(fine), m = total(merged);
  const view = barsSvg([
    { label: "细粒度 · 总输入", value: f.sum, tone: "mute", text: `${compact(f.sum)} · ${f.trips} 次请求` },
    { label: "合并后 · 总输入", value: m.sum, tone: "accent", text: `${compact(m.sum)} · ${m.trips} 次请求` },
    { label: "细粒度 · 峰值上下文", value: f.peak, tone: "mute", text: compact(f.peak) },
    { label: "合并后 · 峰值上下文", value: m.peak, tone: "accent", text: compact(m.peak) },
  ]);
  return {
    outputs: { fine: compact(f.sum), merged: compact(m.sum), ratio: `${fmt(f.sum / m.sum, 1)}×`, trips: `${f.trips} → ${m.trips}` },
    view,
    note: `细粒度工具集要列 ${L} 层目录（每次 ${fmt(E, 0)} 条 ≈ ${compact(E * 8)} token），再打开 ${K} 个文件，才能找到目标；每一步都把之前的列表和文件重发一遍。合并后的 code_search 一次返回 8 条“路径:行号 片段”，再读一段 120 行的范围。差距主要来自二次项：早期加入的大块输出会被后面每次请求重复计费。`,
    status: `${f.trips} vs ${m.trips} requests`,
    verdict: f.sum / m.sum > 3 ? "warn" : "ok",
  };
}

/* ---------- 03 错误信息与自我修复 ---------- */
function repairLab(): void {
  initChoiceDetail("#tl-repair", {
    e500: { title: "500 Internal Server Error", status: "≈ 不可修复", label: "模型下一步", body: "模型不知道错在哪个字段，常见反应是原样重试一次，再换个说法重试，最后告诉用户“服务暂时不可用”。这是把后端异常原样抛给了模型。按 MCP 规范，参数错误应作为工具执行错误（<code>isError: true</code>）返回，而不是协议错误或服务端异常。" },
    invalid: { title: "Invalid arguments", status: "≈ 靠猜", label: "模型下一步", body: "模型知道参数有问题，但不知道是哪个。它可能改 <code>room</code>，可能把 <code>date</code> 改成“2026年12月2日”，平均要试两三次才能撞对。" },
    schema: { title: "date: must match format \"date\"", status: "≈ 一次修好", label: "模型下一步", body: "指出了字段和格式，模型大概率改成 <code>YYYY-MM-DD</code>。但它还得自己把“下周三”换算成具体日期，而它不一定知道今天是几号，可能换算错了一周。" },
    hint: { title: "字段 + 收到的值 + 期望格式 + 示例 + 换算依据", status: "一次修好", label: "模型下一步", body: "<code>date 收到 \"下周三\"，需要 YYYY-MM-DD，例如 \"2026-12-02\"。今天是 2026-11-28（周六），下周三是 2026-12-02。room 可选值：A1 / A2 / B1。</code> 模型拿到了换算所需的全部信息，下一次调用直接正确。错误信息本身就是给模型的提示词。" },
  }, "NEXT CALL");
}

/* ---------- 04 规模与延迟加载 ---------- */
const teachAcc = (n: number): number => Math.min(0.98, Math.max(0.4, 0.98 - 0.07 * Math.log2(Math.max(n, 10) / 10)));
export function selectCalc(v: CalcValues): CalcResult {
  const T = Math.round(v.tools), t = v.per, s = v.deferred / 100, m = Math.round(v.loaded), R = Math.round(v.requests), q = Math.round(v.searches);
  const searchDef = 600, recall = 0.92, price = 3;
  const deferred = Math.round(s * T);
  const resident = (T - deferred) * t;
  const searchPart = s > 0 ? searchDef : 0;
  const loadedPart = Math.min(m, deferred) * t;
  const perReq = resident + searchPart + loadedPart;
  const extra = s > 0 ? q * perReq : 0;
  const session = R * perReq + extra;
  const visible = T - deferred + Math.min(m, deferred);
  const p = teachAcc(visible);
  const acc = p * (1 - (deferred / T) * (1 - recall));
  const baseline = T * t * R;
  const change = session === baseline ? "总量持平" : `整个会话${session < baseline ? "省下" : "多用"} ${pct(Math.abs(1 - session / baseline))}`;
  const w = 520, h = 150, padL = 36, padB = 24;
  const x = (n: number) => padL + (n / 300) * (w - padL - 12);
  const y = (a: number) => h - padB - ((a - 0.4) / 0.6) * (h - padB - 10);
  const pts = Array.from({ length: 61 }, (_, i) => { const n = Math.max(1, i * 5); return `${fmt(x(n), 1)},${fmt(y(teachAcc(n)), 1)}`; }).join(" ");
  const curve = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="教学曲线：可见工具越多，选对工具的概率越低"><line class="axis" x1="${padL}" x2="${w - 12}" y1="${h - padB}" y2="${h - padB}"/><polyline class="line-accent" points="${pts}"/><circle class="mark-mute" cx="${fmt(x(T), 1)}" cy="${fmt(y(teachAcc(T)), 1)}" r="5"/><circle class="mark-ok" cx="${fmt(x(visible), 1)}" cy="${fmt(y(p), 1)}" r="6"/><text class="tick" x="${padL - 4}" y="${fmt(y(0.98) + 4, 1)}" text-anchor="end">98%</text><text class="tick" x="${padL - 4}" y="${fmt(y(0.4) + 4, 1)}" text-anchor="end">40%</text><text class="tick" x="${padL}" y="${h - 6}">0</text><text class="tick" x="${w - 12}" y="${h - 6}" text-anchor="end">300 个可见工具</text><text class="label" x="${w - 14}" y="22" text-anchor="end">教学曲线，非实测</text></svg>`;
  const bars = barsSvg([
    { label: "常驻定义", value: resident, tone: "mute", text: compact(resident) },
    { label: "搜索工具", value: searchPart, tone: "accent", text: compact(searchPart) },
    { label: "按需加载", value: loadedPart, tone: "ok", text: compact(loadedPart) },
  ], Math.max(T * t, 1));
  return {
    outputs: { per: compact(perReq), session: compact(session), cost: usd((session * price) / 1e6), acc: pct(acc, 0) },
    view: bars + curve,
    note: `${s > 0 ? `${T} 个工具中有 ${deferred} 个改为延迟加载。每次请求的工具定义从 ${compact(T * t)} 变成 ${compact(perReq)}。计入 ${q} 次额外搜索后，${change}。` : `${T} 个工具全部常驻，每次请求先付 ${compact(T * t)} token。`}准确率是教学模型：可见工具越多越容易选错；延迟加载的工具还要先被搜到（这里假设搜索召回 ${pct(recall, 0)}）。`,
    status: `${visible} visible / ${T} tools`,
    verdict: perReq > 30000 ? "warn" : "ok",
  };
}

/* ---------- 05 执行编排 ---------- */
const calls = [
  { id: "c1", name: "read_file a.ts", reads: ["a"], writes: [] as string[] },
  { id: "c2", name: "grep \"refund\"", reads: ["*"], writes: [] as string[] },
  { id: "c3", name: "edit_file a.ts", reads: ["a"], writes: ["a"] },
  { id: "c4", name: "read_file b.ts", reads: ["b"], writes: [] as string[] },
  { id: "c5", name: "run_tests", reads: ["*"], writes: [] as string[] },
];
const touches = (r: string[], w: string[]) => w.some((x) => r.includes("*") || r.includes(x));
const conflict = (i: number, j: number) => touches(calls[i].reads, calls[j].writes) || touches(calls[j].reads, calls[i].writes) || calls[i].writes.some((x) => calls[j].writes.includes(x));
export function scheduleCalc(v: CalcValues): CalcResult {
  const dur = [v.d1, v.d2, v.d3, v.d4, v.d5];
  const limit = Math.round(v.limit), mode = Math.round(v.mode);
  const n = calls.length;
  const deps: number[][] = calls.map(() => []);
  if (mode === 0) for (let i = 1; i < n; i += 1) deps[i] = [i - 1];
  if (mode === 2) {
    const segOf: number[] = []; let seg = 0; let members: number[] = [];
    for (let i = 0; i < n; i += 1) { if (members.some((j) => conflict(i, j))) { seg += 1; members = []; } members.push(i); segOf[i] = seg; }
    for (let i = 0; i < n; i += 1) deps[i] = calls.map((_, j) => j).filter((j) => segOf[j] < segOf[i]);
  }
  if (mode === 3) {
    // 保持每对冲突调用的先后关系。c4 只读 b.ts，可以独立于 c3、c5 推进。
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (conflict(i, j)) deps[i].push(j);
  }
  const start = Array<number>(n).fill(-1), end = Array<number>(n).fill(-1);
  let t = 0; let guard = 0;
  while (end.some((e) => e < 0) && guard < 50) {
    guard += 1;
    const running = calls.map((_, i) => i).filter((i) => start[i] >= 0 && end[i] > t + 1e-9);
    for (let i = 0; i < n && running.length < limit; i += 1) {
      if (start[i] >= 0) continue;
      if (deps[i].every((j) => end[j] >= 0 && end[j] <= t + 1e-9)) { start[i] = t; end[i] = t + dur[i]; running.push(i); }
    }
    const next = calls.map((_, i) => i).filter((i) => start[i] >= 0 && end[i] > t + 1e-9).map((i) => end[i]);
    if (!next.length) break;
    t = Math.min(...next);
  }
  const total = Math.max(...end);
  const violations: string[] = [];
  for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) {
    if (conflict(i, j) && start[j] < end[i] - 1e-9 && start[i] < end[j] - 1e-9) violations.push(`${calls[i].id}/${calls[j].id}`);
  }
  const doneOrder = calls.map((c, i) => ({ id: c.id, e: end[i] })).sort((a, b) => a.e - b.e).map((x) => x.id);
  const w = 520, rowH = 26, padL = 196, top = 8, scale = (w - padL - 70) / Math.max(total, 0.001);
  const rows = calls.map((c, i) => {
    const bad = violations.some((p) => p.split("/").includes(c.id));
    return `<text class="tick" x="${padL - 8}" y="${top + i * rowH + 15}" text-anchor="end">${esc(c.id)} ${esc(c.name)}</text><rect class="${bad ? "mark-deny" : "mark-accent"}" x="${fmt(padL + start[i] * scale, 1)}" y="${top + i * rowH + 3}" width="${fmt(Math.max(2, dur[i] * scale), 1)}" height="16" rx="3"/><text class="tick" x="${fmt(Math.min(padL + end[i] * scale + 6, w - 62), 1)}" y="${top + i * rowH + 15}">${fmt(end[i], 1)}s</text>`;
  }).join("");
  const view = `<svg viewBox="0 0 ${w} ${top + n * rowH + 22}" role="img" aria-label="五个调用的甘特图，红色表示与冲突调用的执行时间重叠">${rows}<line class="axis" x1="${padL}" x2="${w - 70}" y1="${top + n * rowH + 4}" y2="${top + n * rowH + 4}"/><text class="tick" x="${padL}" y="${top + n * rowH + 18}">0</text><text class="tick" x="${w - 70}" y="${top + n * rowH + 18}" text-anchor="end">${fmt(total, 1)} s</text></svg>`;
  const modeName = ["串行", "全部并行", "按冲突分段", "只等前置调用"][mode];
  const gap = start[4] - end[2];
  const order = `进度按 ${doneOrder.join(" → ")} 显示。回注仍按 c1 到 c5 排列。`;
  const dependency = mode === 2 && gap > 1e-9 ? `c3 在第 ${fmt(end[2], 1)} 秒已写完。分段要等同组的 c4 也读完，测试又等了 ${fmt(gap, 1)} 秒。换成只等前置调用，能省掉这段吗？`
    : mode === 3 ? `c3 等 c1、c2 读完才改。c5 只依赖 c3，${gap > 1e-9 ? "并发名额占满，还要排队" : "写完就能测"}。c4 单独读 b.ts。`
    : mode === 2 ? "同组的 c4 没拖慢测试。把 c4 调到 5 秒，看看 c5 的起点。" : "";
  return {
    outputs: { total: `${fmt(total, 1)} s`, done: doneOrder.join(" "), inject: calls.map((c) => c.id).join(" "), bad: String(violations.length) },
    view,
    note: violations.length
      ? `${violations.join("、")} 在时间上重叠。edit_file 写 a.ts 时，另一个调用正在读它，可能读到旧内容或中间版本。${violations.some((p) => p.includes("c5")) ? "测试在修改完成前就启动了，不能凭这次通过断言新代码可用。" : ""}`
      : dependency + order,
    status: `${modeName} · 并发 ${limit}`,
    verdict: violations.length ? "deny" : mode === 0 ? "warn" : "ok",
  };
}

/* ---------- 06 大结果的回注策略 ---------- */
export function truncateCalc(v: CalcValues): CalcResult {
  const lines = Math.round(v.lines), tpl = v.tpl, limit = v.limit, strat = Math.round(v.strat), pos = v.pos / 100, r = Math.round(v.remain);
  const all = lines * tpl, at = pos * all;
  let injected = all, status = "可见", extraTrips = 0, extraTokens = 0;
  const kept: Array<[number, number]> = [];
  if (strat === 0) { kept.push([0, all]); status = all > 20000 ? "可见，但埋在长输出中间" : "可见"; }
  if (strat === 1) { const hd = Math.min(all, limit); injected = hd + 40; kept.push([0, hd]); status = at < hd ? "可见" : "丢失：没有说明还剩多少"; }
  if (strat === 2) { const hd = Math.min(all, 0.7 * limit), tl = Math.min(all - hd, 0.3 * limit); injected = hd + tl + 60; kept.push([0, hd], [all - tl, all]); status = at < hd || at > all - tl ? "可见" : "可追取：说明里给了 offset"; if (status.startsWith("可追取")) { extraTrips = 1; extraTokens = Math.min(limit, 2000); } }
  if (strat === 3) { const pg = Math.min(all, limit); injected = pg + 30; kept.push([0, pg]); const pages = Math.max(1, Math.ceil((at + 1) / limit)); if (pages > 1) { status = `可追取：要再翻 ${pages - 1} 页`; extraTrips = pages - 1; extraTokens = (pages - 1) * limit; } }
  if (strat === 4) { const pv = Math.min(all, 20 * tpl); injected = pv + 80; kept.push([0, pv]); status = at < pv ? "可见" : "可追取：在文件里 grep"; if (at >= pv) { extraTrips = 1; extraTokens = 300; } }
  const repaid = injected * r + extraTokens * Math.max(0, r - 1);
  const w = 520, h = 70, padL = 8, sx = (w - 2 * padL) / Math.max(all, 1);
  const keptRects = kept.map(([a, b]) => `<rect class="mark-accent" x="${fmt(padL + a * sx, 1)}" y="14" width="${fmt(Math.max(1.5, (b - a) * sx), 1)}" height="22" rx="2"/>`).join("");
  const strip = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="整段输出：强调色是注入上下文的部分，竖线是真正需要的那一行"><rect class="mark-mute" x="${padL}" y="14" width="${w - 2 * padL}" height="22" rx="2"/>${keptRects}<rect class="${status.startsWith("丢失") ? "mark-deny" : "mark-ok"}" x="${fmt(padL + at * sx - 1.5, 1)}" y="8" width="3" height="34"/><text class="tick" x="${padL}" y="58">输出共 ${compact(all)} token</text><text class="tick" x="${w - padL}" y="58" text-anchor="end">需要的行在 ${pct(pos, 0)} 处</text></svg>`;
  const bars = barsSvg([
    { label: "本次注入", value: injected, tone: "accent", text: compact(injected) },
    { label: "追取代价", value: extraTokens, tone: "ok", text: extraTrips ? `${compact(extraTokens)} · +${extraTrips} 次往返` : "0" },
    { label: `后续 ${r} 步重付`, value: repaid, tone: "mute", text: compact(repaid) },
  ]);
  const names = ["原样返回", "头部截断", "头尾截断 + 说明", "分页", "落盘 + 预览"];
  return {
    outputs: { injected: compact(injected), repaid: compact(repaid), info: status.split("：")[0], trips: `+${extraTrips}` },
    view: strip + bars,
    note: `${names[strat]}：${status}。这段结果只要还留在历史里，之后的每次请求都会再发一遍，所以真正的成本是“注入量 × 剩余步数”。${strat === 1 ? "只截头、不写说明最危险：模型不知道后面还有内容。" : strat === 0 && all > limit ? "原样返回时信息都在，但模型要在几万 token 里找到那一行。" : ""}`,
    status: names[strat],
    verdict: status.startsWith("丢失") ? "deny" : injected > 20000 ? "warn" : "ok",
  };
}

/* ---------- 07 MCP 往返 ---------- */
function mcpLab(): void {
  initStepper("#tl-mcp", [
    { event: "→ server/discover  _meta.protocolVersion = 2026-07-28", note: "按 2026-07-28 版规范，没有握手，每个请求都在 _meta 里自带协议版本和客户端能力。server/discover 不是必需的，但能一次拿到服务器支持的版本和能力。", kind: "sys" },
    { event: "← supportedVersions [2026-07-28] · capabilities { tools: { listChanged: true } }", note: "服务器声明支持 tools，并会在工具列表变化时发通知。如果它只支持旧版（2025-11-25 及更早，靠 initialize 握手），新版客户端就要回退到握手流程。", kind: "tool" },
    { event: "→ tools/list", note: "客户端拉取工具列表。列表支持游标分页，可以按请求携带的授权返回不同子集，但不能随连接状态变化。", kind: "sys" },
    { event: "← tools: [create_issue, search_issues, …] · nextCursor · ttlMs 300000", note: "每个工具有 name、description、inputSchema，可选 outputSchema 与 annotations。规范要求客户端把来自不可信服务器的 annotations 视为不可信。", kind: "tool" },
    { event: "host: 渲染为 github__create_issue 等，放进模型请求", note: "宿主把工具定义加上服务器前缀，避免与其他服务器的同名工具冲突，再放进模型请求。规范指出工具名只在单个服务器内唯一。", kind: "sys" },
    { event: "model → tool_use github__create_issue {title, body}", note: "模型选择了工具。宿主去掉前缀，路由到对应的服务器；执行前照常做权限检查。", kind: "model" },
    { event: "→ tools/call {name: create_issue, arguments}  (HTTP: Authorization: Bearer …)", note: "Streamable HTTP 传输下，每个请求都带访问令牌；没有令牌时服务器返回 401，并在 WWW-Authenticate 头里指向它的受保护资源元数据，客户端据此走 OAuth。", kind: "sys" },
    { event: "← result {resultType: complete, content: [...], isError: false}", note: "执行成功。如果是参数不合法或业务错误，服务器返回 isError: true 的结果，内容写明原因，让模型自己修正；未知工具、请求格式错误才走 JSON-RPC 协议错误。", kind: "tool" },
    { event: "host → model: tool_result（按调用 id 配对）", note: "宿主把 MCP 结果转换成模型 API 的结果块，按调用顺序写回历史。", kind: "ok" },
    { event: "← notifications/tools/list_changed（经 subscriptions/listen）→ 重新 tools/list", note: "服务器的工具集变了，客户端重新拉取列表。工具列表改变会让模型请求的前缀失效，最好在两次任务之间更新，而不是在一次运行中途。", kind: "warn" },
  ], "单步查看一次 MCP 工具调用从发现到回注的全过程（按 2026-07-28 版规范）。");
}

/* ---------- 08 致命三要素 ---------- */
export function trifectaCalc(v: CalcValues): CalcResult {
  const priv = v.priv === 1, untrusted = v.untrusted === 1, egress = v.egress === 1;
  const approve = v.approve === 1, allow = v.allow === 1, taint = v.taint === 1;
  const legs = [priv, untrusted, egress].filter(Boolean).length;
  let risk = "低", path = "三要素不全，单次注入凑不齐“读到—被指使—发出去”这条链。", verdict: CalcResult["verdict"] = "ok";
  if (priv && untrusted && egress) {
    if (taint) { risk = "低"; path = "读到不可信内容后，本次运行自动关闭外发能力：组合在运行时被拆开，代价是之后的任务不能再联网。"; }
    else if (allow && approve) { risk = "中"; path = "攻击者得找到一个白名单内、又能接收数据的出口（比如能留言的代码托管站），还要骗过人工确认。"; verdict = "warn"; }
    else if (allow || approve) { risk = "中高"; path = allow ? "白名单收窄了出口，但只要白名单里有能写入内容的站点，私钥就能藏在一条评论里发出去。" : "每次外发都要人点确认，但连续几十次确认之后，人往往不再细看内容。"; verdict = "warn"; }
    else { risk = "高"; path = "网页里的指令 → 模型读取私有文件 → 用 web_fetch 把内容拼进 URL 发出。三步都不需要用户参与。"; verdict = "deny"; }
  } else if (legs === 2) {
    path = !egress ? "没有外发通道：注入仍可能误导模型改坏文件，但数据出不去。" : !priv ? "没有私有数据：注入能让模型乱发请求，但没有值得偷的东西。" : "没有不可信输入：只要工具描述与结果都来自可信来源，就没人能下指令。注意：网页、邮件、issue 都算不可信。";
    risk = "低";
  }
  const nodes: Array<[string, number, number, boolean]> = [["私有数据", 260, 34, priv], ["不可信内容", 92, 176, untrusted], ["对外通信", 428, 176, egress && !taint]];
  const edges = [[0, 1], [1, 2], [0, 2]].map(([a, b]) => { const on = nodes[a][3] && nodes[b][3]; return `<line class="${on ? "line-accent" : "line-mute"}" x1="${nodes[a][1]}" y1="${nodes[a][2]}" x2="${nodes[b][1]}" y2="${nodes[b][2]}"/>`; }).join("");
  const circles = nodes.map(([label, cx, cy, on]) => `<circle class="${on ? "mark-deny" : "mark-mute"}" cx="${cx}" cy="${cy}" r="12"/><text class="label" x="${cx}" y="${cy + (cy < 100 ? -20 : 32)}" text-anchor="middle">${label}</text>`).join("");
  const view = `<svg viewBox="0 0 520 230" role="img" aria-label="三要素三角形：亮起的边表示两种能力同时存在">${edges}${circles}<text class="label" x="260" y="140" text-anchor="middle">风险：${risk}</text></svg>`;
  const defense = legs < 3 ? "缺一条腿" : taint ? "运行时拆开组合" : allow && approve ? "白名单 + 确认" : allow ? "出网白名单" : approve ? "人工确认" : "没有";
  return { outputs: { risk, legs: `${legs} / 3`, defense }, view, note: path, status: `${legs} legs${taint ? " · taint" : ""}`, verdict };
}

bootTopic({
  "anatomy": descLab,
  "design": () => initCalculator("#tl-granularity", granularityCalc, { depth: (x) => fmt(x, 0), entries: (x) => fmt(x, 0), reads: (x) => fmt(x, 0), file: compact }),
  "schema": repairLab,
  "selection": () => initCalculator("#tl-select", selectCalc, { tools: (x) => fmt(x, 0), per: (x) => fmt(x, 0), deferred: (x) => `${fmt(x, 0)}%`, loaded: (x) => fmt(x, 0), requests: (x) => fmt(x, 0), searches: (x) => fmt(x, 0) }),
  "execution": () => {
    clearPresetOnEdit("#tl-schedule");
    initCalculator("#tl-schedule", scheduleCalc, { d1: (x) => `${fmt(x, 1)} s`, d2: (x) => `${fmt(x, 1)} s`, d3: (x) => `${fmt(x, 1)} s`, d4: (x) => `${fmt(x, 1)} s`, d5: (x) => `${fmt(x, 1)} s`, limit: (x) => fmt(x, 0) });
  },
  "results": () => initCalculator("#tl-truncate", truncateCalc, { lines: (x) => fmt(x, 0), tpl: (x) => fmt(x, 0), limit: compact, pos: (x) => `${fmt(x, 0)}%`, remain: (x) => fmt(x, 0) }),
  "mcp": mcpLab,
  "security": () => initCalculator("#tl-trifecta", trifectaCalc),
});
