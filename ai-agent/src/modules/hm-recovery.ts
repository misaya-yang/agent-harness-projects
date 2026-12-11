/* Hermes 课程第三章：崩溃时刻 × 记账顺序实验台。
 * 选一批调用、选进程被杀的时刻、选“先记账”还是“先执行”，看 state.db、外部世界和恢复后的模型各剩什么。
 * 纯点击驱动，SVG 由脚本改写文字、位置和状态类。 */

type Batch = "read" | "mixed";
type Kill = "before" | "during" | "after";
type Order = "record" | "exec";
type Verdict = "ok" | "ask" | "deny";

interface Outcome {
  db: string;
  world: string;
  model: string;
  verdict: Verdict;
  label: string;
}

const SLOTS: Record<Order, Array<[string, string]>> = {
  record: [
    ["① 发出调用", "模型给出一批调用"],
    ["② 写调用块", "先进 state.db"],
    ["③ 执行工具", "副作用在这里发生"],
    ["④ 写回执", "结果与调用配对"],
  ],
  exec: [
    ["① 发出调用", "模型给出一批调用"],
    ["② 执行工具", "副作用在这里发生"],
    ["③ 写调用块", "执行之后才记录"],
    ["④ 写回执", "结果与调用配对"],
  ],
};

/** 崩溃线的 x 坐标，以及它之前完成了几站、正在进行的是哪一站。 */
function killGeometry(kill: Kill, order: Order): { x: number; done: number; partial: number } {
  if (kill === "before") return { x: 184, done: 1, partial: -1 };
  if (kill === "after") return { x: 712, done: 4, partial: -1 };
  // 执行中：先记账时执行在第 3 站，先执行时在第 2 站。
  return order === "record" ? { x: 448, done: 2, partial: 2 } : { x: 272, done: 1, partial: 1 };
}

const BATCH_NAMES: Record<Batch, string> = {
  read: "read_file + search_files",
  mixed: "read_file + terminal(deploy)",
};

function outcome(batch: Batch, kill: Kill, order: Order): Outcome {
  const calls = BATCH_NAMES[batch];
  if (kill === "before") {
    return {
      db: "停在上一轮，这批调用没有留下任何记录。",
      world: "没有变化：工具还没开始执行。",
      model: "历史停在上一轮，模型重新决定下一步。",
      verdict: "ok",
      label: "安全：没记，也没做",
    };
  }
  if (kill === "after") {
    return {
      db: `调用块（${calls}）和每条回执，按调用 id 配对。`,
      world: batch === "mixed" ? "工具已经返回，部署结果已记录。" : "没有变化：两次都是只读。",
      model: "一段完整的调用与结果，回合照常恢复。",
      verdict: "ok",
      label: "完整：照常恢复",
    };
  }
  if (order === "exec") {
    if (batch === "read") {
      return {
        db: "停在上一轮：执行先于记录，崩溃时什么都还没写。",
        world: "没有变化：两次都是只读。",
        model: "历史停在上一轮，模型可能把这两次读再做一遍，无害。",
        verdict: "ok",
        label: "只读：重来无害",
      };
    }
    return {
      db: "停在上一轮：执行先于记录，崩溃时什么都还没写。",
      world: "部署可能已经开始，甚至已经完成。",
      model: "历史里没有这次部署。模型不知道它发生过，很可能再部署一次。",
      verdict: "deny",
      label: "反例：可能重复部署",
    };
  }
  if (batch === "read") {
    return {
      db: `调用块（${calls}），没有回执。`,
      world: "没有变化：两次都是只读。",
      model: "整段只读尾巴被丢掉，模型重新决定要不要再读。",
      verdict: "ok",
      label: "只读：丢弃重来",
    };
  }
  return {
    db: `调用块（${calls}），没有回执。`,
    world: "不知道：terminal 可能已经执行，也可能没有。",
    model: "整块保留。terminal 补一条“效果未知”结果，read_file 补一条“无副作用”结果。这提示模型先核实部署状态，再决定是否重做。",
    verdict: "ask",
    label: "UNKNOWN：先核实再行动",
  };
}

const KILL_NAMES: Record<Kill, string> = { before: "调用刚发出", during: "工具执行中", after: "回执已写完" };
const ORDER_NAMES: Record<Order, string> = { record: "先记账", exec: "先执行" };

export function initHermesRecovery(root: HTMLElement | null): void {
  if (!root) return;
  const state: { batch: Batch; kill: Kill; order: Order } = { batch: "mixed", kill: "during", order: "record" };
  const status = root.querySelector<HTMLElement>("[data-status]");
  const badge = root.querySelector<HTMLElement>("[data-verdict]");
  const db = root.querySelector<HTMLElement>("[data-rc-db]");
  const world = root.querySelector<HTMLElement>("[data-rc-world]");
  const model = root.querySelector<HTMLElement>("[data-rc-model]");
  const killLine = root.querySelector<SVGLineElement>("[data-rc-kill-line]");
  const killText = root.querySelector<SVGTextElement>("[data-rc-kill-text]");
  const slots = Array.from(root.querySelectorAll<SVGGElement>("[data-rc-slot]"));

  const render = (): void => {
    const { batch, kill, order } = state;
    slots.forEach((slot, index) => {
      const [head, sub] = SLOTS[order][index];
      const texts = slot.querySelectorAll("text");
      if (texts[0]) texts[0].textContent = head;
      if (texts[1]) texts[1].textContent = sub;
    });
    const geo = killGeometry(kill, order);
    slots.forEach((slot, index) => {
      slot.classList.toggle("rc-done", index < geo.done && index !== geo.partial);
      slot.classList.toggle("rc-partial", index === geo.partial);
      slot.classList.toggle("rc-skip", index >= geo.done && index !== geo.partial);
    });
    if (killLine) {
      killLine.setAttribute("x1", String(geo.x));
      killLine.setAttribute("x2", String(geo.x));
    }
    if (killText) {
      killText.setAttribute("x", String(geo.x));
      killText.setAttribute("text-anchor", kill === "after" ? "end" : "middle");
    }
    const result = outcome(batch, kill, order);
    if (db) db.textContent = result.db;
    if (world) world.textContent = result.world;
    if (model) model.textContent = result.model;
    if (badge) {
      badge.dataset.verdict = result.verdict;
      badge.textContent = result.label;
    }
    if (status) status.textContent = `${batch === "read" ? "只读批" : "混合批"} · ${KILL_NAMES[kill]} · ${ORDER_NAMES[order]}`;
    root.querySelectorAll<HTMLButtonElement>("button[data-rc-batch]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rcBatch === batch)));
    root.querySelectorAll<HTMLButtonElement>("button[data-rc-kill]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rcKill === kill)));
    root.querySelectorAll<HTMLButtonElement>("button[data-rc-order]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rcOrder === order)));
  };

  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button[data-rc-batch], button[data-rc-kill], button[data-rc-order]");
    if (!button) return;
    const { rcBatch, rcKill, rcOrder } = button.dataset;
    if (rcBatch === "read" || rcBatch === "mixed") state.batch = rcBatch;
    if (rcKill === "before" || rcKill === "during" || rcKill === "after") state.kill = rcKill;
    if (rcOrder === "record" || rcOrder === "exec") state.order = rcOrder;
    render();
  });

  render();
}
