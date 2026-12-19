import { drawModel, needsPlotWidth } from "./graphics.mjs";

const sampleFormat = new Intl.NumberFormat("en", { maximumSignificantDigits: 5 });
const sampleValue = n => n !== 0 && (Math.abs(n) < 1e-4 || Math.abs(n) >= 1e8)
  ? n.toExponential(3) : sampleFormat.format(n);

function inspectCurve(scene, getColumns, model) {
  const svg = scene.querySelector("svg.lab-cartesian");
  const axis = scene.querySelector(".lab-x-name");
  const label = axis.textContent;
  const marks = document.createElementNS(svg.namespaceURI, "g");
  marks.setAttribute("pointer-events", "none");
  svg.append(marks);
  const keys = [...scene.querySelectorAll(".lab-key > span")].slice(0, model.series.length);
  const values = keys.map(key => key.appendChild(document.createElement("strong")));
  let columns, selected = -1;
  svg.tabIndex = 0;
  svg.setAttribute("aria-label", svg.getAttribute("aria-label") + "。点击曲线或按左右方向键查看采样值，Esc 收起。");
  function select(index) {
    if (selected === index) return;
    selected = index;
    axis.textContent = label;
    values.forEach(el => { el.textContent = ""; });
    marks.replaceChildren();
    if (index < 0) return;
    const { u, left, top, bottom, samples } = columns[index];
    axis.textContent = label + " · " + sampleValue(u);
    // Only numbers and palette keys produced by the renderer go into SVG.
    marks.innerHTML = `<path class="lab-guide" d="M${left} ${top}V${bottom}"/>` +
      samples.map(({ i, v, y, color }) => {
        const field = values[i];
        field.textContent += (field.textContent ? " / " : "") + sampleValue(v);
        return `<circle cx="${left}" cy="${y}" r="4" stroke="var(--lab-stage)" stroke-width="1.6" fill="var(--${color})"/>`;
      }).join("");
  }
  const pointer = e => {
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    columns ??= getColumns();
    const { x } = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    let lo = 0, hi = columns.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (columns[mid].left < x) lo = mid + 1;
      else hi = mid;
    }
    if (lo && (lo === columns.length || x - columns[lo - 1].left < columns[lo].left - x)) lo--;
    if (columns.length) select(lo);
  };
  svg.addEventListener("pointermove", e => { if (e.pointerType === "mouse") pointer(e); });
  svg.addEventListener("pointerdown", pointer);
  svg.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") select(-1); });
  svg.addEventListener("blur", () => select(-1));
  svg.addEventListener("keydown", e => {
    if (e.key === "Escape") return select(-1);
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    columns ??= getColumns();
    if (!columns.length) return;
    const last = columns.length - 1;
    const next = e.key === "Home" ? 0 : e.key === "End" ? last :
      e.key === "ArrowLeft" ? (selected < 0 ? last : selected - 1) : selected + 1;
    select(Math.min(last, Math.max(0, next)));
    scene.closest("figure").querySelector("[data-announcement]").textContent =
      [axis.textContent, ...keys.filter((_, i) => values[i].textContent).map(key => key.innerText)].join("，");
  });
}

// Retain the full diagram for first reading. Magnification only scrolls the
// drawing, leaving the question, parameter controls and feedback in place.
function diagramReader(container) {
  const original = container.querySelector(":scope > svg.lab-figure, :scope.academy-figure > svg");
  if (!original) return null;
  const viewport = document.createElement("div");
  viewport.className = "diagram-window";
  original.before(viewport);
  viewport.append(original);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "diagram-scale";
  viewport.before(button);
  const full = original.getAttribute("viewBox");
  const nominalWidth = original.viewBox.baseVal.width;
  let zoom = false;
  function layout() {
    const svg = viewport.querySelector("svg");
    const width = viewport.clientWidth;
    if (!width || !svg) return;
    // data-stack = new viewBox width, panel translation x/y, total height.
    // Only independent panels can move. Shared axes must stay aligned.
    const group = svg.querySelector("[data-stack]");
    let content = nominalWidth;
    if (group && width < 535) {
      const [w, x, y, h] = group.dataset.stack.split(" ").map(Number);
      group.setAttribute("transform", `translate(${x} ${y})`);
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      content = w;
    } else if (group) {
      group.removeAttribute("transform");
      svg.setAttribute("viewBox", full);
    }
    button.hidden = width >= content * 0.91;
    if (button.hidden) zoom = false;
    svg.style.width = zoom ? Math.round(content * 1.12) + "px" : "100%";
    button.textContent = zoom ? "适应宽度" : "放大读图";
    button.setAttribute("aria-expanded", String(zoom));
    if (zoom) {
      viewport.tabIndex = 0;
      viewport.setAttribute("role", "region");
      viewport.setAttribute("aria-label", "已放大图表，可以左右滚动");
    } else {
      viewport.removeAttribute("tabindex");
      viewport.removeAttribute("role");
      viewport.removeAttribute("aria-label");
    }
  }
  button.addEventListener("click", () => { zoom = !zoom; layout(); });
  new ResizeObserver(layout).observe(viewport);
  layout();
  return { viewport, layout };
}

function activate(figure, lab) {
  const form = figure.querySelector(".lab-controls");
  const scene = figure.querySelector("[data-scene]");
  const caption = figure.querySelector("[data-caption]");
  const readout = figure.querySelector("[data-readout]");
  const explanation = figure.querySelector("[data-explanation]");
  const announcement = figure.querySelector("[data-announcement]");
  const fields = [...form.querySelectorAll("[data-key]")];
  const outputs = [...form.querySelectorAll("[data-value]")];
  const diagram = diagramReader(scene);
  let width = 0;
  let model;
  function plotWidth() {
    const style = getComputedStyle(scene);
    return Math.round(scene.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
  }
  function render() {
    if (needsPlotWidth(model)) {
      width = plotWidth();
      if (width <= 0) return;
    }
    const target = diagram?.viewport ?? scene;
    let getColumns;
    target.innerHTML = drawModel(model, width, figure.id, lab.scrub ? undefined : get => { getColumns = get; });
    if (getColumns) inspectCurve(scene, getColumns, model);
    diagram?.layout();
  }
  function parameters() {
    const state = {};
    for (const control of lab.controls) {
      const field = fields.find(el => el.dataset.key === control.key && (el.type !== "radio" || el.checked));
      state[control.key] = control.options ? control.options.find(o=>String(o.value) === field.value).value : Number(field.value);
    }
    return state;
  }
  function calculate() {
    const state = parameters();
    for (const control of lab.controls) {
      const field = fields.find(el => el.dataset.key === control.key);
      if (field.type === "range") field.style.setProperty("--fill", ((Number(field.value) - Number(field.min)) / (Number(field.max) - Number(field.min)) * 100).toFixed(2) + "%");
      const output = outputs.find(el=>el.dataset.value === control.key);
      if (output) output.value = control.format ? control.format(state[control.key]) : String(state[control.key]) + (control.unit ?? "");
    }
    model = lab.evaluate(state);
    render();
    readout.textContent = model.readout;
    explanation.textContent = model.explanation;
    caption.textContent = model.caption ?? "";
    caption.hidden = !model.caption;
    compare(state);
  }
  form.addEventListener("input", calculate);
  form.addEventListener("change", () => { announcement.textContent = readout.textContent; });
  function applyValues(values) {
    for (const input of fields) {
      if (!Object.hasOwn(values, input.dataset.key)) continue;
      const value = String(values[input.dataset.key]);
      if (input.type === "radio") input.checked = input.value === value;
      else input.value = value;
    }
    calculate();
    announcement.textContent = model.readout;
  }
  // Keep the reference independent of live DOM and SVG updates. A comparison
  // belongs to this experiment on this visit, not to the user's study record.
  const hold = form.querySelector("[data-hold]");
  const baseline = figure.querySelector("[data-baseline]");
  const swap = baseline.querySelector("[data-swap]");
  let held = null;
  function capture() {
    held = parameters();
    baseline.querySelector("[data-held-readout]").textContent = readout.textContent;
  }
  function compare(state) {
    if (!held) return;
    const delta = lab.controls.filter(c => state[c.key] !== held[c.key]).map(c => {
      const label = v => c.options?.find(o => o.value === v)?.label ??
        (c.format ? c.format(v) : String(v) + (c.unit ?? ""));
      return `${c.label}从 ${label(held[c.key])} 改为 ${label(state[c.key])}`;
    });
    baseline.querySelector("[data-changes]").textContent = delta.length
      ? "对照组 · " + delta.join("，") : "已记下这组结果。改一个条件，看看差在哪儿。";
    swap.hidden = delta.length === 0;
    baseline.querySelector("[data-held-readout]").hidden = !delta.length;
  }
  hold.addEventListener("click", () => {
    if (held) held = null;
    else { capture(); compare(held); }
    hold.textContent = held ? "取消对照" : "留作对照";
    hold.setAttribute("aria-pressed", String(!!held));
    baseline.hidden = !held;
    announcement.textContent = held ? "已保留当前结果，请改动一个条件。" : "已取消对照。";
  });
  swap.addEventListener("click", () => {
    const previous = held;
    if (!previous) return;
    capture();
    applyValues(previous);
  });
  form.addEventListener("reset", event => {
    event.preventDefault();
    applyValues(Object.fromEntries(lab.controls.map(c=>[c.key,c.initial])));
  });
  form.addEventListener("submit", e=>e.preventDefault());
  if (lab.scrub) {
    const slider = fields.find(field => field.dataset.key === lab.scrub.key);
    let dragging;
    const move = event => {
      const svg = scene.querySelector("svg.lab-cartesian");
      const transform = svg?.getScreenCTM();
      if (!transform) return;
      const pos = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
      const { xMin, xMax, xLeft, xRight, logX } = svg.dataset;
      const t = Math.max(0, Math.min(1, (pos.x - Number(xLeft)) / (Number(xRight) - Number(xLeft))));
      const x = logX === "true" ? Number(xMin) * Math.pow(Number(xMax) / Number(xMin), t) : Number(xMin) + (Number(xMax) - Number(xMin)) * t;
      const raw = lab.scrub.transform === "log10" ? Math.log10(x) : x;
      const step = Number(slider.step), lo = Number(slider.min), hi = Number(slider.max);
      const value = Math.min(hi, Math.max(lo, lo + Math.round((raw-lo)/step)*step));
      if (Number(slider.value) === value) return;
      slider.value = String(value);
      calculate();
    };
    scene.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.target.closest(".lab-cartesian")) return;
      dragging = event.pointerId;
      scene.setPointerCapture(dragging);
      move(event);
    });
    scene.addEventListener("pointermove", event => { if (event.pointerId === dragging) move(event); });
    scene.addEventListener("lostpointercapture", () => { dragging = undefined; announcement.textContent = readout.textContent; });
  }
  for (const button of form.querySelectorAll("[data-preset]")) {
    button.addEventListener("click", () => {
      applyValues(lab.presets[Number(button.dataset.preset)].values);
    });
  }
  // Keep gesture handling on the scene, which survives SVG replacements.
  lab.bind?.(scene, applyValues);
  form.hidden = false;
  // Intrinsically sized figures already contain the exact initial plot and readout.
  // A browser may restore non-default controls when navigating back to a lesson.
  const restored = fields.some(field => field.type === "radio" ? field.checked !== field.defaultChecked
    : field.tagName === "SELECT" ? field.value !== [...field.options].find(option => option.defaultSelected)?.value
    : field.value !== field.defaultValue);
  if (restored || scene.hasAttribute("data-width-dependent")) calculate();
  new ResizeObserver(([entry]) => {
    if (!model || !needsPlotWidth(model)) return;
    const w = Math.round(entry.contentRect.width);
    if (w && Math.abs(w - width) > 1) render();
  }).observe(scene);
}

export function activateLabs(definitions) {
  document.querySelectorAll(".academy-figure").forEach(diagramReader);
  for (const figure of document.querySelectorAll("[data-lab]")) {
    const lab = definitions[figure.dataset.lab];
    if (lab) activate(figure, lab);
  }
}
