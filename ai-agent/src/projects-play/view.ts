export type Draw = (input: (name: string) => string, form: HTMLFormElement) => {
  illustration: string;
  explanation: string;
  recall?: string;
};

// Only replace the illustration. Controls stay mounted so dragging, keyboard
// focus and native radio-group navigation survive every change.
export function experiment(id: string, draw: Draw) {
  const form = document.querySelector<HTMLFormElement>("#" + id + " form")!;
  const view = form.querySelector<HTMLElement>("[data-pp-view]")!;
  const status = form.querySelector<HTMLElement>("[data-pp-result]")!;
  const recall = document.querySelector<HTMLElement>('[data-pp-recall="' + id + '"]');
  function render(interacted = true) {
    // Disabled choices still need their previous selection when re-enabled.
    const state = draw(name => (form.elements.namedItem(name) as HTMLInputElement | RadioNodeList).value, form);
    view.innerHTML = state.illustration;
    status.textContent = state.explanation;
    for (const output of form.querySelectorAll<HTMLOutputElement>("output[data-value]")) {
      output.value = field(form, output.dataset.value!).value;
    }
    if (recall) {
      recall.hidden = !(interacted && state.recall);
      recall.querySelector("span")!.textContent = state.recall ?? "";
    }
  }
  form.addEventListener("input", () => render());
  form.addEventListener("submit", event => event.preventDefault());
  form.addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    if (button.hasAttribute("data-pp-reset")) {
      form.reset();
      render(false);
    }
  });
  render(false);
  form.hidden = false;
  return render;
}

export function field(form: HTMLFormElement, name: string) {
  return form.elements.namedItem(name) as HTMLInputElement;
}

// Position each bar and its striped, completed-but-uncommitted portion
// against one common scale. Text labels carry the same values.
export function bar(start: number, end: number, commit: number, span: number, cursor?: number) {
  const pct = (time: number) => (100 * time / span) + "%";
  const part = (type: string, from: number, to: number) => to > from
    ? `<i class="pp-${type}" style="left:${pct(from)};width:${pct(to - from)}"></i>` : "";
  const tick = span <= 10 ? 1 : 15;
  return `<span class="pp-track" style="--tick:${pct(tick)}" aria-hidden="true">${part("work", start, end)}${part("wait", end, commit)}${cursor === undefined ? "" : `<b style="left:${pct(cursor)}"></b>`}</span>`;
}

// The reader replaces the static chapter index. Preserve the original hash
// links for script-free reading and point the shortcut at the visible index.
document.addEventListener("DOMContentLoaded", () => {
  const mapLink = document.querySelector<HTMLAnchorElement>(".hero-cta [data-pp-map]");
  if (mapLink && document.getElementById("reader-map")) mapLink.href = "#reader-map";
}, { once: true });
