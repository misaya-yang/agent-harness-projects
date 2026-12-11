import { lessonById } from "./curriculum.mjs";

const steps = [
  ["vectors", "点积", "模型怎么区分「查」和「办」？"],
  ["attention", "注意力", "打完分，两条线索各占多少？"],
  ["predict", "预测", "关注了「先别退」，就一定选对吗？"],
  ["learn", "更新", "答错一次，哪个数该往哪边调？"],
  ["cache", "长上下文", "对话越来越长，显存花在哪儿？"],
];

function range(id, label, min, max, step, value, readout) {
  return `<label class="experiment-knob"><span>${label}</span>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" disabled>
    <output for="${id}" data-out="${id}">${readout}</output></label>`;
}

function check(question, answers, correct) {
  return `<fieldset class="primer-check"><legend>${question}</legend>
    ${answers.map(([answer, reason], i) => `<button type="button" data-right="${i === correct}" data-reason="${reason}" aria-pressed="false" disabled>${answer}</button>`).join("")}
    <p role="status"></p><noscript>${answers[correct].join("。")}</noscript></fieldset>`;
}

function deeper(...ids) {
  return ids.map(id => {
    const lesson = lessonById.get(id);
    return `<a href="${lesson.url}">${lesson.name}</a>`;
  }).join("");
}

function bars(rows) {
  return `<div class="primer-bars">${rows.map(([label, key, value]) =>
    `<div><span>${label}</span><span class="primer-track"><i data-bar="${key}" style="width:${value}%"></i></span>
    <strong data-out="${key}">${value}%</strong></div>`).join("")}</div>`;
}

const panels = [
  `<p>同一条消息里，“退票费”说的是业务，“先别退”限定了动作。为了把计算看清楚，先用两个数字表示模型在当前位置找什么。第一个数看重查询，第二个数看重办理。真实模型会从数据中学出很多维度，这里的两维是人为指定的。</p>
  <figure class="primer-lab">
    <div class="vector-demo">
      <svg viewBox="0 0 284 184" role="img" aria-label="查询向量的横坐标可以改变，纵坐标固定为一">
        <path class="grid" d="M30 94H254M30 38H254M86 38V150M142 38V150M198 38V150M254 38V150"/>
        <path class="axes" d="M30 16V150H274M26 21L30 16L34 21M269 146L274 150L269 154"/>
        <path class="guides" data-guides d="M30 94H142V150"/>
        <path class="vector" data-vector d="M30 150L142 94"/><circle data-point cx="142" cy="94" r="5"/>
        <text x="10" y="154">0</text><text x="10" y="98">1</text><text x="10" y="42">2</text>
        <text x="82" y="170">1</text><text x="138" y="170">2</text><text x="194" y="170">3</text><text x="250" y="170">4</text>
        <text x="43" y="24">办理</text><text x="220" y="136">查询</text>
      </svg>
      <div><strong>查询向量 q = (<span data-out="x">2</span>, 1)</strong>
        <p>查费用的键 k₁ = (1, 0)<br><b>q · k₁ = <span data-out="x">2</span> × 1 + 1 × 0 = <span data-out="x">2</span></b></p>
        <p>办退票的键 k₂ = (0, 1)<br><b>q · k₂ = <span data-out="x">2</span> × 0 + 1 × 1 = 1</b></p>
      </div>
    </div>
    ${range("x", "查询分量 x", 0, 4, 0.1, 2, 2)}
    <figcaption>把 x 拖到 1，再往左。<span data-out="direction">当前查询的匹配分更高。</span></figcaption>
  </figure>
  <p>把同一位置的数依次相乘，再加起来，就得到<strong>点积</strong>。这里用来和 q 比较的向量叫键。两个键分别量出 q 横向和纵向有多长。用别的键，两项都可能起作用。</p>
  ${check("换一个键 k = (2, −1)，固定 q = (3, 1)，点积是多少？", [
    ["7", "第二项带负号。它要从 3 × 2 里减去 1。"],
    ["5", "3 × 2 + 1 × (−1) = 5。换了键，另一个方向也能改变得分。"],
    ["(6, −1)", "这只完成了逐项乘法。点积还要把两个结果相加，得到一个数。"],
  ], 1)}`,
  `<p>先把两个点积除以 √2，再把得分变成合计为 1 的权重。这里除以 √2 是因为键有两维。常用的缩放规则是除以键维数的平方根，目的是让维数增加时，点积的典型波动仍然可控。</p>
  <figure class="primer-lab">
    <div class="flow-input">q = (<span data-out="x">2</span>, 1)</div>
    <svg class="split-flow" viewBox="0 0 400 70" aria-hidden="true">
      <path data-flow="yes" d="M200 4 C200 35 96 23 96 65"/><path data-flow="no" d="M200 4 C200 35 304 23 304 65"/>
    </svg>
    <div class="flow-pair"><div>查费用 · 值 +1<strong data-out="yes">67.0%</strong><small>得分 <span data-out="scaled">1.41</span></small></div>
    <div>办退票 · 值 −1<strong data-out="no">33.0%</strong><small>得分 0.71</small></div></div>
    <div class="flow-result">读出的值 h = <span data-out="mix">0.670 × 1 − 0.330 = 0.340</span></div>
    ${range("attention-x", "查询分量 x", 0, 4, 0.1, 2, 2)}
    <figcaption>线越粗，这条线索的权重越大。让两边一样重，看看 h 会落在哪里。</figcaption>
  </figure>
  <p>权重来自 <strong>softmax</strong>。每个得分先取指数，再除以全部指数的和。两项时，先算分差就够了。</p>
  <p class="primer-equation">分差 Δ = (x − 1) / √2 = <span data-out="delta">0.707</span><br>查询权重 = 1 / (1 + e<sup>−Δ</sup>) = <span data-out="yes">67.0%</span></p>
  <p>键决定去哪里读，值决定读到什么。这里把两处的值设为 +1 和 −1，让相反的信号相互抵消。真实注意力头通常读出一整个向量。</p>
  ${check("两个得分都加上 10，读出的 h 会怎样？", [
    ["保持原值", "分差没变。分子分母也可以同时约掉同一个指数因子。"],
    ["更靠近 +1", "同时抬高两个得分不会改变它们的差。只抬高查询那一项才会让 h 增大。"],
    ["变成两倍", "h 是 +1 和 −1 的加权平均。试着让 x 很大，h 也无法超过 1。"],
  ], 0)}`,
  `<p>刚才的 h 描述读到了什么。现在用一个极小的分类器，预测下一步要提出哪种工具调用。给“查费用”打 <strong>3h + b</strong> 分，给“办退票”打 0 分。这里 3 是固定的放大倍数，偏置 b 是线索正好抵消时的查询得分。</p>
  <figure class="primer-lab">
    <div class="primer-equation">查询得分 z = 3 × (<span data-out="h">0.340</span>) + (<span data-out="bias">−1.50</span>) = <strong data-out="logit">−0.48</strong></div>
    ${bars([["查费用", "probability", 38.2], ["办退票", "opposite", 61.8]])}
    ${range("bias", "偏置 b", -4, 4, 0.1, -1.5, "−1.50")}
    <figcaption>注意力权重固定在 <span data-out="yes">67.0%</span>。只调偏置，观察哪项会胜出。</figcaption>
  </figure>
  <p>对 z 和 0 再做一次 softmax，得到查询概率 p。假如按较大概率选工具，<strong data-out="choice">模型会选错，提出办理退票。</strong>两次 softmax 各自回答了不同的问题。第一次在输入之间分配注意力，第二次在候选动作之间分配概率。</p>
  <p>例子把整次工具选择简化成二分类。语言模型通常逐个生成 token，宿主程序还要核对参数和授权。哪怕模型给出 99% 的概率，也只有用户能决定是否办理。</p>
  ${check("如果 z 恰好等于 0，查询概率是多少？", [
    ["0%", "0 是得分，取指数后是 1。两项各有一份权重。"],
    ["100%", "两个候选得分相同，不能仅凭查询排在前面就认定它胜出。"],
    ["50%", "e⁰ / (e⁰ + e⁰) = 1/2。此时模型对两个动作没有偏好。"],
  ], 2)}`,
  `<p>老师标注了正确动作“查费用”。把模型分给它的概率记作 p，损失取 <strong>−ln p</strong>。p 越接近 1，损失越接近 0。给正确答案的概率越小，惩罚越重。</p>
  <figure class="primer-lab">
    <div class="change-pair"><div>本题 · 查费用<strong data-out="p-change">38.2% → 68.0%</strong></div>
    <div>另一题 · 确认退票<strong data-out="other">92.5% → 78.3%</strong></div></div>
    <svg class="rate-chart" viewBox="0 0 336 164" role="img" aria-label="两题中分配给正确动作的概率随学习率的变化" hidden>
      <path class="rate-axis" d="M42 14H323 M42 72H323 M42 130H323"/>
      <text x="1" y="18">100%</text><text x="9" y="76">50%</text><text x="16" y="134">0%</text>
      <path data-curve="query" /><path data-curve="refund" />
      <path data-rate-marker class="rate-axis"/>
      <circle data-tip="query" r="4.5"/><circle data-tip="refund" r="4.5"/>
      <text x="39" y="152">0</text><text x="316" y="152">6</text>
      <text x="182" text-anchor="middle" y="152">学习率 η</text>
    </svg>
    <div class="primer-equation">本题损失 <span data-out="loss-change">0.963 → 0.385</span><br>偏置 b <span data-out="b-change">−1.50 → −0.26</span></div>
    ${range("rate", "学习率 η", 0, 6, 0.1, 2, 2)}
    <figcaption>纵轴是模型分给正确动作的概率。每个学习率都从同一个偏置出发，只更新一次。实线对应查费用。虚线对应已确认退票的请求，q = (0, 1)。调大学习率，哪条线会跌破 50%？</figcaption>
  </figure>
  <p>固定其他参数，损失对 b 的导数是 <strong>p − 1 = <span data-out="gradient">−0.618</span></strong>。负号告诉我们，把 b 往大调一点，本题损失会下降。沿梯度的反方向走一步，新偏置就是 b − η × (p − 1)。</p>
  <details class="primer-proof"><summary>为什么导数正好是 p − 1？</summary><p>p = 1 / (1 + e<sup>−z</sup>)，所以损失可以改写成 ln(1 + e<sup>−z</sup>)。对 z 求导得到 −e<sup>−z</sup> / (1 + e<sup>−z</sup>)，即 p − 1。z = 3h + b 对 b 的导数为 1，再乘这一步就得到同样的结果。</p></details>
  <p>两道题共用同一个偏置。它每增加一点，模型就更倾向于查费用，连已经确认退票的请求也会受影响。<strong data-out="tradeoff"></strong>要判断这次更新值不值得保留，还需要按意图分别检查一批没有参与训练的样本。</p>
  ${check("本题损失下降，另一题答错了。优先检查什么？", [
    ["继续放大学习率", "这会让同一方向的更新走得更远，反而可能恶化办理类问题。"],
    ["分意图比较留出集", "分别看查询和办理的正确率、误操作代价，再决定是否调整样本比例、特征或步长。"],
  ], 1)}`,
  `<p>再把两条线索换回完整对话。生成下一个 token 时，旧位置的键和值往往可以复用。把它们留在显存里的这份记录叫 <strong>KV Cache</strong>。一轮对话越长，通常要存的记录就越多。</p>
  <figure class="primer-lab">
    <div class="cache-result"><strong data-out="size">1 GiB</strong><span>单条序列的 KV 缓存</span></div>
    <div class="cache-grid" aria-hidden="true">${"<i></i>".repeat(32)}</div>
    ${range("length", "上下文长度", 1, 32, 1, 8, "8,192")}
    <label class="experiment-knob">KV 头数<select id="heads" disabled><option>1</option><option>4</option><option selected>8</option><option>16</option><option>32</option></select><span>每层</span></label>
    <figcaption>每格 0.5 GiB，全部格子合计 16 GiB。固定 32 层、32 个查询头，每个 KV 头有 128 个分量，每个分量用 2 字节。</figcaption>
  </figure>
  <p>每个 token 都要存 K 和 V 两份。每层各有 <span data-out="heads">8</span> 个 KV 头。逐项相乘，32 × 2 × <span data-out="heads">8</span> × 128 × 2 = <strong data-out="per-token">131,072</strong> 字节，再乘序列长度。这里按全长保留，忽略分页空隙、模型权重和临时张量。</p>
  <h3>读论文时，先问它算了哪笔账</h3>
  <p>DeepSeek-V4.1-Flash 的技术报告给出每 token 890 字节的<strong>全局</strong> KV 缓存。它在压缩稀疏注意力中跨层复用 KV，并使用 FP4 缓存。局部滑窗、持久化存储和整个服务的显存占用另有口径。直接拿上面的教学模型除以 890，推不出吞吐量提升了多少。<a href="https://arxiv.org/html/2609.19969v1">技术报告 · 图 1</a></p>
  <p>还有一种思路。Recursive Language Models 把原文保存在外部环境，让模型用程序找片段、调用子模型，再汇总。这会改变一次请求中要读的内容，也会引入额外调用。想判断哪一种适合客服系统，先问它能否找到对这张票生效的条款。<a href="https://arxiv.org/html/2512.24601v3">RLM 原文</a></p>
  ${check("长度翻倍，KV 头数减半，其他条件不变。上面这份缓存有多大？", [
    ["和原来一样", "长度和 KV 头数相乘，两个变化恰好抵消。读写调度和算力开销还要另外测。"],
    ["变成两倍", "这是只把长度翻倍的结果。现在每个位置要保留的 KV 也少了一半。"],
  ], 0)}`,
];

const related = [["0.1", "1.8"], ["1.0"], ["0.3", "7.1"], ["0.2", "0.5", "0.6"], ["1.3", "1.6", "8.4"]];

export function primerBody(atlasOrigin) {
  return `<main class="primer" id="main">
    <header><p class="primer-kicker">入门算例</p><h1>只查退票费，先别退票。</h1></header>
    <nav aria-label="算例步骤">${steps.map(([id, label]) => `<a href="#${id}">${label}</a>`).join("")}</nav>
    ${steps.map(([id, , title], i) => `<section id="${id}" class="primer-step">
      <h2 tabindex="-1">${title}</h2>${panels[i]}
      <div class="primer-more">深入阅读 ${deeper(...related[i])}</div>
      <div class="study-actions">${i < steps.length - 1
        ? `<a class="cosmos-cta" href="#${steps[i+1][0]}">下一步 · ${steps[i+1][1]} →</a>`
        : `<a class="cosmos-cta" href="/lessons/0-1.html">进入课程 · 线性代数</a><a class="cosmos-link" data-agent-start href="${atlasOrigin}/start">去应用站处理这笔订单 ↗</a>`}
        ${i ? `<a class="cosmos-link" href="#${steps[i-1][0]}">上一步</a>` : ""}
        <button type="button" data-reset-example hidden>恢复初始数值</button>
      </div>
    </section>`).join("")}
  </main>`;
}
