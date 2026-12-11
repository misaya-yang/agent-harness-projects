// 推荐路线：每一站说明“为什么现在学它”，状态来自各专题页的“标记学完”。
type RouteStep = { key: string; course: string; chapter: string; source: string; title: string; why: string; branches?: Array<{ href: string; label: string }>; also?: Array<{ href: string; label: string }> };
const ACADEMY = typeof location !== "undefined" && location.hostname === "harness.lvy-u.chatgpt.site"
  ? "https://ai-algorithm-academy.lvy-u.chatgpt.site/lessons"
  : "https://misaya-academy.netlify.app/lessons";
export const routeSteps: RouteStep[] = [
  { key: "loop", course: "harness", chapter: "minimal-loop", source: "Harness 专题", title: "最小循环", why: "先把整件事看成一个循环：模型提议，宿主执行，再把结果交回模型。后面每一站，都是给这个循环补一个部件。" },
  { key: "tools", course: "tools", chapter: "anatomy", source: "工具专题", title: "工具", why: "循环能跑之后，最常见的故障是选错工具、传错参数。模型眼里的工具只有名字、描述和 schema，先把这三样看清。" },
  { key: "context", course: "context", chapter: "anatomy", source: "上下文专题", title: "上下文", why: "工具结果会一轮轮堆进请求。先看清一次请求里到底装了什么、每一步花多少 token，再决定留什么、压什么。", branches: [{ href: `${ACADEMY}/1-3.html`, label: "1.3 KV Cache：缓存为什么只认前缀" }, { href: `${ACADEMY}/5-1.html`, label: "5.1 显存与 FLOPs 估算" }] },
  { key: "permissions", course: "harness", chapter: "permissions", source: "Harness 专题", title: "权限与沙箱", why: "Agent 开始碰真实文件和网络之前，先分清两件事：审批管做不做，沙箱管能做到哪。用户点了允许，命令照样可能出不了沙箱。" },
  { key: "memory", course: "memory", chapter: "taxonomy", source: "记忆专题", title: "记忆", why: "跨会话以后，问题从“这一次放什么”变成“什么值得留下”。记忆不是存档，写、取、改、忘各有各的规矩。", branches: [{ href: `${ACADEMY}/8-4.html`, label: "8.4 上下文工程与记忆" }], also: [{ href: "/rag#why", label: "RAG 专题：要用的知识不在记忆里，而在文档库里" }] },
  { key: "codex", course: "codex", chapter: "overview", source: "项目课程", title: "对照 Codex", why: "到这里，循环、工具、上下文、权限、记忆都见过了。拿一个真实的开源 Harness 对照，看这些决定在代码里由谁来做。" },
  { key: "eval", course: "eval", chapter: "why", source: "评测专题", title: "评测", why: "动过任何一处，都要能证明它真的变好了。先选评哪一层，再谈题量和统计。", branches: [{ href: `${ACADEMY}/5-4.html`, label: "5.4 评测与消融" }] },
  { key: "multi", course: "multi-agent", chapter: "when", source: "多 Agent 专题", title: "多 Agent", why: "拆分能缩短独立调查的时间，也会引入交接和复核。把能并行的工作量和新增开销算清，再决定是否值得多开一个。" },
  { key: "personal", course: "personal", chapter: "always-on", source: "Personal Agent 专题", title: "Personal Agent", why: "最后把所有部件装到一个人身上：常驻后台、出现在你的聊天应用里、记得你、替你操作电脑。权限、确认和沙箱在这里变得最要紧。" },
];
export function routeHref(step: RouteStep): string {
  return `/${step.course}?route=1#${step.chapter}`;
}
