import { initTheme } from "./modules/theme";
import { initSeriesNav } from "./modules/series-nav";
import { initNavMenu } from "./modules/navmenu";
import { initReveal } from "./modules/reveal";
import { initChapterReader } from "./modules/chapter-reader";

type Result = { title: string; note: string; rows?: string[]; lane?: number };

// Each control changes one premise of the same ticket example. The labelled
// diagrams repeat the result in text so the answer never depends on colour.
function lab(id: string, evaluate: (values: FormData, root: HTMLElement) => Result) {
  return () => {
    const root = document.getElementById("df-" + id)!;
    const form = root.querySelector("form")!;
    function render() {
      const { title, note, rows, lane } = evaluate(new FormData(form), root);
      root.querySelector(".df-finding strong")!.textContent = title;
      root.querySelector(".df-finding p")!.textContent = note;
      root.querySelectorAll("dd").forEach((el, i) => { el.textContent = rows![i]; });
      root.querySelectorAll<SVGGElement>("[data-lane]").forEach(el => {
        el.classList.toggle("selected", Number(el.dataset.lane) === lane);
      });
    }
    form.hidden = false;
    form.addEventListener("input", render);
    form.querySelector("[data-lab-reset]")!.addEventListener("click", () => {
      form.reset();
      render();
    });
    form.addEventListener("submit", e => e.preventDefault());
    render();
  };
}

initTheme();
initSeriesNav();
initReveal(matchMedia("(prefers-reduced-motion: reduce)").matches);
initNavMenu();
initChapterReader({
  boundary: lab("boundary", data => {
    switch (data.get("kind")) {
      case "native": return { lane: 1, title: "选中新版 Dify Agent", note: "明确的节点类别配合版本 2，可以进入新版实现。还要有可用的 Agent 绑定。" };
      case "external": return { lane: 2, title: "选择外部 A2A 节点", note: "这是远端调用入口。若部署未启用外部 Agent，配置正确也不能开始实际调用。" };
      default: return { lane: 0, title: "旧图沿用原来的执行器", note: "这里的版本 2 描述旧工具参数格式。只看版本会选错实现。" };
    }
  }),
  pause: lab("pause", (data, root) => {
    const action = data.get("form");
    root.querySelector('[data-lane="0"] text')!.textContent =
      action === "yes" ? "确认 → 复核" : action === "no" ? "放弃 → 结束" : "按动作分支";
    switch (action) {
      case "no": return { lane: 0, title: "放弃分支 · 车票仍有效", note: "表单已提交。沿放弃动作的出边结束流程，不调用退款工具。" };
      case "timeout": return { lane: 1, title: "节点成功结束 · 没有获得授权", note: "走 __timeout 出边。本例发出提醒，保留车票。没有人的选择，就没有批准凭证。" };
      case "expired": return { lane: 2, title: "全局期限已过 · 中止执行", note: "不会选择节点的超时出边，接在那条边上的提醒也不会运行。" };
      default: return { lane: 0, title: "确认分支 · 待复核", note: "按确认动作的 ID 选择下一步。票务服务还要核对订单 T17 与 180 元退款金额。" };
    }
  }),
  resume: lab("resume", data => {
    const race = data.get("race");
    if (race === "move") return { rows: ["暂停于 P8", "旧快照", "旧快照"], title: "两次认领都被拒绝", note: "两台机器拿的都是 P7。运行又暂停了，但当前等待已经换成 P8。" };
    if (race === "stop") return { rows: ["已请求停止", "拒绝", "拒绝"], title: "停止请求先到", note: "运行即使还显示 PAUSED，已有的停止请求也会挡住恢复。" };
    const first = race === "a" ? "甲" : "乙";
    const results = ["认领成功", "已在运行"];
    return { rows: ["暂停于 P7", ...(first === "甲" ? results : results.reverse())], title: first + "取得执行权",
      note: first + "把运行改为 RUNNING，后来者再检查时已不满足条件。退款是否到账仍要看票务回执。" };
  }),
  scope: lab("scope", data => {
    switch (data.get("scope")) {
      case "fresh": return { rows: ["运行 R1", "运行 R2", "不同"], title: "只在本次运行内复用", note: "延续已关闭。虽然聊天窗口没变，第二次运行也不会自动接用 R1 的工作区。" };
      case "fork": return { rows: ["对话 C7 · 分支甲", "对话 C7 · 分支乙", "不同"], title: "分支隔开工作现场", note: "节点相同、会话相同，但分支标识不同，属于两个工作区。" };
      case "tool": return { rows: ["调用 I1", "调用 I2", "不同"], title: "调用 ID 参与划分", note: "两次独立的 Workflow Tool 调用分开保存。同一次调用内部循环不因此更换工作区。" };
      case "preview": return { rows: ["执行 E1", "执行 E2", "不同"], title: "预览按节点执行区分", note: "这里没有正式运行 ID，两次单节点预览各有执行 ID。" };
      default: return { rows: ["对话 C7 · 同一代", "对话 C7 · 同一代", "相同"], title: "可以复用同一工作区", note: "延续开启，代际和分支相同。报价是否有效，需要另看文件内容和业务规则。" };
    }
  }),
  retry: lab("retry", (data, root) => {
    const used = Number(data.get("used"));
    const left = 3 - used;
    root.querySelector("output")!.value = String(used);
    root.querySelectorAll<SVGGElement>("[data-credit]").forEach((item, i) => {
      item.classList.toggle("spent", i < used);
      item.querySelector("text")!.textContent = i < used ? "已占用" : "可用";
    });
    root.querySelector(".df-budget-label")!.textContent = "截至本次尝试剩余 " + left + " / 3";
    const remaining = "按本例额度还剩 " + left + " 次。";
    if (data.get("failure") === "stream") return { title: "返回传输失败", note: remaining + "没有收到可检查的终态，输出纠正策略不会在这里自动重发请求。" };
    if (data.get("failure") === "valid") return { title: "不触发类型纠正", note: remaining + "输出类型正确，不需要消耗新的调用。仍要检查费率和计算结果。" };
    return { title: left ? "可以重答，最多再调用 " + left + " 次" : "可以重答，工具额度已用完",
      note: remaining + (left ? "带上已用额度和失败原因，再次使用工具会继续扣减。" : "如果已有正确报价，可以只改成数字。缺少依据时应交回失败原因。") };
  }),
  external: lab("external", data => {
    switch (data.get("remote")) {
      case "unknown": return { rows: ["无任务 ID", "保留未知", "否"], title: "不能排除远端已受理", note: "没有可用于查询的远端任务 ID。先按票务操作号对账，不能把断线当成未提交。" };
      case "message": return { rows: ["最终消息", "检查消息", "否"], title: "消息本身可以是调用结果", note: "这次收到了有效的消息响应。还需要核对其中的业务回执，不必等待一个不存在的长任务。" };
      case "stop": return { rows: ["无终态证据", "另查远端", "否"], title: "本地不再等，远端可能仍在跑", note: "请求取消和远端确认取消是两个时刻。不能只凭本地停止就另起一笔退款。" };
      default: return { rows: ["任务 T9", "查询同一任务", "否"], title: "用 GetTask 查询 T9", note: "任务身份已知。初始流结束后继续查原任务的状态，避免再创建任务。" };
    }
  }),
});
