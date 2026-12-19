import test from "node:test";
import assert from "node:assert/strict";
import { available, lessonById } from "./curriculum.mjs";
import { renderMarkdown } from "./markdown.mjs";
import { lessonPage } from "./pages.mjs";
import { terms } from "./concept-notes.mjs";
import { compareWindow, regimes } from "../web/paired-study.mjs";

test("the static lesson follows the manuscript, with code open and definitions outside the prose", () => {
  for (const [, target] of terms) assert.ok(lessonById.has(target), target);
  for (const lesson of available) {
    const rendered = renderMarkdown(lesson.body, { id: lesson.id });
    const html = lessonPage(lesson, rendered);
    const anchors = [...html.matchAll(/data-part="([^"]+)"/g)].map(m => m[1]);
    const ids = rendered.parts.map(part => part.id);
    assert.deepEqual(anchors.slice(1, ids.length + 1), ids, lesson.id);
    assert.doesNotMatch(html, /<details(?! open)[^>]*class="lesson-supplement/);
    assert.doesNotMatch(html, /<(?:section|details)[^>]*hidden[^>]*data-part=/);
    const calls = [...html.matchAll(/class="concept-word" popovertarget="([^"]+)"/g)].map(m => m[1]);
    const targets = [...html.matchAll(/<aside popover id="([^"]+)"/g)].map(m => m[1]);
    assert.ok(calls.length && calls.length <= 10, lesson.id);
    assert.deepEqual(calls, targets, lesson.id);
    assert.equal(new Set(calls).size, calls.length, lesson.id);
    for (const [block] of html.matchAll(/<(a|pre|code|h[1-6])\b[^>]*>[\s\S]*?<\/\1>/g)) {
      assert.ok(!block.includes('class="concept-word"'), lesson.id);
    }
    // Links from pre-existing bookmarks survive a change to a practice heading.
    if (lesson.id === "2.1") assert.match(html, /id="section-5-note-4"/);
  }
});

test("a zero gain on one item cannot hide a regression on another", () => {
  // Four disjoint subsets of the same 169 tasks, in the order used by the legend.
  const expected = [[34, 5, 38, 92], [20, 9, 67, 73], [9, 10, 92, 58]];
  assert.equal(regimes.length, expected.length);
  regimes.forEach((row, i) => {
    const html = compareWindow(row);
    const counts = [...html.matchAll(/<dd>(\d+)<\/dd>/g)].map(m => Number(m[1]));
    assert.deepEqual(counts, expected[i], row.window);
    assert.equal(counts[1] + counts[2], row.before);
    assert.equal(counts[0] + counts[2], row.after);
    assert.equal((html.match(/M\d+ /g) ?? []).length, 169);
    assert.ok(html.includes(((row.after - row.before) / 169 * 100).toFixed(1) + " 个百分点"));
  });
});
