let initialized = false;

// Each project compares the same minimal loop (left) with its own runtime
// (right). Stack the two halves without cloning interactive nodes or SVG ids.
function stackOverview(svg: SVGSVGElement, frame: HTMLElement): void {
  const divider = svg.querySelector(":scope > .ov-divider");
  if (!divider || !divider.nextElementSibling) return;
  const { width, height } = svg.viewBox.baseVal;
  const layers = document.createElementNS("http://www.w3.org/2000/svg", "g");
  layers.classList.add("ov-implementation");
  while (divider.nextElementSibling) layers.append(divider.nextElementSibling);
  svg.append(layers);
  let lastStacked: boolean | undefined;
  const layout = (available: number) => {
    if (!available) return; // A chapter hidden behind the directory has no layout yet.
    const stacked = available < 610;
    if (lastStacked === stacked) return;
    lastStacked = stacked;
    svg.classList.toggle("is-stacked", stacked);
    if (stacked) {
      layers.setAttribute("transform", `translate(${-width / 2} ${height})`);
      divider.setAttribute("visibility", "hidden");
    } else {
      layers.removeAttribute("transform");
      divider.removeAttribute("visibility");
    }
    svg.setAttribute("viewBox", stacked ? `0 0 ${width / 2} ${height * 2}` : `0 0 ${width} ${height}`);
  };
  // Resolve the initial aspect ratio before a deep link scrolls past the
  // overview. A deferred first resize shifts the target on mobile WebKit.
  layout(frame.clientWidth);
  // Changing the viewBox also changes the height of the observed frame.
  // Write only on a width breakpoint crossing and outside the resize callback.
  let scheduled = 0;
  new ResizeObserver(([entry]) => {
    if (!entry.contentRect.width) return;
    cancelAnimationFrame(scheduled);
    scheduled = requestAnimationFrame(() => layout(entry.contentRect.width));
  }).observe(frame);
}

// Keep the original SVG and its event listeners. A fullscreen phone is still
// narrow, so let the reader inspect the drawing at its authored scale too.
function initDiagramReader(): void {
  document.querySelectorAll<SVGSVGElement>(".cx-figure > svg, .diagram-frame > svg").forEach(svg => {
    const frame = document.createElement("div");
    frame.className = "diagram-window";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "diagram-scale";
    button.setAttribute("aria-expanded", "false");
    button.textContent = "放大读图";
    svg.before(button, frame);
    frame.append(svg);
    if (svg.classList.contains("ov-svg")) stackOverview(svg, frame);
    frame.setAttribute("role", "region");
    frame.setAttribute("aria-label", "图表放大后可以左右滚动");
    button.addEventListener("click", () => {
      const zoom = button.getAttribute("aria-expanded") !== "true";
      button.setAttribute("aria-expanded", String(zoom));
      button.textContent = zoom ? "适应宽度" : "放大读图";
      frame.tabIndex = zoom ? 0 : -1;
    });
  });
}

export function initMachineFullscreen(): void {
  if (initialized) return;
  initialized = true;
  initDiagramReader();
  if (!document.fullscreenEnabled) return;

  document.querySelectorAll<HTMLElement>(".machine").forEach((machine) => {
    const bar = machine.querySelector<HTMLElement>(".machine-bar");
    if (!bar || bar.querySelector("[data-machine-fullscreen]")) return;
    const button = document.createElement("button");
    button.className = "cbtn machine-fullscreen-btn";
    button.type = "button";
    button.dataset.machineFullscreen = "";
    button.setAttribute("aria-label", "进入全屏实验视图");
    button.innerHTML = `<span aria-hidden="true">⛶</span><span>全屏视图</span>`;
    button.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement === machine) await document.exitFullscreen();
        else await machine.requestFullscreen();
      } catch {
        // 浏览器或嵌入环境拒绝全屏时保持原布局。
      }
    });
    bar.append(button);
  });

  document.addEventListener("fullscreenchange", () => {
    document.querySelectorAll<HTMLElement>(".machine").forEach((machine) => {
      const active = document.fullscreenElement === machine;
      const button = machine.querySelector<HTMLButtonElement>("[data-machine-fullscreen]");
      machine.classList.toggle("is-fullscreen", active);
      if (!button) return;
      button.setAttribute("aria-label", active ? "退出全屏实验视图" : "进入全屏实验视图");
      button.innerHTML = active
        ? `<span aria-hidden="true">✕</span><span>退出全屏</span>`
        : `<span aria-hidden="true">⛶</span><span>全屏视图</span>`;
    });
  });
}
