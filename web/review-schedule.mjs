// 复习卡的排程：Leitner 五盒间隔重复。纯函数，浏览器和测试共用。
// 盒子 1 → 5 的复习间隔（天）。答对升一盒，答错回到第 1 盒、当天再练一次。
export const intervals = [1, 2, 4, 8, 16];
export const masteredBox = 4;
export const dailyNew = 8;

const DAY = 86_400_000;
/** 以本地时区的午夜为界的天序号，跨天才算“明天”。 */
export function dayNumber(date = new Date()) {
  return Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / DAY);
}

/** 记一次作答，返回新的卡片状态。state 为空表示新卡。 */
export function grade(state, remembered, today) {
  const previous = state ?? { box: 0, seen: 0, right: 0 };
  // A second attempt in today's practice session cannot count as spaced recall.
  const promote = previous.last !== today && (previous.due == null || previous.due <= today);
  const box = remembered ? Math.min(intervals.length, previous.box + Number(promote)) : 1;
  const nextReview = previous.due > today ? previous.due : today + intervals[box - 1];
  return {
    box,
    due: remembered ? nextReview : today,
    seen: previous.seen + 1,
    right: previous.right + (remembered ? 1 : 0),
    last: today,
    first: previous.first ?? today,
  };
}

/**
 * 今天的队列：先到期的旧卡（盒子小的在前），再补新卡。
 * deck 已按学习顺序排好；scope 是允许出题的课号集合（空集合表示全部）。
 */
export function buildQueue(deck, states, { today, scope, newLimit = dailyNew }) {
  const introducedToday = Object.values(states).filter(state => state.first === today).length;
  const inScope = card => !scope?.size || scope.has(card.lesson);
  const due = deck
    .filter(card => inScope(card) && states[card.id] && states[card.id].due <= today)
    .sort((a, b) => states[a.id].box - states[b.id].box || states[a.id].due - states[b.id].due);
  const fresh = deck.filter(card => inScope(card) && !states[card.id]).slice(0, Math.max(0, newLimit - introducedToday));
  return [...due, ...fresh];
}

/** 统计五个盒子里的卡数，以及“已掌握”（≥ 第 4 盒）的数量。 */
export function summarize(deck, states) {
  const boxes = intervals.map(() => 0);
  let fresh = 0;
  for (const card of deck) {
    const state = states[card.id];
    if (state) boxes[state.box - 1]++;
    else fresh++;
  }
  const mastered = boxes.slice(masteredBox - 1).reduce((sum, n) => sum + n, 0);
  return { boxes, fresh, mastered };
}

/** 连续学习天数：今天或昨天练过才算连上。 */
export function nextStreak(streak, today) {
  const { days = 0, last = null } = streak ?? {};
  if (last === today) return { days, last };
  return { days: last === today - 1 ? days + 1 : 1, last: today };
}
