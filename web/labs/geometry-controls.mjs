// Keep capture on the scene. A parameter change replaces the SVG on each move.
// The coordinate transform also handles a stacked and/or magnified panel.
export function dragInFigure(scene, applyValues, selector, valuesAt) {
  let gesture;
  function move(event) {
    if (event.pointerId !== gesture?.pointerId) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(gesture.screenToPlot);
    const values = valuesAt(point, gesture.data);
    if (!values || Object.entries(values).every(([key, value]) => value === gesture.previous?.[key])) return;
    gesture.previous = values;
    applyValues(values);
  }
  scene.addEventListener("pointerdown", event => {
    if (event.button || !event.isPrimary) return;
    const target = event.target.closest(selector);
    const matrix = target?.getScreenCTM();
    if (!matrix) return;
    gesture = { pointerId: event.pointerId, screenToPlot: matrix.inverse(), data: target.dataset };
    scene.setPointerCapture(event.pointerId);
    move(event);
  });
  scene.addEventListener("pointermove", move);
  scene.addEventListener("lostpointercapture", () => { gesture = null; });
}
