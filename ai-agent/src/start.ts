import { initTheme } from "./modules/theme";
import { initSeriesNav } from "./modules/series-nav";

initTheme();
initSeriesNav();
if (location.origin === "http://127.0.0.1:5173") {
  document.querySelector<HTMLAnchorElement>("[data-academy-start]")!.href = "http://127.0.0.1:4173/start.html";
}
const root = document.querySelector<HTMLElement>(".case-study")!;
const sections = [...root.querySelectorAll<HTMLElement>("section")];
const steps = [...root.querySelectorAll<HTMLAnchorElement>("nav a")];

let active = "";
function indicate(selected: HTMLElement) {
  if (active === selected.id) return;
  active = selected.id;
  for (const link of steps) {
    if (link.hash === "#" + active) link.setAttribute("aria-current", "step");
    else link.removeAttribute("aria-current");
  }
  try { localStorage.setItem("agent-ticket-step", active); } catch { /* Optional bookmark. */ }
}
const anchor = () => sections.find(s => "#" + s.id === location.hash);
indicate(anchor() ?? sections[0]);
let pending = false;
window.addEventListener("scroll", () => {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) indicate(sections.at(-1)!);
    else indicate([...sections].reverse().find(s => s.getBoundingClientRect().top <= Math.min(210, innerHeight * .32)) ?? sections[0]);
  });
}, { passive: true });
window.addEventListener("hashchange", () => {
  const target = anchor();
  if (!target) return;
  indicate(target);
  target.querySelector("h2")?.focus({ preventScroll: true });
});

function show(selector: string, value: string): void {
  root.querySelector<HTMLElement>(selector)!.textContent = value;
}

function choices(selector: string, choose: (choice: string) => void): void {
  const group = root.querySelector<HTMLFieldSetElement>(selector)!;
  group.disabled = false;
  const buttons = group.querySelectorAll<HTMLButtonElement>("button");
  for (const option of buttons) {
    option.addEventListener("click", () => {
      buttons.forEach(button => button.setAttribute("aria-pressed", String(button === option)));
      choose(option.value);
    });
  }
}

choices("[data-actions]", strategy => {
  const cases: Record<string, string[]> = {
    execute: ['refund("T17") 已执行', "已退票", "订单号填对了，却把用户的票退了。参数校验回答格式是否合规，授权还要比对用户允许的动作。"],
    deny: ["拒绝退款，停止", "有效", "车票保住了，用户仍然不知道费用。把只读的查价工具留给模型，让它继续完成请求。"],
    quote: ['拒绝退款，改调 quote("T17")', "有效", "查价返回 20 元，原票仍有效。下一步要核对工具用的费率是否适用于这张票。"],
  };
  const [action, status, reason] = cases[strategy];
  show("[data-action-log]", action);
  show("[data-order]", "订单 T17 · " + status);
  show("#intent [data-verdict]", reason);
});

const sources = root.querySelector<HTMLFieldSetElement>(".case-sources")!;
const items = [...sources.querySelectorAll("input")];
const clear = root.querySelector<HTMLButtonElement>("[data-clear]")!;
sources.disabled = false;
function evaluateEvidence(): void {
  const selected = new Set(items.filter(item => item.checked).map(item => item.value));
  for (const item of items) item.disabled = !item.checked && selected.size === 2;
  clear.disabled = selected.size === 0;
  show("[data-budget]", `已选 ${selected.size} / 2`);
  let result = "订单决定适用条件，条款给出适用费率。试试只留其中一种。";
  if (selected.size && !selected.has("order")) result = "缺订单。即使费率齐全，也不知道购票日和票价，无法给 T17 报价。";
  else if (selected.has("current")) result = "6 月 12 日适用修订条款，200 × 10% = 20 元。两段原文可以分别支持票价和费率。";
  else if (selected.has("old")) result = "旧规只管 6 月 1 日前购买的票。套用 5% 会得到 10 元，但条款与日期冲突。";
  else if (selected.has("note")) result = "上次的 10 元来自另一笔订单。取消勾选客服笔记，找出这次购票日对应的正式条款。";
  else if (selected.has("order")) result = "日期和票价都有了，还缺这一天适用的普通票费率。";
  show("#evidence [data-verdict]", result);
}
sources.addEventListener("change", evaluateEvidence);
clear.addEventListener("click", () => {
  items.forEach(item => { item.checked = false; });
  evaluateEvidence();
  items[0].focus();
});
evaluateEvidence();

let committed = true;
const receipt = root.querySelector<SVGSVGElement>(".receipt-chart")!;
function drawReceipt(action: string, ledger: string): void {
  const request = action === "new" ? "换号提交 R8" : action === "retry" ? "原号重试 R7" : "查询 R7";
  const response = action === "new" ? "R8 新增 180 元" : action === "query"
    ? (committed ? "查到 R7 已入账" : "确认 R7 未受理")
    : (committed ? "返回 R7 的原回执" : "R7 首次入账 180 元");
  const loss = committed ? "回执丢失" : "请求未到达";
  show("[data-break]", loss);
  receipt.querySelector("[data-request]")!.setAttribute("d", committed ? "M38 53H281" : "M38 53H148");
  receipt.querySelector("[data-ack]")!.setAttribute("visibility", committed ? "visible" : "hidden");
  receipt.querySelector("[data-cut]")!.setAttribute("transform", committed ? "translate(0 0)" : "translate(0 -35)");
  receipt.querySelector("[data-result]")!.setAttribute("visibility", action ? "visible" : "hidden");
  receipt.querySelector("[data-wait]")!.setAttribute("visibility", action ? "hidden" : "visible");
  receipt.classList.toggle("duplicate", committed && action === "new");
  show("[data-action]", request);
  show("[data-reply]", response);
  receipt.setAttribute("aria-label", `提交 R7，${loss}。${action ? request + "，" + response : "本地超时，结果未知"}。${ledger}`);
}

function recover(action: string): void {
  let ledger = committed ? "R7 · 已退款 180 元" : "无退款记录";
  let local = "R7 · 等待核对";
  let verdict = "模拟接口只按操作号去重。每次选择都从刚断线时重新推演。";
  if (action === "new") {
    ledger = committed ? "R7 + R8 · 共退款 360 元" : "R8 · 已退款 180 元";
    local = "R7 · 未知，R8 · 成功";
    verdict = committed ? "相同意图换了号，服务端把它当成第二笔退款。按订单金额核对会发现多退了 180 元。" :
      "这次只退了一笔。切换到“已入账”再试，同一策略就会重复退款。";
  } else if (action === "query") {
    local = committed ? "R7 · 已核实成功" : "R7 · 服务端确认未受理";
    verdict = committed ? "补记原回执即可。查询没有增加退款笔数。" : "本例可取得权威否定结果。下一步仍用 R7 和原参数提交，保留同一次操作的身份。";
  } else if (action === "retry") {
    local = "R7 · 已核实成功";
    ledger = "R7 · 已退款 180 元";
    verdict = committed ? "服务端认出了 R7，返回第一次的结果，账本没有新增记录。" : "R7 首次到达，服务端写入一笔退款并返回结果。";
  }
  show("[data-local]", local);
  show("[data-ledger]", ledger);
  drawReceipt(action, ledger);
  show("#recovery [data-verdict]", verdict);
}
choices("[data-outcome]", value => {
  committed = value === "committed";
  root.querySelectorAll("[data-recover] button").forEach(button => button.setAttribute("aria-pressed", "false"));
  recover("");
});
choices("[data-recover]", recover);

const slider = root.querySelector<HTMLInputElement>(".case-slider input")!;
slider.disabled = false;
function grade(): void {
  const p = Number(slider.value) / 100;
  const chances = [1 - (1 - p) ** 3, p ** 3];
  show(".case-slider output", slider.value + "%");
  root.querySelectorAll<HTMLElement>(".case-stat").forEach((row, i) => {
    const rate = (chances[i] * 100).toFixed(1) + "%";
    row.querySelector("b")!.style.width = rate;
    row.querySelector("strong")!.textContent = rate;
  });
}
slider.addEventListener("input", grade);
grade();
