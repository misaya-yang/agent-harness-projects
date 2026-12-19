// 手调后不再把上一组示例标成当前值。通知回执也只适用于预设中的那次发送。
export function clearPresetOnEdit(selector: string): void {
  const root = document.querySelector(selector);
  if (!root) return;
  const receipt = root.querySelector<HTMLInputElement>('[data-var="receipt"]');
  const reset = () => {
    root.querySelectorAll("[data-preset]").forEach(button => button.setAttribute("aria-pressed", "false"));
    if (receipt) receipt.value = "0";
  };
  root.querySelectorAll("[data-var]").forEach(input => {
    input.addEventListener("input", reset);
    input.addEventListener("change", reset);
  });
}
