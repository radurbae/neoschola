export function handleChoiceKeyDown(event: { key: string; currentTarget: HTMLElement; preventDefault: () => void }, role: "radio" | "checkbox") {
  if (event.key === " " || event.key === "Spacebar") {
    event.preventDefault();
    event.currentTarget.click();
    return;
  }
  if (role !== "radio") return;
  const direction = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
    : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
  if (!direction) return;
  const group = event.currentTarget.closest('[role="radiogroup"]');
  if (!group) return;
  const choices = Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]:not([aria-disabled="true"])'));
  const index = choices.indexOf(event.currentTarget);
  if (index < 0 || choices.length === 0) return;
  event.preventDefault();
  const next = choices[(index + direction + choices.length) % choices.length];
  next.focus();
  next.click();
}
