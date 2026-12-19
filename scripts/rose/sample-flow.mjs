// Rebuild the optional asset with `node scripts/rose/sample-flow.mjs [output.bin]`.
// This is offline quadrature. The static site build only reads the shipped binary.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

// The selected prototype's 1358 x 1159 rose is represented by its 12,500 actual
// target points, so resampling needs neither the original 2 MB artwork nor a PNG
// decoder. Source cluster.png SHA-256:
// 535b11f7bca230e72cbc3304188ca5a23ef10f021ad1d3026ce7f3368d2cf974
// Each CSV row is x, y, blue-red, green, sum of red two pixels away in each
// cardinal direction. Scan the image interior (2 px inset) in row-major order,
// retaining green >= 93, > left/up and >= right/down. The first two columns
// define the distribution. The last three only control the rendered light.
const targets = new URL("./target.csv.gz", import.meta.url);
const centers = gunzipSync(readFileSync(targets)).toString().trim().split("\n").map(row => {
  const [i, j, tone, intensity, glow] = row.split(",").map(Number);
  return [550 + 598 * i / 1358, 2 + 517 * j / 1159, tone, intensity, glow / 1020];
});
let seed = 8142;
const rand = () =>
  ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) + 0.5) / 4294967296;
const n = centers.length,
  mx = 165,
  my = 262,
  sigma = 79;
const X = Float64Array.from(centers, (p) => p[0]),
  Y = Float64Array.from(centers, (p) => p[1]);
const mean = (arr) => arr.reduce((a, b) => a + b, 0) / n;
const ex = mean(X),
  ey = mean(Y);
const dx = new Float64Array(n),
  dy = new Float64Array(n);
const count = 12600,
  size = 2 + 2 * (4 + 16) + 2; // 16-bit x/y locations and four photometry bytes.
const raw = Buffer.alloc(16 + count * size * 2);
raw.writeUInt32LE(count, 0);
raw.writeFloatLE(ex, 4);
raw.writeFloatLE(ey, 8);
raw.writeUInt32LE(size, 12);
const startX = [],
  startY = [];
for (let p = 0; p < count; p++) {
  const radius = Math.sqrt(-2 * Math.log(rand())) * sigma,
    phase = rand() * Math.PI * 2;
  startX.push(mx + radius * Math.cos(phase));
  startY.push(my + radius * Math.sin(phase));
}
function pair(k, x, y) {
  raw.writeUInt16LE(Math.round((x + 512) * 32), k);
  raw.writeUInt16LE(Math.round((y + 512) * 32), k + 2);
}
for (let p = 0; p < count; p++) pair(16 + p * size * 2, startX[p], startY[p]);
for (const N of [4, 16]) {
  const ax = Float64Array.from(startX),
    ay = Float64Array.from(startY);
  const offset = 16 + 4 * (N === 4 ? 1 : 5);
  for (let m = 0; m < N; m++) {
    // s = 1 - t. Use more steps as t -> 0, where the posterior is narrow.
    const t = ((N - m) / N) ** 2,
      tNext = ((N - m - 1) / N) ** 2;
    const alpha = (t - tNext) / t;
    const scale = 0.5 / (sigma * t) ** 2;
    for (let k = 0; k < n; k++) {
      dx[k] = (1 - t) * X[k] + t * mx;
      dy[k] = (1 - t) * Y[k] + t * my;
    }
    for (let p = 0; p < count; p++) {
      const x = ax[p],
        y = ay[p];
      let xx = ex,
        yy = ey,
        nearest = 0;
      if (m) {
        // Posterior Eq. p(y | z_s) proportional to N(z_s ; (1-s) mu + s*y,(1-s)^2 sigma^2 I)
        let sumX = 0,
          sumY = 0,
          wSum = 0,
          low = Infinity;
        for (let k = 0; k < n; k++) {
          const a = dx[k] - x,
            b = dy[k] - y,
            d = (a * a + b * b) * scale;
          if (d < low) {
            low = d;
            nearest = k;
          }
          if (d > 38) continue;
          const weight = Math.exp(-d);
          sumX += weight * X[k];
          sumY += weight * Y[k];
          wSum += weight;
        }
        if (low > 10) {
          sumX = sumY = wSum = 0;
          for (let k = 0; k < n; k++) {
            const a = dx[k] - x,
              b = dy[k] - y,
              d = (a * a + b * b) * scale - low;
            if (d > 38) continue;
            const weight = Math.exp(-d);
            sumX += weight * X[k];
            sumY += weight * Y[k];
            wSum += weight;
          }
        }
        xx = sumX / wSum;
        yy = sumY / wSum;
      }
      ax[p] += alpha * (xx - x);
      ay[p] += alpha * (yy - y);
      const addr = p * size * 2 + offset + m * 4;
      pair(addr, ax[p], ay[p]);
      if (N === 16 && m === 15) {
        const [, , tone, lum, strength] = centers[nearest];
        raw[addr + 4] = Math.max(0, Math.min(255, 128 + tone * 3));
        raw[addr + 5] = lum;
        raw[addr + 6] = Math.round(strength * 255);
        raw[addr + 7] = Math.floor(rand() * 256);
      }
    }
  }
}
console.log(
  "Target atoms",
  n,
  "centroid",
  ex,
  ey,
  "noise samples",
  count,
  "bytes",
  raw.byteLength,
);
writeFileSync(process.argv[2] ?? new URL("../../web/assets/rose-flow.bin", import.meta.url), raw);
