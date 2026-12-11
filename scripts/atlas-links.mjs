// 算法课 → Agent 应用站的桥。每条只写“读完这一课，去那边看什么”，
// 链接到具体章节；scripts/atlas-links.test.mjs 会核对每个 #hash 在 ai-agent/*.html 里真实存在。
export const atlasOrigin = process.env.SITE_URL === "https://misaya-academy.netlify.app"
  ? "https://misaya-agent-atlas.netlify.app" : "https://harness.lvy-u.chatgpt.site";

export const atlasLinks = {
  "1.3": [
    { path: "/context", hash: "cache", title: "上下文专题 · 前缀缓存", why: "KV Cache 是推理侧的机制；Agent 侧它变成一条纪律：稳定内容放在开头，每轮改变的时间戳尽量靠后。对比两次请求的相同前缀，就能解释命中率怎样变化。" },
  ],
  "3.2": [
    { path: "/personal", hash: "computer-use", title: "Personal Agent 专题 · 让它操作电脑", why: "本课算出一张截图要几千个视觉 token；那边看截图—动作循环怎样跑、为什么要放进沙箱。" },
  ],
  "5.1": [
    { path: "/context", hash: "budget", title: "上下文专题 · 窗口与预算", why: "同样的 napkin math 用在一次请求上：窗口是上限，不是预算，每一步的输入都要算进账里。" },
  ],
  "7.1": [
    { path: "/tools", hash: "schema", title: "工具专题 · Schema 与校验", why: "约束解码只保证 JSON 合法，参数的语义仍然要宿主校验；那边讲这两层各管什么。" },
  ],
  "7.4": [
    { path: "/context", hash: "cache", title: "上下文专题 · 前缀缓存", why: "Paged attention 和前缀共享在服务端省显存；Agent 能不能吃到这份红利，取决于它怎么拼请求。" },
  ],
  "2.6": [
    { path: "/eval", hash: "environments", title: "评测专题 · 环境与沙箱", why: "Agentic RL 的奖励来自环境；同一起点、副作用只进沙箱，是训练和评测共用的地基。" },
    { path: "/harness", hash: "messages", title: "Harness 专题 · 消息协议", why: "训练时的轨迹格式，要和推理时 tool_use / tool_result 的配对规则一致。" },
  ],
  "2.2": [
    { path: "/eval", hash: "judge", title: "评测专题 · LLM 评审", why: "奖励模型会被钻空子，LLM 评审也一样：换一下答案的长短和展示顺序，再检查评审结论是否稳定。" },
  ],
  "2.9": [
    { path: "/eval", hash: "datasets", title: "评测专题 · 题目与样本", why: "合成数据能撑起训练，评测集却要靠真实分布；离线与线上分数差得很远时，要先核对两边的题型和难度。" },
    { path: "/eval", hash: "trajectory", title: "评测专题 · 轨迹分析", why: "数据飞轮要知道失败落在哪一步，找出轨迹中第一次偏离的位置，才能区分起因和后续连锁反应。" },
  ],
  "5.4": [
    { path: "/eval", hash: "stats", title: "评测专题 · 统计显著性", why: "72% 对 70% 是不是进步，换到 Agent 上还要多问一句：pass@k 看能不能，pass^k 看稳不稳。" },
  ],
  "8.1": [
    { path: "/rag", hash: "embedding", title: "RAG 专题 · 向量与索引", why: "从 N × d × 字节算起，决定索引怎么选，以及为什么“退款”搜不到“退货与返还政策”。" },
  ],
  "8.2": [
    { path: "/rag", hash: "hybrid", title: "RAG 专题 · 混合检索", why: "错误码、型号这类精确标识符，向量检索常常找不回来，要给它单独开一条关键词通道。" },
    { path: "/rag", hash: "assembly", title: "RAG 专题 · 拼装与引用", why: "答案对了、引用却指向废止的旧版政策：核对引用要追到来源号和原文。" },
  ],
  "8.3": [
    { path: "/harness", hash: "minimal-loop", title: "Harness 专题 · 最小循环", why: "模型提议，harness 执行：从 30 行的循环开始，看它为什么会不停调用 ls。" },
    { path: "/tools", hash: "anatomy", title: "工具专题 · 模型眼里的工具", why: "模型只看得见名字、描述和 schema，选错时可以逐项检查这些线索是否够用。" },
    { path: "/multi-agent", hash: "delegation", title: "多 Agent 专题 · 委派", why: "子代理只知道简报里写的，委派出错往往是简报漏了约束。" },
  ],
  "8.4": [
    { path: "/context", hash: "compaction", title: "上下文专题 · 压缩", why: "先做可还原的（把大结果换成路径），再做摘要，否则两小时前的约束会被压掉。" },
    { path: "/memory", hash: "retrieval", title: "记忆专题 · 召回", why: "先过滤再排序：用户搬家之后，旧地址不该再被召回。" },
    { path: "/personal", hash: "context", title: "Personal Agent 专题 · 个人上下文", why: "记忆落到一个人身上，最难的是范围：哪些该记、谁能看、哪个应用里可以说。" },
  ],
  "9.2": [
    { path: "/tools", hash: "security", title: "工具专题 · 工具安全", why: "越狱攻击的是模型；Agent 读到的网页和邮件也能下指令，这一层要靠工具设计挡。" },
    { path: "/personal", hash: "trust", title: "Personal Agent 专题 · 权限与确认", why: "私密数据、不可信内容、对外通信凑齐就有外泄路径；那边可以动手拆掉其中一条腿。" },
  ],
  "9.3": [
    { path: "/rag", hash: "assembly", title: "RAG 专题 · 拼装与引用", why: "检索拼装决定模型能引用什么；给“找不到”留出口，比事后校准更早拦住编造。" },
  ],
};

export function atlasSection(id) {
  const links = atlasLinks[id];
  if (!links?.length) return "";
  const items = links.map(link => `<li><a href="${atlasOrigin}${link.path}#${link.hash}"><span class="atlas-title">${link.title}<span aria-hidden="true"> ↗</span></span><span class="atlas-why">${link.why}</span></a></li>`).join("");
  return `<section class="lesson-atlas" data-part="atlas" aria-labelledby="atlas"><h2 id="atlas">放进 Agent 里看</h2>
    <p>这一课讲的机制，在应用站里有对应的工程问题。</p><ol>${items}</ol></section>`;
}
