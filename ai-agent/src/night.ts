import { initTheme } from "./modules/theme";
import { initSeriesNav } from "./modules/series-nav";
import { clock, planTrip, readTrip, reportRun, tripQuery, type Place } from "./modules/night-model";
import { initTimeline } from "./modules/night-timeline";

initTheme();
initSeriesNav();

const root = document.querySelector<HTMLElement>(".night-lesson")!;
const get = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const buttons = (selector: string) => root.querySelectorAll<HTMLButtonElement>(selector);
const show = (selector: string, value: string) => { get(selector).textContent = value; };
const trip = readTrip(new URLSearchParams(location.search));
const early = get<HTMLInputElement>("[data-early]");
const reserve = get<HTMLInputElement>("[data-reserve]");
const settings = get<HTMLDetailsElement>(".night-more");
const ticket = get("[data-ticket]");
const save = get<HTMLAnchorElement>("[data-save]");
const album = get<HTMLAnchorElement>("[data-album]");
const connections = root.querySelectorAll<HTMLAnchorElement>("[data-trip]");
const albumUrl = new URL(location.origin === "http://127.0.0.1:5173" ? "http://127.0.0.1:4173/album.html" : album.href);

early.checked = trip.stay === 1230;
reserve.checked = trip.reserve > 0;
settings.open = early.checked || reserve.checked;
let layer = "";
let delegated = false;
const updateTimeline = initTimeline(planTrip(trip).selected);

function mark(selector: string, selected: string): void {
  buttons(selector).forEach(option => option.setAttribute("aria-pressed", String(option.value === selected)));
}

function showReport(): void {
  const cited = get<HTMLInputElement>('[name="report"][value="cited"]').checked;
  const run = reportRun(planTrip(trip).selected, delegated, cited);
  get(".night-handoff").hidden = !delegated;
  show("[data-kept]", !delegated ? "两万字原文和车次" : cited ? "带出处的摘录和车次" : "一句结论和车次");
  show("[data-overhead]", delegated ? `派单和回传共 ${run.overhead} 秒` : "无需交接");
  show("[data-report-time]", `${run.finish} 秒`);
  show("[data-report]", run.evidence);
  show("[data-verdict]", run.verdict);
}

function drawMap(): void {
  const { routes, selected, feasible, reason } = planTrip(trip);
  mark("button.night-pin, .night-stops button", trip.place);
  mark("[data-deadline] button", String(trip.home));
  mark("[data-focus] button", layer);
  show("[data-stay]", clock(trip.stay));
  show("[data-home]", clock(trip.home));
  show("[data-margin-wish]", trip.reserve ? "，还想留 15 分钟余量" : "");
  show("[data-follow]", trip.home === 1350 ? "如果可以晚半小时回家呢？" : "如果要赶在 22:30 到家呢？");
  for (const site of routes) {
    const pin = get(`.night-pin[value="${site.id}"]`);
    const row = get(`.night-stops button[value="${site.id}"]`);
    const route = get<SVGPathElement>(`[data-route="${site.id}"]`);
    route.classList.toggle("chosen", site.id === trip.place);
    route.classList.toggle("available", site.feasible);
    row.classList.toggle("available", site.feasible);
    pin.classList.toggle("available", site.feasible);
    const info = layer === "cloud" ? ` ${site.cloud}%` : layer === "bus" ? ` ${clock(site.leave)}` : "";
    pin.querySelector("span")!.textContent = site.name + info;
    const label = `${site.name}，云量 ${site.cloud}%，${clock(site.leave)} 发车，${clock(site.arrive)} 到家，${site.issue || `余量 ${site.margin} 分钟`}`;
    pin.setAttribute("aria-label", label);
    row.setAttribute("aria-label", label);
  }
  show("[data-result]", selected.feasible ? `回程还余 ${selected.margin} 分钟。` : reason);
  const change = get("[data-change]");
  change.hidden = !ticket.hidden || (trip.home === 1350 && !early.checked && !reserve.checked && selected.id === "lake");
  const viable = feasible.map(site => site.name).join("、");
  change.textContent = feasible.length === 0 ? "三条路线都不合适。月湖能按时到家，但只剩 10 分钟，试着放宽一个条件。"
    : !selected.feasible ? `${clock(selected.leave)} 发车，${clock(selected.arrive)} 到家。按现在的条件，可以选${viable}。`
    : feasible.length === 1 ? reason : `${viable}都可行。${reason}`;
  show("[data-pick] span", selected.feasible ? "选" + selected.name : feasible.length ? "改看" + feasible[0].name : "恢复原条件");
  if (!ticket.hidden) {
    const plan = `${selected.name}，云量 ${selected.cloud}%。看到 ${clock(trip.stay)}，等 ${selected.wait} 分钟，${clock(selected.leave)} 发车，${clock(selected.arrive)} 到家。离 ${clock(trip.home)} 还有 ${selected.margin} 分钟。`;
    show("[data-itinerary]", plan);
    show("[data-reason]", reason);
    const replay = new URL(location.pathname, location.origin);
    replay.search = tripQuery(trip).toString();
    replay.hash = "map";
    save.download = `观星行程·${selected.name}.txt`;
    save.href = "data:text/plain;charset=utf-8," + encodeURIComponent([
      "今晚去看星星 · 虚构行程", trip.reserve ? `今晚不开车，至少留 ${trip.reserve} 分钟余量。` : "今晚不开车。", plan, reason,
      "", "回到这张地图", replay.href,
    ].join("\n"));
  }
  albumUrl.searchParams.set("photo", selected.photo);
  album.href = albumUrl.href;
  connections.forEach(link => { link.search = tripQuery(trip).toString(); });
  show("[data-closing]", selected.feasible ? `把${selected.name}的夜色留在相册里` : `看看相册里像${selected.name}的夜色`);
  showReport();
  updateTimeline(selected);
}

function changeTrip(): void {
  trip.stay = early.checked ? 1230 : 1290;
  trip.reserve = reserve.checked ? 15 : 0;
  const url = new URL(location.href);
  tripQuery(trip).forEach((value, key) => url.searchParams.set(key, value));
  history.replaceState(history.state, "", url);
  ticket.hidden = true;
  drawMap();
}

window.addEventListener("popstate", () => {
  const restored = readTrip(new URLSearchParams(location.search));
  if (tripQuery(restored).toString() === tripQuery(trip).toString()) return;
  Object.assign(trip, restored);
  early.checked = trip.stay === 1230;
  reserve.checked = trip.reserve > 0;
  settings.open = early.checked || reserve.checked;
  ticket.hidden = true;
  drawMap();
});

early.addEventListener("change", changeTrip);
reserve.addEventListener("change", changeTrip);
buttons("button.night-pin, .night-stops button").forEach(button => button.addEventListener("click", () => {
  trip.place = button.value as Place;
  changeTrip();
}));
buttons("[data-deadline] button").forEach(button => button.addEventListener("click", () => {
  trip.home = Number(button.value);
  changeTrip();
}));
buttons("[data-focus] button").forEach(button => button.addEventListener("click", () => {
  layer = layer === button.value ? "" : button.value;
  drawMap();
}));
get("[data-pick]").addEventListener("click", () => {
  const { selected, feasible } = planTrip(trip);
  if (!selected.feasible) {
    if (feasible.length) trip.place = feasible[0].id;
    else {
      Object.assign(trip, readTrip(new URLSearchParams()));
      reserve.checked = early.checked = false;
    }
    changeTrip();
    return;
  }
  ticket.hidden = false;
  drawMap();
  save.focus({ preventScroll: true });
  ticket.scrollIntoView({ block: "nearest" });
});

buttons("[data-reader] button").forEach(button => button.addEventListener("click", () => {
  delegated = button.value === "worker";
  mark("[data-reader] button", button.value);
  showReport();
}));
get(".night-handoff").addEventListener("change", showReport);
buttons("[data-memory] button").forEach(button => button.addEventListener("click", () => {
  mark("[data-memory] button", button.value);
  const ask = button.value === "ask";
  show("[data-next]", ask ? "“明早这趟也想避开开车吗？我可以先帮你查车次。”" : "“明早可以坐公交、打车或自己开车。你更想选哪一种？”");
  show("[data-scope]", ask ? "下次规划先问一句。保留的是待确认的问题，没有把“今天”写成“永远”。" : "今晚的行程结束，出行限制就到期。第二天重新比较可用的交通方式。");
}));

root.querySelectorAll<HTMLButtonElement | HTMLFieldSetElement | HTMLInputElement>("#map [disabled], #delegate [disabled], #memory [disabled]")
  .forEach(element => { element.disabled = false; });
drawMap();

// Keep all four chapters readable and linkable, including when JavaScript is unavailable.
const chapters = [...root.querySelectorAll("section")];
const links = document.querySelectorAll<HTMLAnchorElement>('.night-rail a[href^="#"]');
function highlightChapter(): void {
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  const active = atBottom ? chapters.at(-1) : chapters.filter(part => part.getBoundingClientRect().top <= window.innerHeight * .33).at(-1);
  links.forEach(link => {
    if (link.hash === "#" + (active?.id || "map")) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}
window.addEventListener("scroll", highlightChapter, { passive: true });
window.addEventListener("resize", highlightChapter);
highlightChapter();
