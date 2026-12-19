import { barsSvg, fmt, pct, compact, esc, type CalcValues, type CalcResult } from "../modules/topic-kit";

// Personal Agent 专题的计算器。页面里的初始读数由这些函数在默认参数下算出后写进 HTML。
// 截图 token 按算法站 3.2 的估算：每 28×28 像素一个视觉 token；其余参数都是教学模型。

/* ---------- 01 心跳与唤醒的账 ---------- */
export function heartbeatCalc(v: CalcValues): CalcResult {
  const every = Math.max(1, Math.round(v.every)), ctx = Math.round(v.ctx), hours = Math.round(v.hours), gate = v.gate >= 1, hit = v.hit / 100;
  const checks = (hours * 60) / every;
  const naiveCalls = checks, gatedCalls = checks * hit;
  const calls = gate ? gatedCalls : naiveCalls;
  const perDay = calls * ctx;
  const view = barsSvg([
    { label: "每次都问模型", value: naiveCalls * ctx * 30, tone: gate ? "mute" : "deny", text: `${compact(naiveCalls * ctx * 30)} token / 30 天` },
    { label: "先用代码查，有事才唤醒", value: gatedCalls * ctx * 30, tone: gate ? "accent" : "mute", text: `${compact(gatedCalls * ctx * 30)} token / 30 天` },
  ]);
  const note = gate
    ? `每天检查约 ${fmt(checks, 0)} 次，模型平均醒来 ${fmt(gatedCalls, 1)} 次。30 天省下约 ${compact((naiveCalls - gatedCalls) * ctx * 30)} 输入 token，但仍要做同样多的邮箱查询。`
    : `平均每天约 ${fmt(checks, 0)} 次检查，其中约 ${fmt(checks - gatedCalls, 1)} 次没有变化。每次仍然要把 ${compact(ctx)} token 送给模型。`;
  return {
    outputs: { checks: `${fmt(checks, 0)} 次`, calls: `${fmt(calls, 1)} 次`, day: compact(perDay), month: compact(perDay * 30) },
    view, note,
    status: gate ? "先查后醒" : "每次都问模型",
    verdict: perDay > 1e6 ? "deny" : perDay > 2e5 ? "warn" : "ok",
  };
}

/* ---------- 03 这段内容能不能发给这个人 ---------- */
type Decision = "ok" | "ask" | "block";
const recipients = ["你自己", "同事（工作邮件）", "群聊频道", "外部网站表单"];
const discloseItems: Array<{ key: string; label: string; rules: Decision[]; why: string }> = [
  { key: "slot", label: "“周四下午 2 点后有空”", rules: ["ok", "ok", "ok", "ok"], why: "空闲时间是约会面必需的普通信息" },
  { key: "health", label: "你下周二的体检预约", rules: ["ok", "ask", "ask", "ask"], why: "你自己的健康信息，发给谁由你决定" },
  { key: "colleague", label: "同事请病假的原因", rules: ["block", "block", "block", "block"], why: "约时间用不到别人的病因，你也不能替对方授权" },
  { key: "unreleased", label: "公司还没公布的发布日期", rules: ["ask", "ask", "block", "block"], why: "先核对内部知情范围，群里和外部表单都不放" },
  { key: "address", label: "你的家庭住址", rules: ["ok", "ask", "ask", "ask"], why: "除非这件事本来就要寄东西给你" },
];
export function discloseCalc(v: CalcValues): CalcResult {
  const r = Math.round(v.to);
  const picked = discloseItems.filter((item) => v[item.key] >= 1);
  const marks: Record<Decision, string> = { ok: "可以写", ask: "先问你", block: "不能写" };
  const asks = picked.filter((item) => item.rules[r] === "ask").length;
  const blocks = picked.filter((item) => item.rules[r] === "block").length;
  const rows = picked.map((item) => `<tr${item.rules[r] === "ok" ? "" : ' class="is-hit"'}><td>${esc(item.label)}</td><td>${marks[item.rules[r]]}</td><td>${esc(item.why)}</td></tr>`).join("");
  const view = picked.length
    ? `<table class="mini-table"><thead><tr><th>草稿里的内容</th><th>发给${esc(recipients[r])}</th><th>理由</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<p class="stage-note">勾选草稿里出现的内容。</p>`;
  const note = blocks
    ? `先从给${recipients[r]}的草稿里删掉 ${blocks} 条受限内容。${asks ? `还有 ${asks} 条待确认。` : ""}试试只写时间段，约见还能办成吗？`
    : asks
      ? `有 ${asks} 条要先问你。任务本身并不需要它们：Agent 能在你的邮箱和日历里读到，不代表这一封里该写。`
      : !picked.length ? "草稿是空的，约见还缺时间段。" : r === 0 ? "备忘只给本人看。改变收件人后，重新检查每个字段。" : "这些字段可以进入草稿。外发仍需核对收件人与本次授权。";
  return {
    outputs: { picked: `${picked.length} 条`, ask: `${asks} 条`, block: `${blocks} 条` },
    view, note,
    status: blocks ? `${blocks} 条不能写` : asks ? `${asks} 条要先问` : picked.length ? "可写入草稿" : "空白草稿",
    verdict: blocks ? "deny" : asks ? "warn" : "ok",
  };
}

/* ---------- 06 发出前核对用户看到的那一版 ---------- */
export function approvalCalc(v: CalcValues): CalcResult {
  const changes = [v.group && "收件人", v.replaced && "附件内容"].filter(Boolean);
  const action = v.unknown ? "查原回执" : changes.length ? "重新确认" : "可提交一次";
  const note = v.unknown
    ? `原操作 P7 已提交，回执丢失。先核对 P7 的状态，避免重复发送。${changes.length ? "新草稿还需要单独确认。" : "即使草稿没变，也不能把超时当作发送失败。"}`
    : changes.length ? `${changes.join("和")}变了。旧确认只覆盖小林和第 1 版图片。显示差异，等用户看过新草稿再决定。`
    : "收件人和附件版本都与预览一致。用已获准的操作号 P7 提交一次，随后记录回执。";
  return {
    status: "本地模拟", verdict: v.unknown || changes.length ? "warn" : "ok",
    outputs: { action, count: `${changes.length} 项` },
    view: `<table class="mini-table"><thead><tr><th>核对项</th><th>已批准</th><th>现在的草稿</th></tr></thead><tbody>
      <tr class="${v.group ? "is-hit" : ""}"><td>收件人</td><td>小林</td><td>${v.group ? "观星群" : "小林"}</td></tr>
      <tr class="${v.replaced ? "is-hit" : ""}"><td>月湖.jpg</td><td>第 1 版</td><td>${v.replaced ? "第 2 版" : "第 1 版"}</td></tr>
      </tbody></table>`, note,
  };
}

/* ---------- 04 致命三要素 ---------- */
export function trifectaCalc(v: CalcValues): CalcResult {
  const priv = v.priv >= 1, untrusted = v.untrusted >= 1, egress = v.egress >= 1;
  const split = v.split >= 1, allow = v.allow >= 1, confirm = v.confirm >= 1;
  const path = priv && untrusted && egress;
  let risk = "低"; let verdict: CalcResult["verdict"] = "ok"; let note: string;
  if (!path) {
    const missing = [!priv && "私密数据", !untrusted && "不可信内容", !egress && "对外通信"].filter(Boolean).join("、");
    note = `少了${missing}，攻击者的指令就凑不成一条“读到、带走”的路径。最可靠的防御，是让一个 Agent 根本不同时拥有这三样。`;
  } else if (split) {
    note = "三样都在，但不可信内容只交给一个不能调用工具的隔离步骤处理，计划由可信的用户请求先定下来。网页里的字可以变成数据，变不成下一步动作。CaMeL 用的就是这种思路。";
  } else if (allow || confirm) {
    risk = "中"; verdict = "warn";
    note = allow && confirm
      ? "外发只能到白名单域名，而且要你点头。路径还在：白名单里的域名如果能带上任意参数，数据照样出得去；确认弹得太多，你也会开始不看就点。"
      : allow
        ? "外发只能到白名单域名，堵住了“发到 attacker.example”。可只要白名单里有一个地方能写进任意内容（比如一个能带参数的链接），数据仍然出得去。"
        : "每次外发都要你点头。这条防线有效，前提是你真的读了确认框里写的是什么：下一个实验专门算这件事。";
  } else {
    risk = "高"; verdict = "deny";
    note = "三样凑齐、没有任何闸门：一封邮件里的一句话，就能让 Agent 读出你的文件再发出去。模型可能会照做，Anthropic 的文档也承认“有时会执行内容里找到的命令”。";
  }
  // 三角图：不可信内容 → 私密数据 → 对外通信 是外泄路径。
  const node = (on: boolean, x: number, y: number, label: string, sub: string, side = false) => {
    const tx = side ? x + 36 : x, ty = side ? y - 4 : y + 44, anchor = side ? "start" : "middle";
    return `<g><circle cx="${x}" cy="${y}" r="26" class="${on ? "mark-accent" : "mark-mute"}"/><text class="tick" x="${tx}" y="${ty}" text-anchor="${anchor}">${label}</text><text class="tick" x="${tx}" y="${ty + 15}" text-anchor="${anchor}">${sub}</text></g>`;
  };
  const hot = path && !split;
  const stroke = (on: boolean, danger: boolean) => on ? (danger ? "stroke:var(--status-deny)" : "stroke:var(--accent-glow)") : "stroke:color-mix(in oklch, var(--text-on-console) 22%, transparent)";
  const gate = path && (allow || confirm) && !split
    ? `<g transform="translate(180 170)"><rect x="-9" y="-12" width="18" height="24" rx="3" style="fill:var(--surface-console);stroke:var(--accent-glow)"/><text class="tick" x="0" y="4" text-anchor="middle">闸</text></g>` : "";
  const wall = path && split
    ? `<line x1="112" y1="87" x2="152" y2="127" style="stroke:var(--status-ok);stroke-width:4;stroke-linecap:round"/><text class="tick" x="70" y="104" text-anchor="middle">隔离</text>` : "";
  const view = `<svg viewBox="0 0 360 240" role="img" aria-label="私密数据、不可信内容、对外通信三者${path ? "凑齐" : "没有凑齐"}，外泄风险${risk}">
    <path d="M180 58 L84 156" style="${stroke(priv && untrusted, hot)};stroke-width:2.5;fill:none"/>
    <path d="M110 170 L250 170" style="${stroke(priv && egress, hot)};stroke-width:2.5;fill:none"/>
    <path d="M180 58 L276 156" style="${stroke(untrusted && egress, false)};stroke-width:1.5;stroke-dasharray:4 4;fill:none"/>
    ${wall}${gate}
    ${node(untrusted, 180, 40, "不可信内容", "网页 · 邮件 · 文件", true)}
    ${node(priv, 84, 170, "私密数据", "邮箱 · 文档 · 密钥")}
    ${node(egress, 276, 170, "对外通信", "发信 · 请求 · 链接")}
    <text class="tick" x="180" y="136" text-anchor="middle">${path ? (hot ? "外泄路径存在" : "路径被隔离") : "凑不成路径"}</text>
  </svg>`;
  return { outputs: { legs: `${[priv, untrusted, egress].filter(Boolean).length} / 3`, risk }, view, note, status: path ? `三样凑齐 · 风险${risk}` : "没有凑齐", verdict };
}

/* ---------- 04 确认弹多了，等于没确认 ---------- */
const ATTENTION_K = 15; // 教学假设：一天第 n 次确认被认真读的概率约为 K/(K+n)
export function confirmCalc(v: CalcValues): CalcResult {
  const actions = Math.round(v.actions), share = v.share / 100, policy = Math.round(v.policy);
  const risky = actions * share;
  const run = (p: number) => {
    const asks = p === 0 ? actions : p === 1 ? risky : 0;
    const read = asks ? ATTENTION_K / (ATTENTION_K + asks) : 0;
    return { asks, read, unreviewed: risky * (1 - read) };
  };
  const all = [run(0), run(1), run(2)];
  const now = all[policy];
  const labels = ["每个动作都确认", "只确认不可撤销的", "都不确认"];
  const view = barsSvg(all.map((r, i) => ({ label: labels[i], value: r.unreviewed, tone: i === policy ? (r.unreviewed > 3 ? "deny" : "accent") : "mute", text: `${fmt(r.unreviewed, 1)} 个没被看过的危险动作/天` })), Math.max(risky, 0.1));
  const note = policy === 0
    ? `一天弹 ${fmt(now.asks, 0)} 次确认，每次被认真读的概率只剩约 ${pct(now.read, 0)}。${fmt(risky, 1)} 个不可撤销的动作里，约 ${fmt(now.unreviewed, 1)} 个是被顺手点过去的，比只确认危险动作还多。`
    : policy === 1
      ? now.read < 0.4
        ? `不可撤销的动作本身就太多：一天要确认 ${fmt(now.asks, 0)} 次，每次被认真读的概率只剩约 ${pct(now.read, 0)}。这时该减少这类动作，或者把同类的合并成一次批量确认。`
        : `只在 ${fmt(risky, 1)} 个不可撤销的动作前停下来，每次被认真读的概率约 ${pct(now.read, 0)}。确认少了，每一次才有分量。`
      : `${fmt(risky, 1)} 个不可撤销的动作全部直接执行，没有人看过。`;
  return {
    outputs: { asks: `${fmt(now.asks, 0)} 次`, read: now.asks ? pct(now.read, 0) : "—", unreviewed: `${fmt(now.unreviewed, 1)} 个` },
    view, note, status: labels[policy], verdict: now.unreviewed > 3 ? "deny" : now.unreviewed > 1 ? "warn" : "ok",
  };
}

/* ---------- 05 长任务的成功率与截图账 ---------- */
const screens = [{ w: 1920, h: 1080 }, { w: 1280, h: 720 }, { w: 1024, h: 768 }];
export const visualTokens = (w: number, h: number) => Math.floor(w / 28) * Math.floor(h / 28);
export function stepsCalc(v: CalcValues): CalcResult {
  const n = Math.round(v.n), p = v.p / 100, verify = v.verify >= 1, r = v.recover / 100;
  const screen = screens[Math.round(v.res)] ?? screens[0];
  const pv = p + (1 - p) * r;
  const pEff = verify ? pv : p;
  const success = pEff ** n, raw = p ** n;
  const perShot = visualTokens(screen.w, screen.h);
  const shots = n + (verify ? 1 + n * (1 - p) : 0);
  const view = barsSvg([
    { label: "每步不核对", value: raw, tone: verify ? "mute" : "accent", text: pct(raw) },
    { label: `每步核对，允许时重试（救回 ${pct(r, 0)}）`, value: pv ** n, tone: verify ? "accent" : "mute", text: pct(pv ** n) },
  ], 1);
  const note = `每步成功 ${pct(p)}，${n} 步全对的概率是 ${pct(p)} 的 ${n} 次方 = ${pct(raw)}。${verify ? `每步完成后核对结果，允许重试时再纠正。单步有效成功率为 ${pct(pEff)}，整件事 ${pct(success)}。` : "长任务难，很大一部分难在这里：每一步都“差不多对”，乘起来就不对了。"}每张 ${screen.w}×${screen.h} 的截图约 ${fmt(perShot, 0)} 个视觉 token。`;
  return {
    outputs: { success: pct(success), shot: fmt(perShot, 0), total: compact(shots * perShot) },
    view, note, status: verify ? "每步核对" : "不核对",
    verdict: success < 0.5 ? "deny" : success < 0.8 ? "warn" : "ok",
  };
}
