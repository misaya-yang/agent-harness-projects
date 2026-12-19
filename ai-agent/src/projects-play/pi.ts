import { piCatalog } from "./models";
import { bar, experiment } from "./view";

experiment("pi-search", input => {
  const ready = Number(input("ready"));
  const mode = input("lookup");
  const { wait, remote, timedOut } = piCatalog(mode, ready);
  const tools = mode === "wide" ? "本地目录" + (remote ? " + 远端索引" : " · 远端连接中")
    : timedOut ? "远端仍在连接" : mode === "named" ? "远端工具可调用" : "取回匹配目录";
  const reason = timedOut ? "指名查找等待到一分钟时仍没注册。此刻报连接未就绪，不能说工具不存在。"
    : mode === "wide" ? remote ? "没有待连接的库，跨库搜索可一次拿到两边的匹配。"
      : "跨库搜索立刻返回，并列出连接中的库。先读本地代码，等远端就绪再补搜。"
    : mode === "named" ? "脚本可以先运行，到指名查找时才等这个库。这里假设远端按时注册了目标工具。"
    : "独立 tool_search 要等服务器。这里设定连接成功且没有更早的连接超时，脚本内的一分钟上限不套用到它。";
  return {
    illustration: `<div class="pp-line"><strong>远端连接</strong>${bar(0, ready, ready, 75)}<span>${ready} 秒就绪</span></div>
      <div class="pp-line"><strong>本次查找</strong>${bar(0, wait, wait, 75)}<span>等 ${wait} 秒</span></div>
      <div class="pp-scale"><span>此刻能看到</span><strong>${tools}</strong></div>`,
    explanation: reason,
    recall: `上次远端要 ${ready} 秒才就绪，你等了 ${wait} 秒，看到“${tools}”。若必须证明远端也没有匹配结果，手里的证据够吗？`,
  };
});
