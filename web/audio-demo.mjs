// An audible scalar analogue of the preceding RVQ experiment. No microphone,
// network, trained speech model, or rescaling between listening conditions.
const sampleRate = 16000;
const noteSamples = 8000;

export function listenExample(k, layers) {
  const frequencies = [261.63, 329.63, 392];
  const clean = new Float32Array(noteSamples * frequencies.length);
  const first = new Float32Array(clean.length);
  const current = new Float32Array(clean.length);
  const residual = new Float32Array(clean.length);
  let sum = 0;
  for (let i = 0; i < clean.length; i++) {
    const t = (i % noteSamples) / sampleRate;
    const phase = 2 * Math.PI * frequencies[Math.floor(i / noteSamples)] * t;
    const envelope = Math.min(1, t / 0.012, (0.5 - t) / 0.08) * Math.exp(-2.4 * t);
    clean[i] = envelope * (.84 * Math.sin(phase) + .16 * Math.sin(2 * phase));
    let error = clean[i];
    let radius = 1;
    for (let depth = 0; depth < layers; depth++) {
      // Nearest point on [-radius, radius], resolving ties toward the lower code.
      const index = Math.ceil((error / radius + 1) * (k - 1) / 2 - .5);
      const code = radius * (2 * index / (k - 1) - 1);
      error -= code;
      if (depth === 0) first[i] = code;
      radius /= k - 1;
    }
    residual[i] = error;
    current[i] = clean[i] - error;
    sum += error * error;
  }
  return { clean, first, current, residual, mse: sum / clean.length };
}

const waveform = samples => Array.from(samples.subarray(400, 560), (v, i) =>
  `${i ? "L" : "M"}${i * 3} ${(46 - 40 * v).toFixed(1)}`).join("");

export function startAudioDemo() {
  const lab = document.getElementById("lab-3-4");
  if (!lab || lab.querySelector("[data-sound]")) return;
  const panel = document.getElementById("audio-demo") ?? document.createElement("section");
  panel.id = "audio-demo";
  panel.className = "lab-findings";
  panel.setAttribute("aria-labelledby", "audio-question");
  panel.innerHTML = `<style>
    #audio-demo h3 {font-size:1.1rem}
    #audio-demo svg {display:block;width:100%;max-height:116px;margin-block:10px}
    #audio-demo path {fill:none;stroke-width:1.8;stroke-linejoin:round}
    #audio-demo button {min-height:42px;font-size:.87rem}
    #audio-demo button[aria-pressed=true] {background:var(--accent);color:var(--accent-ink)}
    #audio-demo button:disabled {opacity:.55;cursor:default}
    #audio-demo .lab-slider {margin:8px 0}
    #audio-demo [role=status] {font-size:.86rem}
  </style>
  <h3 id="audio-question">只剩第一层，还听得见每个音的尾巴吗？</h3>
  <p>先听原声，再听一层。加几层码本，听一听每个音快要消失的地方。最后单独听剩下的误差。</p>
  <svg viewBox="0 0 477 92" role="img" aria-label="第一个音里的 10 毫秒，蓝色虚线是原声，琥珀色实线是当前重建">
    <path stroke="var(--c-amber)" data-wave="current"></path>
    <path stroke="var(--c-blue)" stroke-dasharray="4 3" data-wave="clean"></path>
  </svg>
  <label class="lab-slider"><span>试听层数</span><output></output>
    <input type="range" min="1" max="6" step="1"></label>
  <div class="lab-presets">
    <button type="button" data-sound="clean">原声</button>
    <button type="button" data-sound="first">只听一层</button>
    <button type="button" data-sound="current">当前重建</button>
    <button type="button" data-sound="residual">剩余误差</button>
    <button type="button" data-stop disabled>停止</button>
  </div>
  <p data-measure></p><p role="status"></p>
  <p>蓝色虚线是原声，琥珀色实线是当前重建。三个音由浏览器合成，每秒对 16,000 个波形采样点逐点量化。只沿用上面的码本大小和层数，音量增益固定。图里的帧率和样本分布只影响上方实验。</p>`;
  if (!panel.isConnected) lab.querySelector(".lab-findings").after(panel);
  panel.hidden = false;
  const layersField = lab.querySelector('[data-key="layers"]');
  const slider = panel.querySelector("input");
  const buttons = [...panel.querySelectorAll("[data-sound]")];
  const stop = panel.querySelector("[data-stop]");
  const status = panel.querySelector("[role=status]");
  let context, volume, source, samples, setting;
  let visible = false;
  let request = 0;

  function silence(text) {
    request++;
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = null;
    }
    for (const button of buttons) button.setAttribute("aria-pressed", "false");
    stop.disabled = true;
    status.textContent = text;
  }
  function release() {
    silence("");
    if (context) {
      volume?.disconnect();
      context.close().catch(() => {});
      context = volume = undefined;
    }
  }
  function sync(needed = visible) {
    const k = Number(lab.querySelector('[data-key="k"]:checked').value);
    const layers = Number(layersField.value);
    slider.value = layers;
    panel.querySelector("output").value = layers + " 层";
    const key = `${k} 个码字 × ${layers} 层`;
    if (key !== setting) {
      setting = key;
      samples = undefined;
      silence("");
      panel.querySelector('[data-sound="current"]').textContent = `听当前 ${layers} 层`;
    }
    if (!needed || samples) return;
    samples = listenExample(k, layers);
    for (const path of panel.querySelectorAll("[data-wave]")) path.setAttribute("d", waveform(samples[path.dataset.wave]));
    panel.querySelector("[data-measure]").textContent = `${key} · 这段声音的均方误差 ${samples.mse.toExponential(3)}`;
  }
  async function play(button) {
    sync(true);
    silence("");
    const id = request;
    const label = button.textContent;
    try {
      if (!context) {
        context = new AudioContext();
        volume = context.createGain();
        volume.gain.value = .14;
        volume.connect(context.destination);
      }
      stop.disabled = false;
      await context.resume();
      if (id !== request) return;
      const data = samples[button.dataset.sound];
      const buffer = context.createBuffer(1, data.length, sampleRate);
      buffer.copyToChannel(data, 0);
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(volume);
      source.onended = () => {
        if (id === request) silence(`已播完「${label}」。`);
      };
      source.start();
      status.textContent = `正在播放「${label}」`;
      button.setAttribute("aria-pressed", "true");
    } catch {
      if (id === request) silence("这个浏览器暂时无法播放。可以对照虚线和实线看重建误差。");
    }
  }
  for (const button of buttons) button.addEventListener("click", () => play(button));
  stop.addEventListener("click", () => silence("已停止播放。"));
  slider.addEventListener("input", () => {
    layersField.value = slider.value;
    layersField.dispatchEvent(new Event("input", { bubbles: true }));
  });
  addEventListener("pagehide", release);
  document.addEventListener("visibilitychange", () => { if (document.hidden) release(); });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) sync();
    else if (source) silence("");
  }).observe(panel);
  const form = lab.querySelector(".lab-controls");
  for (const event of ["input", "change", "reset", "click"]) form.addEventListener(event, () => sync());
  // Programmatic presets can redraw the lab without firing a native input event.
  new MutationObserver(() => sync()).observe(lab.querySelector("[data-readout]"), { childList: true, characterData: true, subtree: true });
  sync();
}
