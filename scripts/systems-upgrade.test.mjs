import { test } from "node:test";
import assert from "node:assert/strict";
import { labDefinitions } from "./lesson-labs.mjs";
import { drawModel } from "../web/labs/graphics.mjs";

function run(id, overrides = {}) {
  const lab = labDefinitions[id];
  const defaults = Object.fromEntries(lab.controls.map(c => [c.key, c.initial]));
  return lab.evaluate({ ...defaults, ...overrides });
}

test("2.5 distinguishes a per-token coefficient from its sum within one reply", () => {
  const long = { wrongLength: 400 };
  const dapo = { ...long, normalization: "batch" };
  assert.match(run("2.5").readout, /3\.00∶1/);
  assert.match(run("2.5", long).readout, /12\.00∶1/);
  assert.match(run("2.5", dapo).readout, /3\.00∶1/);
  assert.match(run("2.5", { ...long, view: "answer" }).readout, /3\.00∶1/);
  assert.match(run("2.5", { ...dapo, view: "answer" }).readout, /0\.75∶1/);
  const changed = run("2.5", { ...long, scores: "1010" });
  assert.match(changed.readout, /4\.00∶1/);
  assert.match(changed.panels[1].svg, /\+2\.500</);
  for (const scores of ["0000", "1111"]) assert.match(run("2.5", { scores }).readout, /优势为 0/);
});

test("5.6 the launch term alone reverses the small-vector result", () => {
  const id = "5.6-fusion-budget";
  assert.match(run(id).readout, /分离快 .*40\.166 μs，融合 40\.951 μs.*35\.8%/);
  assert.match(run(id, { eta: .36 }).readout, /融合快/);
  assert.match(run(id, { logN: 10 }).readout, /融合快 .*15\.025 μs，融合 5\.035 μs/);
  assert.match(run(id, { logN: 10, launch: 0 }).readout, /分离快/);
  assert.match(run(id, { logN: 10, launch: 0, eta: .5 }).readout, /两种方案持平/);
});

test("6.1 the same-loss challenger has lower upfront compute but a steeper inference cost", () => {
  const id = "6.1-overtrain";
  const start = run(id, { traffic: 0 }), busy = run(id, { traffic: 20 });
  assert.match(start.readout, /对手少用/);
  assert.match(busy.readout, /你的方案少用/);
  const [other, mine] = start.panels[1].series.map(s => s.points.map(point => point[1]));
  const extra = mine[0] - other[0];
  const saving = (other[1] - other[0] - (mine[1] - mine[0])) / 30;
  assert.ok(extra > 0 && saving > 0);
  assert.equal((extra / saving).toFixed(2), "11.41");
  assert.match(start.explanation, /11\.41T token/);
  assert.match(run(id, { logN: 11.245, logD: 11.475, traffic: 30 }).explanation, /无法反超/);
});

test("7.1 fixing the draw isolates the effect of temperature after truncation", () => {
  const warm = run("7.1"), hot = run("7.1", { T: 1.6 });
  assert.match(warm.readout, /top-p 从 24 个词里抽到「山顶的月亮」/);
  assert.match(hot.readout, /top-p 从 24,636 个词里抽到「目录页」/);
  assert.match(hot.explanation, /尾部占 34\.9%/);
  const first = run("7.1", { T: 1.6, draw: 0 });
  assert.equal(first.readout.match(/「星星」/g)?.length, 3);
  assert.equal(first.explanation, hot.explanation);
});

test("7.5 repairs, new errors and the price of a round all count toward stopping", () => {
  const id = "7.5-stopping";
  const zero = run(id), third = run(id, { rounds: 3 });
  assert.match(zero.readout, /修回 120\.0 题，改错 24\.0 题.*净赚 91\.0 分/);
  assert.match(third.readout, /74\.3%.*净亏 7\.7 分/);
  assert.equal(third.panels[0].point.y.toFixed(1), "728.0");
  assert.match(run(id, { initial: .95 }).readout, /修回 15\.0 题，改错 38\.0 题.*净亏 28\.0 分/);
  assert.match(run(id, { corrupt: 0 }).explanation, /检查 7 轮/);
  const last = run(id, { rounds: 20 });
  assert.match(last.panels[1].title, /回看第 20 轮/);
  assert.doesNotMatch(last.panels[1].svg, /data-next-round/);
});

test("teaching presets use declared controls and produce finite mobile and desktop figures", () => {
  for (const id of ["2.5", "5.6-fusion-budget", "6.1-overtrain", "7.1", "7.5-stopping"]) {
    const lab = labDefinitions[id];
    for (const { values } of lab.presets) {
      for (const [key, value] of Object.entries(values)) {
        const control = lab.controls.find(c => c.key === key);
        assert.ok(control, id + " " + key);
        if (control.options) assert.ok(control.options.some(o => o.value === value));
        else assert.ok(control.min <= value && value <= control.max);
      }
      const model = run(id, values);
      for (const width of [248, 696]) {
        const svg = drawModel(model, width, id);
        assert.match(svg, /role="img"/);
        assert.doesNotMatch(svg + model.readout + model.explanation, /NaN|undefined|Infinity/);
      }
    }
  }
});
