import { atlasOrigin } from "./atlas-links.mjs";
import { labAnchor, labDefinitions } from "./lesson-labs.mjs";
import { lessonById } from "./curriculum.mjs";

// An itinerary names actions rather than course numbers. The same lab can also
// be reached from the regular syllabus, with its original anchor and progress.
function lab(id) {
  const course = lessonById.get(id.split("-")[0]);
  if (!course?.url || !labDefinitions[id]) throw new Error("Unknown experiment " + id);
  return course.url + "#" + labAnchor(id);
}

export const workshops = [
  { key: "stars", title: "今晚去看星星", why: "从一团噪声出发，给自己寄一张星空明信片。", stops: [
    ["/rose.html", "让星星开花", "追一颗星，看它怎样拐弯"],
    [atlasOrigin + "/night#map", "安排一次观星", "把天气和末班车交给 Agent"],
    ["/album.html", "用一句话选照片", "换个词，看照片重新排队"],
  ] },
  { key: "voice", title: "给一句话配声音", why: "做一段可以随时打断的语音对话，听清声音和等待各从哪里来。", stops: [
    [lab("7.1"), "决定下一个词", "让同一句开场白接出不同的下文"],
    ["/lessons/3-4.html#audio-demo", "听一听压缩", "逐层加回声音的细节"],
    [atlasOrigin + "/harness#hn-steer", "听到一半插话", "找出哪一步还来得及停"],
  ] },
  { key: "paper", title: "找个论文搭子", why: "把一张表写成经得起追问的笔记。哪句话有证据，哪句话还得再查？", stops: [
    [atlasOrigin + "/rag#rg-evidence", "给结论找原文", "抽掉表头，再看这句话能不能写"],
    [atlasOrigin + "/eval#ev-diff", "两版模型谁更好", "总分不变，换一批答对的题"],
    [atlasOrigin + "/memory#mm-delete", "让助手忘掉旧信息", "沿着摘要追到下一次会话"],
  ] },
  { key: "budget", title: "小模型能赢吗？", why: "训练、奖励和推理都要花钱。把有限的预算放在哪一步？", stops: [
    [lab("6.1-overtrain"), "小模型多练一会儿", "找出多少次调用能赚回训练成本"],
    [lab("2.5"), "给四份答案打分", "只把错答写长，谁的权重变了"],
    [lab("7.5-stopping"), "再想一轮还是交卷", "算一算改对和改错的差额"],
  ] },
];

// Use the same destinations on the shelf and beside the working result.
export function continueWorkshop(id) {
  const here = id === "3.4" ? "/lessons/3-4.html#audio-demo" : lab(id);
  for (const { title, stops } of workshops) {
    const index = stops.findIndex(([href]) => href === here);
    if (index < 0 || !stops[index + 1]) continue;
    const [href, action] = stops[index + 1];
    return `<p class="workshop-next"><span>${title}</span><a href="${href}">接着试试，${action} →</a></p>`;
  }
  return "";
}

export function workshopShelf() {
  return `<section class="workshops" id="workshops" aria-labelledby="workshop-heading" data-rose-quiet>
    <h2 id="workshop-heading">挑一件想做的事</h2>
    <div class="workshop-shelf" role="group" aria-label="选择体验路线">${workshops.map(({ key, title, why, stops }, i) =>
      `<label class="workshop-pick"><input type="radio" name="journey" value="${key}" aria-controls="workshop-${key}"${i === 0 ? " checked" : ""}>${title}</label>
        <div class="workshop-body" id="workshop-${key}"><p>${why}</p>
          <ol>${stops.map(([href, action, detail]) =>
            `<li><a href="${href}"><strong>${action}</strong><span>${detail}</span></a></li>`).join("")}
          </ol>
        </div>`).join("")}
    </div>
  </section>`;
}

// Give each subject a concrete, short experiment before its long-form syllabus.
const moduleEntrances = [
  [lab("0.1"), "把圆压成一条线，哪两个点会重合？"],
  [lab("1.2-phase"), "转动两根指针，怎样让点积保持不变？"],
  [lab("2.5"), "同一个错误，写得越长影响越大吗？"],
  ["/album.html?word=summer", "用「夏夜」搜相册，模型在找什么？"],
  ["/rose.html", "追一颗星，看噪声怎样变成花瓣。"],
  [lab("5.6-fusion-budget"), "把运算合在一起，什么时候反而更慢？"],
  [lab("6.1-overtrain"), "小模型多训练一会儿，多久能回本？"],
  [lab("7.5-stopping"), "再给模型一次改答案的机会，值得吗？"],
  ["/album.html#angle", "拉长一根向量，检索结果会变吗？"],
  [lab("9.3-coverage"), "允许模型说不知道，会少答错几道题？"],
];
export function moduleExperiment(module) {
  const [url, label] = moduleEntrances[module.number];
  return `<a class="module-experiment" href="${url}"><span>动手试试</span>${label}</a>`;
}

export function openExperiment(lesson, labs) {
  const handoff = {
    "3.1": ["/album.html", "用一句话找照片"],
    "3.4": ["#audio-demo", "听一听音频压缩"],
    "4.2": ["/rose.html", "动手让星星开花"],
    "8.1": ["/album.html#angle", "拖动向量看排名"],
    "8.3": [atlasOrigin + "/night#timing", "安排两次工具调用"],
  };
  return handoff[lesson.id] ?? (labs.length ? ["#" + labs[0].id, "动手实验"] : null);
}
