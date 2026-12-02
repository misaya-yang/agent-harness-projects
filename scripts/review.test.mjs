import { test } from "node:test";
import assert from "node:assert/strict";
import { labDefinitions } from "./lesson-labs.mjs";
import { reviewDeck, reviewPage, allPaths } from "./pages.mjs";
import { buildQueue, grade, intervals, nextStreak, summarize } from "../web/review-schedule.mjs";

test("review deck holds every lab check plus answered self-test questions, linked back", () => {
  const deck = reviewDeck();
  const labs = deck.filter(card => card.kind === "lab");
  const quiz = deck.filter(card => card.kind === "selftest");
  assert.equal(labs.length, Object.keys(labDefinitions).length);
  assert.ok(quiz.length >= 60, "answered self-test questions become cards");
  assert.equal(new Set(deck.map(card => card.id)).size, deck.length);
  for (const card of labs) assert.match(card.url, /^\/lessons\/\d+-\d+\.html#lab-[\w-]+$/);
  for (const card of quiz) {
    assert.match(card.url, /^\/lessons\/\d+-\d+\.html#section-\d+$/);
    assert.doesNotMatch(card.q + card.a, /\*\*答\*\*|\$[^$]+\$/, "markdown and math are rendered at build time");
  }
  for (const card of deck) assert.ok(card.q && card.a && card.lab);
  assert.ok(allPaths.includes("/review.html"));
  const html = reviewPage();
  assert.match(html, /id="review-deck"/);
  const json = html.match(/<script type="application\/json" id="review-deck">([\s\S]*?)<\/script>/)[1];
  assert.doesNotMatch(json, /<\//, "embedded JSON must not close the script element");
  assert.equal(JSON.parse(json).length, deck.length);
});

test("Leitner grading climbs one box per recall and resets on a miss", () => {
  let state = grade(undefined, true, 100);
  assert.deepEqual([state.box, state.due, state.first], [1, 101, 100]);
  for (let i = 2; i <= 5; i++) {
    state = grade(state, true, state.due);
    assert.equal(state.box, i);
    assert.equal(state.due - state.last, intervals[i - 1]);
  }
  state = grade(state, true, state.due);
  assert.equal(state.box, 5, "box 5 is the ceiling");
  state = grade(state, false, 200);
  assert.deepEqual([state.box, state.due, state.seen, state.first], [1, 200, 7, 100]);
});

test("queue puts due cards first, caps new cards per day and respects scope", () => {
  const deck = Array.from({ length: 20 }, (_, i) => ({ id: "c" + i, lesson: i < 10 ? "1.0" : "2.0" }));
  const states = { c3: { box: 2, due: 50, first: 40 }, c4: { box: 1, due: 49, first: 40 }, c5: { box: 3, due: 60, first: 40 } };
  const queue = buildQueue(deck, states, { today: 50, newLimit: 3 });
  assert.deepEqual(queue.map(card => card.id), ["c4", "c3", "c0", "c1", "c2"]);
  const todayStates = { ...states, c0: { box: 1, due: 51, first: 50 }, c1: { box: 1, due: 51, first: 50 } };
  assert.equal(buildQueue(deck, todayStates, { today: 50, newLimit: 3 }).filter(card => !todayStates[card.id]).length, 1);
  const scoped = buildQueue(deck, {}, { today: 50, scope: new Set(["2.0"]), newLimit: 5 });
  assert.ok(scoped.every(card => card.lesson === "2.0"));
  const { boxes, fresh, mastered } = summarize(deck, states);
  assert.deepEqual([boxes, fresh, mastered], [[1, 1, 1, 0, 0], 17, 0]);
});

test("streak continues only across consecutive days", () => {
  assert.deepEqual(nextStreak(undefined, 10), { days: 1, last: 10 });
  assert.deepEqual(nextStreak({ days: 4, last: 9 }, 10), { days: 5, last: 10 });
  assert.deepEqual(nextStreak({ days: 4, last: 10 }, 10), { days: 4, last: 10 });
  assert.deepEqual(nextStreak({ days: 4, last: 7 }, 10), { days: 1, last: 10 });
});
