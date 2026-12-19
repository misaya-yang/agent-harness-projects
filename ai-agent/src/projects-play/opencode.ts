import { ordinaryTurn, resumeCodeMode } from "./models";
import { experiment } from "./view";

experiment("oc-restart", input => {
  const snapshot = input("snapshot");
  const prior = Number(input("count"));
  const oldAlive = input("owner") === "alive";
  const outcome = resumeCodeMode(oldAlive, snapshot);
  const turn = ordinaryTurn(oldAlive, prior);
  const ordinary = oldAlive ? "等待原进程退出" : turn.outcome === "exhausted"
    ? "第 11 次超限，写失败终态" : `第 ${turn.attempt} 次，允许续跑`;
  const [label, result] = {
    owner: ["等待旧进程退出", "原进程还活着，未释放的 claim 也可能属于正常运行。先确定归属，本次不花恢复额度。"],
    reattach: ["接回原运行 R7", "沿用 R7，接着等 work-1。对照测试里，工具启动 1 次、先后等待 2 次，最终只有 1 条完成通知。"],
    interrupt: ["中断收尾", (snapshot === "missing" ? "找不到执行快照。" : snapshot === "changed"
      ? "新构建与旧快照不兼容。" : "用户已取消，不能靠重启复活它。") + "会话有接管依据，工具仍要中断并清理遗留资源。"],
  }[outcome];
  const stage = oldAlive ? "仍在运行" : "确认退出";
  const script = oldAlive ? "尚未检查" :
    snapshot === "missing" ? "缺少快照" : snapshot === "changed" ? "不兼容" : snapshot === "cancelled" ? "用户取消" : "快照兼容";
  const resumed = outcome === "reattach";
  const checked = !oldAlive;
  const diagram = `<svg class="pp-boot" viewBox="0 0 320 94" aria-hidden="true">
    <path d="M20 47H132M188 47H300" class="pp-trace"/>
    <g class="pp-owner">
      <rect x="2" y="23" width="91" height="48" rx="5"/>
      <text x="47" y="42">旧进程</text><text x="47" y="60">${stage}</text>
    </g>
    <g class="${checked ? "pp-owner" : ""}">
      <rect x="114" y="23" width="91" height="48" rx="5"/>
      <text x="159" y="42">脚本 R7</text><text x="159" y="60">${script}</text>
    </g>
    <g class="${resumed ? "pp-joined" : ""}">
      <rect x="226" y="23" width="91" height="48" rx="5"/>
      <text x="271" y="42">work-1</text><text x="271" y="60">${resumed ? "再次等待" : "未接回"}</text>
    </g>
    <path class="pp-reach" d="M93 47H114M109 42L114 47L109 52" opacity="${checked ? 1 : 0}"/>
    <path class="pp-reach pp-joined" d="M205 47H226M221 42L226 47L221 52" opacity="${resumed ? 1 : 0}"/>
    ${resumed ? "" : `<path class="pp-blocked" d="M${checked ? 211 : 99} 42l10 10m-10 0l10-10"/>`}
  </svg>`;
  return {
    illustration: `<div class="pp-scale"><span>脚本 R7</span><strong>${label}</strong></div>${diagram}
      <div class="pp-scale"><span>对照 · 普通回合</span><strong>${ordinary}</strong></div>`,
    explanation: result + (turn.outcome === "exhausted" ? " 超限的是另一条普通回合，它的额度不决定 R7 能否接续。" : ""),
    recall: `你的脚本判定是“${label}”，普通回合的判定是“${ordinary}”。如果 R7 向远端发过一次提交，哪一条外部记录能决定能否再发？`,
  };
});
