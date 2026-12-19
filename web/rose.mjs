import {
  FIRST_STAR, INITIAL_PROGRESS, compareStar, coordinates, halfway, nextStar, parseFlow, position, progressAt, score,
} from "./rose/flow.mjs";
import { createSky, pick } from "./rose/sky.mjs";
import { transformFlow } from "./rose/transport.mjs";

const root = document.querySelector(".rose-lesson");
const find = selector => root.querySelector(selector);
const all = selector => [...root.querySelectorAll(selector)];
const motion = matchMedia("(prefers-reduced-motion: reduce)");

function setupOutline() {
  const sections = all("section[id]");
  const links = document.querySelectorAll(".rose-outline a");
  let previous;
  function update() {
    const end = document.documentElement.scrollHeight - scrollY < innerHeight + 2;
    const section = end ? sections.at(-1) : sections.findLast(s =>
      s.getBoundingClientRect().top <= Math.max(118, innerHeight * .26)
    ) ?? sections[0];
    if (previous === section) return;
    previous = section;
    for (const a of links) {
      if (a.hash === "#" + section.id) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    }
  }
  update();
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
}

function setRange(input, value) {
  input.value = value;
  input.previousElementSibling.value = value - Number(input.min);
}

function setupAverage() {
  const samples = all(".rose-samples button");
  const guess = find("#rose-guess");
  const signed = n => n > 0 ? "+" + n : String(n).replace("-", "−");
  function calculate() {
    const count = samples.filter(s => Number(s.value) > 0).length;
    const optimum = count - 2;
    const answer = Number(guess.value);
    setRange(guess, answer);
    find("[data-answer]").textContent = signed(answer);
    find("[data-loss]").textContent = score(answer, count);
    for (const node of all("[data-plus]")) node.textContent = count;
    for (const node of all("[data-minus]")) node.textContent = 4 - count;
    find("[data-optimum]").textContent = signed(optimum);
    find("[data-best]").textContent = score(optimum, count);
    find(".rose-explain").textContent = answer === optimum
      ? `正好。把四个速度相加再除以 4，得到 ${signed(optimum)}。这是平均平方误差最小的预测。`
      : `再往${answer > optimum ? "左" : "右"}一点，看看误差还能不能变小。`;
  }
  samples.forEach((button, index) => {
    button.disabled = false;
    button.addEventListener("click", () => {
      const velocity = -Number(button.value);
      button.value = velocity;
      button.querySelector("span").textContent = signed(velocity);
      button.setAttribute("aria-label", `样本 ${index + 1}，速度 ${signed(velocity)}`);
      calculate();
    });
  });
  guess.disabled = false;
  guess.addEventListener("input", calculate);
}

const endings = {
  1: "只走一步，所有星都落在平均位置。",
  4: "轮廓出现了。换成 16 步看细节。",
  16: "花开了。换颗星，再看一次。",
};

function setupPlayer(data) {
  const canvas = find(".rose-sky canvas");
  const play = find(".rose-play");
  const timeline = find("#rose-progress");
  const note = find(".rose-note");
  const choices = all(".rose-steps button");
  const time = find("[data-time]");
  const here = find("[data-here]");
  const makeDrawing = () => createSky(canvas, data, !document.documentElement.classList.contains("dark"));
  let draw = makeDrawing();
  let steps = 16;
  let star = FIRST_STAR;
  let q = INITIAL_PROGRESS;
  let initial = true;
  let frame;

  function render() {
    draw(q, steps, star);
    setRange(timeline, Math.round(q * 1000));
    timeline.setAttribute("aria-valuetext", Math.round(q * 100) + "%");
    here.textContent = coordinates(position(data, star, q, steps));
    time.textContent = progressAt(q, steps).time.toFixed(3);
  }

  function compare() {
    const distance = compareStar(data, star);
    find("[data-step-count]").textContent = steps;
    find("[data-start]").textContent = coordinates(position(data, star, 0, steps));
    find("[data-end]").textContent = coordinates(position(data, star, 1, steps));
    find("[data-one]").textContent = distance.one;
    find("[data-four]").textContent = distance.four;
    for (const button of choices) button.setAttribute("aria-pressed", String(Number(button.dataset.steps) === steps));
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = undefined;
    play.removeAttribute("data-playing");
    play.setAttribute("aria-label", "播放");
  }

  function seek(value, reset = false) {
    stop();
    q = value;
    initial = reset;
    note.textContent = initial ? "" : q === 1 ? endings[steps] : q === 0
      ? "按播放，让星点重新聚拢。"
      : `走到第 ${Math.ceil(q * steps)} 步，共 ${steps} 步。`;
    render();
  }

  function animate(from, to, duration) {
    if (motion.matches) return seek(to);
    stop();
    initial = false;
    note.textContent = "";
    play.setAttribute("data-playing", "");
    play.setAttribute("aria-label", "暂停");
    const begin = performance.now();
    function tick(now) {
      const fraction = Math.max(0, (now - begin) / duration);
      if (fraction >= 1) return seek(to);
      q = from + (to - from) * fraction;
      render();
      frame = requestAnimationFrame(tick);
    }
    tick(begin);
  }

  function toggle() {
    if (frame !== undefined) return seek(q);
    const restart = initial || q >= 1;
    if (motion.matches) return seek(restart ? 0 : Math.min(1, (Math.floor(q * steps) + 1) / steps));
    const start = restart ? 0 : q;
    animate(start, 1, Math.max(500, (1 - start) * 4900));
  }

  function select(id) {
    if (id < 0) return;
    star = id;
    compare();
    render();
    if (initial) note.textContent = "按播放，跟着这颗星再走一遍。";
  }

  canvas.hidden = false;
  render();
  find(".rose-still").setAttribute("hidden", "");
  for (const item of all(".rose-exhibit button, #rose-progress, [data-swap]")) item.disabled = false;
  let initialSize = [canvas.clientWidth, canvas.clientHeight];
  new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (initialSize[0] === clientWidth && initialSize[1] === clientHeight) return;
    initialSize = [clientWidth, clientHeight];
    render();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && frame !== undefined) seek(q);
  }).observe(canvas);
  document.addEventListener("academy:theme", () => {
    draw = makeDrawing();
    render();
  });
  motion.addEventListener("change", () => { if (frame !== undefined) seek(q); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && frame !== undefined) seek(q);
  });
  canvas.addEventListener("click", event => {
    const { left, top } = canvas.getBoundingClientRect();
    select(pick(canvas, data, event.clientX - left, event.clientY - top, q, steps));
  });
  canvas.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "Enter", " "].includes(event.key)) return;
    event.preventDefault();
    if (event.key === " ") return toggle();
    select(nextStar(data, star, ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1));
  });
  play.addEventListener("click", toggle);
  timeline.addEventListener("input", () => seek(Number(timeline.value) / 1000));
  find(".rose-reset").addEventListener("click", () => {
    steps = 16;
    star = FIRST_STAR;
    compare();
    seek(INITIAL_PROGRESS, true);
  });
  find(".rose-again").addEventListener("click", () => {
    if (q === 0) toggle();
    else animate(q, 0, Math.max(450, q * 1400));
  });
  for (const button of all("[data-steps]")) button.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    steps = Number(button.dataset.steps);
    compare();
    animate(0, 1, steps === 1 ? 1750 : 3900);
  });
  find("[data-halfway]").addEventListener("click", () => seek(halfway(steps)));
  find("[data-swap]").addEventListener("click", () => select(nextStar(data, star)));
}

async function loadPlayer(usePacked = typeof DecompressionStream === "function") {
  const alert = find(".rose-retry");
  alert.hidden = true;
  try {
    const response = await fetch(usePacked ? "/assets/rose-deltas.bin" : "/assets/rose-flow.bin");
    if (!response.ok) throw Error(response.status);
    const data = usePacked
      ? transformFlow(new Uint8Array(await new Response(
          response.body.pipeThrough(new DecompressionStream("gzip"))
        ).arrayBuffer()), true).buffer
      : await response.arrayBuffer();
    setupPlayer(parseFlow(data));
  } catch {
    find(".rose-sky canvas").hidden = true;
    find(".rose-still").removeAttribute("hidden");
    alert.hidden = false;
  }
}

setupOutline();
setupAverage();
find(".rose-retry button").addEventListener("click", () => loadPlayer(false));
loadPlayer();
