import { figure, text } from "./math-kit.mjs";
import { parameterStudy } from "./parameter-study.mjs";

// The axes measure explicitly stated toy models, not benchmarked runtime or quality.

const patchCost = {
  title: "放大画布，DiT 的哪一部分先变贵？",
  question: "固定 512×512，把 latent patch 从 2 改为 4；先预测 token 和配对数，再试把图像边长翻倍。空间压缩固定为 8 倍。",
  controls: [
    { key: "side", label: "输入图像边长（像素）", min: 256, max: 1024, step: 128, initial: 512 },
    { key: "patch", label: "latent patch 边长 p", options: [{ label: "2", value: 2 }, { label: "4", value: 4 }], initial: 2 },
  ],
  scrub: { key: "side" },
  check: { question: "若图像边长加倍，模型一次前向一定慢 16 倍吗？", answer: "不一定。16 倍只描述固定宽度下注意力配对项；投影、MLP、VAE、文本与硬件开销并未一同变成 16 倍。" },
  evaluate({ side, patch }) {
    const base = 1024, count = size => (size / 8 / patch) ** 2;
    const n = count(side), pairs = n ** 2;
    const points = Array.from({ length: 7 }, (_, i) => 256 + 128 * i);
    return {
      type: "lines", xLabel: "输入图像边长（像素）", yLabel: "相对 512 像素、p=2 的倍数", domainY: [0, 16],
      series: [
        { label: "图—图稠密注意力配对", points: points.map(x => [x, (count(x) / base) ** 2]) },
        { label: "图像 token 数", points: points.map(x => [x, count(x) / base]) },
      ],
      point: { x: side, y: pairs / base ** 2, label: "当前配对数" },
      readout: `N=${n.toLocaleString("en-US")} 个 · 图—图 ${pairs.toLocaleString("en-US")} 对 · 配对 ${Number((pairs / base ** 2).toFixed(4))} 倍`,
      explanation: "N=(边长/8/p)²；基准为 512×512、p=2 的 N=1024。曲线中的投影工作量随 N 增长。实际耗时还受宽度、文本、kernel 和采样步数影响。",
    };
  },
};

const adaptiveGate = /* @__PURE__ */ parameterStudy({
  title: "零门控怎样让条件分支从恒等映射出发？",
  question: "残差输入 x=1，归一化后的值固定为 1，分支 F(h)=2h；两个条件分别给 h=1 和 h=2。先预测门 g=0 时的输出，再改变 g。",
  control: { key: "gate", label: "残差门 g", min: 0, max: 1, step: .05, initial: 0 },
  axis: "残差块输出", labels: ["条件 A：h=1", "条件 B：h=2"],
  measure: gate => [1 + 2 * gate, 1 + 4 * gate],
  explanation: "玩具块 y=x+gF(h)。g=0 时两种条件都输出 x；∂y/∂h=2g，但 ∂y/∂g=F(h) 可以非零。真实 adaLN-Zero 的注意力和 MLP 分支各有独立调制与门控。",
  check: "门为 0 时所有参数都得不到梯度吗？", answer: "不是。门的梯度可以非零；通过该门通向分支及调制的梯度才在这一步为零。",
  digits: 2,
});

const rateDistortion = /* @__PURE__ */ parameterStudy({
  title: "有限码率先丢掉哪种细节？",
  question: "理想二维独立高斯源的方差分别为 1 和 0.1。调大率失真目标 D+βR 中的 β，预测哪一维先不再编码。",
  control: { key: "beta", label: "码率惩罚 β", min: .02, max: 2, step: .02, initial: .2 },
  axis: "每一维的均方误差", labels: ["高方差维 λ=1", "低方差维 λ=0.1"],
  measure: beta => [Math.min(1, beta / 2), Math.min(.1, beta / 2)],
  explanation: "玩具问题以每样本总 MSE 和自然对数码率 R（nat/样本）计，最优失真 Dᵢ=min(λᵢ,β/2)。这不是一般神经 VAE 的精确学习规律；低方差也不必然意味着视觉上不重要。",
  check: "β=0.2 时低方差维用了多少码率？", answer: "D₂=λ₂=0.1，因此 R₂=½ ln(λ₂/D₂)=0；其均方误差等于原始方差。",
  digits: 3,
});

const discreteBitrate = {
  title: "每个离散索引多一位，会给原图增加多少码率？",
  question: "对 256×256 图像，每个 latent 网格位置保存一个定长索引。先预测压缩尺度从 8 改为 16 时索引数和码率如何变化，再调整索引位数。",
  controls: [
    { key: "bits", label: "每个索引的定长位数（bit/token）", min: 1, max: 16, step: 1, initial: 10 },
    { key: "factor", label: "空间压缩因子 f", options: [{ label: "8", value: 8 }, { label: "16", value: 16 }], initial: 8 },
  ],
  scrub: { key: "bits" },
  check: { question: "10 bit 的单码本、f=8，256×256 图像的索引一共有多少 bit？", answer: "32×32×10=10,240 bit，即 0.15625 bit/原图像素。" },
  evaluate({ bits, factor }) {
    const n = (256 / factor) ** 2, rate = bits / factor ** 2;
    const points = Array.from({ length: 16 }, (_, i) => i + 1);
    return {
      type: "lines", xLabel: "每个索引的定长位数（bit/token）", yLabel: "码率（bit/原图像素）",
      series: [8, 16].map(f => ({ label: `空间压缩 ${f} 倍`, points: points.map(b => [b, b / f ** 2]) })),
      point: { x: bits, y: rate, label: "当前压缩选择" },
      readout: `f=${factor} · ${n.toLocaleString("en-US")} 个索引 · ${(n * bits).toLocaleString("en-US")} bit · ${rate.toFixed(5)} bit/原图像素`,
      explanation: "单个索引网格为 H/f × W/f，因此码率 b/f²。此处只比较索引的存储位数；多码本、边界填充、容器开销和熵编码都另计，不能据此断言重建质量。",
    };
  },
};

const spaceTimeAttention = {
  title: "加长视频：全注意力和时空分解的配对数",
  question: "512×512 图像、空间压缩 8 倍，默认 p=4；先预测 latent 时间片翻倍和空间 patch 改为 2 对两种配对数的影响。",
  controls: [
    { key: "frames", label: "latent 时间片数 T", min: 1, max: 32, step: 1, initial: 8 },
    { key: "patch", label: "latent 空间 patch 边长 p", options: [{ label: "4", value: 4 }, { label: "2", value: 2 }], initial: 4 },
  ],
  scrub: { key: "frames" },
  check: { question: "p=4、T 从 8 到 16，全注意力与分解注意力各变成多少倍？", answer: "全注意力变为 4 倍；分解注意力从 540,672 对到 1,114,112 对，约 2.06 倍。" },
  evaluate({ frames, patch }) {
    const s = (512 / 8 / patch) ** 2;
    const full = t => (t * s) ** 2;
    const factor = t => t * s ** 2 + s * t ** 2;
    const points = Array.from({ length: 32 }, (_, i) => i + 1);
    return {
      type: "lines", xLabel: "latent 时间片数 T", yLabel: "注意力有序配对数（百万）",
      series: [
        { label: "一次全时空注意力", points: points.map(t => [t, full(t) / 1e6]) },
        { label: "空间 + 时间两次注意力", points: points.map(t => [t, factor(t) / 1e6]) },
      ],
      point: { x: frames, y: full(frames) / 1e6, label: "当前全注意力" },
      readout: `T=${frames} · 每片 S=${s.toLocaleString("en-US")} · 全注意力 ${full(frames).toLocaleString("en-US")} 对 · 分解 ${factor(frames).toLocaleString("en-US")} 对`,
      explanation: "24 fps × 5 秒=120 原始帧；假设每 4 帧得到 1 个 latent 时间片，才有 T=30。这里含自身配对，分解仍可两跳传信息，但并不等价于单层全注意力；两次投影和内存开销未计。",
    };
  },
};

const rolloutError = /* @__PURE__ */ parameterStudy({
  title: "小偏差经过滚动，什么时候会积累？",
  question: "每步有固定 +0.1 m 模型偏差，初始误差为零。比较误差完整保留与理想修正后只保留 80% 两种玩具递推，预测第 20 步再拖动。",
  control: { key: "steps", label: "滚动步数", min: 0, max: 40, step: 1, initial: 20 },
  axis: "位置误差（m）", labels: ["无修正 eₜ₊₁=eₜ+0.1", "修正 eₜ₊₁=0.8eₜ+0.1"],
  measure: t => [.1 * t, .5 * (1 - .8 ** t)],
  explanation: "误差递推是刻意设定的模型，0.8 代表每步实际纠正 20% 的已有误差，并非任何闭环系统都能做到。误差的正负、状态可观测性和策略都会改变真实轨迹。",
  check: "为什么第二条曲线最终接近 0.5 m？", answer: "稳定时 e=0.8e+0.1，解得 e=0.5 m；若反馈估计错误或动力学不稳定，不保证收敛。",
  digits: 3,
});

/* ---------- 4.7 A toy masked-diffusion decoder over three complete tool calls ---------- */
// The "model" is an explicit joint distribution, so every marginal below is computed exactly by enumeration.
const callPositions = ["工具", "参数名", "参数值"];
function callJoint(pSearch) {
  const rest = 1 - pSearch;
  return [
    { tokens: ["search", "query", "北京天气"], p: pSearch },
    { tokens: ["weather", "city", "北京"], p: rest * .52 },
    { tokens: ["weather", "date", "明天"], p: rest * .48 },
  ];
}
function marginal(joint, revealed, i) {
  const alive = joint.filter(row => revealed.every((tok, j) => tok == null || row.tokens[j] === tok));
  const total = alive.reduce((sum, row) => sum + row.p, 0);
  const mass = new Map();
  for (const row of alive) mass.set(row.tokens[i], (mass.get(row.tokens[i]) ?? 0) + row.p / total);
  return [...mass].sort((a, b) => b[1] - a[1])[0];
}
function decodeCalls(joint, tau) {
  let revealed = [null, null, null];
  const rounds = [];
  while (revealed.some(tok => tok == null)) {
    const guesses = revealed.map((tok, i) => tok == null ? marginal(joint, revealed, i) : null);
    const open = guesses.map((g, i) => g ? i : -1).filter(i => i >= 0);
    // tau = 0 reveals everything at once; otherwise reveal all above tau, and always at least the most confident one.
    let pick = tau === 0 ? open : open.filter(i => guesses[i][1] > tau);
    if (!pick.length) pick = [open.reduce((a, b) => guesses[b][1] > guesses[a][1] ? b : a)];
    const next = revealed.slice();
    for (const i of pick) next[i] = guesses[i][0];
    rounds.push({ before: revealed, guesses, pick, after: next });
    revealed = next;
  }
  const valid = joint.find(row => row.tokens.every((tok, i) => tok === revealed[i]));
  return { rounds, output: revealed, valid };
}

const maskedReplay = {
  title: "一次揭开几个位置，工具调用还完整吗？",
  question: "玩具“模型”只认识三条完整调用。先预测“一次全揭”会拼出什么，再改用 0.9 阈值逐轮揭开；最后调高 search 那条的概率，看结果怎样变化。",
  controls: [
    { key: "tau", label: "揭开规则", options: [{ label: "一次全揭", value: 0 }, { label: "阈值 0.5", value: .5 }, { label: "阈值 0.9", value: .9 }], initial: 0 },
    { key: "pSearch", label: "search 这条调用的概率", min: .2, max: .6, step: .01, initial: .35 },
  ],
  check: { question: "search 的概率为 0.35 时，“一次全揭”为什么会拼出 weather(query=北京天气)？", answer: "每个位置各取边际最可能的词：工具位 weather 合计 0.65，而参数名 query 0.35 高于 city 0.338 和 date 0.312。三个各自最可能的词并不来自同一条调用。" },
  evaluate({ tau, pSearch }) {
    const joint = callJoint(pSearch), run = decodeCalls(joint, tau);
    const X = [150, 300, 450], W = 132, rowH = 64, top = 58;
    const head = callPositions.map((name, i) => text(X[i] + W / 2, 40, name, "lab-fig-note", "middle")).join("");
    const rows = run.rounds.map((round, r) => {
      const y = top + r * rowH;
      const cells = callPositions.map((_, i) => {
        const fresh = round.pick.includes(i), known = round.before[i] != null;
        const guess = round.guesses[i];
        const cls = fresh ? "lab-fill-amber" : known ? "lab-fill-blue" : "lab-fill-muted";
        const opacity = fresh ? .3 : known ? .2 : .35;
        const word = known ? round.before[i] : fresh ? guess[0] : "[MASK]";
        const conf = guess ? `p=${guess[1].toFixed(2)}` : "已揭开";
        const ring = fresh ? ` stroke="var(--lab-amber)" stroke-width="2"` : "";
        return `<rect x="${X[i]}" y="${y}" width="${W}" height="36" rx="9" class="${cls}" fill-opacity="${opacity}"${ring}/>
          ${text(X[i] + W / 2, y + 23, word, "lab-fig-mono", "middle")}${text(X[i] + W / 2, y + 52, conf, "lab-fig-note", "middle")}`;
      }).join("");
      return `${text(24, y + 23, `第 ${r + 1} 轮`, "lab-fig-label")}${cells}`;
    }).join("");
    const y = top + run.rounds.length * rowH + 14;
    const verdict = run.valid ? `完整调用：${run.output.join(" · ")}（联合概率 ${run.valid.p.toFixed(2)}）` : `拼出的组合不在模型认识的调用里：${run.output.join(" · ")}`;
    const body = `${text(24, 22, "每轮：琥珀色 = 这一轮揭开，蓝色 = 之前已揭开，灰色 = 仍是掩码", "lab-fig-title")}${head}${rows}
      ${text(24, y + 8, verdict, run.valid ? "lab-fig-value" : "lab-fig-value is-accent")}`;
    return {
      type: "svg", svg: figure(640, y + 24, "玩具掩码扩散解码器逐轮揭开工具调用的过程", body),
      readout: `${run.rounds.length} 轮 · ${run.valid ? "得到完整调用" : "格式错配"} · ${run.output.join(" / ")}`,
      explanation: "三条调用的概率是手设的；每个位置的 p 是在已揭开词的条件下，对三条调用精确求和得到的边际概率。阈值规则揭开所有超过阈值的位置，一个都不超过时只揭最确定的那一个。真实模型的分布由网络给出，这里只演示规则本身。",
    };
  },
};

const parallelUnmask = {
  title: "置信度阈值能担保一步揭开几个位置？",

  question: "每个被揭开位置的最高概率都超过阈值 τ。先预测 τ=0.9 时最多能并行揭开几个仍保证结果是联合分布里最可能的组合，再拖动 n 看担保在哪里失效。",
  controls: [
    { key: "n", label: "一步并行揭开的位置数 n", min: 1, max: 24, step: 1, initial: 5 },
    { key: "tau", label: "置信度阈值 τ", options: [{ label: "0.8", value: .8 }, { label: "0.9", value: .9 }, { label: "0.95", value: .95 }], initial: .9 },
  ],
  scrub: { key: "n" },
  check: { question: "τ=0.9 时一步揭开 12 个位置，结果一定是错的吗？", answer: "不一定。(n+1)ε≤1 只在 n≤9 时给出担保；超过后存在让并行结果出错的分布，但具体某一步未必出错。" },
  evaluate({ n, tau }) {
    const eps = Math.round((1 - tau) * 1e6) / 1e6, limit = Math.floor(1 / eps + 1e-9) - 1;
    const bound = k => Math.max(0, 1 - k * eps);
    const points = Array.from({ length: 24 }, (_, i) => i + 1);
    return {
      type: "lines", xLabel: "一步并行揭开的位置数 n", yLabel: "组合的概率", domainY: [0, 1],
      series: [
        { label: "各自最可能的组合：概率下界 1−nε", points: points.map(k => [k, bound(k)]) },
        { label: "任何其他组合：概率上界 ε", points: points.map(k => [k, eps]) },
      ],
      point: { x: n, y: bound(n), label: "当前 n 的下界" },
      readout: `τ=${tau} · ε=${eps} · 最多 ${limit} 个有担保 · 当前 n=${n}：${n <= limit ? "担保成立" : "超出担保"}`,
      explanation: "两条线相交处就是 (n+1)ε=1。下界用并集界得到，上界来自“至少有一个位置偏离”。这只说明取各位置的最可能词时何时与联合最优一致，不涉及采样或模型本身是否预测正确。",
    };
  },
};

const diffusionThroughput = {
  title: "batch 变大，AR 与扩散谁的总吞吐更高？",
  question: "8B 模型、BF16、H100。扩散每步算整块 32 个位置、揭开 k 个；AR 每步算 1 个位置。先预测 k=4 时从多大的 batch 起 AR 反超，再改 k。",
  controls: [
    { key: "batch", label: "并发请求数 batch", min: 1, max: 128, step: 1, initial: 16 },
    { key: "k", label: "扩散每步揭开 k 个", options: [{ label: "2", value: 2 }, { label: "4", value: 4 }, { label: "8", value: 8 }], initial: 4 },
  ],
  scrub: { key: "batch" },
  check: { question: "k=4、batch=1 时扩散是 AR 的几倍？为什么 batch=64 时反过来？", answer: "约 4 倍：两者都受权重读取限制，一次前向时间相同。batch=64 时扩散每步要算 64×32 个位置，早已撞上算力上限，而 AR 只算 64 个位置，仍在读权重。" },
  evaluate({ batch, k }) {
    const P = 8e9, memory = 2 * P / 3.35e12, peak = 989e12, block = 32;
    const step = (b, positions) => Math.max(memory, 2 * P * b * positions / peak);
    const ar = b => b / step(b, 1), diffusion = b => b * k / step(b, block);
    const cross = Array.from({ length: 1000 }, (_, i) => i + 1).find(b => ar(b) > diffusion(b));
    const points = Array.from({ length: 128 }, (_, i) => i + 1);
    return {
      type: "lines", xLabel: "并发请求数 batch", yLabel: "总吞吐（千 token/s）",
      series: [
        { label: "AR：每步 1 个位置", points: points.map(b => [b, ar(b) / 1e3]) },
        { label: `扩散：每步算 32 个位置、揭开 ${k} 个`, points: points.map(b => [b, diffusion(b) / 1e3]) },
      ],
      point: { x: batch, y: diffusion(batch) / 1e3, label: "当前扩散" },
      readout: `batch=${batch} · AR ${Math.round(ar(batch)).toLocaleString("en-US")} tok/s · 扩散 ${Math.round(diffusion(batch)).toLocaleString("en-US")} tok/s · 从 batch=${cross} 起 AR 反超`,
      explanation: "前向时间取“读一遍 16 GB 权重”与“线性层乘加”中较大者；注意力、KV cache 读取、近似缓存的重算和调度都不计，所以交叉点只属于这个玩具模型。",
    };
  },
};

export {
  patchCost as "4.4",
  adaptiveGate as "4.4-adaln",
  rateDistortion as "4.5",
  discreteBitrate as "4.5-bitrate",
  spaceTimeAttention as "4.6",
  rolloutError as "4.6-rollout",
  maskedReplay as "4.7",
  parallelUnmask as "4.7-threshold",
  diffusionThroughput as "4.7-throughput",
};
