import { grokReads, rewindEvidence } from "./models";
import { bar, experiment } from "./view";

experiment("grok-path", (input, form) => {
  const choice = input("path");
  const write = input("mode") === "write";
  const { rows, end, shared, opaque } = grokReads(choice, write, input("first"));
  form.querySelector<HTMLFieldSetElement>("[data-writer]")!.disabled = opaque;
  form.querySelector<HTMLFieldSetElement>("[data-first]")!.disabled = !shared;
  const path = opaque ? "路径未知" : choice === "alias" ? "app.toml" : "sky.toml";
  const read = input("first") === "a" ? "甲先拿到锁，读到旧值。" : "乙先写完，甲读到新值。";
  const outcome = shared ? "共用一把锁" : opaque ? "没有可匹配的路径" : "可重叠";
  const lines = rows.map((r, i) => `<div class="pp-line">
    <strong>${i ? "乙" : "甲"} · ${r.name}</strong>${bar(r.start, r.start + r.duration, r.start + r.duration, 7)}
    <span>${r.start} → ${r.start + r.duration} 秒</span></div>`).join("");
  return {
    illustration: `<div class="pp-scale"><span>甲 · app.toml</span><span>乙 · ${path}</span></div>${lines}
      <div class="pp-scale"><strong>${outcome}</strong><span>这条排程共 ${end} 秒</span></div>`,
    explanation: shared
      ? read + "两条路径归一化后相同，且乙会写入。试试交换取锁顺序，总时间会变吗？"
      : opaque ? "脚本可能也会改配置。锁看不到它的内部访问，图里的重叠有风险。要让测试读到改后版本，显式等写入结束。"
      : choice === "alias" ? "两个只读调用访问同一文件。这批没有写者，不必为了这条路径排队。"
      : "可识别的路径不同。这里两次调用没有其他依赖，允许同时执行。",
    recall: `你给甲乙排出的执行段用了 ${end} 秒。若测试必须读修改后的配置，单靠这次“${outcome}”能保证读到该版本吗？`,
  };
});

experiment("grok-rewind", input => {
  const tested = input("tested");
  const { file, conversation, checked, coherent } = rewindEvidence(input("scope"), tested);
  const row = (key: string, version: string) =>
    `<div class="pp-version"><span>${key}</span><span class="${version === "v1" ? "is-old" : ""}">${version === "v1" ? "v1 · 旧配置" : "·"}</span>
     <span class="${version === "v2" ? "is-new" : ""}">${version === "v2" ? "v2 · 新配置" : "·"}</span></div>`;
  return {
    illustration: row("文件", file) + row("对话", conversation) + (tested === "job"
      ? '<div class="pp-version"><span>测试</span><strong>仅有任务号 J9</strong></div>' : row("退出 0", tested)),
    explanation: (coherent ? "文件和对话对齐。" : "文件和对话已经分开，接手前先重读工作区。")
      + (tested === "job" ? " J9 只能让你继续查询，等到退出码还得核对测试版本。"
        : checked ? ` 这份测试记录覆盖当前文件 ${file}。` : ` 绿灯属于 ${tested}，不能给 ${file} 签字。`),
  };
});
