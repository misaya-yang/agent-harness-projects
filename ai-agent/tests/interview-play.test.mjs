import assert from "node:assert/strict";
import { it } from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const load = async file => {
  const code = ts.transpileModule(read(file), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  return import("data:text/javascript," + encodeURIComponent(code));
};
const { previewPatch, reserveRefund, recallAfterCleanup, resumeApproval, weeklyReport } =
  await load("src/modules/interview-play.ts");
const { schedule, readTrip, planTrip, reportRun } = await load("src/modules/night-model.ts");
const { reviewCategories } = await load("src/review-catalog.ts");

it("offers a distinct, readable transfer problem and a model explanation on all 137 interview cards", () => {
  const examples = new Set();
  const prompts = new Set();
  for (const { slug, questions } of reviewCategories) {
    const source = read("agent-applications/" + slug + ".html");
    assert.equal(source.match(/ data-case-topic>/g)?.length, 1, slug);
    assert.match(source, /<section id="scene" class="qa-scene" aria-labelledby="scene-title">/);
    assert.match(source, /<div data-case-play><p>[^<]+<\/p><\/div>/);
    const cards = source.split('<details class="atlas-topic">').slice(1);
    assert.equal(cards.length, questions, slug);
    for (const card of cards) {
      const item = card.match(/<details class="qa-retell"><summary><span class="qa-tag">换个场景<\/span>(.+?)<\/summary><p>(.+?)<\/p><\/details>/);
      assert.ok(item, slug);
      assert.equal(card.match(/class="qa-retell"/g)?.length, 1);
      assert.ok(card.indexOf('class="qa-follow"') < item.index);
      const [, prompt, answer] = item;
      assert.ok(!prompts.has(prompt) && !examples.has(answer), prompt);
      prompts.add(prompt);
      examples.add(answer);
    }
    const links = source.split('id="scene"')[1].split("</section>")[0];
    for (const [, course, anchor] of links.matchAll(/href="\/([\w-]+)#([\w-]+)"/g)) {
      assert.ok(read(course + ".html").includes('id="' + anchor + '"'), slug + " " + anchor);
    }
  }
  assert.equal(prompts.size, 137);
});

it("previews an actual stale line and refuses both ambiguous and missing old text", () => {
  const stale = previewPatch(0, 0);
  assert.equal(stale.before[stale.target], "fare = 2");
  assert.equal(stale.after.filter(l => l.startsWith("last_bus")).length, 3);
  const located = previewPatch(0, 1);
  assert.equal(located.target + 49, 51);
  assert.equal(located.after[1], "fare = 2");
  for (const change of [0, 1, 2]) {
    for (const policy of [1, 2]) {
      const run = previewPatch(change, policy);
      assert.equal(run.matches.length, [1, 2, 0][change]);
      if (change || policy === 2) assert.deepEqual(run.after, run.before);
    }
  }
});

it("separates duplicates from competing refunds over all slider values", () => {
  for (let amount = 10; amount <= 100; amount += 10) {
    const replay = reserveRefund(amount, true, 1);
    assert.equal(replay.total, 80);
    assert.equal(replay.duplicate, true);
    const distinct = reserveRefund(amount, false, 1);
    assert.equal(distinct.total, 80 + amount);
    assert.equal(distinct.excess, Math.max(0, amount - 20));
    const guarded = reserveRefund(amount, false, 2);
    assert.equal(guarded.total, amount > 20 ? 80 : 80 + amount);
    assert.equal(guarded.excess, 0);
    assert.equal(guarded.rejected, amount > 20);
  }
  assert.equal(reserveRefund(10, true, 0).total, 160);
});

it("distinguishes an instant cache miss from durable cleanup under all 16 deletion plans", () => {
  for (let mask = 0; mask < 16; mask++) {
    const removed = [1, 2, 4, 8].map(bit => Boolean(bit & mask));
    const trace = recallAfterCleanup(removed);
    assert.equal(trace.now.length, removed.slice(0, 3).filter(item => !item).length);
    assert.equal(trace.tomorrow.length === 0, mask === 15);
    assert.equal(trace.tomorrow.includes("后台写回的偏好"), removed[0] && !removed[3]);
  }
});

it("the interview and observation lesson share the same deadline and source for the handoff", () => {
  const scene = read("src/modules/interview-scenes.ts");
  assert.match(scene, /from "\.\/night-model"/);
  assert.match(scene, /schedule\(0, readSlider/);
  assert.match(scene, /reportRun\(selected, true, detailed\)/);
  assert.deepEqual([0, 1, 2, 3, 4].map(delay => schedule(0, delay, false).finish), [5, 5, 6, 7, 8]);
  const { selected } = planTrip(readTrip(new URLSearchParams()));
  const handoff = reportRun(selected, true, true);
  const noTime = handoff.evidence.slice(handoff.evidence.indexOf(selected.name));
  assert.match(handoff.evidence, /20:00–22:00/);
  assert.match(noTime, /月湖云量 15%.*第 14 页/);
  assert.doesNotMatch(noTime, /20:00/);
});

it("resuming a simulated approval re-enters the node whichever decision returns", () => {
  assert.deepEqual([0, 1, 2].map(decision => resumeApproval(false, decision).letters), [1, 2, 2]);
  assert.deepEqual([0, 1, 2].map(decision => resumeApproval(true, decision).letters), [0, 1, 0]);
});

it("events, unique tickets and seven-day coverage keep different numerators", () => {
  assert.equal(weeklyReport(0, 8).value, "1.2 次 / 单");
  assert.equal(weeklyReport(1, 8).value, "90%");
  assert.equal(weeklyReport(2, 8).value, "82%");
  for (let n = 0; n <= 90; n++) {
    assert.equal(weeklyReport(0, n).numerator, 120);
    assert.equal(weeklyReport(1, n).numerator, 90);
    assert.equal(weeklyReport(2, n).numerator, 90 - n);
  }
});
