import { schedule, traceAt, type RouteChoice } from "./night-model";

export function initTimeline(route: RouteChoice): (place: RouteChoice) => void {
  const root = document.querySelector<HTMLElement>("#timing")!;
  const get = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const weather = get<HTMLInputElement>("[data-weather-start]");
  const bus = get<HTMLInputElement>("[data-bus-start]");
  const time = get<HTMLInputElement>("#scrub");
  const playback = get<HTMLButtonElement>("[data-play]");
  const presets = root.querySelectorAll<HTMLButtonElement>("[data-order] button");
  const records = root.querySelectorAll(".night-trace div");
  let run = schedule(0, 0, false);
  let timer = 0;

  function renderSecond(): void {
    const now = Number(time.value);
    const trace = traceAt(run, now, route);
    get("output").textContent = String(now);
    get(".night-cursor").style.left = now / 8 * 100 + "%";
    time.setAttribute("aria-valuetext", `第 ${now} 秒，共 ${run.finish} 秒`);
    playback.textContent = timer ? "暂停" : now === run.finish ? "重播" : now === 0 ? "播放" : "继续";
    [trace.cloud, trace.bus, trace.merge].forEach((text, i) => {
      records[i].querySelector("dd")!.textContent = text;
      records[i].classList.toggle("ready", now >= [run.cloudReady, run.busReady, run.finish][i]);
    });
  }

  function pause(): void {
    window.clearInterval(timer);
    timer = 0;
    renderSecond();
  }

  function drawSchedule(linked = false): void {
    run = schedule(Number(weather.value), Number(bus.value), linked);
    const { cloudReady, busReady, merge, finish } = run;
    const serial = run.bus === cloudReady && run.weather === 0;
    const mode = linked ? "linked" : serial ? "sequence" : !run.bus && !run.weather ? "parallel" : "";
    presets.forEach(button => button.setAttribute("aria-pressed", String(button.value === mode)));
    weather.disabled = bus.disabled = linked;
    const path = (name: string, d: string) => get(name).setAttribute("d", d);
    // One hundred SVG units per second; dotted lines occupy only the time spent waiting.
    const x = merge * 100;
    for (const [key, control, y, start, end] of [
      ["weather", weather, 30, run.weather, cloudReady],
      ["bus", bus, 90, run.bus, busReady],
    ] as const) {
      control.value = String(start);
      control.setAttribute("aria-valuetext", `第 ${start} 秒开始，第 ${end} 秒返回`);
      const finishX = Math.min(x - 32, end * 100);
      const join = `C${x - 12} ${y} ${x - 20} 60 ${x} 60`;
      path(`[data-wire="${key}"]`, `M${start * 100} ${y}H${finishX}` + (end === merge ? join : ""));
      path(`[data-wait="${key}"]`, end < merge ? `M${finishX} ${y}H${x - 32}${join}` : "");
    }
    path('[data-wire="merge"]', `M${x} 60H${finish * 100}`);
    get(".night-join").style.left = merge / 8 * 100 + "%";
    get("[data-duration]").textContent = `${finish} 秒`;
    get("[data-equation]").textContent = linked || serial ? "4 + 3 + 1" : `max(${cloudReady}, ${busReady}) + 1`;
    get("[data-drag]").textContent = linked ? "站号到手才能发车次请求，两个起点已锁定。" : "拖动两个圆点，改变查询的开始时间。";
    const left = Math.abs(cloudReady - busReady);
    const waiting = cloudReady === busReady ? "两项恰好一起返回。" :
      `${cloudReady < busReady ? "云量" : "车次"}先回来，还要等 ${left} 秒。`;
    get("[data-schedule]").textContent = linked
      ? "换一家车次服务，它只接受天气查询返回的站号。即使请两位助手，第 4 秒之前也没人能发出车次请求。"
      : serial ? "天气花了 4 秒，车次又花 3 秒，合并再用 1 秒。两次查询都知道地点，车次真的要等到第 4 秒吗？"
      : mode === "parallel" ? "第 3 秒，车次回来了，还得等 1 秒才能拿到云量。再花 1 秒合并，一个助手同时发起两次查询，就把 8 秒缩到 5 秒。"
      : `${waiting}第 ${merge} 秒开始合并，再用 1 秒。与依次查的 8 秒相比，${finish < 8 ? `省下 ${8 - finish} 秒。` : "没有省下时间。"}`;
    [[run.weather, cloudReady], [run.bus, busReady], [merge, finish]].forEach(([start, end], i) => {
      records[i].querySelector("small")!.textContent = `${start}–${end} 秒`;
    });
    time.max = String(finish);
    time.value = String(finish);
    pause();
  }

  presets.forEach(button => button.addEventListener("click", () => {
    weather.value = "0";
    bus.value = button.value === "parallel" ? "0" : "4";
    drawSchedule(button.value === "linked");
  }));
  weather.addEventListener("input", () => drawSchedule());
  bus.addEventListener("input", () => drawSchedule());
  time.addEventListener("input", pause);
  playback.addEventListener("click", () => {
    if (timer) return pause();
    if (Number(time.value) === run.finish) time.value = "0";
    timer = window.setInterval(() => {
      time.stepUp();
      if (Number(time.value) === run.finish) pause();
      else renderSecond();
    }, 1000);
    renderSecond();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && timer) pause();
  }).observe(root);
  get<HTMLFieldSetElement>("[data-order]").disabled = time.disabled = playback.disabled = false;
  drawSchedule();
  return place => { route = place; renderSecond(); };
}
