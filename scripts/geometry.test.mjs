import { test } from "node:test";
import assert from "node:assert/strict";
import { lessonById } from "./curriculum.mjs";
import { labAnchor, labDefinitions } from "./lesson-labs.mjs";
import { renderMarkdown, mathErrors } from "./markdown.mjs";

function run(id, values = {}) {
  const lab = labDefinitions[id];
  const initial = Object.fromEntries(lab.controls.map(c => [c.key, c.initial]));
  return lab.evaluate({ ...initial, ...values });
}

test("math and architecture open with a working experiment and retain local links", () => {
  for (const [id, lesson] of lessonById) {
    if (!/^[01]\./.test(id)) continue;
    const { labs, parts } = renderMarkdown(lesson.body, { id });
    assert.equal(labs.length, 2, id);
    assert.ok(parts[0].html.includes(`id="${labAnchor(labs[0])}"`), id);
    const markup = parts.map(p => p.html + (p.groups ?? []).map(g => g.html).join("")).join("");
    for (const [, anchor] of lesson.body.matchAll(/\]\(#((?:section-|lab-|worked-example)[\w-]+)\)/g)) {
      assert.ok(markup.includes(`id="${anchor}"`) || parts.some(p => p.id === anchor), `${id}#${anchor}`);
    }
  }
  assert.deepEqual(mathErrors, []);
});

test("SVD loses the reflected pair's difference at Σ, never in either orthogonal factor", () => {
  const diag = { a: 2, b: 0, c: 0, d: -.5, angle: 90 };
  for (const stage of ["0", "1", "2", "3"]) {
    const full = run("0.1", { ...diag, stage });
    const cut = run("0.1", { ...diag, stage, rank: "one" });
    const scaled = Number(stage) >= 2;
    assert.match(full.readout, /偏移 0\.500/);
    assert.ok(full.svg.includes(`后间距 ${scaled ? "1" : "2"}.000`));
    assert.equal(cut.svg.includes("两点重合"), scaled);
  }
  assert.match(run("0.1", { ...diag, angle: 0, rank: "one" }).readout, /偏移 0。/);
  assert.match(run("0.1", { a: 1, b: 2, c: .5, d: 1 }).svg, /两点重合/);
});

test("conditioning switches the denominator in the same 10,000 documents", () => {
  for (const [given, ratio] of Object.entries({
    alarm: "95 ÷ 590 ≈ 16.1%", ai: "95 ÷ 100 ≈ 95.0%",
    human: "495 ÷ 9900 ≈ 5.0%", quiet: "5 ÷ 9410 ≈ 0.05%",
  })) {
    const model = run("0.3", { given });
    assert.ok(model.readout.includes(ratio));
    assert.ok(model.svg.includes(ratio));
  }
  assert.match(run("0.3", { given: "alarm", fpr: .01 }).readout, /95 ÷ 194/);
  assert.match(run("0.3", { given: "ai", fpr: .01 }).readout, /95 ÷ 100/);
});

test("narrow noise and double-peak posterior remain distinguishable at display precision", () => {
  const model = run("0.9-brownian", { logN: 3, scaling: "linear" });
  const [, sample] = model.readout.match(/样本方差 ([\d.]+)/);
  assert.ok(Number(sample) > 0 && Number(sample) < .002);
  const best = labDefinitions["0.8"].presets[1].values;
  assert.match(run("0.8", best).readout, /差距 0.73/);
  assert.match(run("0.8", best).explanation, /±1.35/);
});

test("RoPE predictions agree with direct products, including one complete turn", () => {
  for (const [frequency, rate] of [["slow", .025], ["quarterRad", .25], ["quarterTurn", Math.PI / 2]]) {
    const { series } = run("1.2-phase", { frequency });
    for (const [s, value] of series[0].points) {
      const q = s * rate, k = (s + 2) * rate;
      assert.ok(Math.abs(value - Math.cos(q) * Math.cos(k) - Math.sin(q) * Math.sin(k)) < 1e-12);
      assert.ok(Math.abs(series[1].points[s][1] - Math.cos(k)) < 1e-12);
    }
  }
  const alias = run("1.2-phase", { shift: 4, frequency: "quarterTurn" });
  assert.deepEqual(alias.series.map(line => line.points[4][1]), [-1, -1]);
});

test("each KV strip keeps its GB scale across the budget and all continuation rows", () => {
  for (const batch of [1, 11, 12, 13, 14, 41, 42, 64]) {
    for (const bytes of ["1", "2"]) {
      for (const length of ["4096", "131072", "262144"]) {
        const model = run("1.3", { length, batch, bytes });
        assert.equal(model.maxValue, 600);
        assert.equal(model.reference.value, 500);
        const charts = [...model.svg.matchAll(/<svg viewBox="0 0 600 [^"]+"[^>]*>(.*?)<\/svg>/gs)];
        assert.equal(charts.length, 3);
        for (const [index, elements] of [2048, 576, 256].entries()) {
          const unitGB = elements * 80 * Number(length) * Number(bytes) / 1e9;
          const row = model.rows[index], chart = charts[index][1];
          assert.equal(row.limit, Math.floor(500 / unitGB));
          assert.match(chart, /<line x1="500"/);
          const painted = [...chart.matchAll(/width="([\d.]+)" height="12" fill="var\(--lab-(teal|rose)\)"/g)];
          const total = painted.reduce((s, [, width]) => s + Number(width), 0);
          const extra = painted.filter(([, , color]) => color === "rose").reduce((s, [, width]) => s + Number(width), 0);
          assert.ok(Math.abs(total - unitGB * batch) < 1e-8);
          assert.ok(Math.abs(extra - Math.max(0, total - 500)) < 1e-8);
        }
      }
    }
  }
  assert.match(run("1.3", { batch: 11 }).readout, /472\.45 GB，余 27\.55 GB/);
  assert.match(run("1.3", { batch: 12 }).readout, /515\.40 GB，超出 15\.40 GB/);
});

test("BPE playback distinguishes training-pair frequency from savings on one sentence", () => {
  assert.match(run("1.8", { k: 1 }).explanation, /72 变成 69/);
  const sixth = run("1.8", { k: 6 });
  assert.match(sixth.explanation, /21 次/);
  assert.match(sixth.explanation, /例句长度没变/);
  assert.match(sixth.readout, /61 个 token/);
  const { svg } = run("1.8");
  assert.match(svg, /data-bpe-step="36".*?▁tokenizer/s);
  assert.match(run("1.8", { k: 36 }).explanation, /例句中用到 1 次/);
});

test("the two neuron perturbations and the gradient use the same reference", () => {
  const { presets } = labDefinitions["0.2-graph"];
  const loss = (w, b) => .5 * (Math.tanh(1.5 * w + b) - .8) ** 2;
  for (const { values } of presets.slice(0, 2)) {
    const expected = loss(.7, -.2) - loss(values.w, values.b);
    assert.ok(run("0.2-graph", values).readout.includes(expected.toFixed(5)));
  }
  assert.match(run("0.2-graph", { stage: 7 }).readout, /-0.085.*-0.057/);
  assert.match(run("0.2-graph", { w: .2, b: -.3, act: "relu", stage: 7 }).explanation, /不可导/);
});

test("a larger first block can conceal an omitted softmax rescaling", () => {
  const last = tile => run("1.5", { tile, boost: 0 }).series.map(s => s.points.at(-1)[1]);
  const [full, shortcut] = last("3");
  const [retiled, biased] = last("2");
  assert.equal(full, shortcut);
  assert.ok(Math.abs(full - retiled) < 1e-12);
  assert.equal(retiled.toFixed(3), "0.253");
  assert.equal(biased.toFixed(3), "0.374");
});
