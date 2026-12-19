import { clock, planTrip, readTrip, tripQuery } from "../modules/night-model";
import { nextGoalTurn, orderedReads } from "./models";
import { bar, experiment, field } from "./view";

const trip = readTrip(new URLSearchParams(location.search));
const { selected } = planTrip(trip);
document.querySelector<HTMLAnchorElement>("#codex-order [data-trip]")!.href = "/tools?" + tripQuery(trip) + "#execution";

experiment("codex-order", (input, form) => {
  const weather = Number(input("weather"));
  const { finish } = orderedReads(weather, false, 0);
  const dial = field(form, "second");
  dial.max = String(finish);
  const second = dial.valueAsNumber;
  const { rows, merge } = orderedReads(weather, input("order") === "bus", second);
  const blocked = rows.find(row => row.done && !row.visible);
  const history = rows.filter(row => row.visible).map(row => row.label).join(" → ");
  const completed = rows.filter(row => row.done).map(row => row.label).join("、");
  const delay = rows[1].commit - rows[1].end;
  const illustrate = rows.map(row => {
    const evidence = row.label === "云量" ? selected.cloud + "%" : clock(selected.leave);
    return `<div class="pp-line"><strong>${row.label}</strong>${bar(0, row.end, row.commit, finish, second)}
      <span>${row.done ? evidence : "查询中"} · ${row.end} 秒</span></div>`;
  }).join("");
  const headline = blocked ? `${blocked.label}查完了，还要等 ${blocked.commit - second} 秒才能写回。`
    : second < merge ? (completed ? `${completed}已写回，还有一项没查完。` : "两项一起启动，尚未收到第一份结果。")
    : second < finish ? "两项已按调用顺序写回，现在才能合并。" : `${selected.name}的行程已合并。${selected.feasible ? "返程符合你给的条件。" : selected.issue + "。"}`;
  return {
    illustration: `<div class="pp-scale"><span>${selected.name} · 同时发起</span><strong>第 ${second} 秒 / 共 ${finish} 秒</strong></div>
      ${illustrate}<div class="pp-line"><strong>合并</strong>${bar(merge, finish, finish, finish, second)}<span>${merge} → ${finish} 秒</span></div>
      <div class="pp-scale"><span>已写回历史</span><strong>${history || "还没有结果"}</strong></div>`,
    explanation: headline + (delay ? ` 斜纹标出${rows[1].label}总共等了 ${delay} 秒。试试把它排在前面。` : " 这次没有排队等待写回。"),
    recall: `你把${rows[0].label}排在前面，${rows[1].label}查完后等了 ${delay} 秒。两项全部到齐仍要 ${merge} 秒。若下一次只需车次，能在哪一步先反馈？`,
  };
});

experiment("codex-goal", input => {
  const active = input("goal") === "active";
  const result = nextGoalTurn(active, input("thread"));
  const [end, reason] = {
    paused: ["目标已暂停", "目标不活跃。即便线程空闲，也不会由这个目标发起下一轮。"],
    busy: ["线程仍忙", "有别的回合占着线程。等空闲时还要重新检查目标和准入。"],
    pending: ["已有待办输入", "邮箱里已有能触发回合的输入，本次自动启动不通过。清空之前先确认它属于谁。"],
    admit: ["新回合 B", "本例中线程空闲、目标活跃，其他准入也已通过。B 有自己的 ID，A 的终态保留。"],
  }[result];
  return {
    illustration: `<div class="pp-chain"><span>A 已完成</span><span>${active ? "目标活跃" : "目标暂停"}</span><strong>${end}</strong></div>`,
    explanation: reason,
  };
});
