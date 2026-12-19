import {
  memoryCopies, previewPatch, recallAfterCleanup, reserveRefund, resumeApproval, weeklyReport,
} from "./interview-play";
import { planTrip, readTrip, reportRun, schedule } from "./night-model";

export type InterviewCase = { prompt: string; answer: string };
type Scene = { markup: string; draw: (form: HTMLFormElement) => InterviewCase };

function choices(name: string, label: string, options: string[], selected = 0): string {
  return `<div class="qa-options" role="group" aria-label="${label}">${options.map((option, i) =>
    `<label><input class="sr-only" type="radio" name="${name}" value="${i}" ${i === selected ? "checked" : ""}><span>${option}</span></label>`
  ).join("")}</div>`;
}

function slider(name: string, text: string, value: number, min: number, max: number, step = 1) {
  return `<label class="qa-slider">${text}<input name="${name}" type="range" value="${value}" min="${min}" max="${max}" step="${step}"><b></b></label>`;
}

const select = <T extends HTMLElement = HTMLElement>(form: HTMLFormElement, selector: string) =>
  form.querySelector<T>(selector)!;
const choice = (form: HTMLFormElement, name: string) =>
  Number(select<HTMLInputElement>(form, `input[name="${name}"]:checked`).value);
const chosenText = (form: HTMLFormElement, name: string) =>
  select(form, `input[name="${name}"]:checked + span`).textContent;
const checked = (form: HTMLFormElement, name: string) =>
  select<HTMLInputElement>(form, `input[name="${name}"]`).checked;
const feedback = '<p class="qa-result" role="status"></p>';

function readSlider(form: HTMLFormElement, name: string, unit: string) {
  const input = select<HTMLInputElement>(form, `input[name="${name}"]`);
  const label = input.value + unit;
  input.nextElementSibling!.textContent = label;
  input.setAttribute("aria-valuetext", label);
  return input.valueAsNumber;
}

const harness: Scene = {
  markup: `${choices("change", "同事改了什么", ["插入票价", "两处相同", "原文已改"])}
    <ol class="qa-patch" start="49" aria-label="尝试写入后的配置预览"></ol>
    ${choices("policy", "怎么提交补丁", ["写第 50 行", "找旧文本", "要求版本一致"])}
    ${feedback}`,
  draw(form) {
    const change = choice(form, "change");
    const run = previewPatch(change, choice(form, "policy"));
    select(form, ".qa-patch").innerHTML = run.after.map((line, i) => {
      const changed = i === run.target;
      const original = changed ? `<del>${run.before[i]}</del> → ` : "";
      const state = changed ? "written" : run.matches.includes(i) ? "found" : "same";
      return `<li data-line="${state}"><span>${i + 49}</span><code>${original}${line}</code></li>`;
    }).join("");
    select(form, ".qa-result").textContent = run.explanation;
    const condition = ["原句仍唯一", "另一站也有相同原句", "原句已被修改"][change];
    return {
      prompt: `月湖的班次从第 50 行移到了第 51 行，第 50 行现为票价，${condition}。试试“${chosenText(form, "policy")}”，结果会怎样？`,
      answer: run.explanation,
    };
  },
};

const tools: Scene = {
  markup: `<div class="qa-reservations"><p></p><div aria-hidden="true"><i></i><i></i><i></i></div></div>
    ${slider("amount", "申请 B", 80, 10, 100, 10)}
    <label class="qa-check"><input name="repeat" type="checkbox"> 第二次其实是重试 A（80 元）</label>
    ${choices("policy", "提交规则", ["各查一次", "仅按编号查重", "查重并原子扣减"])}
    ${feedback}`,
  draw(form) {
    const repeat = checked(form, "repeat");
    select<HTMLInputElement>(form, '[name="amount"]').disabled = repeat;
    const amount = readSlider(form, "amount", " 元");
    const run = reserveRefund(amount, repeat, choice(form, "policy"));
    const second = repeat ? "再试 A" : "B";
    select(form, ".qa-reservations p").textContent = `A 占 ${run.first} 元　${second} 占 ${run.second} 元　竖线为 ${run.balance} 元上限`;
    const widths = [run.first, run.second - run.excess, run.excess];
    form.querySelectorAll<HTMLElement>(".qa-reservations i").forEach((bar, i) => {
      bar.style.width = widths[i] / 2 + "%";
    });
    const answer = `合计预占 ${run.total} 元。${run.explanation}`;
    select(form, ".qa-result").textContent = answer;
    const attempt = repeat ? "第二次是 A 重试" : `B 申请 ${run.amount} 元`;
    return { prompt: `余额 ${run.balance} 元，A 申请 ${run.first} 元，${attempt}。按“${chosenText(form, "policy")}”处理，一共会占用多少钱？`, answer };
  },
};

const memory: Scene = {
  markup: `<fieldset class="qa-copies"><legend>勾掉你要清理或取消的项</legend>
      ${memoryCopies.map((name, i) => `<label><input type="checkbox" name="copy${i}"><span>${name}</span></label>`).join("")}
    </fieldset>
    <dl class="qa-log" aria-label="错误记忆的来源">
      <dt>立即问</dt><dd data-now></dd><dt>隔天问</dt><dd data-later></dd>
    </dl>${feedback}`,
  draw(form) {
    const removed = memoryCopies.map((_, i) => checked(form, "copy" + i));
    const run = recallAfterCleanup(removed);
    const explain = (items: string[]) => items.length ? items.join("、") : "已查不到这条偏好";
    select(form, "[data-now]").textContent = explain(run.now);
    select(form, "[data-later]").textContent = explain(run.tomorrow);
    const answer = run.now.length
      ? `还有 ${run.now.length} 处可读。只要找到一处，规划助手仍可能排除自驾。`
      : run.pending
      ? "现在查不到，隔天却又出现了。后台任务已读完旧版，提交前得再检查来源。"
      : "隔天也查不到。恰当的开场是“今天想怎么去？”再用同义问法检查一次。";
    select(form, ".qa-result").textContent = answer;
    const kept = memoryCopies.filter((_, i) => !removed[i]).join("、");
    const condition = kept ? `还留有${kept}` : "三处副本和旧任务都已清理";
    return { prompt: `“今天不开车”被错记为“从不开车”。${condition}，隔天规划时这条偏好还会出现吗？`, answer };
  },
};

const multiAgent: Scene = {
  markup: `<div class="qa-timeline" aria-label="三步用时"></div>
    ${slider("delay", "车次晚查", 4, 0, 4)}
    ${feedback}
    <details class="qa-handoff"><summary>再追问　天气报告两万字，交回哪份记录？</summary>
      ${choices("note", "交接记录", ["一句建议", "附原文位置"])}
      <blockquote></blockquote>
      <label class="qa-check"><input name="omit" type="checkbox"> 隐去预报时间段</label>
      <p role="status"></p><a href="/night#delegate">核对观星交接记录 ↗</a>
    </details>`,
  draw(form) {
    const timing = schedule(0, readSlider(form, "delay", " 秒"), false);
    const bar = (label: string, start: number, end: number) =>
      `<div><span>${label}</span><div aria-hidden="true"><i style="margin-inline-start:${100 * start / 8}%;width:${100 * (end - start) / 8}%"></i></div><b>${start}–${end} 秒</b></div>`;
    select(form, ".qa-timeline").innerHTML = bar("云量", timing.weather, timing.cloudReady) +
      bar("车次", timing.bus, timing.busReady) + bar("合并", timing.merge, timing.finish);
    const reason = timing.bus === 0 ? "查车先结束，还得等云量。一个 Agent 就能同时发出两次查询。"
      : timing.bus === 1 ? "两路同时返回。查车晚发 1 秒，也能赶上云量。"
      : timing.bus === timing.cloudReady ? "查完云量才发第二次请求。把滑块往左拨，试试让它们同时开始。"
      : "云量先到，还要等车次。再把第二次请求往前挪。";
    select(form, ".qa-result").textContent = `共 ${timing.finish} 秒。${reason}`;
    const detailed = choice(form, "note") === 1;
    const omit = checked(form, "omit");
    const { selected } = planTrip(readTrip(new URLSearchParams()));
    const report = reportRun(selected, true, detailed);
    select<HTMLLabelElement>(form, ".qa-check").hidden = !detailed;
    select(form, "blockquote").textContent = detailed && omit ?
      report.evidence.slice(report.evidence.indexOf(selected.name)) : report.evidence;
    const verdict = detailed && omit
      ? `这可能是午后的预报。还要回查第 ${selected.page} 页才能决定今晚是否去月湖。` : report.verdict;
    select(form, ".qa-handoff p").textContent = verdict;
    if (select<HTMLDetailsElement>(form, ".qa-handoff").open) {
      return {
        prompt: `读长报告的助手交回“${select(form, "blockquote").textContent}”你能据此定行程吗？这次委派省了什么，又多花了什么？`,
        answer: `主助手不用读两万字的原文，但要花时间交接和核对。${verdict}`,
      };
    }
    return {
      prompt: `云量从第 0 秒查，用 4 秒。车次从第 ${timing.bus} 秒查，用 3 秒。定行程再用 1 秒。哪一步决定交付时间？`,
      answer: `两份结果分别在第 ${timing.cloudReady}、${timing.busReady} 秒回来，第 ${timing.merge} 秒开始合并，合计 ${timing.finish} 秒。一个助手就能排出这个时序。`,
    };
  },
};

const langchain: Scene = {
  markup: `${choices("notify", "发信时机", ["中断前发信", "只在获批后发信"])}
    <dl class="qa-log" aria-label="执行轨迹">
      <dt>第 1 次</dt><dd data-entry></dd><dt>恢复后</dt><dd data-resume></dd>
    </dl>
    ${choices("decision", "等待或恢复", ["停在中断处", "批准并恢复", "拒绝并恢复"])}
    ${feedback}`,
  draw(form) {
    const run = resumeApproval(choice(form, "notify") === 1, choice(form, "decision"));
    select(form, "[data-entry]").textContent = run.first;
    select(form, "[data-resume]").textContent = run.onResume;
    const answer = `邮箱里有 ${run.letters} 封信。${run.explanation}`;
    select(form, ".qa-result").textContent = answer;
    return { prompt: `订单 42 选了“${chosenText(form, "notify")}”。如果${chosenText(form, "decision")}，邮箱里会有几封信？`, answer };
  },
};

const frontier: Scene = {
  markup: `<div class="qa-paper"><div class="qa-dots" aria-hidden="true"></div>
      <div><strong></strong><p></p></div>
    </div>
    ${choices("measure", "统计对象", ["数合并次数", "按工单去重", "再排除重开"])}
    ${slider("reopened", "7 天内重开", 8, 0, 90)}
    ${feedback}`,
  draw(form) {
    const measure = choice(form, "measure");
    const reopened = readSlider(form, "reopened", " 张");
    const report = weeklyReport(measure, reopened);
    const active = measure === 2 ? report.accepted : report.covered;
    select(form, ".qa-dots").innerHTML = Array.from({ length: report.tickets }, (_, i) => {
      const mark = measure === 0 && i < report.duplicates ? "double"
        : i < active ? "count" : i < report.covered ? "reopened" : "empty";
      return `<i data-ticket="${mark}"></i>`;
    }).join("");
    const unit = measure === 0 ? "次合并" : "张工单";
    select(form, ".qa-paper strong").textContent = report.value;
    select(form, ".qa-paper p").textContent = `${report.numerator} ${unit} ÷ ${report.tickets} 张工单。` +
      (measure === 0 ? "每格一单，双线表示合并了两次。" : measure === 1 ? "每个实心格只计一张。" : "划线格代表重新打开的工单。");
    select(form, ".qa-result").textContent = report.explanation;
    return {
      prompt: `100 张工单里有 90 张合并，其中 30 张各合并两次，${reopened} 张在七天内重开。按“${chosenText(form, "measure")}”算，能报什么指标？`,
      answer: `${report.value}。${report.explanation}`,
    };
  },
};

const scenes: Record<string, Scene> = { harness, tools, memory, "multi-agent": multiAgent, langchain, frontier };

export function initInterviewScene(slug: string): (() => InterviewCase) | undefined {
  const scene = scenes[slug];
  const target = document.querySelector<HTMLElement>("[data-case-play]");
  if (!scene || !target) return;
  const storageKey = "agent-qa-scene-v1:" + slug;
  const form = document.createElement("form");
  form.className = "qa-experiment";
  form.innerHTML = scene.markup;
  const inputs = Array.from(form.querySelectorAll("input"));
  const details = form.querySelector("details");

  // Only remember the predefined switches, never a spoken or typed answer.
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    for (const input of inputs) {
      const value = saved?.[input.name];
      if (input.type === "checkbox" && typeof value === "boolean") input.checked = value;
      if (input.type === "range" && Number.isFinite(value)) input.valueAsNumber = value;
      if (input.type === "radio" && value === input.value) input.checked = true;
    }
    if (details) details.open = saved?.open === true;
  } catch { /* Storage is optional. */ }

  function save() {
    const state: Record<string, string | boolean | number> = { open: details?.open ?? false };
    for (const input of inputs) {
      if (input.type === "checkbox") state[input.name] = input.checked;
      else if (input.type === "range") state[input.name] = input.valueAsNumber;
      else if (input.checked) state[input.name] = input.value;
    }
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch { /* private browser */ }
  }
  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "还原条件";
  let current = scene.draw(form);
  const draw = () => { current = scene.draw(form); };
  reset.addEventListener("click", () => {
    form.reset();
    if (details) details.open = false;
    draw();
    save();
  });
  form.addEventListener("submit", event => event.preventDefault());
  form.addEventListener("input", draw);
  form.addEventListener("change", save);
  details?.addEventListener("toggle", () => { draw(); save(); });
  target.replaceChildren(form);
  document.querySelector(".qa-case-links")?.append(reset);
  return () => current;
}
