import { refundLedger, replayClaim } from "./models";
import { experiment, field } from "./view";

export function initDifyRace() {
  const raceForm = document.querySelector<HTMLFormElement>("#df-resume form")!;
  const dial = field(raceForm, "tick");
  const buttons = raceForm.querySelectorAll<HTMLButtonElement>("[data-shift]");
  raceForm.addEventListener("input", event => {
    if ((event.target as HTMLInputElement).name === "race") dial.value = dial.max;
  });
  const render = experiment("df-resume", input => {
    const { events, owner, pause } = replayClaim(input("race"));
    // Preserve a request for the latest frame when switching to a longer trace.
    const end = Number(dial.value) === Number(dial.max);
    dial.max = String(events.length - 1);
    if (end) dial.value = dial.max;
    const tick = dial.valueAsNumber;
    buttons[0].disabled = tick === 0;
    buttons[1].disabled = end;
    const frames = events.map(({ left, database, right }, index) => `
      <tr class="${index === tick ? "is-current" : ""}"><th scope="row">${index + 1}</th>
      ${index > tick ? '<td>…</td><td>…</td><td>…</td>' : `<td>${left}</td><td>${database}</td><td>${right}</td>`}</tr>`).join("");
    const result = owner ? owner + " 取得 " + pause + " 的执行权" : "甲乙都不能恢复";
    dial.setAttribute("aria-valuetext", `第 ${tick + 1} 步，共 ${events.length} 步`);
    return {
      illustration: `<table class="pp-race"><caption>第 ${tick + 1} / ${events.length} 步 · ${end ? result : "尚未核对完"}</caption>
        <thead><tr><th scope="col">步</th><th scope="col">甲</th><th scope="col">运行记录</th><th scope="col">乙</th></tr></thead>
        <tbody>${frames}</tbody></table>`,
      explanation: events[tick].reason,
      recall: end ? `你的最后一次推演中，${result}。现在把退款交给远端，哪份记录才能确认票款去向？` : undefined,
    };
  });
  buttons.forEach(button => button.addEventListener("click", () => {
    dial.valueAsNumber += Number(button.dataset.shift);
    render();
  }));
  experiment("df-ledger", input => {
    const action = input("action");
    const { payouts, sent, known } = refundLedger(action);
    const fact = known ? (payouts === 2 ? "换了操作号，示例系统当作新请求，又付了 180 元。"
      : sent === 2 ? "同号重送命中了业务去重。发了两次请求，只入账一次。" : "按原号找回成功回执，无需再发一笔。")
      : "本地只有发送记录。查回执之前，无法断定 180 元有没有入账。";
    return {
      illustration: `<div class="pp-ledger"><span>认领 P7<strong>1 次</strong></span><span>发退款请求<strong>${sent} 次</strong></span>
        <span>票务入账<strong>${known ? payouts * 180 + " 元" : "未知"}</strong></span></div>`,
      explanation: fact,
    };
  });
}
