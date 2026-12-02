// Static SVG figures referenced from lessons with an ```academy-figure fence. They replace diagrams that used to be
// drawn with box-drawing characters. Colours come from CSS variables, so both themes share one drawing.
import { escapeText as esc } from "../web/labs/graphics.mjs";

const text = (x, y, value, cls = "figure-text", anchor = "start") =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}">${esc(value)}</text>`;

const figures = {
  // 6.3 §1: the singular-value spectrum of a momentum matrix, log scale (illustrative).
  "6.3-spectrum": () => {
    const x0 = 64, span = 480;
    const at = v => x0 + (Math.log10(v) + 3) / 3 * span;
    const bars = [["σ₁", 1, 0.95], ["σ₂", 0.62, 0.8], ["σ₃", 0.38, 0.65], ["σ₄", 0.09, 0.5]];
    const rows = bars.map(([label, v, opacity], i) => {
      const y = 22 + i * 32;
      return `${text(x0 - 14, y + 13, label, "figure-mono", "end")}<rect x="${x0}" y="${y}" width="${(at(v) - x0).toFixed(1)}" height="16" rx="8" fill="var(--c-amber)" fill-opacity="${opacity}"/>`;
    }).join("");
    const tail = [0, 1, 2].map(i => `<rect x="${x0}" y="${152 + i * 11}" width="${(at(0.004) - x0 - i * 4).toFixed(1)}" height="7" rx="3.5" fill="var(--c-blue)" fill-opacity="${0.5 - i * 0.08}"/>`).join("");
    const ticks = [[0.001, "10⁻³"], [0.01, "10⁻²"], [0.1, "10⁻¹"], [1, "1"]].map(([v, label]) =>
      `<path d="M${at(v).toFixed(1)} 12 V196" class="${v === 0.001 ? "figure-axis" : "figure-grid"}"/>${text(at(v).toFixed(1), 214, label, "figure-mono", "middle")}`).join("");
    const svg = `<svg viewBox="0 0 680 222" role="img" aria-label="动量矩阵奇异值的对数刻度条形图：前三个奇异值接近 1，其余几百个约为千分之四">
      ${ticks}${rows}${text(x0 - 14, 170, "σ₅…", "figure-mono", "end")}${tail}
      ${text(at(1) + 10, 34, "少数大方向", "figure-text ink")}${text(at(1) + 10, 52, "拿走几乎全部步长", "figure-text")}
      ${text(at(0.004) + 14, 170, "几百个“稀有方向”：方向本身有用，步长却小到可以忽略", "figure-text body")}
    </svg>`;
    return { svg, caption: "动量矩阵 M 的奇异值谱（示意，对数刻度）。SGD 在每个奇异方向上的步长正比于 σᵢ。" };
  },
  // 4.7 §2: the order in which an AR model and a masked-diffusion model fill the same sentence (illustrative).
  "4.7-order": () => {
    const words = ["明天", "北京", "会", "下雨", "吗", "，", "要", "带伞"];
    const tones = ["var(--c-amber)", "var(--c-blue)", "var(--c-sage)", "var(--c-violet)"];
    const lane = (y, label, steps, note, byStep) => {
      const cells = words.map((w, i) => {
        const x = 132 + i * 66, step = steps[i];
        return `<rect x="${x}" y="${y}" width="58" height="34" rx="8" fill="${byStep ? tones[step - 1] : "var(--c-blue)"}" fill-opacity=".3"/>
          ${text(x + 29, y + 22, w, "figure-text ink", "middle")}${text(x + 29, y + 50, `第 ${step} 步`, "figure-mono", "middle")}`;
      }).join("");
      return `${text(0, y + 15, label, "figure-text ink")}${text(0, y + 33, note, "figure-mono")}${cells}`;
    };
    const svg = `<svg viewBox="0 0 680 168" role="img" aria-label="同一句话：自回归每步写一个词共 8 步；掩码扩散每步揭开多个位置共 3 步，顺序不必从左到右">
      ${lane(8, "自回归", [1, 2, 3, 4, 5, 6, 7, 8], "8 次前向", false)}
      ${lane(96, "掩码扩散", [1, 2, 3, 1, 3, 1, 2, 3], "3 次前向", true)}
    </svg>`;
    return { svg, caption: "同一句话的两种写法（示意）。自回归每次前向只写下一个词；掩码扩散从全是 [MASK] 开始，每次前向揭开几个最有把握的位置，标点和句尾可能先于中间的词出现。" };
  },
  // 4.7 §1: total loss contributed by one sequence at different mask ratios, with and without 1/t.
  "4.7-weight": () => {
    const rows = [[0.05, "t=0.05"], [0.15, "t=0.15"], [0.5, "t=0.50"], [0.9, "t=0.90"]];
    const x0 = 92, span = 470, at = v => x0 + v / 1000 * span;
    const bars = rows.map(([t, label], i) => {
      const y = 14 + i * 46, raw = t * 1000;
      return `${text(x0 - 12, y + 18, label, "figure-mono", "end")}
        <rect x="${x0}" y="${y}" width="${(at(raw) - x0).toFixed(1)}" height="13" rx="6.5" fill="var(--c-rose)" fill-opacity=".75"/>
        <rect x="${x0}" y="${y + 17}" width="${span}" height="13" rx="6.5" fill="var(--c-sage)" fill-opacity=".75"/>
        ${text(at(raw) + 8, y + 11, String(raw), "figure-mono")}${text(at(1000) + 8, y + 28, "1000", "figure-mono")}`;
    }).join("");
    const svg = `<svg viewBox="0 0 680 214" role="img" aria-label="长度 1000 的序列在四种掩码率下的总损失：不加权时与 t 成正比，从 50 到 900；乘以 1/t 后都是 1000">
      ${bars}
      <rect x="${x0}" y="198" width="12" height="9" rx="3" fill="var(--c-rose)" fill-opacity=".75"/>${text(x0 + 18, 206, "不加权：被遮的位置越多，这条样本越重", "figure-text")}
      <rect x="${x0 + 290}" y="198" width="12" height="9" rx="3" fill="var(--c-sage)" fill-opacity=".75"/>${text(x0 + 308, 206, "乘以 1/t：各掩码率一样重", "figure-text")}
    </svg>`;
    return { svg, caption: "长度 1000 的序列，假设每个被遮位置平均损失 1 nat。不加权时 t=0.9 的样本是 t=0.05 的 18 倍重；乘以 1/t 后每个掩码率贡献相同。" };
  },
  // 4.7 §4: block diffusion — blocks go left to right, positions inside the current block are revealed in parallel.
  "4.7-block": () => {
    const block = (b, x, state) => [0, 1, 2, 3].map(i => {
      const filled = state === "done" || (state === "live" && [0, 2].includes(i));
      const fill = state === "done" ? "var(--c-blue)" : filled ? "var(--c-amber)" : "none";
      return `<rect x="${x + i * 36}" y="44" width="30" height="30" rx="7" fill="${fill}" fill-opacity="${state === "done" ? .35 : .8}" stroke="var(--line)" ${filled ? 'stroke-opacity="0"' : 'stroke-dasharray="3 3"'}/>`;
    }).join("") + text(x + 69, 98, ["块 1", "块 2", "块 3", "块 4"][b], "figure-mono", "middle");
    const xs = [16, 186, 356, 526];
    const svg = `<svg viewBox="0 0 680 196" role="img" aria-label="块扩散示意：前两块已完成并缓存，第三块内部正在并行去掩码，第四块尚未开始">
      ${block(0, xs[0], "done")}${block(1, xs[1], "done")}${block(2, xs[2], "live")}${block(3, xs[3], "todo")}
      <path d="M16 30 H330" class="figure-axis"/>${text(16, 22, "已完成的块：KV 可以缓存，不再改动", "figure-text")}
      <path d="M356 30 H496" stroke="var(--c-amber)" fill="none"/>${text(356, 22, "当前块：块内并行揭开", "figure-text ink")}
      ${text(526, 22, "后面的块：还没开始", "figure-text")}
      <path d="M150 128 H530" class="figure-axis"/><path d="M522 123 L530 128 L522 133" class="figure-axis"/>
      ${text(340, 122, "块与块之间按自回归顺序生成", "figure-text", "middle")}
      ${text(16, 162, "块大小 = 1", "figure-mono")}${text(16, 180, "就是普通自回归", "figure-text")}
      ${text(340, 162, "块大小 = 32", "figure-mono", "middle")}${text(340, 180, "Fast-dLLM 的默认设置", "figure-text", "middle")}
      ${text(664, 162, "块大小 = 全长", "figure-mono", "end")}${text(664, 180, "纯扩散，不能精确缓存", "figure-text", "end")}
    </svg>`;
    return { svg, caption: "块扩散（示意）。块大小是一根连续的旋钮：一端是自回归，另一端是纯扩散，实际系统都停在中间某一档。" };
  },
  // 4.7 §6: the long-range pairings inside one tool call that parallel unmasking can break.
  "4.7-json": () => {
    const toks = ["{", "\"city\"", ":", "\"北京\"", ",", "\"date\"", ":", "\"明天\"", "}"];
    const widths = [30, 66, 24, 66, 24, 66, 24, 66, 30];
    const xs = []; let x = 40;
    for (const w of widths) { xs.push(x); x += w + 10; }
    const mid = i => xs[i] + widths[i] / 2;
    const arc = (a, b, h, label, tone) => `<path d="M${mid(a)} 112 C${mid(a)} ${112 - h}, ${mid(b)} ${112 - h}, ${mid(b)} 112" fill="none" stroke="${tone}" stroke-width="1.6"/>${text((mid(a) + mid(b)) / 2, 112 - h * .75 - 6, label, "figure-text", "middle")}`;
    const cells = toks.map((t, i) => `<rect x="${xs[i]}" y="116" width="${widths[i]}" height="32" rx="7" fill="var(--c-blue)" fill-opacity=".22"/>${text(mid(i), 137, t, "figure-mono", "middle")}`).join("");
    const svg = `<svg viewBox="0 0 680 176" role="img" aria-label="一次工具调用里的强依赖：花括号首尾配对，参数名决定参数值的类型，逗号之后必须是新的参数名">
      ${arc(0, 8, 104, "首尾括号必须配对", "var(--c-rose)")}
      ${arc(1, 3, 52, "参数名决定值的类型", "var(--c-amber)")}
      ${arc(5, 7, 52, "参数名决定值的类型", "var(--c-amber)")}
      ${arc(4, 5, 22, "", "var(--c-violet)")}${text(mid(4), 168, "逗号之后必须接新的参数名", "figure-text", "middle")}
      ${cells}
    </svg>`;
    return { svg, caption: "一次工具调用的参数。每条弧连接两个必须彼此一致的位置；并行揭开时，两端各取各的边际最可能值，弧就可能断开。" };
  },
};

export function renderFigure(id) {
  const make = figures[id];
  if (!make) throw Error(`Unknown figure ${id}`);
  const { svg, caption } = make();
  return `<figure class="academy-figure">${svg}<figcaption><b>图</b>${esc(caption)}</figcaption></figure>\n`;
}
export const figureIds = Object.keys(figures);
