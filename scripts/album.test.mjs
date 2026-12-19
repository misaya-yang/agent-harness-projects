import { test } from "node:test";
import assert from "node:assert/strict";
import { albumContent, albumOutline } from "./album.mjs";
import { photos, summer, rankPhotos, originalAngle, summerNight, angleAt, formatScore, diagram } from "../web/album-model.mjs";
import { listenExample } from "../web/audio-demo.mjs";

const [lake, pines] = photos;

test("album has static routes, original ordering, and reproducible per-query rankings", () => {
  const html = albumContent();
  for (const [, anchor] of albumOutline().matchAll(/href="#([^"]+)"/g)) {
    assert.ok(html.includes(`id="${anchor}"`));
  }
  const firstScores = [...html.matchAll(/<b>([\d.]+)<\/b>/g)].map(m => m[1]);
  assert.deepEqual(firstScores, ["0.87", "0.62", "0.41"]);
  assert.deepEqual(firstScores, rankPhotos(lake).map(row => formatScore(row.score)));
  for (const query of photos) {
    assert.ok(html.includes(`/assets/preview-${query.id}.webp`));
    assert.ok(!html.includes(`/assets/night-${query.id}.webp`));
    const rows = rankPhotos(query);
    assert.equal(rows[0].photo, query);
    for (const { photo, score } of rows) {
      // Independent Cartesian dot product of the two declared unit vectors.
      const a = query.text * Math.PI / 180, b = photo.image * Math.PI / 180;
      assert.ok(Math.abs(score - Math.cos(a) * Math.cos(b) - Math.sin(a) * Math.sin(b)) < 1e-12);
    }
  }
});

test("angle drives the visible score, and length flips only the dot-product ranking", () => {
  assert.equal(angleAt(1, 0), 0);
  assert.equal(angleAt(1, -1), 45);
  assert.equal(angleAt(0, -1), 90);
  assert.equal(angleAt(-1, 0), 180);
  const angle = originalAngle(lake, pines);
  assert.equal(rankPhotos(lake, pines, angle, 1.4, "dot")[0].photo, lake);
  assert.equal(rankPhotos(lake, pines, angle, 1.45, "dot")[0].photo, pines);
  assert.equal(rankPhotos(lake, pines, angle, 2, "cosine")[0].photo, lake);
  let last = Infinity;
  for (let a = 0; a <= 180; a++) {
    const row = rankPhotos(lake, pines, a, 1.5).find(item => item.photo === pines);
    assert.ok(row.score < last);
    assert.equal(row.dot, row.score * 1.5);
    assert.doesNotMatch(diagram(a, 1.5), /NaN|Infinity/);
    last = row.score;
  }
});

test("summer and the CLIP row agree on the tie; both labels change only the target", () => {
  const rows = rankPhotos(summer);
  assert.equal(rows[0].score, rows[1].score);
  assert.equal(rows[1].photo, pines);
  const one = summerNight(false), both = summerNight(true);
  const sum = (xs, field) => xs.reduce((total,x) => total + x[field], 0);
  for (const xs of [one, both]) {
    assert.equal(sum(xs, "target"), 1);
    assert.ok(Math.abs(sum(xs, "probability") - 1) < 1e-12);
    assert.ok(Math.abs(sum(xs, "gradient")) < 1e-12);
  }
  assert.equal(one[1].probability, both[1].probability);
  assert.equal((100 * one[1].probability).toFixed(1), "48.1");
  assert.ok(one[1].gradient > 0 && both[1].gradient < 0);
});

test("the audio demo preserves the individual errors and the two equivalent encodings", () => {
  for (const k of [3, 5, 9]) {
    let mse = Infinity;
    for (let layers = 1; layers <= 6; layers++) {
      const wave = listenExample(k, layers);
      assert.equal(wave.clean.length, 24000);
      assert.ok(wave.clean.some(x => Math.abs(x) > .5));
      assert.ok(wave.first.some(x => x !== 0));
      assert.ok(wave.mse > 0 && wave.mse < mse);
      assert.ok(wave.current.every((x,i) => Math.abs(x + wave.residual[i] - wave.clean[i]) < 1e-6));
      mse = wave.mse;
    }
  }
  assert.deepEqual(listenExample(3, 3).current, listenExample(9, 1).current);
});
