import { inboxCut } from "./models";
import { experiment } from "./view";

experiment("dsh-cut", input => {
  const action = input("cut");
  const { queue, state, step } = inboxCut(action);
  const notes: Record<string, string> = {
    stop: "停止时保留收件箱，A 还没结算，退到 B 前面。恢复原会话的未结算认领时也要找回它。",
    clear: "停止时明确清空队列，A 不回去，排在后面的 B 也被移除。",
    blocked: "钩子明确拒绝 A，本轮以 blocked 结束。A 已结算，后面的 B 没被拒绝。",
    step: "step/start 已结算 A。即使随后准备请求失败，没写 user/message，也不会把它自动塞回队首。",
    fork: "父会话崩溃时，A 仍归父回合认领。新分支只拿排队的 B。改为恢复原会话试试。",
  };
  const letters = (values: string[]) => values.map(val => `<b class="pp-letter">${val}</b>`).join("") || "空";
  return {
    illustration: `<div class="pp-queue"><span>排队时</span><div>${letters(["A", "B"])}</div><span>按顺序等候</span></div>
      <div class="pp-queue"><span>取走 A</span><div>${letters(["B"])}</div><span>A 暂时被认领</span></div>
      <div class="pp-queue"><strong>${action === "fork" ? "新分支" : "结算后"}</strong><div>${letters(queue)}</div><strong>${state}</strong></div>`,
    explanation: notes[action],
    recall: `刚才${state}，${step ? "已写入" : "没有写入"} step/start，队里${queue.length ? "还有 " + queue.join("、") : "没有输入"}。如果日志中没有 user/message，能反推 A 还会回来吗？`,
  };
});
