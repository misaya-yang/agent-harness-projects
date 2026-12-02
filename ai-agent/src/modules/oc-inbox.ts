/* OpenCode 课程第二章：收件箱边界台。
 * 左列是持久收件箱（按入队顺序），右列是模型历史。往收件箱里放四种东西，
 * 再让 Runner 走到 Step 边界或空闲边界，看谁被交付、谁留在原地。纯点击驱动，SVG 由脚本重绘。
 * 规则按固定提交里的 SessionInbox.promote / pendingSteers 简化：
 *   - steer 在 Step 之间成批交付，遇到控制项（手动压缩）先处理控制项；
 *   - 同一批 steer 里夹着压缩时，压缩被提到前面先做，插话原文落在检查点之后；
 *   - queue 只在空闲边界交付，一次一条；
 *   - 有输入被交付时，Runner 的步数从 1 重新计。 */

type Kind = "user" | "report" | "compact";
type Delivery = "steer" | "queue";
interface Item { kind: Kind; delivery: Delivery; text: string }
interface HistoryRow { kind: "user" | "report" | "checkpoint" | "step"; text: string }

const SVG_NS = "http://www.w3.org/2000/svg";
const VISIBLE = 7;
const ROW_H = 30;
const TOP = 66;

const STEER_TEXT = ["别碰数据库", "顺便更新 README", "先跑一遍 lint", "只改测试文件"];
const QUEUE_TEXT = ["做完写变更说明", "再查一遍类型", "整理提交信息"];
const IDLE_CAPTION = "会话正在跑 Step 2。先放一条“插话（steer）”和一条“排队（queue）”，再点“走到 Step 边界”，看哪一条被交付。";

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

function seedHistory(): HistoryRow[] {
  return [
    { kind: "user", text: "用户：修复失败的测试" },
    { kind: "step", text: "Step 1 · 调用 bash 跑测试" },
    { kind: "step", text: "工具结果：2 个失败" },
  ];
}

export function initOcInbox(root: HTMLElement | null): void {
  if (!root) return;
  const inboxLayer = root.querySelector<SVGGElement>("[data-ib-inbox]");
  const historyLayer = root.querySelector<SVGGElement>("[data-ib-history]");
  const stateText = root.querySelector<SVGTextElement>("[data-ib-state]");
  const subText = root.querySelector<SVGTextElement>("[data-ib-sub]");
  const caption = root.querySelector<HTMLElement>("[data-ib-caption]");
  const status = root.querySelector<HTMLElement>("[data-status]");
  const flows = Array.from(root.querySelectorAll<SVGPathElement>("[data-ib-flow]"));
  const counts = {
    inbox: root.querySelector<HTMLElement>("[data-ib-count-inbox]"),
    history: root.querySelector<HTMLElement>("[data-ib-count-history]"),
    runner: root.querySelector<HTMLElement>("[data-ib-count-runner]"),
  };

  let inbox: Item[] = [];
  let history: HistoryRow[] = seedHistory();
  let running = true;
  let step = 2;
  let steerNo = 0;
  let queueNo = 0;
  let reportNo = 0;
  let fresh = 0;

  const drawRows = (layer: SVGGElement | null, x: number, rows: Array<{ cls: string; text: string; tag?: string }>, fromEnd: boolean, highlight: number): void => {
    if (!layer) return;
    layer.replaceChildren();
    const overflow = Math.max(0, rows.length - VISIBLE);
    const shown = fromEnd ? rows.slice(overflow) : rows.slice(0, VISIBLE);
    shown.forEach((row, i) => {
      const y = TOP + i * ROW_H;
      const index = fromEnd ? overflow + i : i;
      const isNew = fromEnd && index >= rows.length - highlight;
      const g = el("g", { class: `ib-row ${row.cls}${isNew ? " is-new" : ""}` });
      g.append(el("rect", { x, y, width: 230, height: 24, rx: 5 }));
      g.append(el("text", { x: x + 10, y: y + 16 }, row.text));
      if (row.tag) g.append(el("text", { class: "ib-tag", x: x + 222, y: y + 16, "text-anchor": "end" }, row.tag));
      layer.append(g);
    });
    if (overflow > 0) {
      const y = fromEnd ? TOP - 8 : TOP + VISIBLE * ROW_H + 6;
      layer.append(el("text", { class: "ib-more", x: x + 4, y }, fromEnd ? `… 更早 ${overflow} 条` : `… 还有 ${overflow} 条`));
    }
  };

  const render = (lit: boolean): void => {
    drawRows(inboxLayer, 26, inbox.map((item) => ({
      cls: item.kind === "compact" ? "ib-control" : item.delivery === "queue" ? "ib-queue" : item.kind === "report" ? "ib-report" : "ib-steer",
      text: item.text,
      tag: item.kind === "compact" ? "控制 · steer" : item.delivery,
    })), false, 0);
    drawRows(historyLayer, 484, history.map((row) => ({
      cls: row.kind === "checkpoint" ? "ib-checkpoint" : row.kind === "step" ? "ib-step" : row.kind === "report" ? "ib-report" : "ib-steer",
      text: row.text,
    })), true, fresh);
    if (stateText) stateText.textContent = running ? `Step ${step} 运行中` : "执行结束 · 空闲";
    if (subText) subText.textContent = running ? "下一站：Step 边界" : "新输入受理后唤醒";
    flows.forEach((path) => path.classList.toggle("is-lit", lit));
    if (counts.inbox) counts.inbox.textContent = `${inbox.length} 条`;
    if (counts.history) counts.history.textContent = `${history.length} 条`;
    if (counts.runner) counts.runner.textContent = running ? `Step ${step}` : "空闲";
    if (status) status.textContent = `inbox ${inbox.length} · ${running ? `step ${step}` : "idle"}`;
  };

  const say = (text: string): void => {
    if (caption) caption.textContent = text;
  };

  /** 处理 steer：控制项先行，同批插话一次交付。返回交付的输入条数与做过的压缩次数。 */
  const promoteSteers = (): { delivered: Item[]; compacted: number; reordered: boolean } => {
    const delivered: Item[] = [];
    let compacted = 0;
    let reordered = false;
    for (;;) {
      const steers = inbox.filter((item) => item.delivery === "steer");
      if (steers.length === 0) break;
      const control = steers.findIndex((item) => item.kind === "compact");
      if (control > 0) reordered = true;
      const first = control >= 0 ? steers[control] : steers[0];
      if (first.kind === "compact") {
        inbox.splice(inbox.indexOf(first), 1);
        history.push({ kind: "checkpoint", text: "── 检查点：压缩此前历史 ──" });
        compacted += 1;
        continue;
      }
      inbox = inbox.filter((item) => item.delivery !== "steer");
      steers.forEach((item) => history.push({ kind: item.kind === "report" ? "report" : "user", text: item.text }));
      delivered.push(...steers);
      break;
    }
    return { delivered, compacted, reordered };
  };

  const describe = (result: { delivered: Item[]; compacted: number; reordered: boolean }): string => {
    const parts: string[] = [];
    if (result.compacted > 0) {
      parts.push(result.reordered
        ? "手动压缩虽然入队更晚，却被提到同批插话前面先做：插话的原文落在检查点之后，不会被压进摘要。"
        : "控制项先于输入：手动压缩在这个边界先执行。");
    }
    if (result.delivered.length > 1) parts.push(`${result.delivered.length} 条 steer 在同一个边界成批交付，同一事务里删掉收件箱的行、写入消息。`);
    else if (result.delivered.length === 1) parts.push("1 条 steer 被交付：同一事务里删掉收件箱这一行、写入消息。");
    return parts.join("");
  };

  const add = (kind: Kind, delivery: Delivery): void => {
    let text = "";
    if (kind === "user" && delivery === "steer") text = `插话：${STEER_TEXT[steerNo++ % STEER_TEXT.length]}`;
    else if (kind === "user") text = `排队：${QUEUE_TEXT[queueNo++ % QUEUE_TEXT.length]}`;
    else if (kind === "report") text = `子代理报告 · child_${++reportNo}`;
    else text = "手动压缩";
    inbox.push({ kind, delivery, text });
    fresh = 0;
    render(false);
    const accepted = "已受理：写进收件箱，接口立即返回。模型还看不到它。";
    if (kind === "report") say(`${accepted}子代理报告是一条 synthetic 输入，按 steer 交付。`);
    else if (kind === "compact") say(`${accepted}手动压缩默认 steer，是一个控制项：轮到它时要先执行，后面的输入等它做完。`);
    else if (delivery === "queue") say(`${accepted}queue 不会在 Step 之间插进来，要等这一轮执行快要空闲时才交付。`);
    else say(`${accepted}steer 会在下一个 Step 边界交付。`);
  };

  const atStepBoundary = (): void => {
    if (!running) {
      say("会话已经空闲，没有正在跑的 Step，也就没有 Step 边界。新输入受理后会唤醒执行，按空闲边界的规则交付：点“走到空闲边界”。");
      return;
    }
    const before = history.length;
    const result = promoteSteers();
    step = result.delivered.length > 0 ? 1 : step + 1;
    history.push({ kind: "step", text: `Step ${step} 开始 · 重读历史` });
    fresh = history.length - before;
    render(result.delivered.length > 0 || result.compacted > 0);
    const queued = inbox.some((item) => item.delivery === "queue");
    const text = describe(result);
    const reset = result.delivered.length > 0 ? "有输入被交付，步数从 1 重新计。" : "";
    const parked = queued ? "排队的输入原地不动：Step 之间只看 steer。" : "";
    say(text || parked ? `${text}${reset}${parked}` : "收件箱里没有 steer，模型带着原来的历史进入下一个 Step。");
  };

  const atIdleBoundary = (): void => {
    const before = history.length;
    const wasRunning = running;
    const result = promoteSteers();
    let queuedItem: Item | undefined;
    if (result.delivered.length === 0) {
      queuedItem = inbox.find((item) => item.delivery === "queue");
      if (queuedItem) {
        inbox.splice(inbox.indexOf(queuedItem), 1);
        history.push({ kind: "user", text: queuedItem.text });
      }
    }
    const deliveredAny = result.delivered.length > 0 || queuedItem !== undefined;
    if (deliveredAny) {
      running = true;
      step = 1;
      history.push({ kind: "step", text: "Step 1 · 新一轮开始" });
    } else {
      running = false;
    }
    fresh = history.length - before;
    render(deliveredAny || result.compacted > 0);
    const lead = wasRunning ? "模型这一步没有要求续跑，Runner 到了空闲边界。" : "新输入唤醒了空闲的会话，从空闲边界开始交付。";
    if (queuedItem) {
      const rest = inbox.filter((item) => item.delivery === "queue").length;
      say(`${lead}没有待交付的 steer，于是取出最早的 1 条 queue 开始新一轮${rest > 0 ? `，其余 ${rest} 条继续排队` : ""}。`);
      return;
    }
    if (deliveredAny) {
      say(`${lead}${describe(result)}steer 仍然优先于 queue。`);
      return;
    }
    if (result.compacted > 0) {
      say(`${lead}手动压缩作为控制项先执行完，之后收件箱里没有输入，这一轮执行结束。`);
      return;
    }
    say(`${lead}收件箱里没有输入，idle hook 也没有补充工作，这一轮执行结束。`);
  };

  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-ib]");
    if (!button) return;
    const action = button.dataset.ib;
    if (action === "steer") add("user", "steer");
    else if (action === "queue") add("user", "queue");
    else if (action === "report") add("report", "steer");
    else if (action === "compact") add("compact", "steer");
    else if (action === "step") atStepBoundary();
    else if (action === "idle") atIdleBoundary();
    else if (action === "reset") {
      inbox = [];
      history = seedHistory();
      running = true;
      step = 2;
      steerNo = 0;
      queueNo = 0;
      reportNo = 0;
      fresh = 0;
      render(false);
      say(IDLE_CAPTION);
    }
  });

  render(false);
  say(IDLE_CAPTION);
}
