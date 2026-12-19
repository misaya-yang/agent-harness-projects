import { deliveryCases } from "./models";
import { experiment } from "./view";

const root = document.querySelector<HTMLFormElement>("#oclaw-receipt form")!;
const answers = root.querySelectorAll<HTMLInputElement>("[name=next]");
root.addEventListener("input", event => {
  if ((event.target as HTMLInputElement).name === "case") answers.forEach(answer => answer.checked = false);
});
experiment("oclaw-receipt", input => {
  const facts = deliveryCases[input("case") as keyof typeof deliveryCases];
  const answer = input("next");
  const reasons = {
    wait: "父回合还占着邮箱。等它让出或结束，再走正常投递。此时重做子任务只会多造一份结果。",
    history: "准入前唤醒失败后，子任务终态已写入父转录一次。下次模型调用可以读它，不能把这条历史当成聊天回复。",
    verify: "父回合已启动，用户可能收到过消息。先查出站记录和通道回执，直接补发可能重复。",
    done: "通道已确认送达。可以结束这次投递排查，用户是否打开消息仍是另一件事。",
  };
  const clue = answer ? (answer === facts.next ? "这条处理路径合适。" : "先停一下。") + reasons[facts.next]
    : "子任务只运行了一次。对照父转录和通道两行，你会把工单交给谁？";
  return {
    illustration: `<dl class="pp-log">
      <div><dt>子任务 S7</dt><dd>complete · 回程车次已查到</dd></div>
      <div><dt>父会话</dt><dd>${facts.parent}</dd></div>
      <div><dt>消息通道</dt><dd>${facts.channel}</dd></div></dl>`,
    explanation: clue,
    recall: answer ? `S7 结束时，你拿到的通道记录是“${facts.channel}”。${reasons[facts.next]}` : undefined,
  };
});
