import { clearPresetOnEdit } from "./play-presets";
import { bootTopic, initStepper, initCalculator, barsSvg, fmt, pct, compact, esc, type CalcValues, type CalcResult } from "../modules/topic-kit";

// Agent Harness 专题的交互实验。所有数字都在这里按公式计算；HTML 里的初始读数由同一套函数预先算出。

const usd = (value: number): string => `$${value >= 100 ? fmt(value, 0) : value >= 1 ? fmt(value, 2) : fmt(value, 3)}`;
const secs = (value: number): string => (value >= 90 ? `${fmt(value / 60, 1)} min` : `${fmt(value, 1)} s`);

/* ---------- 01 一次回合的步进机 ---------- */
function turnLab(): void {
  initStepper("#hn-turn", [
    { event: "user: 修复 parseConfig 的空值崩溃", note: "用户消息先追加到历史。此时还没有任何模型调用，历史只有一条。", kind: "sys" },
    { event: "request#1  system 2.1k + tools 3.4k + history 0.1k", note: "harness 把系统提示、工具定义和历史拼成一次请求。模型看到的只是这一段 token，它不记得任何更早的请求。", kind: "sys" },
    { event: "model → text + tool_use c1 read_file + tool_use c2 grep", note: "模型一次给出两个调用请求，stop_reason = tool_use。文字只是说明，循环不会因为有文字就结束。", kind: "model" },
    { event: "check c1, c2: schema ok · read-only · allowed", note: "执行前先校验参数、查权限规则。两个调用都是只读，可以并行。", kind: "sys" },
    { event: "run c1 ‖ c2  (c2 先完成 0.2s, c1 0.6s)", note: "两个工具并发执行。grep 先完成，但结果暂不写回。", kind: "tool" },
    { event: "append tool_result c1, c2（按调用顺序）", note: "结果按调用顺序写进同一条消息，每条都引用自己的调用 id。完成顺序只用于界面进度。", kind: "tool" },
    { event: "stop? 有工具结果待模型处理 → 继续", note: "停止检查：最近一次回复含工具调用，预算未超，没有重复调用，所以继续。", kind: "sys" },
    { event: "request#2  history 0.1k → 3.9k", note: "第二次请求重发全部历史，比第一次多了 3.8k token：调用和结果都留在里面。", kind: "sys" },
    { event: "model → text: 已在 parseConfig 开头加空值判断", note: "这次回复没有工具调用，stop_reason = end_turn。", kind: "model" },
    { event: "persist turn · return final text", note: "回合结束：把最终消息写入日志，再返回给用户。两次模型调用、两次工具执行，构成一个回合。", kind: "ok" },
  ], "单步执行一次带两个工具调用的回合，观察哪些事由模型决定、哪些由 harness 完成。");
}

/* ---------- 02 停止预算 ---------- */
export function budgetCalc(v: CalcValues): CalcResult {
  const n = Math.round(v.n), base = v.base, d = v.d, hit = v.hit / 100, budget = v.budget;
  const priceIn = 3, priceOut = 15, outPerStep = 300; // 教学价格：每百万 token 美元
  const rate = (hit * 0.1 + (1 - hit)) * priceIn / 1e6;
  let total = 0, cum = 0, stopAt = 0;
  const points: Array<[number, number]> = [[0, 0]];
  const flat: Array<[number, number]> = [[0, 0]];
  const firstCost = base * rate + outPerStep * priceOut / 1e6;
  for (let i = 0; i < n; i += 1) {
    const input = base + d * i;
    total += input;
    cum += input * rate + outPerStep * priceOut / 1e6;
    if (!stopAt && cum > budget) stopAt = i + 1;
    points.push([i + 1, cum]);
    flat.push([i + 1, firstCost * (i + 1)]);
  }
  const last = base + d * (n - 1);
  const quad = (d * n * (n - 1)) / 2;
  const w = 520, h = 210, padL = 90, padB = 30, padT = 20;
  const yMax = Math.max(cum, budget) * 1.08 || 1;
  const x = (i: number) => padL + (i / n) * (w - padL - 12);
  const y = (c: number) => h - padB - (c / yMax) * (h - padB - padT);
  const line = (pts: Array<[number, number]>) => pts.map(([i, c]) => `${fmt(x(i), 1)},${fmt(y(c), 1)}`).join(" ");
  const by = y(budget);
  const ticks = [0, 0.5, 1].map((t) => `<text class="tick" x="${padL - 6}" y="${fmt(y(yMax * t) + 4, 1)}" text-anchor="end">${usd(yMax * t)}</text><line class="grid" x1="${padL}" x2="${w - 12}" y1="${fmt(y(yMax * t), 1)}" y2="${fmt(y(yMax * t), 1)}"/>`).join("");
  const marker = stopAt ? `<circle class="mark-deny" cx="${fmt(x(stopAt), 1)}" cy="${fmt(by, 1)}" r="5"/><text class="label" x="${fmt(Math.min(x(stopAt) + 8, w - 270), 1)}" y="${fmt(by - 5, 1)}">第 ${stopAt} 步超预算</text>` : "";
  const view = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="累计成本随步数增长的曲线，虚线是每步成本不变时的线性参照">${ticks}<line class="axis" x1="${padL}" x2="${w - 12}" y1="${h - padB}" y2="${h - padB}"/><polyline class="line-mute" points="${line(flat)}"/><polyline class="line-accent" points="${line(points)}"/><rect class="mark-deny" x="${padL}" y="${fmt(by - 0.75, 1)}" width="${w - padL - 12}" height="1.5"/><text class="tick" x="${w - 14}" y="${fmt(by - 5, 1)}" text-anchor="end">预算 ${usd(budget)}</text>${marker}<text class="tick" x="${padL}" y="${h - 8}">0</text><text class="tick" x="${w - 12}" y="${h - 8}" text-anchor="end">${n} 步</text></svg>`;
  return {
    outputs: { total: compact(total), last: compact(last), cost: usd(cum), stop: stopAt ? `第 ${stopAt} 步` : "未触发" },
    view,
    note: `最后一次请求是第一次的 ${fmt(last / base, 1)} 倍；总输入里有 ${pct(quad / total, 0)} 来自“历史越积越长”这一项 d·n(n−1)/2。${hit > 0 ? `缓存命中 ${pct(hit, 0)} 后，同样的 token 只花约 ${pct(hit * 0.1 + 1 - hit, 0)} 的输入费用，但曲线依旧向上弯。` : "把缓存命中率调高，曲线会压低，但不会变直。"}`,
    status: `n = ${n} · ${compact(total)} tokens`,
    verdict: stopAt ? "warn" : "ok",
  };
}

/* ---------- 03 消息历史校验与修复 ---------- */
type Msg = { role: "user" | "assistant" | "tool"; text?: string; calls?: string[]; results?: Array<{ id: string; error?: boolean; text: string }>; mark?: string };
type Issue = { kind: "orphan_call" | "orphan_result" | "not_adjacent" | "order"; id: string; at: number };

export function buildHistory(v: CalcValues): Msg[] {
  const h: Msg[] = [{ role: "user", text: "修复登录测试" }];
  h.push(v.orphanResult ? { role: "user", text: "[摘要] 已读取 auth.ts 并搜索 login" } : { role: "assistant", text: "先看代码", calls: ["c1", "c2"] });
  if (v.interleave) h.push({ role: "user", text: "顺便看看 README" });
  const r1 = { id: "c1", text: "auth.ts 120 行" }, r2 = { id: "c2", text: "3 处匹配" };
  const results = v.cancelled ? [r1] : v.reorder ? [r2, r1] : [r1, r2];
  h.push({ role: "tool", results });
  h.push({ role: "assistant", text: "运行测试", calls: ["c3"] });
  if (v.orphanCall) h.push({ role: "user", text: "继续" });
  else { h.push({ role: "tool", results: [{ id: "c3", text: "1 failed → fixed, 12 passed" }] }); h.push({ role: "assistant", text: "已修复" }); }
  return h;
}

export function validateHistory(h: Msg[]): Issue[] {
  const issues: Issue[] = [];
  h.forEach((m, i) => {
    if (m.role === "assistant" && m.calls?.length) {
      const next = h[i + 1];
      if (!next || next.role !== "tool") {
        const later = h.slice(i + 1).find((x) => x.role === "tool");
        if (next && later && m.calls.some((id) => later.results?.some((r) => r.id === id))) {
          issues.push({ kind: "not_adjacent", id: m.calls.join(","), at: i + 1 });
          m.calls.filter((id) => !later.results?.some((r) => r.id === id)).forEach((id) => issues.push({ kind: "orphan_call", id, at: i }));
        } else m.calls.forEach((id) => issues.push({ kind: "orphan_call", id, at: i }));
        return;
      }
      const got = next.results?.map((r) => r.id) ?? [];
      m.calls.filter((id) => !got.includes(id)).forEach((id) => issues.push({ kind: "orphan_call", id, at: i }));
      const common = got.filter((id) => m.calls!.includes(id));
      if (common.join() !== m.calls.filter((id) => got.includes(id)).join()) issues.push({ kind: "order", id: common.join(","), at: i + 1 });
    }
    if (m.role === "tool") {
      let j = i - 1; while (j >= 0 && h[j].role === "user" && !h[j].calls) j -= 1;
      const owner = h[j]?.role === "assistant" ? h[j].calls ?? [] : [];
      m.results?.filter((r) => !owner.includes(r.id)).forEach((r) => issues.push({ kind: "orphan_result", id: r.id, at: i }));
    }
  });
  return issues;
}

export function repairHistory(h: Msg[]): Msg[] {
  const out: Msg[] = [];
  const pending: Msg[] = [];
  for (let i = 0; i < h.length; i += 1) {
    const m = { ...h[i], results: h[i].results?.map((r) => ({ ...r })) };
    const prev = out[out.length - 1];
    if (m.role === "user" && prev?.role === "assistant" && prev.calls?.length && h.slice(i + 1).some((x) => x.role === "tool")) { pending.push({ ...m, mark: "后移" }); continue; }
    if (m.role === "tool") {
      const owner = prev?.role === "assistant" ? prev.calls ?? [] : [];
      const known = (m.results ?? []).filter((r) => owner.includes(r.id));
      const orphans = (m.results ?? []).filter((r) => !owner.includes(r.id));
      if (orphans.length) out.push({ role: "user", text: `[已摘要的工具结果] ${orphans.map((r) => r.text).join("；")}`, mark: "改写" });
      if (owner.length) {
        const sorted = owner.map((id) => known.find((r) => r.id === id) ?? { id, error: true, text: "cancelled: 调用未执行，没有输出" });
        const reordered = known.map((r) => r.id).join() !== owner.filter((id) => known.some((r) => r.id === id)).join();
        const added = sorted.length > known.length;
        out.push({ role: "tool", results: sorted, mark: added ? "补结果" : reordered ? "重排" : undefined });
      }
      out.push(...pending.splice(0));
      continue;
    }
    if (prev?.role === "assistant" && prev.calls?.length) {
      out.push({ role: "tool", results: prev.calls.map((id) => ({ id, error: true, text: "interrupted: 进程退出，未记录结果" })), mark: "补结果" });
    }
    out.push(m);
  }
  const tail = out[out.length - 1];
  if (tail?.role === "assistant" && tail.calls?.length) out.push({ role: "tool", results: tail.calls.map((id) => ({ id, error: true, text: "interrupted" })), mark: "补结果" });
  return out;
}

const describe = (m: Msg): string => {
  if (m.role === "tool") return (m.results ?? []).map((r) => `result ${r.id}${r.error ? "(error)" : ""}: ${r.text}`).join(" · ");
  return `${m.text ?? ""}${m.calls?.length ? ` → call ${m.calls.join(", ")}` : ""}`;
};
const kindLabel: Record<Issue["kind"], string> = { orphan_call: "调用缺结果", orphan_result: "结果无调用", not_adjacent: "调用与结果之间插入了消息", order: "结果顺序与调用不同" };

export function historyCalc(v: CalcValues): CalcResult {
  const h = buildHistory(v);
  const issues = validateHistory(h);
  const fixed = repairHistory(h);
  const hard = issues.filter((x) => x.kind !== "order").length;
  const rows = h.map((m, i) => {
    const mine = issues.filter((x) => x.at === i);
    const labels = [...new Set(mine.map((x) => x.kind))].map((kind) => { const count = mine.filter((x) => x.kind === kind).length; return `${kindLabel[kind]}${count > 1 ? ` ×${count}` : ""}`; });
    return `<tr${mine.length ? ' class="is-hit"' : ""}><td class="num">${i + 1}</td><td>${m.role}</td><td>${esc(describe(m))}</td><td>${esc(labels.join("；")) || "—"}</td></tr>`;
  }).join("");
  const fixedRows = fixed.map((m, i) => `<tr${m.mark ? ' class="is-hit"' : ""}><td class="num">${i + 1}</td><td>${m.role}</td><td>${esc(describe(m))}</td><td>${m.mark ?? ""}</td></tr>`).join("");
  const view = `<table class="mini-table"><caption>发送前的历史与校验结果</caption><thead><tr><th>#</th><th>角色</th><th>内容</th><th>问题</th></tr></thead><tbody>${rows}</tbody></table><table class="mini-table"><caption>repairHistory 之后</caption><thead><tr><th>#</th><th>角色</th><th>内容</th><th>修复</th></tr></thead><tbody>${fixedRows}</tbody></table>`;
  const verdict = hard ? "deny" : issues.length ? "warn" : "ok";
  const note = hard
    ? `原样发送会被 API 以 400 拒绝：${[...new Set(issues.filter((x) => x.kind !== "order").map((x) => kindLabel[x.kind]))].join("、")}。修复层补齐或改写之后才能发送；修复是给模型看的投影，日志里的原始事件不动。`
    : issues.length ? "多数 API 按 id 配对，顺序不同不一定报错；但按调用顺序写回能让重放和缓存都确定。" : "历史合法：每个调用都紧跟着自己的结果，没有多余结果。勾选左侧的故障，看校验器怎样定位、修复器怎样改写。";
  return { outputs: { issues: String(issues.length), verdict: hard ? "400 拒绝" : issues.length ? "可发送，需重排" : "可以发送", repairs: String(fixed.filter((m) => m.mark).length) }, view, note, status: hard ? "invalid" : issues.length ? "warning" : "valid", verdict };
}

/* ---------- 04 崩溃点模拟 ---------- */
const events = ["user_message", "request_started #1", "assistant_message: call c1", "tool_started c1", "tool_finished c1 + result", "request_started #2"];
const crashWritten = [2, 3, 4, 4, 5];
export function crashCalc(v: CalcValues): CalcResult {
  const p = Math.round(v.point), k = Math.round(v.kind);
  const written = crashWritten[p];
  const kinds = ["只读", "幂等写", "非幂等副作用"];
  const rows = events.map((e, i) => `<tr class="${i < written ? "" : "is-drop"}"><td class="num">e${i + 1}</td><td>${esc(e)}</td><td>${i < written ? "已落盘" : "丢失 / 未发生"}</td></tr>`).join("");
  let known = "", action = "", verdict: CalcResult["verdict"] = "ok";
  if (p === 0) { known = "模型请求已开始，完整回复未落盘"; action = "标明输出中断，检查预算后重新请求"; }
  else if (p === 1) { known = "已保存调用，尚无启动记录"; action = "重新核对授权和参数，再执行 c1"; }
  else if (p === 4) { known = "结果已落盘"; action = "不重跑工具，带着结果发下一次请求"; }
  else {
    known = "c1 有启动记录，结果尚未落盘";
    if (k === 2) { action = "保留未知状态，暂不重发"; verdict = "deny"; }
    else { action = k === 0 ? "重读，核对文件版本" : "重跑前核实目标不变且可安全重复"; verdict = "warn"; }
  }
  let note = p === 2 || p === 3 ? "崩溃点 C 与 D 在日志里完全相同，都停在 tool_started。先切到发通知的例子，看看哪种回执能让你改变决定。"
    : p === 1 ? "本例先持久化启动记录，再调用工具。因此没有启动记录才能推断它尚未执行。"
    : p === 0 ? "没有完整的调用可执行。用户可能已经看过半段回复，重试前要处理界面上的旧内容和已产生的费用。"
    : "结果已经提交，恢复时可以取回它，接着发下一次模型请求。";
  if (k === 2 && (p === 2 || p === 3)) {
    if (v.receipt === 1) {
      action = "补记送达回执，不再发送";
      note = "消息服务确认同一通知号、群聊和内容已送达。把回执追加到本地日志即可。若换个编号重发，大家会收到两条集合通知。";
      verdict = "ok";
    } else if (v.receipt === 2) {
      action = "重验地点、时间和授权，再决定补发";
      note = "服务端确认这一单已终止，未送达且不会再投递。这比暂时查不到记录多了一项保证。先看朋友们是否又换了集合地点。";
      verdict = "warn";
    } else {
      note = "群里那条“改到月湖集合”的通知可能已经发出。查询暂时没有返回记录，既可能还在排队，也可能回执尚未同步。切换 C、D，能从本地日志区分这两种情况吗？";
    }
  }
  return { outputs: { last: events[written - 1], known, action }, view: `<table class="mini-table"><thead><tr><th>#</th><th>事件</th><th>状态</th></tr></thead><tbody>${rows}</tbody></table>`, note, status: `${"ABCDE"[p]} · ${kinds[k]}`, verdict };
}

/* ---------- 05 退避时间表 ---------- */
const expectedMax = (ra: number, lo: number, hi: number): number => {
  if (hi <= lo) return Math.max(ra, lo);
  if (ra <= lo) return (lo + hi) / 2;
  if (ra >= hi) return ra;
  return (ra * (ra - lo) + (hi * hi - ra * ra) / 2) / (hi - lo);
};
export function backoffCalc(v: CalcValues): CalcResult {
  const base = v.base / 1000, factor = v.factor, cap = v.cap, n = Math.round(v.attempts), jitter = Math.round(v.jitter), p = v.p / 100, ra = v.ra;
  const waits: Array<{ lo: number; hi: number; mean: number; raw: number }> = [];
  for (let k = 0; k < n - 1; k += 1) {
    const raw = Math.min(cap, base * factor ** k);
    let lo = raw, hi = raw;
    if (jitter === 1) lo = 0; else if (jitter === 2) lo = raw / 2;
    const mean = ra > 0 ? expectedMax(ra, lo, hi) : (lo + hi) / 2;
    if (ra > 0) { lo = Math.max(lo, ra); hi = Math.max(hi, ra); }
    waits.push({ lo, hi, mean, raw });
  }
  const worst = waits.reduce((s, x) => s + x.hi, 0);
  const mean = waits.reduce((s, x) => s + x.mean, 0);
  const success = 1 - (1 - p) ** n;
  const w = 520, h = 120, padL = 16, padR = 16;
  const span = Math.max(worst, 0.001);
  const x = (t: number) => padL + (t / span) * (w - padL - padR);
  let t = 0;
  const marks: string[] = [`<circle class="mark-accent" cx="${fmt(x(0), 1)}" cy="64" r="6"/><text class="tick" x="${fmt(x(0), 1)}" y="88" text-anchor="middle">#1</text>`];
  waits.forEach((wt, i) => {
    const start = t;
    marks.push(`<rect class="mark-mute" x="${fmt(x(start + wt.lo), 1)}" y="56" width="${fmt(Math.max(1.5, x(start + wt.hi) - x(start + wt.lo)), 1)}" height="16" rx="3"/>`);
    t += wt.hi;
    marks.push(`<circle class="mark-accent" cx="${fmt(x(t), 1)}" cy="64" r="6"/><text class="tick" x="${fmt(x(t), 1)}" y="88" text-anchor="middle">#${i + 2}</text><text class="tick" x="${fmt(x(start + wt.hi / 2), 1)}" y="46" text-anchor="middle">${fmt(wt.hi, 1)}s</text>`);
  });
  const view = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="最坏情况下每次重试的发送时刻，灰条是抖动可能落入的区间"><line class="axis" x1="${padL}" x2="${w - padR}" y1="64" y2="64"/>${marks.join("")}<text class="tick" x="${padL}" y="112">0 s</text><text class="tick" x="${w - padR}" y="112" text-anchor="end">最坏 ${fmt(worst, 1)} s</text></svg>`;
  const capped = waits.filter((x) => x.raw >= cap).length;
  return {
    outputs: { worst: secs(worst), mean: secs(mean), success: pct(success, 1), requests: String(n) },
    view,
    note: `每次独立成功率 ${pct(p, 0)} 时，${n} 次内至少成功一次的概率是 1 − (1 − ${fmt(p, 2)})^${n} = ${pct(success, 1)}。${capped ? `有 ${capped} 次等待被上限 ${cap}s 截住。` : ""}${jitter === 0 ? "没有抖动时，同时失败的客户端会在同一时刻一起重试。" : jitter === 1 ? "全抖动把等待均匀摊到 [0, d]，平均只等一半。" : "等抖动保留至少一半的等待，再随机摊开另一半。"}${ra > 0 ? ` 服务端要求至少等 ${ra}s，抖动不能低于它。` : ""}`,
    status: `${n} attempts · ${["no jitter", "full jitter", "equal jitter"][jitter]}`,
    verdict: success >= 0.95 ? "ok" : success >= 0.8 ? "warn" : "deny",
  };
}

/* ---------- 06 三层权限 ---------- */
const actions = ["读项目文件", "改项目文件", "写工作区外", "联网命令 curl", "rm -rf build/"];
const modes = ["每次询问", "工作区内自动允许", "全部自动允许", "从不询问"];
const boxes = ["关闭", "工作区可写 · 禁网", "只读"];
export function permCalc(v: CalcValues): CalcResult {
  const a = Math.round(v.action), m = Math.round(v.mode), s = Math.round(v.box);
  const rule = a === 0 ? "allow" : a === 4 ? "deny" : "ask";
  let approval = "跳过", prompted = false, allowedByHuman = rule === "allow";
  if (rule === "ask") {
    if (m === 0) { approval = "弹窗 → 用户点允许"; prompted = true; allowedByHuman = true; }
    else if (m === 1) { if (a === 1) { approval = "自动允许"; allowedByHuman = true; } else { approval = "弹窗 → 用户点允许"; prompted = true; allowedByHuman = true; } }
    else if (m === 2) { approval = "自动允许"; allowedByHuman = true; }
    else { approval = "拒绝（不弹窗）"; allowedByHuman = false; }
  }
  const kernel = s === 0 ? true : s === 1 ? a === 0 || a === 1 || a === 4 : a === 0;
  const sandboxText = s === 0 ? "不限制" : kernel ? "允许" : a === 3 ? "网络被内核拦截" : "写入返回 EPERM";
  let result = "执行", layer = rule === "allow" ? "规则放行" : "审批放行", verdict: CalcResult["verdict"] = "ok";
  if (rule === "deny") { result = "拒绝"; layer = "策略规则"; verdict = "deny"; }
  else if (!allowedByHuman) { result = "拒绝"; layer = "审批模式"; verdict = "deny"; }
  else if (!kernel) { result = "拒绝"; layer = "OS 沙箱"; verdict = "deny"; }
  else if (s === 0 && a >= 2) { verdict = "warn"; layer = "只有审批在把关"; }
  const rows = [["1 策略规则", rule === "allow" ? "allow（规则放行）" : rule === "deny" ? "deny（规则禁止）" : "ask（没有匹配的规则）"], ["2 人工审批", rule === "ask" ? approval : "未进入"], ["3 OS 沙箱", rule === "deny" || !allowedByHuman ? "未执行" : sandboxText]];
  const view = `<table class="mini-table"><thead><tr><th>层</th><th>判定</th></tr></thead><tbody>${rows.map(([k, val]) => `<tr${val.includes("拒") || val.includes("禁") || val.includes("拦") || val.includes("EPERM") ? ' class="is-hit"' : ""}><td>${k}</td><td>${esc(val)}</td></tr>`).join("")}</tbody></table>`;
  const note = layer === "OS 沙箱"
    ? `${prompted ? "用户确实点了允许，" : "审批已经放行，"}但进程运行在“${boxes[s]}”沙箱里，内核不认审批结果。要让它执行，得由 harness 提供单独的“沙箱外运行”申请，而不是换一种审批模式。`
    : layer === "策略规则" ? "规则层的 deny 最先生效，审批和沙箱都不再参与。危险命令应该在这里拦，而不是指望用户每次都看清弹窗。"
    : layer === "审批模式" ? "“从不询问”不是“全部允许”：凡是需要询问的调用都直接拒绝。它适合无人值守的批处理。"
    : verdict === "warn" ? "能执行，但沙箱关闭后，审批是唯一一道防线；用户点一次允许，进程就拿到了全部权限。" : "规则或审批放行，沙箱也允许这类操作。";
  return { outputs: { result, layer, prompt: prompted ? "是" : "否" }, view, note, status: `${actions[a]} · ${modes[m]} · ${boxes[s]}`, verdict };
}

/* ---------- 07 插话与中断 ---------- */
const steerTable: string[][][] = [
  [["当前流结束、工具批次落定后", "无", "低：模型可能先发出几个你不想要的调用，它们照常执行"], ["整个回合自然结束后", "无", "低：当前方案会完整跑完"], ["立即取消流", "丢弃半截回复，或作为不完整消息保存", "低：还没有调用被执行"]],
  [["工具完成后、下一次模型请求前", "无（结果照常写回）", "中：正在写的文件会写完"], ["整个回合结束后", "无", "中：后续调用也会照常执行"], ["向工具发取消信号，超时后强杀", "为在途调用写合成结果，附已产生的部分输出", "高：可能留下半截文件，需要核对"]],
  [["立即进入下一次请求", "无", "低：这是最干净的插入点"], ["回合结束后", "无", "低"], ["回合直接结束", "无在途调用，不需要补", "低"]],
];
export function steerCalc(v: CalcValues): CalcResult {
  const t = Math.round(v.moment), a = Math.round(v.act);
  const [when, patch, risk] = steerTable[t][a];
  const moments = ["模型流式输出中", "工具执行中", "两次请求之间"];
  const acts = ["steer 插话", "queue 排队", "interrupt 中断"];
  const timeline = ["request", "stream", "tool_use", "execute", "tool_result", "request"];
  const at = t === 0 ? 1 : t === 1 ? 3 : 5;
  const insert = a === 1 ? -1 : a === 2 ? at : t === 0 ? 4 : t === 1 ? 4 : 5;
  const cells = timeline.map((name, i) => `<td${i === at ? ' class="is-hit"' : ""}>${i === at ? "▼ " : ""}${name}${i === insert && a === 0 ? " ⟵ 注入" : ""}${i === insert && a === 2 ? " ✕ 取消" : ""}</td>`).join("");
  return {
    outputs: { when, patch, risk: risk.split("：")[0] },
    view: `<table class="mini-table"><tbody><tr>${cells}</tr></tbody></table>`,
    note: `${moments[t]}收到“${acts[a]}”。${risk}。`,
    status: `${moments[t]} × ${acts[a]}`,
    verdict: risk.startsWith("高") ? "deny" : risk.startsWith("中") ? "warn" : "ok",
  };
}

/* ---------- 08 延迟瀑布 ---------- */
export function waterfallCalc(v: CalcValues): CalcResult {
  const n = Math.round(v.n), ttft = v.ttft, out = v.out, rate = v.rate, k = Math.round(v.k), tool = v.tool, par = v.par === 1;
  const decode = out / rate;
  const toolStep = k === 0 ? 0 : par ? tool : tool * k;
  const modelTotal = n * (ttft + decode), toolTotal = n * toolStep, total = modelTotal + toolTotal;
  const bars = barsSvg([
    { label: "首 token 等待", value: n * ttft, tone: "mute", text: secs(n * ttft) },
    { label: "解码输出", value: n * decode, tone: "accent", text: secs(n * decode) },
    { label: "工具执行", value: toolTotal, tone: "ok", text: secs(toolTotal) },
  ]);
  const w = 520, padL = 8, scale = (w - 2 * padL) / Math.max(total, 0.001);
  let t = 0; const segs: string[] = [];
  for (let i = 0; i < n; i += 1) {
    segs.push(`<rect class="mark-mute" x="${fmt(padL + t * scale, 2)}" y="10" width="${fmt(Math.max(0.5, ttft * scale), 2)}" height="18"/>`); t += ttft;
    segs.push(`<rect class="mark-accent" x="${fmt(padL + t * scale, 2)}" y="10" width="${fmt(Math.max(0.5, decode * scale), 2)}" height="18"/>`); t += decode;
    if (toolStep) { segs.push(`<rect class="mark-ok" x="${fmt(padL + t * scale, 2)}" y="10" width="${fmt(Math.max(0.5, toolStep * scale), 2)}" height="18"/>`); t += toolStep; }
  }
  const strip = `<svg viewBox="0 0 ${w} 46" role="img" aria-label="整次运行的时间线：灰色是首 token 等待，强调色是解码，绿色是工具">${segs.join("")}<text class="tick" x="${padL}" y="42">0</text><text class="tick" x="${w - padL}" y="42" text-anchor="end">${secs(total)}</text></svg>`;
  const top = Math.max(n * ttft, n * decode, toolTotal);
  const biggest = top === toolTotal ? "工具执行" : top === n * decode ? "解码输出" : "首 token 等待";
  return {
    outputs: { total: secs(total), model: pct(modelTotal / total, 0), tool: pct(toolTotal / total, 0) },
    view: bars + strip,
    note: `每次模型调用 ≈ ${fmt(ttft, 1)} + ${fmt(out, 0)} / ${fmt(rate, 0)} = ${fmt(ttft + decode, 1)} s。最大的一块是${biggest}。${k > 1 ? (par ? `${k} 个调用并行，工具段只算最慢的一个。` : `勾选并行，${k} 个只读调用的等待可以从 ${fmt(tool * k, 1)} s 降到 ${fmt(tool, 1)} s。`) : ""}缓存只能缩短首 token 等待，对解码和工具时间没有作用。`,
    status: `${n} steps · ${secs(total)}`,
    verdict: total > 300 ? "warn" : "ok",
  };
}

bootTopic({
  "minimal-loop": turnLab,
  "stop": () => initCalculator("#hn-budget", budgetCalc, { n: (x) => fmt(x, 0), base: compact, d: compact, hit: (x) => `${fmt(x, 0)}%`, budget: (x) => usd(x) }),
  "messages": () => initCalculator("#hn-history", historyCalc),
  "state": () => {
    clearPresetOnEdit("#hn-crash");
    initCalculator("#hn-crash", crashCalc);
  },
  "errors": () => initCalculator("#hn-backoff", backoffCalc, { base: (x) => `${fmt(x, 0)} ms`, factor: (x) => `×${fmt(x, 1)}`, cap: (x) => `${fmt(x, 0)} s`, attempts: (x) => fmt(x, 0), p: (x) => `${fmt(x, 0)}%`, ra: (x) => (x ? `${fmt(x, 0)} s` : "无") }),
  "permissions": () => initCalculator("#hn-perm", permCalc),
  "steering": () => initCalculator("#hn-steer", steerCalc),
  "observability": () => initCalculator("#hn-waterfall", waterfallCalc, { n: (x) => fmt(x, 0), ttft: (x) => `${fmt(x, 1)} s`, out: (x) => fmt(x, 0), rate: (x) => `${fmt(x, 0)} tok/s`, k: (x) => fmt(x, 0), tool: (x) => `${fmt(x, 1)} s` }),
});
