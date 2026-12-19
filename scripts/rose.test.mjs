import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { transformFlow } from "../web/rose/transport.mjs";
import { roseContent, roseOutline } from "./rose.mjs";
import { atlasOrigin } from "./atlas-links.mjs";
import {
  parseFlow,
  position,
  coordinates,
  halfway,
  score,
  progressAt,
  traceable,
  closestStar,
  nextStar,
  FIRST_STAR,
  STEPS,
} from "../web/rose/flow.mjs";
const file = Uint8Array.from(readFileSync(new URL("../web/assets/rose-flow.bin", import.meta.url)));
const data = parseFlow(file.buffer);

test("the smaller download reproduces every position and color byte for byte", async () => {
  const compressed = gzipSync(transformFlow(file), { level: 9 });
  assert.ok(compressed.length < file.length * .7);
  const decoded = new Response(compressed).body.pipeThrough(new DecompressionStream("gzip"));
  const planes = new Uint8Array(await new Response(decoded).arrayBuffer());
  assert.deepEqual(transformFlow(planes, true), file);
  assert.throws(() => transformFlow(planes.subarray(0, 16), true), /Invalid flow/);
});

test("The offline points reproduce the one-step centroid stored in the binary", () => {
  const target = readFileSync(new URL("./rose/target.csv.gz", import.meta.url));
  const rows = gunzipSync(target).toString().trim().split("\n");
  assert.equal(rows.length, 12500);
  let x = 0, y = 0;
  for (const row of rows) {
    const [i, j] = row.split(",").map(Number);
    x += 550 + 598 * i / 1358;
    y += 2 + 517 * j / 1159;
  }
  assert.deepEqual(data.center, [Math.fround(x / rows.length), Math.fround(y / rows.length)]);
  for (const size of [0, 16, file.length - 1]) {
    assert.throws(() => parseFlow(file.slice(0, size).buffer), /Invalid flow/);
  }
});

test("1, 4 and 16 steps share noise, reach finite points, and agree with the first analytical update", () => {
  assert.equal(data.n, 12600);
  for (const n of STEPS) {
    assert.equal(data.paths[n][0], data.paths[1][0]);
    assert.equal(progressAt(0, n).time, 1);
    assert.equal(progressAt(1, n).time, 0);
    assert.ok(Math.abs(progressAt(halfway(n), n).time - 0.5) < 1e-12);
    const h = 1 - (1 - 1 / n) ** 2;
    for (let i = 0; i < data.n; i++) {
      for (let k = 0; k <= n; k++) {
        const [x, y] = position(data, i, k / n, n);
        assert.ok(Number.isFinite(x + y));
        if (k === 0) continue;
        assert.ok(progressAt(k / n, n).time < progressAt((k - 1) / n, n).time);
        if (k === 1) {
          const src = position(data, i, 0, n);
          for (const axis of [0, 1])
            assert.ok(
              Math.abs(
                [x, y][axis] - (src[axis] * (1 - h) + data.center[axis] * h),
              ) < 0.034,
            );
        }
      }
    }
  }
});
test("One Euler step collapses to the target mean; the two finer solves differ", () => {
  assert.ok(data.center[0] > 800 && data.center[0] < 860);
  const endpoints = new Set();
  let moves = 0;
  for (let i = 0; i < data.n; i++) {
    const end = position(data, i, 1, 16),
      four = position(data, i, 1, 4);
    assert.deepEqual(position(data, i, 1, 1), data.center);
    endpoints.add(end.map(Math.round).join("/"));
    if (Math.hypot(end[0] - four[0], end[1] - four[1]) > 10) moves++;
  }
  assert.ok(endpoints.size > 2000);
  assert.ok(moves > data.n * 0.6);
});
test("Camera and selected paths retain an on-canvas start and endpoint", () => {
  assert.ok(traceable(data, FIRST_STAR));
  assert.equal(traceable(data, -1), false);
  for (let i = 0; i < data.n; i++) {
    const star = nextStar(data, i, 1);
    assert.ok(traceable(data, star));
    if (traceable(data, i)) assert.equal(nextStar(data, star, -1), i);
  }
  for (const [x, y] of [
    [579, 262],
    [661, 140],
    [167, 251],
  ])
    assert.ok(traceable(data, closestStar(data, x, y, 0.89, 16)));
});
test("The static lesson contains the plotted readouts, links, and outline before JS loads", () => {
  const lesson = roseContent();
  assert.match(lesson, /<main id="main"/);
  assert.match(lesson, /<svg class="rose-still"/);
  assert.match(lesson, /<strong data-start>\(56, 158\)/);
  assert.match(lesson, /<strong data-here>\(659, 141\)/);
  assert.match(lesson, /<strong data-end>\(666, 140\)/);
  for (const n of STEPS) {
    const end = coordinates(position(data, FIRST_STAR, 1, n));
    assert.ok(lesson.includes(n + " 步到达 " + end));
  }
  for (const [, id] of roseOutline().matchAll(/href="#([a-z]+)"/g)) {
    assert.ok(lesson.includes('<section id="' + id + '">'));
  }
  assert.ok(lesson.includes('href="/lessons/4-2.html#section-2"'));
  assert.ok(lesson.includes('href="' + atlasOrigin + '/night#map"'));
});

test("The best squared-error prediction follows the sample proportion", () => {
  assert.equal(score(1, 3), 3);
  assert.equal(score(2, 3), 4);
  assert.equal(score(0, 3), 4);
  for (let count = 0; count <= 4; count++)
    for (let v = -2; v <= 2; v += 0.5)
      assert.ok(score(v, count) >= score(count - 2, count));
});
