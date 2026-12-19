import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
// The site also runs on Node 22 releases without native TypeScript loading.
const source = ts.transpileModule(read("src/modules/night-model.ts"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { readTrip, tripQuery, clock, planTrip, schedule, traceAt, reportRun } =
  await import("data:text/javascript," + encodeURIComponent(source));
const start = readTrip(new URLSearchParams());

it("explains which leg rules a site out and how the half-hour extension changes the choice", () => {
  const { routes, feasible } = planTrip(start);
  assert.deepEqual(feasible.map(site => site.name), ["月湖"]);
  assert.equal(routes[0].issue, "得提前 50 分钟离开");
  assert.equal(routes[1].wait, 10);
  assert.equal(routes[1].margin, 10);
  assert.equal(routes[2].issue, "到家晚 20 分钟");
  const later = { ...start, home: 23 * 60 };
  assert.deepEqual(planTrip(later).feasible.map(site => site.margin), [40, 10]);
  assert.match(planTrip(later).reason, /多留 30 分钟/);
  assert.match(planTrip({ ...later, place: "pier" }).reason, /少 7 个百分点/);
  assert.equal(planTrip({ ...start, reserve: 15 }).feasible.length, 0);
  assert.equal(planTrip({ ...start, reserve: 15, stay: 1230 }).feasible[0].name, "北山");
  assert.equal(planTrip({ ...later, reserve: 15 }).feasible[0].name, "月湖");
});

it("replays all 24 site and time combinations from a travel note, using only known options", () => {
  for (const place of ["peak", "lake", "pier"]) {
    for (const home of [1350, 1380]) for (const stay of [1230, 1290]) for (const reserve of [0, 15]) {
      const options = { place, home, stay, reserve };
      const replay = readTrip(tripQuery(options));
      assert.deepEqual(replay, options);
      const { selected, reason } = planTrip(replay);
      assert.equal(selected.feasible, selected.leave >= stay && selected.arrive + reserve <= home);
      assert.doesNotMatch(reason, /-\d|undefined/);
    }
  }
  assert.deepEqual(readTrip(new URLSearchParams("place=constructor&stay=any&reserve=-15&home=noon")), start);
});

it("honours prerequisites and reveals tool results only after the corresponding call finishes", () => {
  const route = planTrip(start).selected;
  const simultaneous = schedule(0, 0, false);
  const dependent = schedule(0, 0, true);
  assert.equal(simultaneous.finish, 5);
  assert.deepEqual(dependent, schedule(0, 4, false));
  assert.equal(dependent.finish, 8);
  assert.equal(traceAt(simultaneous, 3, route).merge, "等云量");
  assert.equal(traceAt(dependent, 3, route).bus, "还未查询");
  for (let a = 0; a <= 3; a++) for (let b = 0; b <= 4; b++) {
    const run = schedule(a, b, false);
    assert.equal(run.finish, Math.max(a + 4, b + 3) + 1);
    for (let t = 0; t <= run.finish; t++) {
      const trace = traceAt(run, t, route);
      assert.equal(trace.cloud.includes("15%"), t >= a + 4);
      assert.equal(trace.bus.includes("22:20"), t >= b + 3);
      assert.equal(trace.merge.includes("可行"), t === run.finish);
      assert.equal(trace.merge.includes("合并"), t === run.merge);
    }
  }
});

it("charges both transfers, checks the supporting excerpt and preserves a veto from the timetable", () => {
  const { routes, selected } = planTrip(start);
  const solo = reportRun(selected, false, false);
  const missing = reportRun(selected, true, false);
  const cited = reportRun(selected, true, true);
  assert.equal(solo.finish, 7);
  assert.equal(cited.finish, 9);
  assert.equal(cited.evidence, solo.evidence);
  assert.match(cited.evidence, /月湖云量 15%.*第 14 页/);
  assert.match(missing.verdict, /还得追问/);
  assert.match(reportRun(routes[2], true, true).verdict, /晚 20 分钟/);
});

it("keeps all four steps, route numbers, internal links and static controls usable without a backend", () => {
  const html = read("night.html");
  assert.deepEqual([...html.matchAll(/<section id="(\w+)"/g)].map(m => m[1]), ["map", "timing", "delegate", "memory"]);
  assert.doesNotMatch(html, /<button(?![^>]*\btype="button")/);
  for (const site of planTrip(start).routes) {
    assert.ok(html.includes(`data-route="${site.id}"`));
    assert.ok(html.includes(`云量 ${site.cloud}%<small>${clock(site.leave)} 发车 · ${clock(site.arrive)} 到家`));
  }
  for (const [, route, hash] of html.matchAll(/href="(\/[\w/-]+)?#([\w-]+)"/g)) {
    assert.ok((route ? read(route.slice(1) + ".html") : html).includes(`id="${hash}"`), route + "#" + hash);
  }
});
