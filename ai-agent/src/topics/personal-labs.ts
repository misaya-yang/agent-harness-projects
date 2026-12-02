import { barsSvg, fmt, pct, compact, esc, type CalcValues, type CalcResult } from "../modules/topic-kit";

// Personal Agent 专题的计算器。页面里的初始读数由这些函数在默认参数下算出后写进 HTML。
// 截图 token 按 Claude 视觉文档的规则：先缩到长边 ≤1568 像素且 ⌈w/28⌉×⌈h/28⌉ ≤1568（标准档），再按 28×28 像素一个视觉 token 计；其余参数都是教学模型。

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
    ? `每天检查 ${fmt(checks, 0)} 次，只有约 ${pct(hit, 0)} 发现了新东西，模型一天只被叫醒约 ${fmt(gatedCalls, 1)} 次。检查本身是几行代码：有没有新邮件、日历有没有变，不花 token。`
    : `每 ${every} 分钟把 ${compact(ctx)} token 的上下文发给模型问一次“有新情况吗”，一天 ${fmt(checks, 0)} 次，绝大多数回答都是“没有”。这笔钱花在了确认“没事”上。`;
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
  { key: "colleague", label: "同事请病假的原因", rules: ["ok", "ask", "block", "block"], why: "别人的私事，最多经你同意发给具体的人，不进群、不进表单" },
  { key: "unreleased", label: "公司还没公布的发布日期", rules: ["ok", "ok", "ask", "ask"], why: "公司内部可以说；频道里可能有外部成员，外部更不行" },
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
    ? `有 ${blocks} 条不能写进发给${recipients[r]}的内容：它属于别人，你的同意也不能把它带进群聊或外部表单。删掉它，任务通常照样能完成。`
    : asks
      ? `有 ${asks} 条要先问你。任务本身并不需要它们：Agent 能在你的邮箱和日历里读到，不代表这一封里该写。`
      : !picked.length ? "什么都没勾，草稿里没有个人信息。" : r === 0 ? "写给你自己的备忘，这些都可以写。" : "草稿里只有这件事必需的信息，可以直接发。";
  return {
    outputs: { picked: `${picked.length} 条`, ask: `${asks} 条`, block: `${blocks} 条` },
    view, note,
    status: blocks ? `${blocks} 条不能发` : asks ? `${asks} 条要先问` : "可以发",
    verdict: blocks ? "deny" : asks ? "warn" : "ok",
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
/** 标准档下模型实际看到的尺寸：长边不超过 1568，视觉 token 不超过 1568。1920×1080 → 1456×819。 */
export function seenSize(w: number, h: number): { w: number; h: number } {
  const fits = (s: number) => Math.round(w * s) <= 1568 && Math.round(h * s) <= 1568 && Math.ceil(Math.round(w * s) / 28) * Math.ceil(Math.round(h * s) / 28) <= 1568;
  if (fits(1)) return { w, h };
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
  return { w: Math.round(w * lo), h: Math.round(h * lo) };
}
export const visualTokens = (w: number, h: number) => { const s = seenSize(w, h); return Math.ceil(s.w / 28) * Math.ceil(s.h / 28); };
export function stepsCalc(v: CalcValues): CalcResult {
  const n = Math.round(v.n), p = v.p / 100, verify = v.verify >= 1, r = v.recover / 100;
  const screen = screens[Math.round(v.res)] ?? screens[0];
  const pv = p + (1 - p) * r;
  const pEff = verify ? pv : p;
  const success = pEff ** n, raw = p ** n;
  const perShot = visualTokens(screen.w, screen.h), seen = seenSize(screen.w, screen.h);
  const shots = n * (1 + (verify ? (1 - p) : 0));
  const view = barsSvg([
    { label: "每步不核对", value: raw, tone: verify ? "mute" : "accent", text: pct(raw) },
    { label: `每步截图核对，失败重试（救回 ${pct(r, 0)}）`, value: pv ** n, tone: verify ? "accent" : "mute", text: pct(pv ** n) },
  ], 1);
  const note = `每步成功 ${pct(p)}，${n} 步全对的概率是 ${pct(p)} 的 ${n} 次方 = ${pct(raw)}。${verify ? `每步做完再截一张图核对，出错就退回重做，单步有效成功率升到 ${pct(pEff)}，整件事 ${pct(success)}。` : "长任务难，很大一部分难在这里：每一步都“差不多对”，乘起来就不对了。"}${seen.w === screen.w ? `每张 ${screen.w}×${screen.h} 的截图约 ${fmt(perShot, 0)} 个视觉 token。` : `${screen.w}×${screen.h} 的截图要先缩成 ${seen.w}×${seen.h} 才能交给模型，约 ${fmt(perShot, 0)} 个视觉 token；模型给出的点击坐标也落在这张缩小的图上，要按 ${fmt(screen.w / seen.w, 2)} 倍换算回真实屏幕。`}`;
  return {
    outputs: { success: pct(success), shot: fmt(perShot, 0), total: compact(shots * perShot) },
    view, note, status: verify ? "每步核对" : "不核对",
    verdict: success < 0.5 ? "deny" : success < 0.8 ? "warn" : "ok",
  };
}

/* ---------- 05 任务 × 隔离层 ---------- */
// 每种隔离层的属性是定性的教学归纳；Firecracker 的启动与内存数字来自其官网，gVisor 的机制来自其官方文档。
type Layer = { name: string; kernel: "host" | "shared" | "sentry" | "own"; files: boolean; logins: boolean; egress: boolean; cost: string; desc: string };
const layers: Layer[] = [
  { name: "你的电脑和浏览器", kernel: "host", files: false, logins: false, egress: false, cost: "无", desc: "它看到的是你已登录的一切，点错就是真实后果。" },
  { name: "隔离浏览器配置 + 白名单", kernel: "host", files: true, logins: true, egress: true, cost: "很低", desc: "全新、没有登录的浏览器配置，网络只放行任务需要的域名，但它只能做网页上的事。" },
  { name: "容器（Docker）", kernel: "shared", files: true, logins: true, egress: true, cost: "低", desc: "和宿主机共享内核，靠命名空间和 cgroups 隔离。gVisor 的文档说得直白：普通容器离攻破宿主机只差一个系统调用。" },
  { name: "gVisor（runsc）", kernel: "sentry", files: true, logins: true, egress: true, cost: "低到中", desc: "在容器和宿主内核之间加一个用户态内核 Sentry，程序的系统调用由它实现，不直接交给宿主内核，攻击面小得多；代价是系统调用多的负载会变慢。" },
  { name: "microVM（Firecracker）", kernel: "own", files: true, logins: true, egress: true, cost: "低", desc: "每个任务一台有自己内核的小虚拟机，官网数字是启动不到 125 毫秒、每台额外内存不到 5 MiB。" },
  { name: "完整虚拟机", kernel: "own", files: true, logins: true, egress: true, cost: "高", desc: "能跑完整的 Windows 或 macOS 桌面，隔离最强，启动和资源开销也最大。" },
];
type Task = { name: string; runs: boolean[]; untrusted: boolean; why: string };
const tasks: Task[] = [
  { name: "在网页上填报销单", runs: [true, true, true, true, true, true], untrusted: false, why: "只需要一个浏览器" },
  { name: "整理一批照片（复制一份进去）", runs: [true, false, true, true, true, true], untrusted: false, why: "要跑本地脚本处理文件，浏览器做不了" },
  { name: "跑一个 Windows 桌面财务软件", runs: [true, false, false, false, false, true], untrusted: false, why: "要完整的 Windows 桌面，容器和 Linux microVM 跑不起来" },
  { name: "运行网上下载的脚本", runs: [true, false, true, true, true, true], untrusted: true, why: "代码本身不可信，要防它找内核漏洞逃出去" },
];
export function sandboxCalc(v: CalcValues): CalcResult {
  const task = tasks[Math.round(v.task)] ?? tasks[0], li = Math.round(v.layer), layer = layers[li] ?? layers[0];
  const runs = task.runs[li];
  const kernelOk = layer.kernel === "own" || layer.kernel === "sentry";
  const checks: Array<{ label: string; ok: boolean; text: string }> = [
    { label: "点错了伤到你的文件", ok: layer.files, text: layer.files ? "挡住：它碰不到你的文件" : "挡不住：它就在你的文件旁边" },
    { label: "以你的身份发信、付款", ok: layer.logins, text: layer.logins ? "挡住：里面没有你的登录" : "挡不住：你的账号都登录着" },
    { label: "网页注入把数据送出去", ok: layer.egress, text: layer.egress ? "挡住：出网只放行白名单（要你配上）" : "挡不住：想去哪都行" },
  ];
  if (task.untrusted) checks.push({ label: "恶意代码攻破内核逃出来", ok: kernelOk, text: layer.kernel === "own" ? "挡住：它有自己的内核" : layer.kernel === "sentry" ? "大幅缩小：系统调用先过 Sentry" : layer.kernel === "shared" ? "边界薄：和宿主共享内核" : "挡不住：直接跑在你的系统上" });
  const blocked = checks.filter((c) => c.ok).length;
  const rows = checks.map((c) => `<tr${c.ok ? "" : ' class="is-hit"'}><td>${esc(c.label)}</td><td>${esc(c.text)}</td></tr>`).join("");
  const view = runs
    ? `<table class="mini-table"><thead><tr><th>风险</th><th>${esc(layer.name)}</th></tr></thead><tbody>${rows}</tbody></table>`
    : `<p class="stage-note">${esc(layer.name)}跑不了这件事：${esc(task.why)}。</p>`;
  const lighter = runs && blocked === checks.length && li === 5 && task.runs.slice(1, 5).some(Boolean);
  const note = !runs
    ? `${layer.desc}换一层能跑起来的环境再看。`
    : blocked < checks.length
      ? `${layer.desc}这件事里还有 ${checks.length - blocked} 种风险没挡住。`
      : lighter
        ? `${layer.desc}风险都挡住了，不过这件事用不着整台虚拟机，更轻的一层就够。`
        : `${layer.desc}这件事的风险都挡住了，开销${layer.cost}。`;
  return {
    outputs: { runs: runs ? "能" : "不能", blocked: runs ? `${blocked} / ${checks.length}` : "—", cost: layer.cost },
    view, note,
    status: !runs ? "跑不起来" : blocked < checks.length ? `${checks.length - blocked} 种风险没挡住` : "够用",
    verdict: !runs || blocked < checks.length - 1 ? "deny" : blocked < checks.length ? "warn" : "ok",
  };
}
