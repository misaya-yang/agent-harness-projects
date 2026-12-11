import { addStudyLinks, interviewLinks } from "../interview-links";

export type Rating = "got" | "partial" | "miss";
export const ratingsList: Array<[Rating, string]> = [["got", "答出来了"], ["partial", "说了一半"], ["miss", "没想到"]];
type Question = { el: HTMLDetailsElement; key: string; group: HTMLElement; answer: HTMLElement | null };

export function initInterviewPractice(
  slug: string,
  questions: Question[],
  ratingOf: (key: string) => Rating | undefined,
  grade: (key: string, rating: Rating) => void,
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
    <button type="button" class="qa-weak" hidden></button><a href="#questions">浏览题目 ↓</a>`;
  title.append(actions);
  const start = actions.querySelector("button")!;
  const weak = actions.querySelector<HTMLButtonElement>(".qa-weak")!;
  const dialog = document.createElement("dialog");
  dialog.className = "qa-practice";
  dialog.setAttribute("aria-labelledby", "practice-title");
  dialog.innerHTML = `<div class="qa-practice-top"><span></span><button type="button">退出练习</button></div>
    <h2 id="practice-title" tabindex="-1"></h2><div class="qa-practice-body"></div>`;
  document.body.append(dialog);
  const position = dialog.querySelector("span")!;
  const heading = dialog.querySelector("h2")!;
  const body = dialog.querySelector<HTMLElement>(".qa-practice-body")!;
  const exit = dialog.querySelector("button")!;
  exit.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    document.documentElement.classList.remove("in-practice");
    body.replaceChildren();
  });
  let round: Question[] = [];
  let index = 0;
  const retry: Question[] = [];

  const needsWork = (question: Question) => ["partial", "miss"].includes(ratingOf(question.key) ?? "");
  function refresh() {
    const count = questions.filter(needsWork).length;
    weak.hidden = count === 0;
    weak.textContent = `重练薄弱题 · ${count}`;
  }

  function render(): void {
    body.replaceChildren();
    dialog.scrollTop = 0;
    const card = round[index];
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
      heading.textContent = card.el.querySelector("summary strong")!.textContent;
      const hint = document.createElement("details");
      hint.className = "qa-speaking";
      const cue = document.createElement("summary");
      cue.textContent = "需要一点提示";
      const think = card.el.querySelector(".qa-think")!.cloneNode(true) as HTMLElement;
      think.querySelector(".qa-tag")?.remove();
      hint.append(cue, think);
      const reveal = document.createElement("button");
      reveal.type = "button";
      reveal.className = "qa-reveal";
      reveal.textContent = "对照答案";
      body.append(hint, reveal);
      reveal.addEventListener("click", () => {
        const answer = card.answer!.cloneNode(true) as HTMLElement;
        answer.hidden = false;
        answer.querySelector(".qa-rate")?.remove();
        answer.querySelectorAll("details").forEach(detail => { detail.open = false; });
        const rating = document.createElement("div");
        rating.className = "qa-rate";
        rating.innerHTML = `<span>自评后${index + 1 === round.length ? "看小结" : "进入下一题"}</span>`;
        for (const [value, label] of ratingsList) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = label;
          button.addEventListener("click", () => {
            grade(card.key, value);
            if (value !== "got") retry.push(card);
            index++;
            render();
          });
          rating.append(button);
        }
        body.replaceChildren(answer, rating);
        answer.querySelector<HTMLElement>(".qa-anchor")?.focus({ preventScroll: true });
      });
    }
    heading.focus({ preventScroll: true });
  }

  function begin(cards: Question[]): void {
    if (!cards.length) return;
    round = cards;
    index = 0;
    retry.length = 0;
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
