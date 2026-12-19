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
    <p>把四条训练直线投到横轴上。它们在同一时刻经过同一个位置。起初三条向右走，速度是 +2，一条向左走，速度是 −2。模型只能报一个数。<span data-rose-action>点一下样本就能翻转它的方向。</span>报多少能让平均平方误差最小？</p>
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
          <p>盯住金色的星。试试<a href="#bloom" data-steps="1">只走一步</a>，整朵玫瑰缩成了一个点。左边留下的淡星点标着一部分出发位置，方便比较。换颗星再试，出发点变了，终点却没变。为什么？</p>
          <p>先把花瓣简化成横轴上的两个点，分别在 2 和 8。每次从噪声里取一个起点，再独立抽一个花瓣点，两边各有一半机会。假如起点是 1，一次走完要向右 1 格或 7 格。只看起点，最小化平方误差的预测是两者的平均，向右走 4 格，落在 5。</p>
          <p>换成从 9 出发，要向左 7 格或 1 格。平均向左走 4 格，还是到 5。<strong>不同的起点得到了不同的位移，却落在同一个平均位置。</strong>换成一整朵花，把横、纵坐标分别取平均，道理一样。</p>
          <p>这要满足几个条件。训练时用直线把噪声和独立抽取的花瓣点连起来。生成时只在起点查一次准确的平均速度，然后沿它走完剩余的整段时间。这种走法叫一步欧拉采样。要是出发前已经知道该去左半朵还是右半朵，两边算出的平均位置就可以不同。</p>
          <p>现在<a href="#bloom" data-steps="16">走 16 步</a>。第一步只走预测位移的一小部分，两颗星还分得开。下一次再问时，模型能利用新的位置和时刻。越接近花瓣，当前位置越能提示可能的目的地。不同星点的方向开始分开，花瓣慢慢显出来。</p>
          ${follow(data)}
        </section>
        <section id="turn">
          <h2>直线怎么走弯了？</h2>
          <p>训练时知道两个端点，就能画出一条直线。生成时只知道这颗星现在在哪里、时钟指到哪儿。好几条训练直线都可能给出这两个相同的输入，却指向不同的方向。模型该听谁的？</p>
          ${average()}
          <p>回看最初的四个样本。猜 +2 时，三次全对，另一次差 4 格，平均平方误差是 16 ÷ 4 = 4。改猜 +1，四次分别差 1、1、1、3 格，平均平方误差降到 (1 + 1 + 1 + 9) ÷ 4 = 3。把算式展开就是 (u − 1)² + 3，最低点恰好在四个速度的平均值 +1。</p>
          <p>刚才只平均了<strong>在这个时刻、这个位置可能出现的速度</strong>，这就是“条件平均”。走到下一个位置，经过那里的直线和它们出现的概率都可能改变。把一次次查到的方向接起来，一颗星的路就可以是弯的。</p>
        </section>
        <section id="field">
          <h2>读懂速度场</h2>
          <p>把画面暂停，给每个位置都放一支刚刚算出的箭头。箭头指向哪里、长短如何，合起来就是这一刻的速度场。流匹配（Flow Matching）要学的是整套随时间变化的箭头。</p>
          <details>
            <summary>从箭头走到本课的公式</summary>
            <p>用 x₀ 表示花瓣点，ε 表示噪声。让 t 从 0 增到 1，直线上的位置就是 xₜ = (1 − t)x₀ + tε。时钟每增加 0.1，位置就改变 0.1 × (ε − x₀)，所以单位时间的速度是 ε − x₀。实际生成时，时钟从 1 倒着走到 0，每一步都乘负的时间增量。开头算的向右走 4 格，就是速度 −4 乘以时间增量 −1。</p>
            <div class="rose-equation">v(x, t) = E[ε − x₀ | xₜ = x]</div>
            <p>竖线右边是已知条件，左边是要取平均的量。由插值式减去 x₀ 得到 xₜ − x₀ = t(ε − x₀)。在 t &gt; 0 时，两边除以 t，再对所有符合条件的配对取平均，就有 v = (x − E[x₀ | xₜ = x]) / t。</p>
            <p>出发时 t = 1，看到 x 就等于看到了噪声 ε。因为噪声与花瓣点独立，目标的条件平均仍是全体平均 μ。这个时刻的速度是 x − μ。欧拉法沿当前速度迈一步，时间从 1 变为 0，步长是 −1，终点就是 x − (x − μ) = μ。</p>
            <p>如果改用<a href="/lessons/4-2.html#section-2-3">整流（Reflow）中的配对</a>，让每个噪声起点与模型多步生成的终点相连，起点就可能包含目标信息。4.2 的实验可以改变配对，观察一步生成的落点。</p>
          </details>
          <details>
            <summary>这朵玫瑰是怎样算出来的？</summary>
            <p>我们从图上取 12,500 个亮点，每个作为目标的机会相同。噪声则是一团中心密、边缘稀的点，按二维高斯分布固定抽出 12,600 个起点。三次采样都从这批点出发。</p>
            <p>怎样给目标加权？在半程，如果当前位置是 4，要去 2 的直线得从 6 出发，要去 8 的得从 0 出发，分别因为 (6 + 2) ÷ 2 和 (0 + 8) ÷ 2 都是 4。哪个起点附近噪声更密，哪个目标就更有可能。对所有亮点做这样的加权平均，就能直接算出本例的速度。页面播放的是预先算好的轨迹。</p>
            <p>把总步数写作 N，走完第 i 步的时间是 (1 − i/N)²。比如走 4 步，第 2 步后进度条到了一半，模型时间已经是 0.25。越接近花瓣，时间步越小。拖动进度条时，星点在相邻节点之间沿直线移动。图中保留了部分噪声作为对照，亮度和颜色方便你辨认星点。</p>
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
