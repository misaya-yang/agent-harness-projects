import { photos, summer, phrase, originalAngle, rankPhotos, summerNight, formatScore, angleAt, diagram } from "./album-model.mjs";

const album = document.querySelector(".album");
const find = selector => album.querySelector(selector);
const all = selector => [...album.querySelectorAll(selector)];
const byId = id => photos.find(photo => photo.id === id);
const select = find(".album-query select");
const strip = find(".album-strip");
const plot = find(".album-plot");
const angle = find("[data-angle]");
const length = find("[data-length]");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const params = new URLSearchParams(location.search);
let photo = byId(params.get("photo")) ?? photos[0];
let query = params.get("word") === "summer" ? summer : photo;
let metric = "cosine";

function arrange(rows, animate) {
  const order = rows.map(({ photo }) => find(`[data-photo="${photo.id}"]`));
  if (order.every((el, i) => strip.children[i] === el)) return;
  const from = order.map(el => el.getBoundingClientRect().left);
  const focused = strip.contains(document.activeElement) ? document.activeElement : null;
  strip.append(...order);
  focused?.focus({ preventScroll: true });
  if (!animate || reducedMotion.matches) return;
  for (const [i, el] of order.entries()) {
    for (const previous of el.getAnimations()) previous.cancel();
    const offset = from[i] - el.getBoundingClientRect().left;
    if (offset) el.animate([{ transform: `translateX(${offset}px)` }, { transform: "none" }],
      { duration: 340, easing: "cubic-bezier(.2,.7,.2,1)" });
  }
}

function update({ animate = true, announce = false } = {}) {
  const degrees = angle.valueAsNumber;
  const size = length.valueAsNumber;
  const rows = rankPhotos(query, photo, degrees, size, metric);
  const active = rows.find(row => row.photo === photo);
  const cosine = formatScore(active.similarity);
  for (const row of rows) {
    const el = find(`[data-photo="${row.photo.id}"]`);
    el.setAttribute("aria-pressed", String(row === active));
    el.querySelector("b").textContent = formatScore(row.score);
  }
  arrange(rows, animate);
  plot.innerHTML = diagram(degrees, size);
  angle.nextElementSibling.value = degrees + "°";
  length.nextElementSibling.value = size.toFixed(2);
  find("[data-formula]").textContent = `cos ${degrees}° ≈ ${cosine}`;
  find("[data-dot]").textContent = `点积 = 1 × ${size.toFixed(2)} × cos ${degrees}° ≈ ${formatScore(active.dot)}`;
  for (const button of all("[data-metric]")) button.setAttribute("aria-pressed", String(button.dataset.metric === metric));
  const rank = rows.findIndex(row => row.score === active.score) + 1;
  const tie = rows.filter(row => row.score === active.score).length > 1 ? "并列" : "";
  const result = `选中${photo.name}。按${metric === "dot" ? "点积" : "余弦"}打分，它在“${phrase(query)}”里${tie}排第 ${rank}，得分 ${formatScore(active.score)}。`;
  find("[data-result]").textContent = result;
  if (announce) find("[data-rank]").textContent = result;
}

function resetVectors(initial = false) {
  angle.value = originalAngle(query, photo);
  length.value = 1;
  select.value = query.id;
  find("[data-word]").textContent = query.word;
  find("[data-prefix]").hidden = query === summer;
  const others = photos.filter(other => other !== query);
  for (const [i, button] of all("[data-swap]").entries()) {
    button.hidden = !others[i];
    button.dataset.swap = others[i]?.id ?? "";
    button.textContent = others[i]?.word ?? "";
  }
  find("[data-intro]").textContent = query === summer ? "月湖和松林，哪张更像你的夏夜？"
    : initial && query.id === "lake" ? "把湖换成松林，看看哪张照片会排到前面。"
    : `换个词，看看${photo.name}会排到第几。`;
  update({ animate: !initial, announce: !initial });
}

function chooseWord(id) {
  query = id === summer.id ? summer : byId(id);
  resetVectors();
}
select.addEventListener("change", () => chooseWord(select.value));
find("[data-summer]").addEventListener("click", () => chooseWord(summer.id));
for (const button of all("[data-swap]")) button.addEventListener("click", () => chooseWord(button.dataset.swap));
for (const button of all("[data-photo]")) button.addEventListener("click", () => {
  photo = byId(button.dataset.photo);
  resetVectors();
});
for (const button of all("[data-metric]")) button.addEventListener("click", () => {
  metric = button.dataset.metric;
  update({ announce: true });
});
find("[data-reset]").addEventListener("click", () => {
  metric = "cosine";
  resetVectors();
});
for (const input of [angle, length]) {
  input.addEventListener("input", () => update());
  input.addEventListener("change", () => update({ announce: true }));
}

function rotate(event) {
  const matrix = plot.getScreenCTM();
  if (!matrix) return;
  const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  if (Math.hypot(x, y) < 10) return;
  const degrees = angleAt(x, y);
  if (degrees === angle.valueAsNumber) return;
  angle.value = degrees;
  update();
}
plot.addEventListener("pointerdown", event => {
  if (event.button !== 0 || !event.isPrimary) return;
  plot.setPointerCapture(event.pointerId);
  rotate(event);
});
plot.addEventListener("pointermove", event => {
  if (plot.hasPointerCapture(event.pointerId)) rotate(event);
});
plot.addEventListener("lostpointercapture", () => update({ announce: true }));

function training(two) {
  const row = summerNight(two);
  for (const button of all("[data-pairs]")) button.setAttribute("aria-pressed", String(two === (button.dataset.pairs === "two")));
  for (const [i, tr] of all(".album-train tbody tr").entries()) {
    tr.querySelector("[data-target]").textContent = row[i].target * 100 + "%";
    tr.querySelector("[data-shift]").textContent = row[i].gradient > 0 ? "调低" : "调高";
  }
  const share = (100 * row[1].probability).toFixed(1) + "%";
  find("[data-training]").textContent = two
    ? `松林仍分到 ${share}，但新目标是 50%。现在该把它的分数调高一点了。照片没变，变的是你给的答案。`
    : `松林分到了 ${share}，目标却是 0。为了认出原配，损失会推动它的分数下降。这是一张被当成负例的合适配图。`;
  find("[data-gradient]").textContent = `松林的导数约为 ${row[1].gradient.toFixed(3)}。`;
}
for (const button of all("[data-pairs]")) button.addEventListener("click", () => training(button.dataset.pairs === "two"));

const verify = find("[data-verify]");
let place = "17";
function evidence() {
  const target = `月湖 ${place} 号观景台`;
  const match = photos.find(item => item.location === target);
  for (const button of all("[data-place]")) button.setAttribute("aria-pressed", String(place === button.dataset.place));
  for (const tr of all("[data-record]")) {
    const photo = byId(tr.dataset.record);
    tr.lastElementChild.textContent = verify.checked ? photo.location : "待核对";
    tr.classList.toggle("is-match", verify.checked && photo === match);
  }
  find("[data-evidence]").textContent = !verify.checked
    ? `单看余弦，松林领先。打开地点字段，看看相册有没有登记“${target}”。`
    : match ? `相册里只有${match.name}的记录写着“${target}”。按地点精确筛选后，保留下来的正是这张。`
      : `没有一条记录写着“${target}”。可以把月湖当作附近的线索，拍摄编号还得另找证据。`;
}
for (const button of all("[data-place]")) button.addEventListener("click", () => {
  place = button.dataset.place;
  evidence();
});
verify.addEventListener("change", evidence);

// Fetch the full-size image only on demand. A previous decode may still be in
// flight when the visitor closes a card and opens another one.
const dialog = find("dialog");
const canvas = find("canvas");
const message = find("[data-message]");
const status = find("[data-export-status]");
const download = find("[data-download]");
const notes = new Map();
let card;
function drawPostcard({ image, photo, words, degrees }) {
  const ctx = canvas.getContext("2d");
  const scale = Math.max(1720 / image.naturalWidth, 936 / image.naturalHeight);
  const w = 1720 / scale, h = 936 / scale;
  ctx.fillStyle = "#f7f4ed";
  ctx.fillRect(0, 0, 1800, 1200);
  ctx.drawImage(image, (image.naturalWidth - w) / 2, (image.naturalHeight - h) / 2, w, h, 40, 40, 1720, 936);
  ctx.fillStyle = "#24201b";
  ctx.textAlign = "left";
  ctx.font = '600 48px "Songti SC", "STSong", serif';
  ctx.fillText(message.value.trim() || photo.name, 64, 1072, 1672);
  ctx.fillStyle = "#6d6150";
  ctx.font = '30px "Geist Mono", "PingFang SC", sans-serif';
  ctx.fillText(`${photo.name}    /    ${words}    /    课堂夹角 ${degrees}°`, 64, 1147);
  ctx.textAlign = "right";
  ctx.font = 'italic 36px "Iowan Old Style", Georgia, serif';
  ctx.fillText("Misaya Academy", 1736, 1147);
}
find("[data-postcard]").addEventListener("click", async () => {
  const next = { image: new Image(), photo, words: phrase(query), degrees: angle.value };
  card = next;
  message.value = notes.get(photo.id) ?? photo.message;
  status.textContent = "正在准备照片…";
  download.disabled = true;
  canvas.hidden = true;
  dialog.showModal();
  try {
    next.image.src = `/assets/night-${next.photo.id}.webp`;
    await next.image.decode();
    if (!dialog.open || card !== next) return;
    canvas.width = 1800;
    canvas.height = 1200;
    drawPostcard(next);
    canvas.hidden = false;
    download.disabled = false;
    status.textContent = "1800 × 1200";
  } catch {
    if (dialog.open && card === next) status.textContent = "照片暂时没能载入，请关闭后重试。";
  }
});
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  card = undefined;
  canvas.width = canvas.height = 1;
});
message.addEventListener("input", () => {
  if (!card) return;
  notes.set(card.photo.id, message.value);
  if (!canvas.hidden) drawPostcard(card);
});
download.addEventListener("click", () => {
  const name = `misaya-night-${card.photo.id}.png`;
  canvas.toBlob(blob => {
    if (!blob) {
      status.textContent = "保存失败，请再试一次。";
      return;
    }
    const link = document.createElement("a");
    link.download = name;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  });
});

const chapterLinks = [...document.querySelectorAll(".album-outline a")];
const chapters = all("article [id]").filter(node => chapterLinks.some(link => link.hash === "#" + node.id));
let current;
function track() {
  const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const active = end ? chapters.at(-1) : chapters.findLast(chapter => chapter.getBoundingClientRect().top <= 94) ?? chapters[0];
  if (active === current) return;
  current = active;
  for (const link of chapterLinks) {
    if (link.hash === "#" + active.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
addEventListener("scroll", track, { passive: true });
addEventListener("resize", track);
for (const control of all("article :disabled")) control.disabled = false;
resetVectors(true);
training(false);
evidence();
track();
