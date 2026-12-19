import { preparedWindow } from "./models";
import { experiment } from "./view";

experiment("hm-prefix", input => {
  const { current, prepared, mismatch, extra } = preparedWindow(input("change"), Number(input("tail")));
  const match = mismatch < 0;
  const messages = (label: string, list: typeof prepared, highlight: number) =>
    `<div class="pp-messages"><span>${label}</span>${list.map((message, index) =>
      `<span class="${highlight === index ? "pp-miss" : ""}"><small>${message.uid ? "UID " + message.uid : "临时消息"}</small>${message.text}</span>`).join("")}</div>`;
  const cause = match ? "旧窗口逐条吻合，复用摘要。新尾部在切点之外，不能被旧摘要吃掉。"
    : !current[mismatch].uid ? "第二条没有持久 UID，回退到内容核对。目的地已变，丢弃旧候选。"
    : current[mismatch].text === prepared[mismatch].text ? "文字一模一样，UID 却从 42 变成 57。回退后重写的消息有新身份，旧候选失效。"
    : "第二条已换成 UID 57。把「去月湖」塞进「去北山」的新分支会改写你的意思，得重新准备摘要。";
  return {
    illustration: messages("预计算时", prepared, -1) + messages("提交时", current, mismatch)
      + `<div class="pp-tail"><strong>${match ? "摘要 · 想去月湖观星" : "弃用旧摘要"}</strong>
          <span>新尾部 · ${extra.join("、") || "无追加"}</span></div>`,
    explanation: cause,
    recall: `刚才追加了 ${extra.length} 条，${match ? "旧摘要仍能采用" : "旧摘要失效"}。如果只数消息总量，能分清相同长度的追加和分支重写吗？`,
  };
});
