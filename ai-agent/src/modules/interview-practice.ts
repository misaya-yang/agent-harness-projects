import { addStudyLinks, interviewLinks } from "../interview-links";
import type { InterviewCase } from "./interview-scenes";

export type Rating = "got" | "partial" | "miss";
export const ratingsList: Array<[Rating, string]> = [["got", "答出来了"], ["partial", "说了一半"], ["miss", "没想到"]];
type Question = { el: HTMLDetailsElement; key: string; group: HTMLElement; answer: HTMLElement | null };
const stages = ["先说结论", "现场追问", "换个场景"];
type Bookmark = { keys: string[]; index: number; stage: number; missed: string[] };

function restoreRound(key: string, questions: Map<string, Question>): Bookmark | null {
  try {
    const saved: Bookmark = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!saved || !Array.isArray(saved.keys) || !Array.isArray(saved.missed)
      || !Number.isInteger(saved.index) || !saved.keys[saved.index]
      || !Number.isInteger(saved.stage) || !stages[saved.stage]
      || !saved.keys.every(k => questions.has(k)) || new Set(saved.keys).size !== saved.keys.length
      || !saved.missed.every(k => saved.keys.slice(0, saved.index).includes(k))
      || new Set(saved.missed).size !== saved.missed.length) return null;
    return saved;
  } catch { return null; }
}

function originalAnswer(card: Question): HTMLElement {
  const answer = card.answer!.cloneNode(true) as HTMLElement;
  answer.hidden = false;
  answer.querySelectorAll(".qa-rate, .qa-follow, .qa-retell, .qa-rehearse").forEach(node => node.remove());
  return answer;
}

function caseNote(label: string, text: string): HTMLElement {
  const note = document.createElement("p");
  note.className = "qa-case-note";
  const tag = document.createElement("span");
  tag.className = "qa-tag";
  tag.textContent = label;
  note.append(tag, text);
  return note;
}

export function initInterviewPractice(
  slug: string,
  questions: Question[],
  ratingOf: (key: string) => Rating | undefined,
  grade: (key: string, rating: Rating) => void,
  currentCase?: () => InterviewCase,
) {
  const title = document.querySelector(".review-title > div");
  if (!title || !questions.length) return;
  const groupLinks = new Map(interviewLinks.map(item => [item.group, item]));
  const groupRef = (group: HTMLElement) => groupLinks.get(slug + "#" + group.id);
  for (const group of new Set(questions.map(q => q.group))) {
    const item = groupRef(group);
    const head = group.querySelector<HTMLElement>(".qa-principle-head > div");
    if (item && head) addStudyLinks(head, item);
  }
  const actions = document.createElement("div");
  actions.className = "qa-practice-launch";
  actions.innerHTML = `<button type="button" class="atlas-primary">口述练习 · 5 题</button>
    <button type="button" class="qa-weak" hidden></button><a href="#questions">浏览题目 ↓</a>
    <button type="button" class="qa-continue" hidden></button>`;
  title.append(actions);
  const start = actions.querySelector("button")!;
  const weak = actions.querySelector<HTMLButtonElement>(".qa-weak")!;
  const resume = actions.querySelector<HTMLButtonElement>(".qa-continue")!;
  const questionByKey = new Map(questions.map(q => [q.key, q]));
  const bookmarkKey = "agent-qa-oral-v1:" + slug;
  let bookmark = restoreRound(bookmarkKey, questionByKey);
  const dialog = document.createElement("dialog");
  dialog.className = "qa-practice";
  dialog.setAttribute("aria-labelledby", "practice-title");
  dialog.innerHTML = `<div class="qa-practice-top"><span></span><button type="button">退出练习</button></div>
    <div class="qa-stages" role="group" aria-label="选择口述环节">
      ${stages.map(label => `<button type="button">${label}</button>`).join("")}
    </div>
    <h2 id="practice-title" tabindex="-1"></h2><div class="qa-practice-body"></div>`;
  document.body.append(dialog);
  const position = dialog.querySelector("span")!;
  const steps = dialog.querySelector<HTMLElement>(".qa-stages")!;
  const stepButtons = steps.querySelectorAll("button");
  const heading = dialog.querySelector("h2")!;
  const body = dialog.querySelector<HTMLElement>(".qa-practice-body")!;
  const exit = dialog.querySelector("button")!;
  exit.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    document.documentElement.classList.remove("in-practice");
    body.replaceChildren();
  });
  let round: Question[] = [];
  let index = 0;
  let stage = 0;
  const retry: Question[] = [];

  const needsWork = (question: Question) => ["partial", "miss"].includes(ratingOf(question.key) ?? "");
  function refresh() {
    const count = questions.filter(needsWork).length;
    weak.hidden = count === 0;
    weak.textContent = `重练薄弱题 · ${count}`;
    resume.hidden = !bookmark;
    if (bookmark) resume.textContent = `继续上次的第 ${bookmark.index + 1} / ${bookmark.keys.length} 题 · ${stages[bookmark.stage]} →`;
  }

  function prompt(card: Question): void {
    const next = stage === 1 ? ".qa-follow" : ".qa-retell";
    const question = card.el.querySelector("summary strong")!.textContent;
    const text = stage ? card.el.querySelector(next + " summary")!.cloneNode(true) as HTMLElement : null;
    text?.querySelector(".qa-tag")?.remove();
    heading.textContent = text ? text.textContent : question;
    const hint = document.createElement("details");
    hint.className = "qa-speaking";
    const carried = stage === 0 && card.el.querySelector("[data-case-topic]") ? currentCase?.() : undefined;
    if (carried) body.append(caseNote("用你的条件举例", carried.prompt));
    const cue = document.createElement("summary");
    hint.append(cue);
    if (!stage) {
      cue.textContent = "需要一点提示";
      const think = card.el.querySelector(".qa-think")!.cloneNode(true) as HTMLElement;
      think.querySelector(".qa-tag")?.remove();
      hint.append(think);
    } else {
      cue.textContent = "回看原题和条件";
      const original = document.createElement("p");
      original.textContent = question;
      hint.append(original, originalAnswer(card));
    }
    const reveal = document.createElement("button");
    reveal.type = "button";
    reveal.className = "qa-reveal";
    reveal.textContent = stage === 2 ? "看一种讲法" : "对照答案";
    body.append(hint, reveal);
    reveal.addEventListener("click", () => {
      const answer = stage ? document.createElement("div") : originalAnswer(card);
      if (carried) answer.querySelector(".qa-trap")?.before(caseNote("回到你的例子", carried.answer));
      if (stage) {
        answer.className = "qa-answer";
        const example = card.el.querySelector(next)!.cloneNode(true) as HTMLElement;
        example.querySelector("summary")!.remove();
        answer.append(...example.childNodes);
      }
      body.replaceChildren(answer);
      if (stage < stages.length - 1) {
        const advance = document.createElement("button");
        advance.type = "button";
        advance.className = "qa-reveal";
        advance.textContent = stage === 0 ? "接着答追问 →" : "换个场景再讲 →";
        advance.addEventListener("click", () => { stage++; render(); });
        body.append(advance);
      }
      const rating = document.createElement("div");
      rating.className = "qa-rate";
      rating.setAttribute("role", "group");
      rating.setAttribute("aria-label", "整题自评");
      rating.innerHTML = `<span>整题自评后${index + 1 === round.length ? "看小结" : "进入下一题"}</span>`;
      for (const [value, label] of ratingsList) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.addEventListener("click", () => {
          grade(card.key, value);
          if (value !== "got") retry.push(card);
          index++;
          stage = 0;
          render();
        });
        rating.append(button);
      }
      body.append(rating);
      const first = answer.querySelector<HTMLElement>("p")!;
      first.tabIndex = -1;
      first.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    });
  }

  function render(): void {
    body.replaceChildren();
    dialog.scrollTop = 0;
    const card = round[index];
    steps.hidden = !card;
    stepButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === stage)));
    bookmark = card ? { keys: round.map(q => q.key), index, stage, missed: retry.map(q => q.key) } : null;
    try {
      if (bookmark) localStorage.setItem(bookmarkKey, JSON.stringify(bookmark));
      else localStorage.removeItem(bookmarkKey);
    } catch { /* A private window can still resume a round on this page. */ }
    refresh();
    if (!card) {
      position.textContent = "本轮小结";
      heading.textContent = `独立答出 ${round.length - retry.length} / ${round.length} 题`;
      if (retry.length) {
        const note = document.createElement("p");
        note.textContent = "再讲一遍卡住的地方，或者先回到原理课。";
        body.append(note);
        const topics = new Set(retry.map(q => groupRef(q.group)));
        for (const item of topics) if (item) addStudyLinks(body, item);
        const again = document.createElement("button");
        again.type = "button";
        again.className = "atlas-primary";
        again.textContent = `再练这 ${retry.length} 题`;
        again.addEventListener("click", () => begin([...retry]));
        body.append(again);
      } else {
        const done = document.createElement("button");
        done.type = "button";
        done.className = "atlas-primary";
        done.textContent = "完成练习";
        done.addEventListener("click", () => dialog.close());
        body.append(done);
      }
    } else {
      position.textContent = `口述练习　${index + 1} / ${round.length}`;
      prompt(card);
    }
    heading.focus({ preventScroll: true });
  }

  function begin(cards: Question[], saved?: Bookmark): void {
    if (!cards.length) return;
    round = cards;
    index = saved?.index ?? 0;
    stage = saved?.stage ?? 0;
    retry.length = 0;
    if (saved) retry.push(...saved.missed.map(key => questionByKey.get(key)!));
    if (!dialog.open) {
      document.documentElement.classList.add("in-practice");
      dialog.showModal();
    }
    render();
  }

  function pick(): Question[] {
    // Prefer previous misses. Rotate ties so mastered items do not repeat in a fixed order.
    const priority = { miss: 0, partial: 1, new: 2, got: 3 };
    return questions.map(q => ({ q, rank: priority[ratingOf(q.key) ?? "new"], tie: Math.random() }))
      .sort((a, b) => a.rank - b.rank || a.tie - b.tie).slice(0, 5).map(entry => entry.q);
  }
  start.addEventListener("click", () => begin(pick()));
  resume.addEventListener("click", () => {
    if (bookmark) begin(bookmark.keys.map(key => questionByKey.get(key)!), bookmark);
  });
  stepButtons.forEach((button, i) => button.addEventListener("click", () => { stage = i; render(); }));
  questions.forEach(card => {
    const rehearse = document.createElement("button");
    rehearse.type = "button";
    rehearse.className = "qa-rehearse";
    rehearse.textContent = "合上答案，试讲这题 →";
    rehearse.addEventListener("click", () => begin([card]));
    card.answer?.querySelector(".qa-rate")?.before(rehearse);
    if (card.el.querySelector("[data-case-topic]")) {
      const related = document.createElement("button");
      related.type = "button";
      related.textContent = "带着条件试讲 →";
      related.addEventListener("click", () => begin([card]));
      document.querySelector(".qa-case-links")?.prepend(related);
    }
  });
  weak.addEventListener("click", () => begin(questions.filter(needsWork)));
  refresh();

  const url = new URL(location.href);
  if (url.searchParams.get("practice") === "1") {
    const group = questions.filter(q => "#" + q.group.id === url.hash);
    url.searchParams.delete("practice");
    history.replaceState(history.state, "", url);
    begin(group.length ? group : pick());
  }
  return refresh;
}
