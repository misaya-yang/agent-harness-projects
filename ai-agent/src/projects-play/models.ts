// Teaching models for the fixed revisions in scripts/source-snapshots.json.
// Seconds, example IDs and ticket balances belong to the classroom scenarios.
export function orderedReads(weather: number, busFirst: boolean, second: number) {
  const reads = [{ label: "云量", end: weather }, { label: "车次", end: 3 }];
  if (busFirst) reads.reverse();
  let previous = 0;
  const rows = reads.map(({ label, end }) => {
    const commit = previous = Math.max(previous, end);
    return { label, end, commit, done: second >= end, visible: second >= commit };
  });
  return { rows, merge: previous, finish: previous + 1 };
}

export function nextGoalTurn(active: boolean, thread: string) {
  if (!active) return "paused";
  if (thread === "busy") return "busy";
  if (thread === "queued") return "pending";
  return "admit";
}

// Two known, approved paths only. The opaque command has no path parameter.
export function grokReads(choice: string, write: boolean, first: string) {
  const same = choice === "alias";
  const opaque = choice === "shell";
  const shared = same && write;
  const a = { name: "读配置", duration: 4, start: shared && first === "b" ? 3 : 0 };
  const b = { name: opaque ? "跑脚本" : write ? "改文件" : "读文件", duration: 3, start: shared && first === "a" ? 4 : 0 };
  return { shared, opaque, rows: [a, b], end: Math.max(a.start + a.duration, b.start + b.duration) };
}

export function rewindEvidence(scope: string, tested: string) {
  const file = scope === "all" || scope === "files" ? "v1" : "v2";
  const conversation = scope === "all" || scope === "chat" ? "v1" : "v2";
  return { file, conversation, checked: tested === file, coherent: file === conversation };
}

// Queue snapshots are taken immediately at the boundary, before another turn starts.
export function inboxCut(interruption: string) {
  switch (interruption) {
    case "clear": return { queue: [], state: "停止并清空", step: false };
    case "blocked": return { queue: ["B"], state: "明确拒绝", step: false };
    case "step": return { queue: ["B"], state: "认领已结算", step: true };
    case "fork": return { queue: ["B"], state: "仅原会话认领", step: false };
    default: return { queue: ["A", "B"], state: "A 退回队首", step: false };
  }
}

// Time to discovery only. A pending standalone search has its own connection
// lifecycle. Do not apply Codemode's 60 s limit to it.
export function piCatalog(mode: string, ready: number) {
  const timedOut = mode === "named" && ready > 60;
  const wait = mode === "wide" ? 0 : timedOut ? 60 : ready;
  const remote = wait >= ready;
  return { timedOut, wait, remote };
}

// A Code Mode job and an ordinary orphaned turn use separate recovery
// branches. The direct-turn counter is never the script's restart budget.
export function resumeCodeMode(oldAlive: boolean, snapshot: string) {
  if (oldAlive) return "owner";
  return snapshot === "compatible" ? "reattach" : "interrupt";
}

export function ordinaryTurn(oldAlive: boolean, prior: number) {
  if (oldAlive) return { attempt: prior, outcome: "owner" };
  const attempt = prior + 1;
  return { attempt, outcome: attempt > 10 ? "exhausted" : "resume" };
}

// Evidence may be revealed in any order. A positive channel receipt does
// not tell us whether a user read the message.
export const deliveryCases = {
  waiting: { parent: "waiting · 父回合仍占用邮箱", channel: "尚未发出", next: "wait" },
  denied: { parent: "唤醒被拒 · 历史已有一条状态", channel: "没有本次完成回复", next: "history" },
  lost: { parent: "consumed · 父回合启动后失败", channel: "已尝试发送 · 回执丢失", next: "verify" },
  arrived: { parent: "consumed · 已写父转录", channel: "通道已确认送达", next: "done" },
} as const;

type Message = { uid: string; text: string };
export function preparedWindow(change: string, tail: number) {
  // Fixed session, head, message structure and tool pairing. A missing
  // durable ID falls back to content identity for these short plain texts.
  const temporary = change === "draft";
  const prepared: Message[] = [
    { uid: "41", text: "想去观星" },
    { uid: temporary ? "" : "42", text: "去月湖" },
  ];
  const current = prepared.map(message => ({ ...message }));
  if (change === "replace") current[1] = { uid: "57", text: "去北山" };
  if (change === "same") current[1] = { uid: "57", text: "去月湖" };
  if (temporary) current[1].text = "去北山";
  const extra = ["今晚不开车", "带上相机", "别忘了脚架"].slice(0, tail);
  const mismatch = prepared.findIndex((before, index) => {
    const after = current[index];
    return before.uid && after.uid ? before.uid !== after.uid : before.text !== after.text;
  });
  return { prepared, current, extra, mismatch };
}

export type RaceStep = { left: string; database: string; right: string; reason: string };
export function replayClaim(race: string) {
  const events: RaceStep[] = [];
  let database = "PAUSED · P7";
  let pause = "P7";
  let stop = false;
  let owner = "";
  let left = "读 P7";
  let right = race === "late" ? "未读取" : "读 P7";
  const frame = (reason: string) => events.push({ left, database, right, reason });
  const lock = (worker: string, loaded: string) => {
    const blocked = stop ? "已有停止请求" : owner ? "运行已恢复" : loaded !== pause ? "暂停 ID 变了" : "";
    if (!blocked) {
      owner = worker;
      database = "RUNNING · " + pause;
    }
    const verdict = blocked ? "拒绝" : "领到 " + pause;
    if (worker === "甲") left = verdict;
    else right = verdict;
    frame(blocked ? worker + " 拿锁后发现" + blocked + "，手里的 " + loaded + " 不能用。"
      : worker + " 持锁核对 " + pause + "，写入 resumed_at，并把这次运行置为 RUNNING。");
  };
  frame("通知只带运行 ID。读到检查点可以准备恢复，还没有谁拿到执行权。");
  if (race === "stop") {
    stop = true;
    database = "PAUSED · 停止";
    frame("停止请求先写入。运行仍显示 PAUSED，单看状态会误放行。");
  }
  if (race === "move" || race === "late") {
    // A third worker previously loaded P7 and wins before either displayed worker locks the row.
    pause = "P8";
    database = "PAUSED · P8";
    frame("另一进程先认领了 P7。它跑到下一张表单，重新暂停。");
  }
  if (race === "late") {
    right = "读 P8";
    frame("乙现在才按运行 ID 读快照，拿到 P8。假设这次等待也已满足恢复条件。");
  }
  const bFirst = race === "b";
  lock(bFirst ? "乙" : "甲", "P7");
  lock(bFirst ? "甲" : "乙", race === "late" ? "P8" : "P7");
  return { events, owner, pause };
}

// The ticket service in this example recorded the first 180 payment. It
// deduplicates a repeated operation number, not arbitrary requests.
export function refundLedger(action: string) {
  if (!action) return { known: false, payouts: 1, sent: 1 };
  const newId = action === "new";
  return { known: true, payouts: newId ? 2 : 1, sent: action === "query" ? 1 : 2 };
}
