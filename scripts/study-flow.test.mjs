import assert from "node:assert/strict";
import { test } from "node:test";
import { learningOrder } from "./curriculum.mjs";
import { prerequisites } from "./tech-map.mjs";
import { readings } from "./research.mjs";
import { lessonPage, primerPage, researchPage } from "./pages.mjs";
import { predict, kvBytes } from "../web/primer-model.mjs";

test("the ticket example separates attention, action probability and the training loss", () => {
  const m = predict(2, -1.5, 2);
  assert.equal((m.weight * 100).toFixed(1), "67.0");
  assert.equal((m.probability * 100).toFixed(1), "38.2");
  assert.equal((m.after * 100).toFixed(1), "68.0");
  assert.ok(m.nextLoss < m.loss && m.otherAfter < m.other);
  assert.ok(m.otherAfter > 0.5 && predict(2, -1.5, 6).otherAfter < 0.5);
  for (let i = 1; i <= 60; i++) {
    const current = predict(2, -1.5, i / 10);
    const previous = predict(2, -1.5, (i - 1) / 10);
    assert.ok(current.after > previous.after && current.otherAfter < previous.otherAfter);
  }
  assert.equal(kvBytes(8192, 8), 2 ** 30);
  assert.equal(kvBytes(16384, 4), kvBytes(8192, 8));
  for (const x of [0, 1, 2, 4]) for (const b of [-4, 0, 4]) {
    const result = predict(x, b, 0);
    const gradient = (predict(x, b + 1e-5, 0).loss - predict(x, b - 1e-5, 0).loss) / 2e-5;
    assert.ok(Math.abs(gradient - (result.probability - 1)) < 1e-8);
    assert.equal(result.nextLoss, result.loss);
  }
  assert.match(primerPage(), /38.2%/);
});

test("the full route introduces each prerequisite before the lesson that uses it", () => {
  const learned = new Set();
  for (const { id } of learningOrder) {
    for (const edge of prerequisites[id]) {
      const previous = edge.replace(/^~/, "");
      assert.ok(learned.has(previous), `${id} comes before ${previous}`);
    }
    learned.add(id);
  }
});

test("lesson navigation follows the same order as the roadmap, including across modules", () => {
  for (const [index, lesson] of learningOrder.entries()) {
    const html = lessonPage(lesson, { parts: [], labs: [], intro: "" });
    const links = html.split('class="lesson-sequence"')[1].split("</nav>")[0];
    const expected = [learningOrder[index - 1]?.url, learningOrder[index + 1]?.url].filter(Boolean);
    assert.deepEqual(Array.from(links.matchAll(/href="([^"]+)"/g), m => m[1]), expected);
  }
});

test("each paper reading has a stable anchor, a primary source and reachable lessons", () => {
  const html = researchPage();
  const ids = new Set(readings.map(item => item.id));
  assert.equal(ids.size, readings.length);
  for (const item of readings) {
    assert.ok(html.includes('id="' + item.id + '"'));
    assert.ok(item.refs.length && item.refs.every(([id]) => html.includes("https://arxiv.org/abs/" + id)));
    assert.ok(item.lessons.length && item.lessons.every(id => learningOrder.some(lesson => lesson.id === id)));
  }
});
