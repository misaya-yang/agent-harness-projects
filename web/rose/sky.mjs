import { W, H, progressAt, position, closestStar, visibleCount } from "./flow.mjs";

// Precompute a point-spread function for each brightness band. Only data
// samples are rendered; the reference artwork is never pasted onto the plot.
function kernel(ink, level, light) {
  const k = document.createElement("canvas");
  const isBig = level > 4,
    glow = level > 6;
  const size = glow ? 104 : isBig ? 42 : 14;
  k.width = k.height = size;
  const c = k.getContext("2d"),
    image = c.createImageData(size, size);
  const colors = light
    ? [
        [98, 65, 138],
        [118, 81, 66],
        [54, 76, 125],
        [135, 78, 18],
      ]
    : [
        [204, 175, 255],
        [255, 198, 160],
        [243, 237, 255],
        [255, 194, 101],
      ];
  const tone = colors[ink];
  const width = [0.54, 0.75, 0.99, 1.21, 1.55, 1.99, 2.81, 3.6, 4.55][level];
  const brightness = [0.55, 0.78, 0.94, 0.97, 1, 1, 1, 1, 1][level];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const a = x - (size - 1) * 0.5,
        b = y - (size - 1) * 0.5,
        r2 = (a * a + b * b) / (width * width),
        p = (x + y * size) * 4;
      const core = Math.exp(-r2 * 0.65);
      const spikes = glow
        ? Math.exp(
            -Math.min(Math.abs(a), Math.abs(b)) * 0.96 - Math.sqrt(r2) * 0.44,
          ) * 0.78
        : 0;
      const amps =
        brightness *
        (core +
          (isBig ? 0.27 : 0.085) * Math.exp(-r2 * 0.085) +
          (glow ? 0.158 : 0) * Math.exp(-r2 * 0.014) +
          spikes);
      for (let j = 0; j < 3; j++)
        image.data[p + j] =
          tone[j] + (light ? 0 : (255 - tone[j]) * core * (glow ? 1 : 0.38));
      // Fade to transparent before the edge, especially where all samples
      // overlap at the one-step endpoint and the halo stands alone.
      const taper = glow ? Math.min(1, Math.max(0, (size / 2 - Math.hypot(a, b)) / 15)) : 1;
      image.data[p + 3] = 255 * Math.min(1, amps) * taper;
    }
  c.putImageData(image, 0, 0);
  return k;
}
function chartGeometry(canvas) {
  const width = canvas.clientWidth,
    height = canvas.clientHeight,
    small = width / height < 1.75;
  const scale = small
    ? Math.min(width / 866, height / 742)
    : Math.min(width / W, height / H);
  const dx = (width - (small ? 866 : W) * scale) / 2,
    dy = (height - (small ? 742 : H) * scale) / 2;
  function project(x, y, t) {
    return [
      dx + scale * (x + (small ? -310 + 368 * t : 0)),
      dy + scale * (y + (small ? 44 + 203 * t : 0)),
    ];
  }
  return { width, height, scale, project, small };
}
export function pick(canvas, data, px, py, q, steps) {
  const { project, scale, small } = chartGeometry(canvas),
    t = progressAt(q, steps).time;
  const [dx, dy] = project(0, 0, t);
  const star = closestStar(
    data,
    (px - dx) / scale,
    (py - dy) / scale,
    q,
    steps,
    !small,
  );
  if (small && q > 0.13) {
    const [x0, y0] = project(0, 0, 1);
    const ghost = closestStar(
      { ...data, n: 540 },
      (px - x0) / scale,
      (py - y0) / scale,
      0,
      steps,
    );
    if (ghost >= 0) {
      if (star < 0) return ghost;
      const actual = position(data, star, q, steps),
        P = project(actual[0], actual[1], t);
      const G = project(
        data.paths[steps][0][ghost * 2],
        data.paths[steps][0][ghost * 2 + 1],
        1,
      );
      if (Math.hypot(G[0] - px, G[1] - py) < Math.hypot(P[0] - px, P[1] - py))
        return ghost;
    }
  }
  return star;
}

export function createSky(canvas, data, light) {
  const ctx = canvas.getContext("2d");
  const dots = Array.from({ length: 4 }, (_, i) =>
    Array.from({ length: 9 }, (_, j) => kernel(i, j, light)),
  );
  const { spectra, paths, n } = data;
  const photo = [];
  const beacons = [];
  for (let j = 0; j < n; j++) {
    const a = j * 4,
      b = spectra[a + 1],
      l = spectra[a + 2],
      roll = spectra[a + 3] / 255;
    const tone = spectra[a] >= 136 ? 0 : spectra[a] < 114 ? 1 : j % 3;
    let level = Math.min(
      4,
      Math.max(0, Math.floor((b - 122) / 122 + roll * 2.6 - 0.74)),
    );
    if (l > 190 && roll > 0.942) level = 5;
    if (l > 215 && roll > 0.987) level = 6;
    const end = paths[16][16],
      x = end[j * 2],
      y = end[j * 2 + 1];
    if (
      l > 166 &&
      roll > 0.962 &&
      !beacons.some((p) => Math.hypot(p[0] - x, p[1] - y) < 61)
    ) {
      level = beacons.length % 4 === 0 ? 8 : 7;
      beacons.push([x, y]);
    }
    const warmCore =
      ((end[j * 2] - 845) / 86) ** 2 + ((end[j * 2 + 1] - 257) / 57) ** 2 < 1.0;
    if (warmCore) level = Math.max(1, Math.min(3, level));
    photo.push(dots[warmCore ? 1 : tone][level]);
  }

  return function draw(q, steps, selected) {
    const { width, height, project, scale, small } = chartGeometry(canvas);
    if (!width || !height) return;
    const dpi = Math.min(2.5, Math.max(1.5, window.devicePixelRatio || 1));
    const pw = Math.round(width * dpi),
      ph = Math.round(height * dpi);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.globalCompositeOperation = light ? "source-over" : "lighter";
    const { i, f, time } = progressAt(q, steps);
    const path = paths[steps];
    const size = Math.min(1.05, Math.max(0.55, scale ** 0.62));
    function mark(x, y, dot, mag = 1) {
      const w = dot.width * mag * size * 0.5;
      ctx.drawImage(dot, x - w / 2, y - w / 2, w, w);
    }
    function location(index, progress) {
      const [x, y] = position(data, index, progress, steps);
      return project(x, y, progressAt(progress, steps).time);
    }
    // Retain a quiet sample of the input cloud so motion has a reference.
    if (q > 0.08) {
      ctx.globalAlpha = Math.min(1, (q - 0.08) * 4);
      for (let m = 0; m < 540; m++) {
        const [x, y] = project(path[0][m * 2], path[0][m * 2 + 1], 1);
        const k = spectra[m * 4 + 3];
        mark(
          x,
          y,
          dots[m % 3][k > 248 ? 5 : k > 195 ? 4 : k > 80 ? 3 : 2],
          1.12,
        );
      }
    }
    ctx.globalAlpha = 1;
    // Auxiliary trajectories show the other ODE solutions, not extra calls to the model.
    if (q > 0.042) {
      for (let j = 5; j < 76; j++) {
        const star = (j * 431) % n,
          [x0, y0] = location(star, 0),
          [x1, y1] = location(star, q);
        if (!small && (y0 < 112 || y0 > 382 || y1 < 75 || y1 > 413)) continue;
        ctx.strokeStyle = light
          ? "rgba(82,58,108,.087)"
          : j % 3
            ? "rgba(146,131,196,.098)"
            : "rgba(160,141,130,.081)";
        ctx.lineWidth = 0.8 * size;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        for (let a = 1; a <= i; a++) ctx.lineTo(...location(star, a / steps));
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }
    const [ox, oy] = project(0, 0, time);
    const single = steps === 1;
    const fade = single ? Math.min(1, Math.max(0, time * 4)) : 1;
    // All samples coalesce at the first Euler endpoint. Conserve visual legibility.
    ctx.globalAlpha = fade * (light ? 0.9 : 0.97);
    if (fade > 0) {
      const count = visibleCount(q, n);
      for (let m = 0; m < count; m++) {
        const a = m * 2;
        const x = ox + (path[i][a] + f * (path[i + 1][a] - path[i][a])) * scale;
        const y =
          oy +
          (path[i][a + 1] + f * (path[i + 1][a + 1] - path[i][a + 1])) * scale;
        mark(x, y, photo[m]);
      }
    }
    ctx.globalAlpha = 1;
    if (single && time < 0.06)
      mark(
        ox + data.center[0] * scale,
        oy + data.center[1] * scale,
        dots[3][8],
        1.3,
      );
    // Highlight the chosen data point and place its label clear of the active trail.
    const [x, y] = location(selected, q);
    ctx.globalCompositeOperation = "source-over";
    const accent = light ? "#986014" : "#f6c583";
    ctx.lineWidth = small ? 1.35 : 1.7;
    ctx.strokeStyle = accent;
    ctx.beginPath();
    let start = 0;
    if (q > 0.22 && !small) {
      while (
        start + 1 < q * steps &&
        location(selected, (start + 1) / steps)[0] < 280 * scale
      )
        start++;
    }
    ctx.moveTo(...location(selected, start / steps));
    for (let j = start + 1; j <= i; j++)
      ctx.lineTo(...location(selected, j / steps));
    ctx.lineTo(x, y);
    ctx.stroke();
    const points = [];
    for (let j = start; j <= i; j++) {
      const [xx, yy] = location(selected, j / steps);
      if (
        points.length &&
        Math.hypot(xx - points.at(-1)[0], yy - points.at(-1)[1]) < 54 * size
      )
        continue;
      const gap = Math.hypot(xx - x, yy - y);
      if (gap < 30 * size) continue;
      points.push([xx, yy]);
      mark(xx, yy, dots[3][7], 0.9);
      ctx.fillStyle = light ? "#9c621c" : "#fff0d8";
      ctx.beginPath();
      ctx.arc(xx, yy, 3.3 * size, 0, Math.PI * 2);
      ctx.fill();
    }
    if (q > 0.06) {
      let t0 = q;
      let tx = x,
        ty = y;
      while (t0 > 0 && Math.hypot(x - tx, y - ty) < 35 * size) {
        t0 = Math.max(0, t0 - 0.02);
        [tx, ty] = location(selected, t0);
      }
      const theta = Math.atan2(y - ty, x - tx);
      if (Math.hypot(y - ty, x - tx) > 18 * size) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(theta);
        ctx.scale(size, size);
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(-34, -5);
        ctx.lineTo(-32, 0);
        ctx.lineTo(-34, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    mark(x, y, dots[3][8], 1.28);
    ctx.fillStyle = light ? "#9c621c" : "#fff6e3";
    ctx.beginPath();
    ctx.arc(x, y, 4.4 * size, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(x, y, 17 * size, 0, 2 * Math.PI);
    ctx.stroke();
    const label = "选中的星";
    const textSize = Math.max(13, 18 * size);
    const dir = x < 146 ? 1 : -1,
      vertical = y < 55 * size + textSize + 6 ? 1 : -1;
    const dx = x + dir * 48 * size,
      dy = y + vertical * (small ? 55 : 68) * size;
    ctx.font =
      "500 " + textSize + 'px "Songti SC","STSong","Noto Serif CJK SC",serif';
    const labelWidth = ctx.measureText(label).width;
    const lx = dx + dir * labelWidth;
    ctx.strokeStyle = light ? "rgba(65,56,45,.75)" : "rgba(248,240,230,.8)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x + dir * 10 * size, y + vertical * 14 * size);
    ctx.lineTo(dx, dy);
    ctx.lineTo(lx, dy);
    ctx.stroke();
    ctx.textBaseline = "bottom";
    ctx.textAlign = dir < 0 ? "left" : "right";
    ctx.lineWidth = 4;
    ctx.strokeStyle = light ? "#f7f4ed" : "#171717";
    ctx.strokeText(label, lx, dy - 2);
    ctx.fillStyle = light ? "#2c251b" : "#f2efeb";
    ctx.fillText(label, lx, dy - 2);
  };
}
