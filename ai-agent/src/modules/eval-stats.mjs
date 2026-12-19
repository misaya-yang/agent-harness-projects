// Pure, DOM-free evaluation statistics shared by ai-agent/src/topics/eval.ts
// and the Node.js CLI provenance reporter under harness-lab/.

const Z_A = 1.96;
const Z_B = 0.8416;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/**
 * Standard normal CDF using Abramowitz–Stegun 7.1.26 approximation (max error ~1e-7).
 * @param {number} z
 * @returns {number}
 */
export function phi(z) {
  const t = 1 / (1 + (0.3275911 * Math.abs(z)) / Math.SQRT2);
  const poly =
    t *
    (0.254829592 +
      t *
        (-0.284496736 +
          t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/**
 * Two-sided p-value from a standard normal z-score.
 * @param {number} z
 * @returns {number}
 */
export function twoSided(z) {
  return 2 * (1 - phi(Math.abs(z)));
}

/**
 * Probability of at least one success in k independent trials, averaged across per-task probabilities.
 * @param {number[]} probs Per-task single-trial success probabilities in [0, 1].
 * @param {number} k Number of trials.
 * @returns {number}
 */
export function passAtK(probs, k) {
  if (!probs.length) return NaN;
  return 1 - probs.reduce((sum, p) => sum + (1 - p) ** k, 0) / probs.length;
}

/**
 * Probability of all k independent trials succeeding, averaged across per-task probabilities (pass^k).
 * @param {number[]} probs Per-task single-trial success probabilities in [0, 1].
 * @param {number} k Number of trials.
 * @returns {number}
 */
export function passHatK(probs, k) {
  if (!probs.length) return NaN;
  return probs.reduce((sum, p) => sum + p ** k, 0) / probs.length;
}

/**
 * Exact two-sided binomial p-value for McNemar discordant counts (b, c).
 * @param {number} b Count where baseline/A passed and candidate/B failed.
 * @param {number} c Count where baseline/A failed and candidate/B passed.
 * @returns {number}
 */
export function exactPairP(b, c) {
  const m = b + c;
  let term = 2 ** -m;
  let sum = term;
  for (let i = 1; i <= Math.min(b, c); i++) {
    term *= (m - i + 1) / i;
    sum += term;
  }
  return Math.min(1, 2 * sum);
}

/**
 * Paired (exact binomial for m < 25, McNemar normal approximation for m >= 25)
 * and unpaired two-proportion comparison.
 * @param {number} n Total number of paired tasks.
 * @param {number} pa Pass rate of harness A (baseline/old).
 * @param {number} pb Pass rate of harness B (candidate/new).
 * @param {number} d Target discordant rate (b + c) / n.
 */
export function compare(n, pa, pb, d) {
  const oldPass = Math.round(n * pa);
  const newPass = Math.round(n * pb);
  const net = newPass - oldPass;
  const delta = net / n;
  const pbar = (oldPass + newPass) / (2 * n);
  const seU = Math.sqrt((pbar * (1 - pbar) * 2) / n);
  const zU = seU > 0 ? delta / seU : 0;
  // b + c is closest feasible integer to d*n while keeping c - b = net and all cells non-negative.
  const b = clamp(
    Math.round((d * n - net) / 2),
    Math.max(0, -net),
    Math.min(oldPass, n - newPass),
  );
  const c = b + net;
  const both = oldPass - b;
  const neither = n - oldPass - c;
  const m = b + c;
  const psi = m / n;
  const zP = m > 0 ? (c - b) / Math.sqrt(m) : 0;
  const exact = m < 25;
  const nU = delta
    ? Math.ceil(((Z_A + Z_B) ** 2 * 2 * pbar * (1 - pbar)) / delta ** 2)
    : Infinity;
  const nP = delta
    ? Math.ceil(
        (Z_A * Math.sqrt(psi) + Z_B * Math.sqrt(psi - delta ** 2)) ** 2 /
          delta ** 2,
      )
    : Infinity;
  return {
    delta,
    zU,
    pU: twoSided(zU),
    zP,
    pP: exact ? exactPairP(b, c) : twoSided(zP),
    exact,
    b,
    c,
    both,
    neither,
    nU,
    nP,
    psi,
  };
}

/**
 * Paired comparison directly from overlapping per-task boolean outcomes.
 * Delegates to `compare` so p-value and sample-size formulas match eval.ts identically.
 * @param {Array<{ aPassed: boolean, bPassed: boolean }>} pairs
 */
export function comparePairedOutcomes(pairs) {
  const n = pairs.length;
  if (n === 0) {
    return null;
  }
  let both = 0;
  let b = 0;
  let c = 0;
  let neither = 0;
  for (const { aPassed, bPassed } of pairs) {
    if (aPassed && bPassed) both++;
    else if (aPassed && !bPassed) b++;
    else if (!aPassed && bPassed) c++;
    else neither++;
  }
  const pa = (both + b) / n;
  const pb = (both + c) / n;
  const d = (b + c) / n;
  const result = compare(n, pa, pb, d);
  return { n, pa, pb, ...result };
}
