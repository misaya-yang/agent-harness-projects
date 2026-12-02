import { buildQueue, dayNumber, grade, intervals, masteredBox, nextStreak, summarize } from "./review-schedule.mjs";

// 复习卡：从课末自测和各课实验的“迁移检验”题里出题，按 Leitner 五盒间隔重复。
// 记录只存在当前浏览器（键前缀与其他学习记录相同）。
export function setupReview({ get, set }) {
  const page = document.querySelector("[data-review]");
  const deckNode = document.getElementById("review-deck");
  if (!page || !deckNode) return;
  const deck = JSON.parse(deckNode.textContent);
  const $ = selector => page.querySelector(selector);
  const view = {
    card: $("[data-card]"), empty: $("[data-review-empty]"), source: $("[data-card-source]"),
    question: $("[data-card-question]"), context: $("[data-card-context]"), answer: $("[data-card-answer]"), answerText: $("[data-card-answer] p"),
    link: $("[data-card-link]"), reveal: $("[data-reveal-answer]"), grades: $("[data-grades]"),
    remaining: $("[data-remaining]"), due: $("[data-due]"), mastered: $("[data-mastered]"),
    streak: $("[data-streak]"), boxes: [...page.querySelectorAll("[data-box]")], fresh: $("[data-fresh]"),
    scopeNote: $("[data-scope-note]"), session: $("[data-session]"),
  };
  page.classList.add("is-live");
  const today = dayNumber();
  let states = get("review", {});
  let scopeMode = get("review-scope", "done");
  let queue = [];
  let current = null;
  let reviewed = 0;
  let recalled = 0;

  const doneLessons = () => new Set(deck.map(card => card.lesson).filter(id => get("lesson:" + id, {}).done));
  function scope() {
    const done = doneLessons();
    const radio = page.querySelector(`input[name="review-scope"][value="${scopeMode}"]`);
    if (radio) radio.checked = true;
    if (scopeMode === "done" && !done.size) {
      view.scopeNote.textContent = "还没有标记学完的课文，先从全部课程出题。读完一课点“标记学完”，复习就会只考学过的内容。";
      return new Set();
    }
    view.scopeNote.textContent = scopeMode === "done"
      ? `只考已学完的 ${done.size} 篇课文，共 ${deck.filter(card => done.has(card.lesson)).length} 张卡。`
      : `从全部 ${deck.length} 张卡出题；没学过的课也会出现，可以当作预习。`;
    return scopeMode === "done" ? done : new Set();
  }

  function renderStats() {
    const { boxes, fresh, mastered } = summarize(deck, states);
    const max = Math.max(1, ...boxes, fresh);
    view.boxes.forEach((bar, i) => {
      bar.style.setProperty("--fill", (boxes[i] / max * 100).toFixed(1) + "%");
      bar.querySelector("output").textContent = boxes[i];
    });
    view.fresh.textContent = fresh;
    view.mastered.textContent = mastered;
    view.streak.textContent = get("review-streak", {}).days ?? 0;
    view.due.textContent = queue.length + (current ? 1 : 0);
  }

  function show() {
    current = queue.shift() ?? null;
    view.card.hidden = !current;
    view.empty.hidden = Boolean(current);
    if (!current) {
      view.session.textContent = reviewed
        ? `本轮复习了 ${reviewed} 次，第一次就想起来 ${recalled} 次。答错的卡已放回第 1 盒，明天还会出现。`
        : "今天到期的卡都练完了。新卡每天最多出 8 张，明天再来。";
      renderStats();
      return;
    }
    const lab = current.kind === "lab";
    view.source.textContent = `${current.lesson} ${current.title} · ${lab ? "实验题 · " : ""}${current.lab}`;
    // q / a 是构建时由课文 Markdown 渲染（或转义）好的 HTML，可能含公式。
    view.question.innerHTML = current.q;
    view.answerText.innerHTML = current.a;
    view.link.href = current.url;
    view.link.textContent = lab ? "回到这个实验动手试一下" : "回到课文复习这一节";
    view.context.hidden = !lab;
    view.context.href = current.url;
    const state = states[current.id];
    view.remaining.textContent = `${state ? `第 ${state.box} 盒 · 已练 ${state.seen} 次` : "新卡"} · 本轮还剩 ${queue.length} 张`;
    view.answer.hidden = true;
    view.grades.hidden = true;
    view.reveal.hidden = false;
    view.reveal.focus({ preventScroll: true });
    renderStats();
  }

  function reveal() {
    if (!current || !view.answer.hidden) return;
    view.answer.hidden = false;
    view.reveal.hidden = true;
    view.grades.hidden = false;
    view.grades.querySelector("button").focus({ preventScroll: true });
  }

  const retried = new Set();
  function answer(remembered) {
    if (!current || view.grades.hidden) return;
    const firstTry = !retried.has(current.id);
    states = { ...get("review", {}), [current.id]: grade(states[current.id], remembered, today) };
    set("review", states);
    set("review-streak", nextStreak(get("review-streak", {}), today));
    reviewed++;
    if (remembered && firstTry) recalled++;
    // 答错的卡在本轮末尾再出现一次，帮助当天巩固。
    if (!remembered && !retried.has(current.id)) { retried.add(current.id); queue.push(current); }
    show();
  }

  function restart() {
    queue = buildQueue(deck, states, { today, scope: scope() });
    reviewed = 0;
    recalled = 0;
    retried.clear();
    show();
  }

  view.reveal.addEventListener("click", reveal);
  for (const button of view.grades.querySelectorAll("[data-grade]")) {
    button.addEventListener("click", () => answer(button.dataset.grade === "1"));
  }
  for (const radio of page.querySelectorAll('input[name="review-scope"]')) {
    radio.addEventListener("change", () => { scopeMode = radio.value; set("review-scope", scopeMode); restart(); });
  }
  $("[data-review-more]")?.addEventListener("click", () => {
    // 额外再练：不受每日新卡上限约束，从范围内挑尚未见过或最不熟的卡。
    const allowed = scope();
    const pool = deck.filter(card => !allowed.size || allowed.has(card.lesson));
    queue = pool.sort((a, b) => (states[a.id]?.box ?? 0) - (states[b.id]?.box ?? 0)).slice(0, 5);
    show();
  });
  document.addEventListener("keydown", event => {
    if (event.target.closest?.("input, textarea, select, dialog") || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === " " && !view.answer.hidden) return;
    if (event.key === " " || event.key === "Enter") { if (current && view.answer.hidden) { event.preventDefault(); reveal(); } }
    if (event.key === "1") answer(false);
    if (event.key === "2") answer(true);
  });
  page.querySelector("[data-intervals]").textContent = intervals.join(" / ");
  page.querySelector("[data-mastered-box]").textContent = masteredBox;
  restart();
}
