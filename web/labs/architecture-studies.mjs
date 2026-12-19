import { dragInFigure } from "./geometry-controls.mjs";
import { clamp, f3, xy, figure, text } from "./math-kit.mjs";
import { parameterStudy } from "./parameter-study.mjs";

const residualCorrelation = /* @__PURE__ */ parameterStudy({
  title: "写入方向相反，残差也会越叠越大吗？",
  question: "把夹角余弦从 1 拖到 −1。观察两条曲线何时相交，以及交点左边发生了什么。",
  control: { key: "cosine", label: "残差与更新的夹角余弦", min: -1, max: 1, step: .05, initial: 0 },
  axis: "向量长度（原残差为 1）", labels: ["相加后的长度", "忽略交叉项的预测"],
  measure: cosine => [Math.sqrt(1.25 + cosine), Math.sqrt(1.25)],
  explanation: "更新的长度固定为 0.5。平方长度中的交叉项等于 2 × 1 × 0.5 × cosθ；模型层数相同，方向相关性也能改变方差预算。",
  check: "什么角度下，写入了非零更新，长度却恰好不变？", answer: "令 1.25 + cosθ = 1，得到 cosθ = −0.25。负的交叉项恰好抵消更新自身的平方长度。",
});

// Two copies of the same key, with or without the query moving alongside it.
// A dotted perpendicular identifies the key's signed projection onto the query.
function phaseDial(m, n, rate, shift, { label, points }, right) {
  const q = rate * m, k = rate * n;
  const dot = points[shift][1], R = 73;
  const position = (t, r) => `${xy(r * Math.cos(t))} ${xy(-r * Math.sin(t))}`;
  const ticks = Array.from({ length: 48 }, (_, i) => {
    const t = Math.PI * i / 24;
    return `M${position(t, 83)}L${position(t, i % 4 ? 87 : 92)}`;
  }).join("");
  const x = d => 28 + d * 2.44, y = score => 270 - score * 26;
  const line = points.map(([distance, score]) => `${xy(x(distance))} ${xy(y(score))}`).join("L");
  const signed = dot < 0 ? "rose" : "teal";
  return `<g transform="translate(${right ? 320 : 0} 0)">
    ${text(150, 18, label, "lab-fig-title", "middle")}
    <g transform="translate(150 124)">
      <circle r="79" class="lab-fig-plane"/>
      <path d="${ticks}" stroke="var(--muted)" stroke-opacity=".7"/>
      <circle r="73" fill="none" stroke="var(--lab-line)" stroke-dasharray="1.4 4.6"/>
      <path d="M${position(q, -R)}L${position(q, R)}" class="lab-fig-basis"/>
      <path d="M0 0 L${position(q, R)}" class="lab-stroke-blue" stroke-width="2.2"/>
      <path d="M0 0 L${position(k, R)}" class="lab-fig-axis-vec"/>
      <path d="M${position(k, R)} L${position(q, R * dot)}" class="lab-fig-basis"/>
      <path d="M0 0 L${position(q, R * dot)}" stroke="var(--lab-${signed})" stroke-width="6" stroke-linecap="round"/>
      <circle r="3" class="lab-fill-ink"/>
      <g transform="translate(${position(q, R)})"><circle r="7" class="lab-stroke-blue" stroke-width="2.6" fill="var(--lab-stage)"/></g>
      <g transform="translate(${position(k, R)})"><circle r="12" class="lab-fill-amber" opacity=".16"/><path d="M0 -6L6 0L0 6L-6 0Z" class="lab-fill-amber"/></g>
    </g>
    ${text(150, 234, `q 在 ${m}　k 在 ${n}　点积 ${f3(dot)}`, "lab-fig-label", "middle")}
    <path d="M28 244H272M28 296H272" class="lab-fig-gridline is-faint"/>
    <path d="M28 270H272" class="lab-fig-gridline"/>
    ${[1, 0, -1].map(s => text(21, y(s) + 4, String(s), "lab-fig-note", "end")).join("")}
    <path d="M${line}" class="lab-fig-path lab-stroke-${right ? "amber" : "sage"}"/>
    <path d="M${xy(x(shift))} 244V296" class="lab-fig-basis"/>
    <circle cx="${xy(x(shift))}" cy="${xy(y(dot))}" r="5.5" class="lab-point"/>
    ${text(28, 315, "0", "lab-fig-note", "middle")}${text(150, 315, `平移 ${shift} 格`, "lab-fig-label", "middle")}${text(272, 315, "100", "lab-fig-note", "middle")}
    <rect data-phase-strip="" x="16" y="238" width="268" height="68" fill="transparent" style="cursor:ew-resize;touch-action:pan-y"/>
  </g>`;
}

const relativePhase = {
  title: "两根指针一起转，点积会变吗？",
  question: "左右拖动任一条曲线上的金点。两只表的金色指针一起走，只有一只表的蓝色指针跟着转。",
  controls: [
    { key: "shift", label: "向右平移", min: 0, max: 100, step: 1, initial: 4, unit: " 格" },
    { key: "frequency", label: "每格转角", initial: "quarterRad", options: [
      { value: "quarterRad", label: "0.25 弧度" }, { value: "slow", label: "0.025 弧度" },
      { value: "quarterTurn", label: "1/4 圈" },
    ] },
  ],
  presets: [
    { label: "从原位出发", values: { shift: 0, frequency: "quarterRad" } },
    { label: "只移一端也同分", values: { shift: 4, frequency: "quarterTurn" } },
    { label: "右移 100 格", values: { shift: 100, frequency: "quarterRad" } },
  ],
  check: {
    question: "两端同移仍得到相同分数，能推出任意长序列都能正确检索吗？",
    answer: "这一对维度只验证了相对位移恒等式。不同距离也可能产生相同或接近的相位。完整模型还要在大量干扰词中挑出目标。",
  },
  bind(scene, applyValues) {
    dragInFigure(scene, applyValues, "[data-phase-strip]", ({ x }) =>
      ({ shift: clamp(Math.round((x - 28) / 2.44), 0, 100) }));
  },
  evaluate({ shift, frequency = "quarterRad" }) {
    const rate = { quarterRad: .25, slow: .025, quarterTurn: Math.PI / 2 }[frequency];
    const projection = distance => {
      const value = Math.cos(distance * rate);
      return Math.abs(value) < 1e-12 ? 0 : value;
    };
    const series = ["两端同移", "只移动 key"].map((label, i) => ({
      label, points: Array.from({ length: 101 }, (_, s) => [s, projection(2 + i * s)]),
    }));
    const together = series[0].points[shift][1], apart = series[1].points[shift][1];
    const readout = `两端同移 ${f3(together)} · 只移动 key ${f3(apart)}`;
    const body = phaseDial(shift, shift + 2, rate, shift, series[0], false)
      + `<g data-stack="300 -320 328 652">${phaseDial(0, shift + 2, rate, shift, series[1], true)}</g>`;
    const example = frequency === "quarterTurn"
      ? "每步转四分之一圈，距离多 4 格，金针又回到原来的位置。仅靠这一对维度，分不清距离 2 和距离 6。"
      : `另一边相距 ${shift + 2} 格，点积等于 cos(${f3((shift + 2) * rate)})。转一圈约需 ${(2 * Math.PI / rate).toFixed(1)} 格。`;
    return {
      type: "svg", series, point: { x: shift, y: together, label: "两端同移" },
      svg: figure(620, 324, `平移 ${shift} 格。${readout}`, body),
      readout,
      caption: "蓝环是查询 q，金色菱形是键 k。粗线表示 k 在 q 方向上的投影，反向时点积为负。下方曲线给出每种平移量下的点积。",
      explanation: `旋转前 q 和 k 都是 (1, 0)。两端同移，间隔始终是 2 格，点积固定在 cos(${f3(2 * rate)})。${example}`,
    };
  },
};

const absorbedProjection = /* @__PURE__ */ parameterStudy({
  title: "改变查询方向，能否分辨两种 MLA 计算顺序？",
  question: "缓存里只有两个二维 latent。移动 query 的第二个分量，对照显式解压、把矩阵移到 query 侧，以及丢掉投影的结果。",
  control: { key: "query", label: "query 的第二个分量", min: -2, max: 2, step: .1, initial: 1 },
  axis: "第二个位置的注意力概率", labels: ["先投影 query", "先展开 key", "直接用 latent 当 key"],
  measure(y) {
    const expanded = 1 / (1 + Math.exp((2 - (1 + 2 * y)) / Math.sqrt(2)));
    const projected = [2, 1 + 2 * y];
    return [1 / (1 + Math.exp((projected[0] - projected[1]) / Math.sqrt(2))), expanded,
      1 / (1 + Math.exp((1 - y) / Math.sqrt(2)))];
  },
  explanation: "两个 latent 是标准基，解压后分别为 (2,0) 与 (1,2)。前两条曲线完全重合；直接使用 latent 漏掉了学习到的投影，通常给出另一组概率。",
  check: "如果给同一行的所有 logits 同加常数，图能区分它们吗？", answer: "softmax 会消掉共同偏移。验证矩阵吸收时应同时检查未归一化分数和最终注意力。",
});

const expertCapacity = /* @__PURE__ */ parameterStudy({
  title: "总容量足够，为什么还有 token 被丢弃？",
  question: "两个专家各接收 4 个位置。在 8 个 top-1 指派中改变送往专家 A 的数量，找出所有指派都能执行的点。",
  control: { key: "assigned", label: "送往专家 A 的 token 数", min: 0, max: 8, step: 1, initial: 6 },
  axis: "token 数", labels: ["超容量指派", "实际执行指派"],
  measure(n) {
    const executed = Math.min(n, 4) + Math.min(8 - n, 4);
    return [8 - executed, executed];
  },
  explanation: "这是一种固定容量、溢出即丢弃的训练策略。另一台设备上的空槽不能自动接手该专家的权重。支持 dropless 路由时，应观察等待时间和负载差。",
  check: "若每个专家的容量改为 5，A 收到 6 个时会怎样？", answer: "A 超出 1 个，B 的 2 个全部执行，共执行 7 个。容量提供余量，也会增加预留空间。",
});

const attentionTraffic = /* @__PURE__ */ parameterStudy({
  title: "注意力不落盘，省掉的中间流量怎样增长？",
  question: "序列长度翻倍时，看分数与概率矩阵的往返字节数怎样变化。两条曲线仅统计这两份中间量。",
  control: { key: "blocks", label: "序列长度（每格 1024 token）", min: 1, max: 16, step: 1, initial: 4 },
  axis: "分数与概率的 HBM 流量（MiB / 头）", labels: ["显式存两张矩阵", "在片上消费两者"],
  measure: blocks => [8 * blocks ** 2, 0],
  explanation: "单头、无因果裁剪、两字节元素。QK 的结果写读一次，softmax 的结果再写读一次，共 8L² 字节。两条线都未计入 Q/K/V、输出或为反向保留的统计量。",
  check: "第二条线为零，能否据此预测 FlashAttention 的毫秒数？", answer: "还要知道其余显存流量、片上容量、算力和并行度。零只对应被消去的两份全尺寸中间量。",
});

const signalRetention = /* @__PURE__ */ parameterStudy({
  title: "多少次无关写入后，初始记忆会减半？",
  question: "固定查询为第一次写入的单位键，后续只写正交键。比较两种遗忘门。",
  control: { key: "gap", label: "相隔的更新步数", min: 0, max: 40, step: 1, initial: 8 },
  axis: "初始键的读出值", labels: ["每步保留 90%", "每步保留 99%"],
  measure: n => [.9 ** n, .99 ** n],
  explanation: "后续更新在正交方向，读出衰减完全来自乘性遗忘门。横轴是间隔的步数，曲线连接各个整数步的结果。",
  check: "α=0.9，读出首次低于一半要等多少步？", answer: "第 7 步。0.9 的 6 次方约为 0.531，7 次方约为 0.478。",
});

export {
  residualCorrelation as "1.1-correlation",
  relativePhase as "1.2-phase",
  absorbedProjection as "1.3-absorb",
  expertCapacity as "1.4-capacity",
  attentionTraffic as "1.5-traffic",
  signalRetention as "1.6-retention",
};
