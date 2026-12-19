// Lewis, arXiv:2608.26218v1, Tables 4, 6 and 7. Only aggregate data are
// available to the chart. Cell positions must not imply trial identities.
export const regimes = [
  { window: "20,480", before: 43, after: 72, gained: 34, lost: 5, interval: [10.7, 23.7],
    point: "窗口最紧时，改版独自解出了 34 题。先扣掉只有原版解出的 5 题，才能解释成绩单上多出的 29 题。" },
  { window: "43,008", before: 76, after: 87, gained: 20, lost: 9, interval: [.6, 13.0],
    point: "这一行有 29 道题的结果发生变化。20 道从没通过变成通过，9 道反过来，净增 11 道。" },
  { window: "262,144", before: 102, after: 101, gained: 9, lost: 10, interval: [-5.9, 4.7],
    point: "这行是作者事后对齐到同一组任务的结果。两版只相差 1 题，却有 19 题得到不同结果。区间跨过零，不能据此断定改版在大窗口下更差。" },
];

export function compareWindow(r) {
  const both = r.before - r.lost;
  const neither = 169 - both - r.gained - r.lost;
  const delta = r.after - r.before;
  const percent = n => (n > 0 ? "+" : "") + n.toFixed(1);
  const legend = ["仅改版通过", "仅原版通过", "两版都通过", "两版都未通过"];
  const values = [r.gained, r.lost, both, neither];
  let count = 0;
  const grid = values.map((value, group) => {
    let d = "";
    for (let i = 0; i < value; i++, count++) {
      const x = (count % 13) * 16 + 2, y = Math.floor(count/13) * 16 + 2;
      d += group === 1 ? `M${x+6} ${y}l6 6-6 6-6-6z` : `M${x} ${y}h12v12h-12z`;
    }
    return `<path class="pair-${group}" d="${d}"/>`;
  }).join("");
  const description = values.map((n,i) => legend[i] + n + " 题").join("，");
  return `<div class="pair-grid">
    <svg viewBox="0 0 208 208" role="img" aria-label="${description}">${grid}</svg>
    <div><div class="pair-score">原版 ${r.before}　→　改版 ${r.after}</div>
      <dl>${values.map((n,i) => `<div><dt><i class="pair-${i}"></i>${legend[i]}</dt><dd>${n}</dd></div>`).join("")}</dl>
    </div>
  </div>
  <div class="pair-claim" role="status">
    <strong>${r.gained} − ${r.lost} = ${delta} 题　通过率变化 ${percent(delta / 169 * 100)} 个百分点</strong>
    <p>${r.point}</p>
    <small>论文报告的配对重抽样 95% 区间为 ${percent(r.interval[0])} 至 ${percent(r.interval[1])} 个百分点。</small>
  </div>`;
}

if (typeof document !== "undefined") {
  const panel = document.querySelector(".paired-study");
  const tabs = panel.querySelectorAll("button[data-regime]");
  for (const [i, button] of tabs.entries()) {
    button.disabled = false;
    button.addEventListener("click", () => {
      for (const item of tabs) item.setAttribute("aria-pressed", String(item === button));
      panel.querySelector("[data-grid]").innerHTML = compareWindow(regimes[i]);
    });
  }
}
