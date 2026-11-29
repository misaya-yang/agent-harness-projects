# 技术专题写作规范

技术专题（`/harness`、`/tools`、`/context`、`/memory`、`/rag`、`/eval`、`/multi-agent`）归纳与具体项目无关的通用做法。项目课程回答“这个开源实现怎样做”，技术专题回答“这类问题一般怎样拆、怎样算、怎样判断”，并链接到项目课程里的真实实现。

## 文件与边界

| 内容 | 位置 | 说明 |
|---|---|---|
| 章节 id、顺序、分组 | `src/topic-catalog.ts` | 单一来源；导航、学习进度与目录都读它。页面的 `section id` 必须与它一致 |
| 页面 | `<id>.html` | 头部、顶栏、章节导航、侧栏由生成脚本统一产出，只改 `<main>` 内的 hero 与章节 |
| 交互 | `src/topics/<id>.ts` | 只调用一次 `bootTopic({ 章节id: 启动函数 })` |
| 共用交互件 | `src/modules/topic-kit.ts` | `initChoiceDetail`、`initStepper`、`initCalculator`、`barsSvg`、`fmt/pct/compact/esc` |
| 共用样式 | `src/styles/topic.css` | 代码草图、公式、推算、数值表、参数实验、交叉链接 |
| 页面专属样式（可选） | `src/styles/topic-<id>.css` | 在 `topic.css` 之后链接；只用 `tokens.css` 的语义变量 |

## 每章的结构

每章从一个故障现场开始，按“场景 → 机制 → 推算 / 代码 → 实验 → 判断”推进。读者读完一章，应能说出机制为什么这样设计、参数改了会怎样、出问题怎样排查。

1. `header.chapter-head`：`CHAPTER 0N · 英文短标签`；`h2` 是具体的故障或决策现场；`p.lede` 用两三句话给出机制层面的回答。
2. 机制正文：`.spread` 里放 `article.prose`（`h3` + 段落），需要案例时加 `article.lesson-brief`。首次出现的术语给英文原名。
3. 深度元素，每章至少一种：
   - `figure.sketch > pre.code-sketch > code`：12–40 行从零写出的 TypeScript 或 Python 草图，`<`、`>`、`&` 要转义。可用 `span.c / .k / .s / .n` 标注注释、关键字、字符串、数字。
   - `p.formula`：公式或打分函数。
   - `div.worked`：`<span class="label-mono">WORKED</span>` 加有序列表，逐步代入真实数字算出结论。
   - `table.num-table`：对比表，数字列加 `class="num"`。
4. 交互实验 `div.machine`：多数章节都有，见下文。
5. `div.decision`：`<span class="label-mono">CHAPTER CHECK</span>` 后接判断题和答案。每章一个。
6. `div.interview`（每页至少三个）：`CHECK YOUR MODEL` + `h4` 问题 + `details` 答案，面向面试表达。
7. `div.cross-links`：`<span class="label-mono">对照</span>` 后链接项目课程章节（如 `/pi#compaction`，先在对应 HTML 中确认该 id 存在）和算法站课文（`https://misaya-academy.netlify.app/lessons/8-2.html`）。
8. `details.course-evidence`：`<summary>参考资料 · 主题</summary><ul><li><a>…</a></li></ul>`。每章一个。

最后一章 `practice` 是综合评审：一个完整场景、一张设计检查表、两到三道面试追问。

## Hero

`p.eyebrow.label-mono`、带 `span.alt` 的 `h1`、`p.sub`、`ul.hero-outcomes`（至少四条可检验的能力）、`div.hero-cta`（主按钮到第一章，次按钮到 `#practice`）、`figure.hero-loop[data-hero-loop]`（`viewBox="0 0 480 360"` 的环形 SVG，五个 `g.hnode`，一个带 `animateTransform` 的 `circle.packet`，`figcaption` 里有 `button.pause-btn[data-loop-pause]`）、`div.hero-meta`（含“9 章 · NN 个交互实验”，数字必须等于页面 `.machine` 数量）、`div.fact-boundary`（说明本专题的教学边界：通用归纳；未注明出处的数字是页面内计算的教学示例）。

## 交互实验

每页至少 6 个，其中至少 3 个是真正计算的参数实验（`initCalculator`），不能只是文字查表。实验 id 用页面前缀（`hn-`、`tl-`、`cx-`、`mm-`、`rg-`、`ev-`、`ma-`）。HTML 里先写好初始读数和题目，JS 失效时也能读。所有 `button` 写 `type="button"`。

参数实验骨架：

```html
<div class="machine" id="rg-rrf" data-reveal>
  <div class="machine-bar"><span class="title"><span class="led is-run"></span><strong>RRF 融合实验</strong></span><span class="label-mono" data-status>k = 60</span></div>
  <div class="machine-body calc-layout">
    <div class="calc-controls">
      <label>平滑常数 k <span data-show="k">60</span><input type="range" min="1" max="120" value="60" data-var="k"></label>
      <div class="calc-presets"><button class="cbtn" type="button" data-preset='{"k":10}'>k = 10</button></div>
    </div>
    <div class="calc-view">
      <dl class="calc-readouts"><div class="is-key"><dt>融合第一名</dt><dd data-out="top">doc-3</dd></div></dl>
      <div data-view><!-- 初始 SVG 或表格 --></div>
      <p class="stage-note" data-note>初始解读。</p>
    </div>
  </div>
</div>
```

`initCalculator("#rg-rrf", (v) => ({ outputs: { top: "…" }, view: "<table class=\"mini-table\">…</table>", note: "…", status: `k = ${v.k}`, verdict: "ok" }), { k: (x) => fmt(x, 0) })`。

步进机用 `.loop-layout`（`ol.m-steps[data-steps]`、`.m-controls` 里的 `data-run / data-step / data-reset` 按钮、`p.stage-note[data-note]`、`div.elog[data-log]`、`machine-bar` 里的 `span.led[data-led]` 与 `span[data-phase]`），交给 `initStepper`。选择题用 `.surface-layout`（`.surface-choices` 里的 `button.cbtn[data-key]` + `[data-detail]`），交给 `initChoiceDetail`。现有页面里的 `custom-stack`、`trace-list`、`layer-stack`、`environment-matrix` 等组件也可以直接复用。

## 行文与事实

- 中文，短句，先给结论再给依据。避免营销腔，不写“白话理解”“先解决：”。正文不出现源码文件路径（如 `src/x.ts`）或 `文件:行号`。
- 读者已有编程经验，看过浅层速查表后没有收获。每章都要能独立建立理解：推导、真实数量级、可运行思路的代码、带答案的练习。
- 只引用能打开的真实来源：论文优先给 arXiv 摘要页，产品行为给官方文档或工程博客。引用的数字写明来源；拿不准的数字改为页面内计算的教学示例，并在旁边注明。
- 具体实现优先链接本站七门项目课程，不对未核实的产品行为下结论。

## 检查

```bash
npx tsc --noEmit
node --test tests/site-contract.test.mjs
npm run build
```

`technique topic track` 测试会检查：章节 id 与目录一致、无 TODO、id 唯一、页内锚点可解析、至少 6 个实验且 hero 计数一致、每章一个 CHAPTER CHECK 和参考资料、至少 4 段代码草图、3 处推算、3 个自测、交叉链接可解析，以及入口只调用一次 `bootTopic`。
