import { readFileSync } from "node:fs";
import { atlasOrigin } from "./atlas-links.mjs";
import { photos, summer, phrase, rankPhotos, diagram, summerNight, formatScore, originalAngle } from "../web/album-model.mjs";

const icon = name => readFileSync(new URL(`../node_modules/lucide-static/icons/${name}.svg`, import.meta.url), "utf8")
  .replace(/^[\s\S]*?(?=<svg)/, "").replace("<svg", '<svg aria-hidden="true" focusable="false"');

const chapters = [
  ["find", "用一句话找照片"], ["word", "换一个词"], ["angle", "看见相似度"],
  ["clip", "训练一双眼睛"], ["evidence", "查一查地点"],
];

export function albumOutline() {
  return `<nav class="lesson-outline album-outline" aria-label="图文检索目录">
    <h2>图文检索</h2><ol>${chapters.map(([id, title], i) =>
      `<li><a href="#${id}"${i ? "" : ' aria-current="location"'}>${title}</a></li>`).join("")}</ol>
  </nav>`;
}

function filmstrip() {
  const rows = rankPhotos(photos[0]);
  return `<section id="find" aria-labelledby="album-title">
    <h1 id="album-title">照片里没写「夏夜」，怎么也能搜到？</h1>
    <p class="album-intro" data-intro>把湖换成松林，看看哪张照片会排到前面。</p>
    <div class="album-query" id="word" role="group" aria-label="换一个检索词">
      ${icon("search")}<span data-prefix>星空下的</span>
      <label class="album-select"><span data-word>湖</span>${icon("chevron-down")}
        <select aria-label="选择检索词" disabled>${[...photos, summer].map(p => `<option value="${p.id}">${phrase(p)}</option>`).join("")}</select>
      </label>
      ${photos.slice(1).map(p => `<button type="button" data-swap="${p.id}" disabled>${p.word}</button>`).join("")}
      <button type="button" data-swap hidden disabled></button>
    </div>
    <div class="album-strip" role="group" aria-label="选一张照片，看它和文字的夹角">
      ${rows.map(({ photo, score }, i) => `<button type="button" class="album-photo" data-photo="${photo.id}" aria-pressed="${!i}" disabled>
        <img src="/assets/preview-${photo.id}.webp" alt="${photo.alt}" width="640" height="480">
        <span>${photo.name}<span class="sr-only">，得分</span><b>${formatScore(score)}</b></span>
      </button>`).join("")}
    </div>
    <p class="sr-only" role="status" data-rank></p>
    <noscript>这里展示“星空下的湖”的二维教学算例。打开 JavaScript 可以换词、拖动箭头和保存明信片。</noscript>
  </section>`;
}

function compare() {
  const angle = originalAngle(photos[0], photos[0]);
  const score = formatScore(rankPhotos(photos[0])[0].score);
  return `<section id="angle" aria-labelledby="album-why">
    <div class="album-explain">
      <svg class="album-plot" viewBox="-206 -210 438 244" aria-hidden="true">${diagram(angle, 1)}</svg>
      <div>
        <h2 id="album-why">为什么是这张？</h2>
        <p>箭头方向越接近，图和文字就越相似。<br>拖动照片箭头，看夹角和分数一起变。</p>
        <p class="album-formula" data-formula>cos ${angle}° ≈ ${score}</p>
        <div class="album-export-row"><span>二维教学示例</span>
          <button type="button" class="album-link" data-postcard disabled>选作明信片 ${icon("arrow-right")}</button>
        </div>
      </div>
    </div>
    <div class="album-reading">
      <p data-result>选中月湖。按余弦打分，它在三张照片里排第 1。</p>
      <div class="album-knobs">
        <label>夹角<input type="range" min="0" max="180" value="${angle}" data-angle disabled><output>${angle}°</output></label>
        <label>照片向量长度<input type="range" min="0.5" max="2" step="0.05" value="1" data-length disabled><output>1.00</output></label>
        <div class="album-actions">
          <div role="group" aria-label="按哪种分数排序">
            <button type="button" data-metric="cosine" aria-pressed="true" disabled>按余弦排</button>
            <button type="button" data-metric="dot" aria-pressed="false" disabled>按点积排</button>
          </div>
          <button type="button" data-reset disabled>${icon("rotate-ccw")} 复原</button>
        </div>
        <p class="album-equation" data-dot>点积 = 1 × 1.00 × cos ${angle}° ≈ ${score}</p>
      </div>
      <p>把照片箭头和文字对齐，再把照片向量拉到两倍长。<strong>余弦只看方向，点积还会乘上两根箭头的长度。</strong>单位向量的长度都是 1，这时两种算法给出同一个分数。</p>
      <p>试试给排在第二的照片一次机会。选“湖”，点松林照片，保持夹角不动，把长度调到 1.50。换一种打分方式，谁会排到第一？</p>
      <details><summary>这些箭头和分数从哪里来？ ${icon("chevron-down")}</summary>
        <p>三张图是为课堂生成的样图。为了能手算，这里给每张图、每句文字各指定一个二维方向，初始向量都是 (cos α, sin α)。所有分数都由下表计算，按未舍入的分数排序。没有调用图文模型。</p>
        <table><thead><tr><th>照片</th><th>照片方向</th><th>检索词</th><th>文字方向</th></tr></thead>
          <tbody>${photos.map(p => `<tr><td>${p.name}</td><td>${p.image}°</td><td>${phrase(p)}</td><td>${p.text}°</td></tr>`).join("")}
            <tr><td>—</td><td>—</td><td>${phrase(summer)}</td><td>${summer.text}°</td></tr></tbody>
        </table>
        <p>图中把两根箭头一起旋转，让文字永远朝右。必要时把照片翻到上半圆，夹角不变。虚线半圆半径是 1，画面会随长度缩放。你修改的只有当前这对图文里的照片向量，换词、换图都会复原方向和长度。</p>
      </details>
    </div>
  </section>`;
}

function training() {
  const row = summerNight();
  return `<section class="album-reading" id="clip" aria-labelledby="album-clip-title">
    <h2 id="album-clip-title">如果两张照片都像夏夜呢？</h2>
    <p>相机从来没在水面上写过“夏夜”。训练时，图像编码器看照片，文字编码器读图注。它们在许多次配对中学着把相符的图文映到相近的方向。检索时，就能把新短语和照片放在同一个空间里比较。</p>
    <p>试着<a href="#word" data-summer>搜一次“夏夜”</a>。月湖和松林并列第一。如果原来只有月湖配了这句图注，训练时选中松林就要扣分。现在请你给相册当老师，把松林也算对，看看训练会怎样改分。</p>
    <div class="album-pair" role="group" aria-label="哪些照片算作夏夜的正确配图">
      <button type="button" data-pairs="one" aria-pressed="true" disabled>只认月湖</button>
      <button type="button" data-pairs="two" aria-pressed="false" disabled>也认松林</button>
    </div>
    <table class="album-train"><thead><tr><th>配图</th><th>模型分配</th><th>目标</th><th>分数该往哪调</th></tr></thead>
      <tbody>${row.map(({ photo, probability, target, gradient }) => `<tr>
        <td>${photo.name}</td><td>${(probability * 100).toFixed(1)}%</td><td data-target>${target * 100}%</td>
        <td data-shift>${gradient > 0 ? "调低" : "调高"}</td></tr>`).join("")}</tbody>
    </table>
    <p data-training role="status">松林分到了概率，目标却是 0。为了认出原配，损失会推动它的分数下降。</p>
    <details><summary>用 CLIP 的一行交叉熵复算 ${icon("chevron-down")}</summary>
      <p>回到初始照片向量，把“夏夜”的方向定在 41°，它与月湖、松林各差 11°。把每个余弦除以教学温度 0.5 得到分数 z，再取 softmax 得到概率 p。三项有关联，候选变了，概率也会变。</p>
      <p>目标份额记作 y。损失 L = −Σ yᵢ ln pᵢ，对每个分数的导数是 pᵢ − yᵢ。只看这一行，导数为正就该调低该分数，为负就该调高。<strong data-gradient>松林的导数约为 ${row[1].gradient.toFixed(3)}。</strong></p>
      <p><a href="https://arxiv.org/pdf/2103.00020#page=5">CLIP 论文图 3</a>还会倒过来，让每张图也找一次文字，再平均两个方向的损失。原论文的每行只认配对的一项。这里把目标分给两张图，是用来对照的改法。实际训练会同时更新共享的编码器参数。</p>
    </details>
    <p>继续读 <a href="/lessons/3-1.html">3.1 视觉表征</a>，看看拿掉图注以后，还能让模型学什么。</p>
  </section>`;
}

function evidence() {
  const rows = rankPhotos({ text: 46 });
  return `<section class="album-reading" id="evidence" aria-labelledby="album-evidence">
    <h2 id="album-evidence">它真拍于月湖 17 号观景台吗？</h2>
    <p>同伴要找“月湖 17 号观景台”的照片。假设这句话的向量指向 46°，单看余弦，排第一的竟是松林。哪条记录能帮你确认地点？</p>
    <div class="album-pair" role="group" aria-label="选择要核对的地点">
      <button type="button" data-place="17" aria-pressed="true" disabled>找 17 号</button>
      <button type="button" data-place="18" aria-pressed="false" disabled>找 18 号</button>
      <label><input type="checkbox" data-verify disabled> 核对地点字段</label>
    </div>
    <table><thead><tr><th>照片</th><th>余弦</th><th>相册里的地点</th></tr></thead>
      <tbody>${rows.map(({ photo, score }) => `<tr data-record="${photo.id}"><td>${photo.name}</td>
        <td>${formatScore(score)}</td><td>待核对</td></tr>`).join("")}</tbody>
    </table>
    <p data-evidence role="status">余弦只能说明画面与描述接近。打开地点字段，查查相册有没有登记这个编号。</p>
    <p class="album-note">课堂档案为虚构数据。为了单独观察编号筛选，这里给两句话相同的向量。实际系统还要检查地点记录的来源。</p>
    <p>沿着这个例子读 <a href="/lessons/8-1.html">8.1 向量检索</a>，再去应用站试试<a href="${atlasOrigin}/rag#hybrid">关键词和向量一起找</a>，查清<a href="${atlasOrigin}/rag#rg-evidence">哪条证据能支持你的答案</a>。</p>
    <p>喜欢这三处夜景？去<a href="${atlasOrigin}/night#map">观星地图</a>查查末班车，挑一处今晚能去的地方。</p>
    <a class="album-link" href="#word">回到相册选片 ${icon("arrow-up")}</a>
  </section>`;
}

function postcard() {
  return `<dialog class="album-postcard" aria-labelledby="postcard-title">
    <form method="dialog"><h2 id="postcard-title">观星明信片</h2><button type="submit" aria-label="关闭明信片">${icon("x")}</button></form>
    <canvas width="1800" height="1200" role="img" aria-label="所选照片的明信片预览"></canvas>
    <label>寄语<input type="text" data-message maxlength="32" autocomplete="off"></label>
    <div class="album-actions"><span role="status" data-export-status></span>
      <button type="button" data-download disabled>${icon("download")} 保存 PNG</button>
    </div>
  </dialog>`;
}

export function albumContent() {
  return `<main id="main" class="album">
    <aside>${albumOutline()}</aside>
    <article>${filmstrip()}${compare()}${training()}${evidence()}</article>
    ${postcard()}
  </main>`;
}
