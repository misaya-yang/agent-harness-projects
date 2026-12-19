export function setupLessonReader(record, save, get, set) {
  const parts = [...document.querySelectorAll("[data-part]")];
  if (!parts.length) return;
  const folds = [...document.querySelectorAll(".lesson-supplement, .practice-note")];
  const foldId = fold => fold.dataset.note || fold.dataset.part;
  const links = [...document.querySelectorAll(".lesson-outline a")];
  const labs = [...document.querySelectorAll(".learning-lab[id]")];
  const byId = id => document.getElementById(id);
  const clamp = n => Math.max(0, Math.min(1, n));
  const top = el => el.getBoundingClientRect().top + scrollY;
  const offset = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
  let active;
  let activeLinkId;
  let frame;
  let timer;
  let ready = false;
  let changed = false;
  const sections = parts.slice(1);
  const reader = document.querySelector(".paper-reader-main");
  const switcher = reader.querySelector("[data-reading-switch]");
  const turn = reader.querySelector("[data-reading-turn]");
  const modes = [...switcher.querySelectorAll("[data-mode]")];
  const chapterEnds = sections.findLastIndex(section => section.dataset.part.startsWith("section-"));
  // The old default was paginated, so a saved position alone is not a preference.
  let single = get("reading-mode", "all") === "step";
  let current;

  function displaySection(part) {
    current = sections.includes(part) ? part : sections[0];
    const index = sections.indexOf(current);
    for (const section of sections) section.hidden = single && section !== current;
    if (single && current.matches("details")) current.open = true;
    reader.classList.toggle("is-stepped", single);
    for (const button of modes) button.setAttribute("aria-pressed", String(single === (button.dataset.mode === "step")));
    switcher.hidden = false;
    const title = current.querySelector("h2").textContent;
    switcher.querySelector("[data-reading-place]").textContent = !single ? `全课 ${chapterEnds + 1} 节` :
      index > chapterEnds ? title : `第 ${index + 1} / ${chapterEnds + 1} 节`;
    turn.hidden = !single;
    for (const [selector, target, arrow] of [["before", sections[index - 1], "← "], ["after", sections[index + 1], "→ "]]) {
      const link = turn.querySelector("[data-" + selector + "]");
      link.hidden = !target;
      if (target) {
        link.href = "#" + target.dataset.part;
        link.textContent = arrow + target.querySelector("h2").textContent;
      }
    }
    for (const end of reader.querySelectorAll(".lesson-end, .lesson-sequence")) end.hidden = single && index < chapterEnds;
    activeLinkId = undefined;
  }

  for (const button of modes) button.addEventListener("click", () => {
    const step = button.dataset.mode === "step";
    if (single === step) return;
    // Preserve the reader's position in the selected section when previously
    // hidden sections above it enter or leave the flow.
    const anchor = active === parts[0] || !active ? current : active;
    const before = anchor.getBoundingClientRect().top;
    single = step;
    set("reading-mode", step ? "step" : "all");
    displaySection(anchor);
    if (before <= innerHeight && anchor !== sections[0]) {
      scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: "instant" });
    }
    update();
  });

  function reveal(target) {
    const fold = target?.closest(".lesson-supplement, .practice-note, .intro-notes");
    if (fold) fold.open = true;
  }
  function track() {
    frame = 0;
    const cursor = offset() + 2;
    const line = scrollY + cursor;
    active = single ? current : parts.findLast(item => top(item) <= line) ?? parts[0];
    const lab = labs.find(figure => {
      // A box read inside a skipped section would force all its KaTeX to lay out.
      if (!active.contains(figure)) return false;
      const box = figure.getBoundingClientRect();
      return box.top <= cursor && box.bottom > cursor;
    });
    const linkId = lab?.id ?? active.dataset.part;
    if (activeLinkId === linkId) return;
    activeLinkId = linkId;
    for (const link of links) {
      if (link.hash.slice(1) === linkId && link.pathname === location.pathname) {
        link.setAttribute("aria-current", "location");
        const margin = link.closest(".reader-margin");
        if (margin && margin.clientHeight && !margin.matches(":hover, :focus-within")) {
          const y = link.getBoundingClientRect().top - margin.getBoundingClientRect().top;
          if (y < 0 || y + link.offsetHeight > margin.clientHeight) margin.scrollTop += y - 50;
        }
      } else link.removeAttribute("aria-current");
    }
  }
  function bounds(part) {
    if (single) return { start: 0, length: Math.max(1, document.documentElement.scrollHeight - innerHeight) };
    const start = part === parts[0] ? 0 : top(part) - offset();
    const next = parts[parts.indexOf(part) + 1];
    const end = next ? top(next) - offset() : document.documentElement.scrollHeight - innerHeight;
    return { start, length: Math.max(1, end - start) };
  }
  function remember() {
    if (!ready || !changed) return;
    track();
    const { start, length } = bounds(active);
    save({ scroll: Math.round(scrollY), position: {
      section: active.dataset.part, fraction: clamp((scrollY - start) / length),
      mode: single ? "step" : "all", readerVersion: 2,
      open: folds.filter(fold => fold.open).map(foldId),
      notes: document.querySelector(".intro-notes")?.open ?? false,
    } });
  }
  function update() {
    if (!ready) return;
    changed = true;
    if (!frame) frame = requestAnimationFrame(track);
    clearTimeout(timer);
    timer = setTimeout(remember, 180);
  }

  // Open a folded destination before the browser performs its native anchor jump.
  document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = byId(link.hash.slice(1));
    const part = target?.closest("[data-part]");
    // Changing sections rewrites the two pager links. Let the URL take the
    // requested value first, otherwise a click on “next” skips a section.
    if (part && single) {
      event.preventDefault();
      if (location.hash === link.hash) follow();
      else location.hash = link.hash;
      return;
    }
    reveal(target);
  });
  const fragment = () => byId(location.hash.slice(1));
  const follow = () => {
    const target = fragment();
    if (target?.closest("[data-part]")) {
      displaySection(target.closest("[data-part]"));
      reveal(target);
      if (single && target.id === current.dataset.part) {
        switcher.scrollIntoView();
        const heading = current.querySelector("h2");
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      } else target.scrollIntoView();
    } else if (single && !location.hash) {
      displaySection(sections[0]);
      scrollTo(0, 0);
    }
    update();
  };
  addEventListener("hashchange", follow);
  const position = record.position;
  const reload = performance.getEntriesByType("navigation")[0]?.type === "reload";
  const resume = (!location.hash && new URLSearchParams(location.search).has("resume")) ||
    (reload && (!location.hash || fragment()?.closest("[data-part]")?.dataset.part === position?.section));
  const savedPart = parts.find(part => part.dataset.part === (position?.section || "lesson-intro"));
  displaySection(resume && savedPart ? savedPart : fragment()?.closest("[data-part]"));
  if (resume && position) {
    if (position.readerVersion === 2 && Array.isArray(position.open)) {
      for (const fold of folds) fold.open = position.open.includes(foldId(fold));
    } else reveal(savedPart);
    const notes = document.querySelector(".intro-notes");
    if (notes) notes.open = Boolean(position.notes);
  }
  if (!resume || !savedPart) reveal(fragment());

  function restore() {
    if (resume && savedPart && position && (position.mode ?? "all") !== (single ? "step" : "all")) {
      if (!single) savedPart.scrollIntoView();
    } else if (resume && savedPart && position) {
      const { start, length } = bounds(savedPart);
      // The paginated reader stored pageFraction; the continuous reader stores fraction.
      scrollTo(0, start + clamp(position.fraction ?? position.pageFraction ?? 0) * length);
    } else if (fragment()) {
      reveal(fragment());
      fragment().scrollIntoView();
    } else if (resume && Number.isFinite(record.scroll)) scrollTo(0, record.scroll);
    ready = true;
    changed = Boolean(location.hash || resume);
    track();
  }
  document.fonts.ready.then(restore);
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", () => { if (ready) track(); });
  reader.addEventListener("toggle", update, true);
  addEventListener("pagehide", remember);
}
