import { kvBytes, predict } from "./primer-model.mjs";

const root = document.querySelector(".primer");
if (location.origin === "http://127.0.0.1:4173") {
  root.querySelector("[data-agent-start]").href = "http://127.0.0.1:5173/start";
}
const panels = [...root.querySelectorAll(".primer-step")];
const links = [...root.querySelectorAll("nav a")];
const inputs = [...root.querySelectorAll("input, select")];
const byId = id => document.getElementById(id);
const read = id => Number(byId(id).value);
const pct = p => (100 * p).toFixed(1) + "%";
const number = n => n.toLocaleString("en-US", { maximumFractionDigits: 3 });
const storeKey = "misaya-academy:primer";
const initial = inputs.map(input => input.value);
const fields = new Map();
for (const output of root.querySelectorAll("[data-out]")) {
  const key = output.dataset.out;
  if (!fields.has(key)) fields.set(key, []);
  fields.get(key).push(output);
}
function out(key, value) {
  for (const output of fields.get(key)) output.textContent = value;
}

const chart = root.querySelector(".rate-chart");
let curveKey = "";
function drawRates(x, bias, rate, model) {
  const px = value => 42 + 281 * value / 6;
  const py = probability => 130 - 116 * probability;
  if (curveKey !== x + "/" + bias) {
    curveKey = x + "/" + bias;
    const samples = Array.from({ length: 61 }, (_, i) => predict(x, bias, i / 10));
    for (const [line, key] of [["query", "after"], ["refund", "otherAfter"]]) {
      chart.querySelector(`[data-curve="${line}"]`).setAttribute("d", samples.map((point, i) =>
        (i === 0 ? "M" : "L") + px(i / 10).toFixed(2) + " " + py(point[key]).toFixed(2)).join(" "));
    }
  }
  for (const [line, p] of [["query", model.after], ["refund", model.otherAfter]]) {
    const dot = chart.querySelector(`[data-tip="${line}"]`);
    dot.setAttribute("cx", px(rate));
    dot.setAttribute("cy", py(p));
  }
  chart.querySelector("[data-rate-marker]").setAttribute("d", `M${px(rate)} 8V136`);
  chart.setAttribute("aria-label", `学习率 ${rate}，更新后查询题正确动作的概率为 ${pct(model.after)}，办理题为 ${pct(model.otherAfter)}`);
  chart.removeAttribute("hidden");
  const both = Math.min(model.after, model.otherAfter);
  out("tradeoff", both === 0.5 ? "有一道题的两个动作恰好打平。"
    : both > 0.5 ? "当前两道题的正确动作都占优。"
    : model.otherAfter < 0.5 ? "当前模型在办理题上也更倾向于查费用。" : "当前模型仍然会把查询误判为办理。");
}

function draw() {
  const x = read("x");
  const b = read("bias");
  const rate = read("rate");
  const model = predict(x, b, rate);
  drawRates(x, b, rate, model);
  out("x", x);
  out("attention-x", x);
  const end = 30 + x * 56;
  root.querySelector("[data-vector]").setAttribute("d", `M30 150L${end} 94`);
  root.querySelector("[data-point]").setAttribute("cx", end);
  root.querySelector("[data-guides]").setAttribute("d", `M30 94H${end}V150`);
  out("direction", x === 1 ? "两项打成平手。" : x > 1 ? "当前查询的匹配分更高。" : "当前办理的匹配分更高。");
  out("scaled", (x / Math.SQRT2).toFixed(2));
  out("delta", ((x - 1) / Math.SQRT2).toFixed(3));
  out("mix", `${model.weight.toFixed(3)} × 1 − ${(1 - model.weight).toFixed(3)} = ${model.value.toFixed(3)}`);
  out("h", model.value.toFixed(3));
  out("logit", model.logit.toFixed(2));
  out("bias", b.toFixed(2));
  out("rate", rate);
  out("choice", model.logit === 0 ? "两个动作打成平手。" : model.logit > 0 ? "模型会提出查询费用。" : "模型会选错，提出办理退票。");
  for (const [key, value] of [["yes", model.weight], ["no", 1 - model.weight]]) {
    out(key, pct(value));
    root.querySelector(`[data-flow="${key}"]`).style.strokeWidth = 2 + 16 * value;
  }
  for (const [key, value] of [["probability", model.probability], ["opposite", 1 - model.probability]]) {
    out(key, pct(value));
    root.querySelector(`[data-bar="${key}"]`).style.width = pct(value);
  }
  out("p-change", pct(model.probability) + " → " + pct(model.after));
  out("other", pct(model.other) + " → " + pct(model.otherAfter));
  out("loss-change", model.loss.toFixed(3) + " → " + model.nextLoss.toFixed(3));
  out("b-change", b.toFixed(2) + " → " + model.nextBias.toFixed(2));
  out("gradient", (model.probability - 1).toFixed(3));

  const tokens = read("length") * 1024;
  const heads = read("heads");
  const gib = kvBytes(tokens, heads) / 2 ** 30;
  out("heads", heads);
  out("length", number(tokens));
  byId("length").setAttribute("aria-valuetext", number(tokens) + " token");
  out("size", gib < 1 ? number(gib * 1024) + " MiB" : number(gib) + " GiB");
  out("per-token", number(kvBytes(1, heads)));
  root.querySelectorAll(".cache-grid i").forEach((cell, i) => {
    cell.style.setProperty("--fill", Math.min(100, Math.max(0, (2 * gib - i) * 100)) + "%");
  });
}

let active;
function save() {
  try {
    localStorage.setItem(storeKey, JSON.stringify({ step: active.id,
      values: Object.fromEntries(inputs.map(input => [input.id, input.value])),
      passed: panels.filter(panel => panel.dataset.passed).map(panel => panel.id) }));
  } catch { /* The example also works with storage disabled. */ }
}

function mark(panel, passed) {
  const link = links[panels.indexOf(panel)];
  if (passed) {
    panel.dataset.passed = "true";
    link.setAttribute("aria-label", link.textContent + "，已答对");
  } else {
    delete panel.dataset.passed;
    link.removeAttribute("aria-label");
  }
  link.classList.toggle("passed", passed);
}

function indicate(panel) {
  if (active === panel) return;
  active = panel;
  for (const link of links) {
    if (link.hash === "#" + active.id) link.setAttribute("aria-current", "step");
    else link.removeAttribute("aria-current");
  }
  save();
}

function locate() {
  const cursor = Math.min(210, innerHeight * .32);
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  indicate(atEnd ? panels.at(-1) : panels.findLast(p => p.getBoundingClientRect().top <= cursor) ?? panels[0]);
}

try {
  const saved = JSON.parse(localStorage.getItem(storeKey));
  for (const input of inputs) {
    const value = saved?.values?.[input.id];
    if (typeof value !== "string" || !Number.isFinite(Number(value))) continue;
    if (input instanceof HTMLSelectElement && ![...input.options].some(option => option.value === value)) continue;
    input.value = value;
  }
  if (Array.isArray(saved?.passed)) panels.forEach(panel => mark(panel, saved.passed.includes(panel.id)));
} catch { /* Default to the printed example. */ }

for (const control of inputs) {
  control.disabled = false;
  control.addEventListener("input", () => {
    if (control.id === "attention-x") byId("x").value = control.value;
    byId("attention-x").value = byId("x").value;
    draw();
    save();
  });
}
for (const reset of root.querySelectorAll("[data-reset-example]")) {
  reset.hidden = false;
  reset.addEventListener("click", () => {
    inputs.forEach((input, i) => { input.value = initial[i]; });
    draw();
    save();
  });
}
for (const option of root.querySelectorAll(".primer-check button")) {
  option.disabled = false;
  option.addEventListener("click", () => {
    const check = option.closest("fieldset");
    for (const choice of check.querySelectorAll("button")) choice.setAttribute("aria-pressed", String(choice === option));
    const correct = option.dataset.right === "true";
    check.querySelector("p").textContent = (correct ? "答对了。" : "再想一步。") + option.dataset.reason;
    mark(check.closest(".primer-step"), correct);
    save();
  });
}

draw();
indicate(panels.find(p => "#" + p.id === location.hash) ?? panels[0]);
let scheduled = false;
addEventListener("scroll", () => {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => { scheduled = false; locate(); });
}, { passive: true });
addEventListener("hashchange", () => {
  const target = panels.find(p => "#" + p.id === location.hash);
  if (!target) return;
  indicate(target);
  target.querySelector("h2").focus({ preventScroll: true });
});
