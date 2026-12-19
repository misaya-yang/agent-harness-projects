/**
 * 首屏签名图的暂停控件：
 * 环绕动画属于持续非必要动效，必须可暂停（WCAG 2.2.2）。
 * SMIL 动画用 svg.pauseAnimations() 原生暂停；
 * 减弱动效下默认暂停，保持静态构图。
 */
export function initHeroPause(): void {
  const fig = document.querySelector<HTMLElement>("[data-hero-loop]");
  const svg = fig?.querySelector<SVGSVGElement>("svg");
  const btn = document.querySelector<HTMLButtonElement>("[data-loop-pause]");
  if (!fig || !btn) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = motion.matches;
  let visible = false;
  // A chapter change can hide the hero while the SVG remains in the DOM.
  // Temporary suspension must never override the reader's own pause choice.
  const update = (): void => {
    const suspend = paused || !visible || document.hidden;
    fig.classList.toggle("is-paused", suspend);
    btn.setAttribute("aria-pressed", String(paused));
    btn.textContent = paused ? "▶ 恢复" : "⏸ 暂停";
    if (suspend) svg?.pauseAnimations?.();
    else svg?.unpauseAnimations?.();
  };

  btn.addEventListener("click", () => {
    paused = !paused;
    update();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(fig);
  document.addEventListener("visibilitychange", update);
  motion.addEventListener("change", () => { paused = motion.matches; update(); });
  update();
}
