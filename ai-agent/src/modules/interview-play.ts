// Small counterfactuals for the six interviews. The inputs and results are synthetic.
const oldBus = 'last_bus = "21:30"';
const laterBus = 'last_bus = "21:40"';

export function previewPatch(change: number, policy: number) {
  const before = ["[lake]", "fare = 2", change === 2 ? 'last_bus = "21:35"' : oldBus,
    "[pier]", change === 1 ? oldBus : 'last_bus = "22:00"'];
  const matches = before.flatMap((line, i) => line === oldBus ? [i] : []);
  const target = policy === 0 ? 1 : policy === 1 && matches.length === 1 ? matches[0] : -1;
  const after = before.map((line, i) => i === target ? laterBus : line);
  const explanation = policy === 0 ? "写到了票价那一行。调用成功了，月湖却多出两条末班车记录。"
    : policy === 2 ? "拒绝写入。提交时的版本已变，先重读文件，再核对月湖那一段。"
    : matches.length === 0 ? "旧文本已经消失。先核对 21:35 的来源，再决定要不要改。"
    : matches.length === 2 ? "旧文本有两处。先限定在 lake 段，确认唯一目标再提交。"
    : "只匹配到第 51 行。票价保住了，仍要防止定位后又有人改稿。";
  return { before, after, matches, target, explanation };
}

export function reserveRefund(requested: number, repeat: boolean, policy: number) {
  const balance = 100;
  const first = 80;
  const amount = repeat ? first : requested;
  const duplicate = repeat && policy > 0;
  const remaining = balance - first;
  const rejected = !duplicate && policy === 2 && amount > remaining;
  const second = duplicate || rejected ? 0 : amount;
  const total = first + second;
  const excess = Math.max(0, total - balance);
  const explanation = duplicate ? "同一申请重试，复用 A 的回执，不再预占。"
    : rejected ? `提交时只剩 ${remaining} 元，第二笔整笔拒绝。不能擅自改成退 ${remaining} 元。`
    : repeat ? "原申请被执行了两次。相同的申请号需要返回同一笔结果。"
    : excess ? `两次预占超出 ${excess} 元。不同的申请号不会触发查重，要在提交时核对剩余额度并扣减。`
    : policy === 2 ? `第二笔在剩下的 ${remaining} 元内，提交后还可退 ${balance - total} 元。`
    : "这一组金额恰好够用。把 B 调到 30 元，看看是哪一步没有检查余额。";
  return { amount, first, second, total, excess, balance, duplicate, rejected, explanation };
}

export const memoryCopies = ["错误偏好", "行程摘要", "查询缓存", "旧写入任务"];
export function recallAfterCleanup(removed: boolean[]) {
  const now = memoryCopies.slice(0, 3).filter((_, i) => !removed[i]);
  const pending = !removed[3];
  const tomorrow = [...now];
  if (pending && removed[0]) tomorrow.unshift("后台写回的偏好");
  return { now, tomorrow, pending };
}

export function resumeApproval(notifyAfter: boolean, decision: number) {
  const resumed = decision !== 0;
  const approved = decision === 1;
  const first = notifyAfter ? "进入节点 → 等待审批" : "进入节点 → 发信 → 等待审批";
  const onResume = !resumed ? "等待你选择审批结果"
    : (notifyAfter ? "从头进入 → " : "从头进入 → 发信 → ") + (approved ? "获批" : "被拒") +
      (approved && notifyAfter ? " → 发信" : "");
  const letters = notifyAfter ? Number(approved) : 1 + Number(resumed);
  const explanation = !resumed ? "第一次运行停在 interrupt。猜一下，恢复时会从哪一步开始？"
    : !notifyAfter ? "恢复时从节点开头再跑一遍。还没取到审批结果，第二封信就已经发出了。"
    : approved ? "这次仅获批后发了一封。若发完后进程又崩溃，重试仍需按申请号去重。"
    : "恢复时拿到拒绝决定，走不到发信分支。两次进入节点，发信次数仍为零。";
  return { first, onResume, letters, explanation };
}

export function weeklyReport(measure: number, reopened: number) {
  const tickets = 100, covered = 90, duplicates = 30;
  const accepted = covered - reopened;
  const merges = covered + duplicates;
  const numerator = [merges, covered, accepted][measure];
  const value = measure === 0 ? `${numerator / tickets} 次 / 单` : `${numerator}%`;
  const explanation = measure === 0 ? `同一张工单能合并两次。即使重开 ${reopened} 张，总次数也不变，不能照此计算修复率。`
    : measure === 1 ? `每张工单只算一次，得到合并覆盖率。重开的 ${reopened} 张也曾经合并过。`
    : `有 ${reopened} 张重新打开，另有 ${tickets - covered} 张从未合并。未重开也可能只是没人反馈，仍要抽查修复质量。`;
  return { tickets, covered, duplicates, accepted, merges, numerator, value, explanation };
}
