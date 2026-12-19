// The atlas is fictional. Times are integer minutes after midnight, all on the same day.
export const sites = [
  { id: "peak", name: "北山", cloud: 5, leave: 20 * 60 + 40, arrive: 21 * 60 + 30, photo: "pines", page: 7 },
  { id: "lake", name: "月湖", cloud: 15, leave: 21 * 60 + 40, arrive: 22 * 60 + 20, photo: "lake", page: 14 },
  { id: "pier", name: "旧码头", cloud: 8, leave: 22 * 60, arrive: 22 * 60 + 50, photo: "lighthouse", page: 19 },
] as const;

export type Place = (typeof sites)[number]["id"];
export type Trip = { place: Place; stay: number; home: number; reserve: number };

export function clock(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

export function readTrip(params: URLSearchParams): Trip {
  return {
    place: sites.find(site => site.id === params.get("place"))?.id ?? "lake",
    stay: params.get("stay") === "20:30" ? 1230 : 1290,
    home: params.get("home") === "23:00" ? 1380 : 1350,
    reserve: params.get("reserve") === "15" ? 15 : 0,
  };
}

export function tripQuery(trip: Trip): URLSearchParams {
  return new URLSearchParams({
    place: trip.place, stay: clock(trip.stay), home: clock(trip.home), reserve: String(trip.reserve),
  });
}

export function planTrip({ place, stay, home, reserve }: Trip) {
  const routes = sites.map(site => {
    const wait = site.leave - stay;
    const margin = home - site.arrive;
    const issue = wait < 0 ? `得提前 ${-wait} 分钟离开` : margin < 0 ? `到家晚 ${-margin} 分钟`
      : margin < reserve ? `余量还差 ${reserve - margin} 分钟` : "";
    return { ...site, margin, wait, issue, feasible: !issue };
  });
  const selected = routes.find(site => site.id === place)!;
  const feasible = routes.filter(site => site.feasible);
  const best = feasible.find(site => site.cloud < selected.cloud && site.margin > selected.margin);
  const clearer = feasible.find(site => site.cloud < selected.cloud && site.margin < selected.margin);
  const calmer = feasible.find(site => site.margin > selected.margin && site.cloud > selected.cloud);
  const reason = !selected.feasible ? `${selected.name}${selected.issue}。`
    : best ? `${best.name}更晴，也更早到家。选${selected.name}能再多待 ${selected.leave - best.leave} 分钟。`
    : calmer ? `比${calmer.name}少 ${calmer.cloud - selected.cloud} 个百分点的云量，少留 ${calmer.margin - selected.margin} 分钟。`
    : clearer ? `比${clearer.name}多留 ${selected.margin - clearer.margin} 分钟，云量高 ${selected.cloud - clearer.cloud} 个百分点。`
    : feasible.length === 1 ? `只有${selected.name}能同时满足时间要求。` : `${selected.name}云量最低，回程余量也最多。`;
  return { routes, selected, feasible, reason };
}

export type RouteChoice = ReturnType<typeof planTrip>["selected"];

// A start can move up to the other query's duration. The whole run always fits an 8 s axis.
export function schedule(weatherStart: number, busStart: number, dependent: boolean) {
  const weather = dependent ? 0 : weatherStart;
  const cloudReady = weather + 4;
  const bus = dependent ? cloudReady : busStart;
  const busReady = bus + 3;
  const merge = Math.max(cloudReady, busReady);
  return { weather, cloudReady, bus, busReady, merge, finish: merge + 1 };
}

export function traceAt(run: ReturnType<typeof schedule>, second: number, route: RouteChoice) {
  const { weather, cloudReady, bus, busReady, merge, finish } = run;
  const missing = [second < cloudReady && "云量", second < busReady && "车次"].filter(Boolean);
  return {
    cloud: second < weather ? "还未查询" : second < cloudReady ? "查询中" : `${route.name}云量 ${route.cloud}%`,
    bus: second < bus ? "还未查询" : second < busReady ? "查询中" : `${clock(route.leave)} 发车，${clock(route.arrive)} 到家`,
    merge: second < merge ? `等${missing.join("和")}` : second < finish ? "两项到齐，正在合并"
      : route.feasible ? `${route.name}可行，还余 ${route.margin} 分钟` : `${route.name}${route.issue}`,
  };
}

export function reportRun(route: RouteChoice, delegated: boolean, cited: boolean) {
  // A separate experiment: a 6 s reading task replaces the 4 s weather lookup.
  const overhead = delegated ? 2 : 0;
  const complete = !delegated || cited;
  const evidence = `今晚 20:00–22:00，${route.name}云量 ${route.cloud}%（《海湾夜报》第 ${route.page} 页）。山路和水边的照明情况待核实。`;
  return {
    overhead, finish: Math.max(6 + overhead, 3) + 1,
    evidence: complete ? evidence : "适合出发。",
    verdict: !route.feasible ? `${route.name}${route.issue}。光看天气，做不了返程决定。`
      : !complete ? "这句话没说哪里、几点。主助手只能确认赶得上车，还得追问这份预报是否覆盖今晚的观星时段。"
      : `观星时段有预报，${route.name}也有合适的返程车。可以列入行程，照明情况仍需单独核实。`,
  };
}
