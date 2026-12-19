import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  phi,
  twoSided,
  passAtK,
  passHatK,
  exactPairP,
  compare,
  comparePairedOutcomes,
} from "../../ai-agent/src/modules/eval-stats.mjs";

describe("shared eval-stats module parity with ai-agent/src/topics/eval.ts", () => {
  it("computes standard normal CDF phi(z) accurately", () => {
    assert.ok(Math.abs(phi(0) - 0.5) < 1e-7);
    assert.ok(Math.abs(phi(1.95996398454) - 0.975) < 1e-6);
    assert.ok(Math.abs(phi(-1.95996398454) - 0.025) < 1e-6);
    assert.ok(Math.abs(twoSided(1.95996398454) - 0.05) < 1e-5);
  });

  it("computes pass@k and pass^k per-task before averaging", () => {
    // Matches eval.ts passLab when p = 0.7, spread = 0.2 -> ps = [0.9, 0.5], k = 3
    const ps = [0.9, 0.5];
    const expectedAt3 = 1 - (0.1 ** 3 + 0.5 ** 3) / 2;
    const expectedHat3 = (0.9 ** 3 + 0.5 ** 3) / 2;
    assert.ok(Math.abs(passAtK(ps, 3) - expectedAt3) < 1e-12);
    assert.ok(Math.abs(passHatK(ps, 3) - expectedHat3) < 1e-12);
    assert.ok(passAtK(ps, 3) > passHatK(ps, 3));
    assert.ok(passHatK(ps, 3) > 0.7 ** 3); // Jensen's inequality with heterogeneous difficulty
  });

  it("reproduces exact binomial and McNemar paired comparison from eval.ts", () => {
    // Exact case from ai-agent/tests/topics-play.test.mjs: n=200, pa=0.70, pb=0.72, d=0.02 vs d=0.32
    const exactCase = compare(200, 0.7, 0.72, 0.02);
    assert.equal(exactCase.c, 4);
    assert.equal(exactCase.b, 0);
    assert.equal(exactCase.exact, true);
    assert.equal(exactCase.pP, 0.125);
    assert.equal(exactPairP(0, 4), 0.125);

    const mcnemarCase = compare(200, 0.7, 0.72, 0.32);
    assert.equal(mcnemarCase.c, 34);
    assert.equal(mcnemarCase.b, 30);
    assert.equal(mcnemarCase.exact, false);
    assert.ok(mcnemarCase.pP > 0.6);
    assert.equal(exactCase.delta, mcnemarCase.delta);
  });

  it("computes identical paired comparison via comparePairedOutcomes", () => {
    const pairs = [
      ...Array.from({ length: 140 }, () => ({ aPassed: true, bPassed: true })),
      ...Array.from({ length: 4 }, () => ({ aPassed: false, bPassed: true })),
      ...Array.from({ length: 56 }, () => ({ aPassed: false, bPassed: false })),
    ];
    const direct = comparePairedOutcomes(pairs);
    const viaCompare = compare(200, 0.7, 0.72, 0.02);
    assert.equal(direct.n, 200);
    assert.equal(direct.both, viaCompare.both);
    assert.equal(direct.b, viaCompare.b);
    assert.equal(direct.c, viaCompare.c);
    assert.equal(direct.neither, viaCompare.neither);
    assert.equal(direct.pP, viaCompare.pP);
    assert.equal(direct.exact, viaCompare.exact);

    // Edge case: all tasks pass for both harnesses -> no NaN
    const allPass = comparePairedOutcomes([
      { aPassed: true, bPassed: true },
      { aPassed: true, bPassed: true },
    ]);
    assert.equal(allPass.zU, 0);
    assert.ok(Math.abs(allPass.pU - 1) < 1e-7);
    assert.equal(allPass.b, 0);
    assert.equal(allPass.c, 0);
  });
});
