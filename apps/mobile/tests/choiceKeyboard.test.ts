import { describe, expect, it } from "bun:test";
import { handleChoiceKeyDown } from "../src/components/ui/choiceKeyboard";

describe("choice keyboard navigation", () => {
  it("activates radio and checkbox once on Space", () => {
    for (const role of ["radio", "checkbox"] as const) {
      let prevented = 0, clicks = 0;
      const target = { click: () => clicks++ };
      handleChoiceKeyDown({ key: " ", currentTarget: target, preventDefault: () => prevented++ }, role);
      expect([prevented, clicks]).toEqual([1, 1]);
    }
  });
  it("moves focus and selection through a radio group, wrapping in both directions", () => {
    const calls: string[] = [];
    const choices = [0, 1, 2].map((i) => ({ focus: () => calls.push(`focus${i}`), click: () => calls.push(`click${i}`) }));
    const group = { querySelectorAll: () => choices };
    const target = Object.assign(choices[0], { closest: () => group });
    let prevented = 0;
    handleChoiceKeyDown({ key: "ArrowLeft", currentTarget: target, preventDefault: () => prevented++ }, "radio");
    handleChoiceKeyDown({ key: "ArrowDown", currentTarget: target, preventDefault: () => prevented++ }, "radio");
    handleChoiceKeyDown({ key: "ArrowUp", currentTarget: target, preventDefault: () => prevented++ }, "radio");
    handleChoiceKeyDown({ key: "ArrowRight", currentTarget: target, preventDefault: () => prevented++ }, "radio");
    expect(calls).toEqual(["focus2", "click2", "focus1", "click1", "focus2", "click2", "focus1", "click1"]);
    expect(prevented).toBe(4);
  });
  it("ignores unrelated keys and checkbox arrows", () => {
    let clicks = 0, prevented = 0;
    const target = { click: () => clicks++ };
    for (const key of ["Enter", "ArrowRight"]) handleChoiceKeyDown({ key, currentTarget: target, preventDefault: () => prevented++ }, "checkbox");
    expect([clicks, prevented]).toEqual([0, 0]);
  });
});

it("maps button chips to aria-pressed and choice chips to checked state", async () => {
  const ui = await Bun.file(new URL("../src/components/ui.tsx", import.meta.url)).text();
  const motion = await Bun.file(new URL("../src/components/ui/motion.tsx", import.meta.url)).text();
  expect(ui).toContain('accessibilityRole === "button" ? (Platform.OS === "web" ? undefined : { selected }) : { checked: selected }');
  expect(ui).toContain('ariaPressed={accessibilityRole === "button" ? Boolean(selected) : undefined}');
  expect(motion).toContain('{ "aria-pressed": ariaPressed }');
});
