import { readFileSync } from "node:fs";
import { ArrowRight, ArrowUpRight, Pause, Play, RefreshCw, RotateCcw, Shuffle } from "lucide-static";
import { atlasOrigin } from "./atlas-links.mjs";
import {
  FIRST_STAR, INITIAL_PROGRESS, STEPS, W, H, compareStar, coordinates, parseFlow, position, progressAt, score,
} from "../web/rose/flow.mjs";

const parts = [
  ["bloom", "让星星开花"],
  ["trail", "跟着一颗星"],
  ["turn", "直线怎么走弯了？"],
  ["field", "读懂速度场"],
];
const icon = svg => svg.trim().replace("<svg", '<svg aria-hidden="true" focusable="false"');

export function roseOutline() {
  return `<nav class="rose-outline" aria-label="本课目录">
    <strong>本课目录</strong>
    ${parts.map(([id, label]) => `<a href="#${id}">${label}</a>`).join("")}
  </nav>`;
}

function slider({ id, label, min, max, step, value }) {
  return `<span class="rose-scale">
    <progress aria-hidden="true" value="${value - min}" max="${max - min}"></progress>
    <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}" disabled>
  </span>`;
}

// A small static drawing of the same data remains useful without scripting,
// while the binary loads, or when a network failure prevents playback.
function stillFrame(data) {
  const plot = (id, q) => position(data, id, q, 16).map(Math.round).join(" ");
  const dots = (count, q) => Array.from({ length: count }, (_, i) => `M${plot(i, q)}h0`).join("");
  const path = Array.from({ length: 15 }, (_, k) => plot(FIRST_STAR, k / 16));
  const here = plot(FIRST_STAR, INITIAL_PROGRESS);
  return `<svg class="rose-still" viewBox="0 0 ${W} ${H}" role="img" aria-label="星点从左侧的噪声云出发，沿着弯曲的金色轨迹，在右侧聚成一朵玫瑰。" fill="none" stroke-linecap="round">
    <path d="${dots(250, 0)}" stroke="var(--muted)" stroke-width="2.5"/>
    <path d="${dots(1800, INITIAL_PROGRESS)}" stroke="var(--body)" stroke-width="2.8"/>
    <path d="M${path.join("L")}L${here}" stroke="var(--rose-amber)" stroke-width="3"/>
    <path d="M${here}h0" stroke="var(--rose-amber)" stroke-width="16"/>
  </svg>`;
}

function exhibit(data) {
  const destinations = STEPS.map(n => `${n} 步到达 ${coordinates(position(data, FIRST_STAR, 1, n))}`).join("，");
  return `<section id="bloom">
    <p class="rose-kicker">4.2　流匹配</p>
    <h1>这颗星知道自己<span>要去哪儿吗？</span></h1>
    <p class="rose-lead"><span data-rose-action>选一颗星，</span>看看它怎样走到花瓣上。</p>
    <div class="rose-exhibit">
      <div class="rose-sky">
        ${stillFrame(data)}
        <canvas tabindex="0" role="button" aria-label="选一颗星，点击图中星点或用方向键切换，空格播放" hidden></canvas>
        <div class="rose-note" role="status"></div>
      </div>
      <div class="rose-player" data-rose-action>
        <button class="rose-play" type="button" aria-label="播放" disabled>${icon(Play)}${icon(Pause)}</button>
        <span>噪声</span>
        ${slider({ id: "rose-progress", label: "沿轨迹移动", min: 0, max: 1000, step: 1, value: INITIAL_PROGRESS * 1000 })}
        <span>花瓣</span>
        <button type="button" class="rose-reset" aria-label="恢复初始画面" title="恢复初始画面" disabled>${icon(RotateCcw)}</button>
      </div>
      <div class="rose-options" data-rose-action>
        <div class="rose-steps" role="group" aria-label="采样步数">
          ${STEPS.map(n => `<button type="button" data-steps="${n}" aria-pressed="${n === 16}" disabled>${n} 步</button>`).join("")}
        </div>
        <button class="rose-again" type="button" disabled>${icon(RefreshCw)}吹散重来</button>
      </div>
      <p class="rose-retry" role="alert" hidden>轨迹暂时没能加载。<button type="button">再试一次</button></p>
      <p class="rose-static-values">金色星点从 ${coordinates(position(data, FIRST_STAR, 0, 16))} 出发，${destinations}。</p>
    </div>
  </section>`;
}

function follow(data) {
  const distance = compareStar(data, FIRST_STAR);
  const sample = q => coordinates(position(data, FIRST_STAR, q, 16));
  return `<div class="rose-follow">
    <span>跟着这颗星 · <b data-step-count>16</b> 步</span>
    <div class="rose-positions">
      <div><small>出发</small><strong data-start>${sample(0)}</strong></div>
      <div><small>当前位置</small><strong data-here>${sample(INITIAL_PROGRESS)}</strong></div>
      <div><small>终点</small><strong data-end>${sample(1)}</strong></div>
    </div>
    <p>画布坐标以左上角为原点。时间 t 从 1 走到 0，现在约为 <span data-time>${progressAt(INITIAL_PROGRESS, 16).time.toFixed(3)}</span>。</p>
    <p>以这颗星的 16 步终点为参照，只走 1 步相差 <b data-one>${distance.one}</b> 个坐标单位，走 4 步相差 <b data-four>${distance.four}</b>。换一颗星，这两个数也会变。</p>
    <div class="rose-follow-row" data-rose-action>
      <a href="#bloom" data-halfway>回到轨迹中段 ${icon(ArrowRight)}</a>
      <button type="button" data-swap disabled>${icon(Shuffle)}换一颗星</button>
    </div>
  </div>`;
}

function average() {
  return `<div class="rose-average">
    <p>四条训练直线都在同一时刻经过同一位置。<span data-rose-action>点一下样本，可以翻转它的速度方向。</span>你能找到让平均平方误差最小的预测值吗？</p>
    <div class="rose-samples" role="group" aria-label="改变各个样本的速度方向">
      ${["+2", "+2", "+2", "−2"].map((value, i) => `<button type="button" aria-label="样本 ${i + 1}，速度 ${value}" value="${i === 3 ? -2 : 2}" disabled>
        ${icon(ArrowRight)}<span>${value}</span>
      </button>`).join("")}
    </div>
    <div class="rose-predict">
      <label for="rose-guess">你的预测 <b data-answer>+2</b></label>
      ${slider({ id: "rose-guess", label: "你的预测", min: -2, max: 2, step: .5, value: 2 })}
      <span>平均平方误差 <b data-loss>${score(2, 3)}</b></span>
    </div>
    <p class="rose-explain" aria-live="polite">即使三个样本都指向右边，猜 +2 也会让另一个样本差得很远。<span data-rose-action>试着从 +2 往左拖。</span></p>
    <details>
      <summary>打开这一步的算式</summary>
      <p>四个速度里有 <span data-plus>3</span> 个 +2、<span data-minus>1</span> 个 −2。把每次预测与真实速度的差平方，最后求平均。</p>
      <div class="rose-equation">[<span data-plus>3</span> × (u − 2)² + <span data-minus>1</span> × (u + 2)²] / 4</div>
      <p>当 u = <span data-optimum>1</span> 时，误差取最小值 <span data-best>${score(1, 3)}</span>。如果取样的比例换了，最好的预测也会变。</p>
    </details>
  </div>`;
}

export function roseContent() {
  const file = readFileSync(new URL("../web/assets/rose-flow.bin", import.meta.url));
  const data = parseFlow(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  return `<main id="main" class="rose-lesson">
    <aside class="rose-rail">${roseOutline()}</aside>
    <article>
      ${exhibit(data)}
      <div class="rose-reading">
        <section id="trail">
          <h2>为什么要中途再问一次？</h2>
          <p>每走一步，星星都会在新的位置重新选择方向。</p>
          <p>试试<a href="#bloom" data-steps="1">只走一步</a>。花瓣突然不见了，星星全挤到了同一个地方。它们在出发时只问了一次方向，然后就一口气走到了终点。</p>
          <p>训练时，我们给每个噪声点随机配一颗花瓣上的星。刚出发时，同一个点可以被分给任何花瓣。如果只根据起点猜终点，怎样才能让平均平方误差最小？猜所有目标位置的平均值。每颗星得到的答案都一样。</p>
          <p>换成<a href="#bloom" data-steps="16">走 16 步</a>。走到半路，当前位置就能帮你判断哪些目的地更有可能。比如，一颗星已经走到了花的左边，它更可能去左侧的花瓣。再问一次，新的方向便有了用处。</p>
          ${follow(data)}
        </section>
        <section id="turn">
          <h2>直线怎么走弯了？</h2>
          <p>给一对起点和终点画线，沿途的速度永远相同。可训练时，同一地点可能挤着好几条线。只把位置和时刻告诉模型，它该听谁的？</p>
          ${average()}
          <p>模型就在每个位置、每个时刻做这样的平均。沿着这些速度迈一步，到了新的位置，经过那里的样本及其权重又变了。把一路上这些不同的方向接起来，轨迹就可能弯曲。</p>
        </section>
        <section id="field">
          <h2>读懂速度场</h2>
          <p>把画面暂停，给每个位置都放一支刚刚算出的箭头。箭头指向哪里、长短如何，合起来就是这一刻的速度场。流匹配（Flow Matching）要学的是整套随时间变化的箭头。</p>
          <details>
            <summary>从箭头走到本课的公式</summary>
            <p>用 x₀ 表示花瓣上的点，ε 表示噪声。训练时沿直线 xₜ = (1 − t)x₀ + tε 取样，对 t 求导得 ε − x₀。这是朝 t 增大方向的速度。实际生成时从 t = 1 走向 0，所以每一步都乘负的时间增量。</p>
            <div class="rose-equation">v(x, t) = E[ε − x₀ | xₜ = x]</div>
            <p>对 t &gt; 0，代入插值式，得到 v = (x − E[x₀ | xₜ = x]) / t。若从 t = 1 直接走一步到 0，独立配对使终点变为 E[x₀]。改变配对方式后，起点可能已经透露了目标信息，这时一步的结果也会改变。</p>
          </details>
          <details>
            <summary>这朵玫瑰是怎样算出来的？</summary>
            <p>花瓣由目标图上的 12,500 个亮点定义。我们固定 12,600 个二维高斯样本，根据距离计算各目标点对应的相对可能性，再对目标位置加权平均。这个小实验可以直接算出速度，不必训练神经网络。</p>
            <p>三种设置都用欧拉法。第 i 个节点的时间为 (1 − i/N)²，在接近花瓣时步子更小。拖动进度条时，星点在相邻节点之间沿直线移动。图中保留了部分噪声作为对照，亮度与颜色方便你辨认星点。</p>
          </details>
          <details>
            <summary>试着讲给朋友听</summary>
            <p>假设目标是一个空心圆环。一次走完，点会落在环上吗？</p>
            <details>
              <summary>看看你的想法</summary>
              <p>如果环上均匀取点，且噪声与目标独立，一步欧拉采样会抵达圆心。圆心根本不在环上，却是所有目标的平均位置。试着想想，如果出发前就知道要去哪半边，情况会怎样？</p>
            </details>
          </details>
          <nav class="rose-next" aria-label="继续学习">
            <a href="/lessons/4-2.html#section-2">继续读 4.2 · 流匹配与整流 ${icon(ArrowRight)}</a>
            <a href="https://arxiv.org/abs/2210.02747" target="_blank" rel="noreferrer">原论文 ${icon(ArrowUpRight)}</a>
            <a href="${atlasOrigin}/night#map">去下一堂 · 今晚去哪儿看星星？ ${icon(ArrowUpRight)}</a>
          </nav>
        </section>
      </div>
    </article>
  </main>`;
}
