# Misaya Academy · AI 算法与 Agent 工程

Two Chinese-language learning sites share this repository. The AI curriculum covers Transformer architecture, reinforcement learning, generative models and inference in 62 lessons across 10 modules. Each lesson has browser-based experiments. The Agent Engineering Handbook follows eight projects through their source code, including Codex, Pi and OpenCode.

**[Read the AI course](https://ai-algorithm-academy.lvy-u.chatgpt.site/) · [Open the Agent Engineering Handbook](https://harness.lvy-u.chatgpt.site/)**

## Choose a learning path

- **AI algorithms** — [Browse the curriculum](content/00_AI_Algorithm_Roadmap.md) or [try the KV cache lesson](https://ai-algorithm-academy.lvy-u.chatgpt.site/lessons/1-3.html) ([lesson source](content/1.3_KV_Cache_GQA_MLA.md)) to see how attention-head sharing changes the memory needed for a long context.
- **Agent engineering** — [Read the handbook guide](ai-agent/README.md) for the project courses, source references, and instructions for running the second site.

## Run locally

For the AI course, use Node.js 22 or later from the repository root:

```sh
npm ci
npm run build
npm run preview
```

Open `http://127.0.0.1:4173`. To run the companion handbook instead:

```sh
npm --prefix ai-agent ci
npm --prefix ai-agent run dev
```

Open the address printed by the development server (normally `http://127.0.0.1:5173`).

## 从一个问题开始

- [让星星开花](https://ai-algorithm-academy.lvy-u.chatgpt.site/rose.html)用同一团噪声，追一颗星走 1、4、16 步。把自己的速度预测放进平方误差里检验，再回到 4.2 推导。
- [带 Agent 去观星](https://harness.lvy-u.chatgpt.site/night)用云量、末班车和回程余量做选择。试着把两次查询排进五秒，看看交给两位助手还要付出多少交接成本。
- [星空相册](https://ai-algorithm-academy.lvy-u.chatgpt.site/album.html)保留上一步选择的地点。用词语搜图，转动向量看排名，最后把照片做成明信片。向量为教学设定，照片不作地理证据。
- [挑一个新任务](https://ai-algorithm-academy.lvy-u.chatgpt.site/#workshops)还可以练语音压缩、核对论文证据或给小模型分配预算。

## 中文课程与开发说明

AI 算法研习平台，10 个模块共 62 篇课文、126 个互动实验。首页的入门算例（`/start.html`）用一笔退票咨询讲点积、注意力、动作预测、参数更新和长对话缓存。前沿研读（`/research.html`）把 15 个研究问题连到对应课文和原文，内容在 `scripts/research.mjs`。原始讲义存放在 `content/`。

课程结构以 `content/00_AI_Algorithm_Roadmap.md` 为准：§3 的表格定义课文，§6 列出各课的代表性教学实验。学习阶段写在 `scripts/curriculum.mjs`，课文之间的前置关系写在 `scripts/tech-map.mjs`，两处都会在构建时检查是否覆盖了每一篇课文。学习路线页的技术地图按技术栈分层展示全部课文：点选一篇可以看到它的前置课文、后续课文和核心链路，切到「学习路线」可以看每个阶段在图上的顺序，已学完的课文会打勾。

## 本地运行

需要 Node.js 22 或更新版本。

```sh
npm ci
npm run build
npm run preview
```

浏览器打开 http://127.0.0.1:4173 。静态产物在 `dist/`，Sites 配置在 `.openai/hosting.json`。新读者默认连贯阅读，推导、实验和应用按讲义顺序排在一起。代码可以折叠，需要集中练习时可切到「分节读」。正文里的虚线词语可以点开查看释义，释义和前置课链接维护在 `scripts/concept-notes.mjs`。目录与搜索结果可直达对应实验、推导、代码和参考文献。完成状态、自测题和节内阅读位置保存在当前浏览器。

首页星场与字体源自 Misaya Notes（`ai-tech-blog`，`4ba685d`）。站点样式集中在 `web/academy.css`（设计系统「灯下札记」）：深色首页、路线图、模块页和课文共用中性黑底 `#181818`，用 `#202020` 放置导航、`#323232` 标出选中行、`#343434` 承托输入与实验控件，强调色是灯光琥珀 `#e5b36c`；浅色模式以象牙白 `#f7f4ed` 为底。标题用衬线体，正文用 Geist 与苹方，数字用 Geist Mono；控件、卡片和图版的圆角分别为 12、16、20px。颜色、圆角和字体都定义为 `:root` 上的变量，实验样式（`web/labs.css`）和技术地图（`web/tech-map.css`）直接引用这些变量，两种主题共用同一套绘图。系统开启减少动态效果后星场静止。

完整路线把数学穿插在相应算法之前，从线性代数、概率和信息论起步。课末相邻课、技术地图和复习顺序共用这条路线。前置知识的短讲存放在 `scripts/prerequisite-notes.mjs`。课尾可以只练本课的实验题，每日复习入口是 `/review.html`。双站连读时可同时运行本项目的预览与 `npm --prefix ai-agent run dev`。

## 体验课的资源

首页与普通课文不加载体验课的星点数据或相册原图。流匹配轨迹由 `node scripts/rose/sample-flow.mjs` 从目标点离线计算。构建时按速度差分、分字节重排并压缩，测试逐字节比对还原结果。旧浏览器可读原始轨迹。相册先加载三张缩略图，制作明信片时才读取选中的原图。3.4 的三音试听在浏览器里合成，播放时才初始化音频。

## 可操作的课文实验

课文用 `academy-lab` 代码围栏引用课号。在讲解发生的位置，生成器先按初始参数输出 SVG、标签与读数，浏览器再加载对应课组的计算模型。滑杆、选项和工况预设会重新计算同一个模型；比较图共享坐标和单位。读者可以先预测，再操作并检验迁移问题。点「留作对照」可以保留一次读数，再改变参数、对调两组。对照只在本次打开的这个实验中有效。网页上的计算全部在本地完成。

`web/labs/` 保存各课的变量、计算函数和图形实现（M0 数学课组由 `foundations.mjs` 汇总，0.1/0.6 在 `foundations-linalg-opt.mjs`，0.8/0.9 在 `foundations-generative.mjs`；1.0/1.7/1.8 在 `architecture-core.mjs`，2.0/2.8 在 `alignment-basics.mjs`，6.1 在 `pretraining-scaling.mjs`，7.1–7.4 在 `systems-inference.mjs`，分别由所在模块的汇总文件引入；共用的格式化、随机数和 SVG 小工具在 `math-kit.mjs`）；模型可以返回折线、柱状、面板，也可以直接返回定制 SVG（`type: "svg"`）。不需要交互的示意图用 `academy-figure` 代码围栏引用 `scripts/static-figures.mjs` 中的图号，以 SVG 输出并跟随主题配色。`scripts/sources-*.mjs` 保存书目。已定位的材料直达原文，未能核实原件的旧引文会标为「检索」。运行 `node --test scripts/*.test.mjs` 可检查模型边界、初始绘图和引用格式。

教学组织参考 ChatGPT 根据问题组合文字和交互、Claude 在讲解中嵌入专用图形的做法。本站的课文实验使用预先审定的公式和浏览器原生 SVG。[ChatGPT Intelligent UI](https://help.openai.com/en/articles/20001598-intelligent-ui-in-chatgpt) · [Claude 交互图形](https://claude.com/resources/articles/claude-builds-visuals) · [MDN 的 SVG 脚本指南](https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/Scripting)

使用安装了 PyTorch 和 NumPy 的 Python 运行 `python3 scripts/check-lesson-examples.py`，可复核 51 篇课文的「数值复算」。脚本按正文顺序运行每篇的代码块，并逐行比对标注的输出；也可以传入单篇 Markdown 路径。浏览器实验的数值与边界检查使用 `node --test scripts/*.test.mjs`。
