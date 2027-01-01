/**
 * The rule builders as a React Native app renders them (FUT-9321, part B):
 * each imported by path under the `react-native` condition and driven by what
 * a person does on it.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type JSX } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Fields, FormContainer } from "@12-apps/ui/form/total-form";

import type { DiscountSchedule } from "../../engine/schedule";
import type { ComboRequirement } from "../../engine/types";
import type { WireTargetGroup } from "../api";
import { ComboRewardFields } from "../combo-reward-fields";
import { blankSlot, ComboSlotBuilder } from "../combo-slot-builder";
import { DaysUnknownListNotice, DaysUnknownNotice, nameCell } from "../days-unknown-notice";
import { COMBO_REWARDS } from "../form-kind";
import { FreeUnitsBuilder } from "../free-units-builder";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import { blankWindow, ScheduleBuilder } from "../schedule-builder";
import HARNESS_TARGETS from "./fixtures/harness-targets.json";

const copy = PT_BR_DISCOUNTS_WEB_COPY;
const GROUPS = HARNESS_TARGETS as WireTargetGroup[];

const press = (testId: string): void => void fireEvent.click(screen.getByTestId(testId));
const type = (testId: string, value: string): void => void fireEvent.change(screen.getByTestId(testId), { target: { value } });
const text = (testId: string): string | null => screen.getByTestId(testId).textContent;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the schedule builder on native", () => {
  function mount(first: DiscountSchedule, error: string | null = null): { now: () => DiscountSchedule; container: HTMLElement } {
    const seen = [first];
    function Host(): JSX.Element {
      const [schedule, setSchedule] = useState(first);
      seen.push(schedule);
      return <ScheduleBuilder schedule={schedule} copy={copy} timezone="America/Sao_Paulo" error={error} onChange={setSchedule} />;
    }
    const { container } = render(<Host />);
    return { now: () => seen.at(-1) ?? first, container };
  }

  it("a day goes on and off, and says which it is", () => {
    const { now, container } = mount({ windows: [blankWindow()] });
    press("schedule-day-0-Sex");
    expect(now().windows[0]?.days).toEqual([4]);
    expect(screen.getByTestId("schedule-day-0-Sex").getAttribute("aria-pressed")).toBe("true");
    expect(text("schedule-summary-0")).toBe("Toda sexta, das 16:00 às 20:00.");
    press("schedule-day-0-Sex");
    expect(now().windows[0]?.days).toEqual([]);
    expect(container.innerHTML).not.toContain("Mui");
  });

  it.each([
    [copy.schedule.presetEveryDay, [0, 1, 2, 3, 4, 5, 6]],
    [copy.schedule.presetWeekdays, [0, 1, 2, 3, 4]],
    [copy.schedule.presetWeekend, [5, 6]],
  ])("the shortcut %s writes its days", (label, days) => {
    const { now } = mount({ windows: [] });
    press(`schedule-preset-${label}`);
    expect(now().windows).toEqual([{ ...blankWindow(), days }]);
  });

  it("a range past midnight is read back as the next day", async () => {
    const { now } = mount({ windows: [{ days: [4], from: "16:00", to: "20:00" }] });
    type("schedule-from-0", "22:00");
    type("schedule-to-0", "02:00");
    await waitFor(() => expect(now().windows[0]).toMatchObject({ from: "22:00", to: "02:00" }));
    expect(text("schedule-summary-0")).toBe("Toda sexta, das 22:00 às 02:00 do dia seguinte.");
  });

  it("a clock asks the phone for digits, five characters at most", () => {
    mount({ windows: [blankWindow()] });
    const clock = screen.getByTestId("schedule-from-0");
    expect(["inputmode", "maxlength", "autocomplete"].map((name) => clock.getAttribute(name))).toEqual(["numeric", "5", "off"]);
  });

  it("a second range is added, and either is removed", () => {
    const { now } = mount({ windows: [{ days: [4], from: "16:00", to: "20:00" }] });
    expect(screen.queryAllByTestId("schedule-remove-0")).toHaveLength(0);
    press("schedule-add-window");
    expect(now().windows).toHaveLength(2);
    press("schedule-remove-0");
    expect(now().windows).toEqual([blankWindow()]);
  });

  it("a refusal sits in the row it is about", () => {
    mount({ windows: [{ days: [4], from: "16:00", to: "20:00" }, blankWindow()] }, copy.schedule.daysRequired);
    expect(screen.getByTestId("schedule-window-1").contains(screen.getByTestId("schedule-builder-message"))).toBe(true);
    expect(text("schedule-builder-message")).toBe(copy.schedule.daysRequired);
  });
});

describe("the unknown-days notice on native", () => {
  it("the host's handler opens the time zone", () => {
    const open = vi.fn();
    render(<DaysUnknownNotice copy={copy} message="Datas" timeZoneSettings={{ onClick: open }} dataTestId="notice" />);
    expect(text("notice")).toContain("Datas");
    press("discounts-open-time-zone");
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("a route draws the same words, and no settings draw no link", () => {
    render(<DaysUnknownNotice copy={copy} message="Datas" timeZoneSettings={{ href: "/fuso" }} dataTestId="notice" />);
    expect(text("discounts-open-time-zone")).toBe(copy.window.openTimeZone);
    cleanup();
    render(<DaysUnknownNotice copy={copy} message="Datas" dataTestId="notice" />);
    expect(screen.queryAllByTestId("discounts-open-time-zone")).toHaveLength(0);
  });

  it("the list says it once, and not for rows whose days are known", () => {
    const unknown = { record: { daysUnknown: true } };
    render(<DaysUnknownListNotice rows={[unknown, unknown]} copy={copy} />);
    expect(text("discounts-days-unknown-notice")).toContain(copy.window.daysUnknownList);
    cleanup();
    render(<DaysUnknownListNotice rows={[{ record: {} }]} copy={copy} />);
    expect(screen.queryAllByTestId("discounts-days-unknown-notice")).toHaveLength(0);
  });

  it("a long name keeps its words, with the marker of a paused rule under it", () => {
    const name = "Promoção de aniversário da loja ".repeat(4).trim();
    render(nameCell({ name, record: { daysUnknown: true, active: false } }, copy));
    expect(screen.getByText(name).className).toContain("css-text");
    expect(text("discount-days-unknown-marker")).toBe(copy.window.daysUnknownPaused);
  });
});

describe("the combo's groups on native", () => {
  function mount(first: ComboRequirement[]): { now: () => ComboRequirement[] } {
    const seen = [first];
    function Host(): JSX.Element {
      const [slots, setSlots] = useState(first);
      seen.push(slots);
      return <ComboSlotBuilder slots={slots} groups={GROUPS} copy={copy} onChange={setSlots} />;
    }
    render(<Host />);
    return { now: () => seen.at(-1) ?? first };
  }

  it("from none: a group is added, counted, refused while empty, and removed", async () => {
    const { now } = mount([]);
    expect(screen.queryAllByTestId("combo-summary")).toHaveLength(0);
    press("combo-add-slot");
    expect(now()).toEqual([blankSlot()]);
    expect(screen.getByTestId("combo-slot-0").contains(screen.getByTestId("combo-slot-0-message"))).toBe(true);
    expect(text("combo-slot-0-message")).toBe(copy.form.comboSlotTargetRequired);
    type("combo-slot-0-quantity", "3");
    await waitFor(() => expect(now()[0]?.quantity).toBe(3));
    expect(text("combo-summary")).toContain("3");
    press("combo-slot-0-remove");
    expect(now()).toEqual([]);
  });

  it("a zero count is refused under its own box", async () => {
    mount([{ ...blankSlot(), menuItemIds: ["item-cafe"] }, blankSlot()]);
    type("combo-slot-0-quantity", "0");
    await waitFor(() => expect(text("combo-slot-0-quantity-message")).toBe(copy.form.invalidComboQuantity));
    expect(screen.queryAllByTestId("combo-slot-0-message")).toHaveLength(0);
    expect(screen.getByTestId("combo-slot-1-message")).toBeTruthy();
  });
});

describe("the free units on native", () => {
  it("draws both counts, the refusal and the host's hint", () => {
    render(
      <FreeUnitsBuilder
        slots={[{ quantity: 3, categoryIds: [], menuItemIds: ["item-cafe"] }]}
        groups={GROUPS}
        copy={copy}
        freeUnits="3"
        error={copy.form.invalidComboQuantity}
        targetRefused={false}
        onChange={() => {}}
        onFreeUnitsChange={() => {}}
        countsHint="Leve 3, pague 2"
      />,
    );
    expect(text("free-units-hint")).toBe("Leve 3, pague 2");
    expect(text("free-units-builder")).toContain(copy.form.invalidComboQuantity);
  });

  it("what is typed in each count is told to the form", async () => {
    const counts = vi.fn();
    const free = vi.fn();
    render(
      <FreeUnitsBuilder
        slots={[]}
        groups={GROUPS}
        copy={copy}
        freeUnits=""
        error={undefined}
        targetRefused
        onChange={counts}
        onFreeUnitsChange={free}
      />,
    );
    type("free-units-quantity", "4");
    type("free-units-free", "1");
    await waitFor(() => expect(screen.getByTestId("free-units-free").getAttribute("inputmode")).toBe("numeric"));
    expect(counts).toHaveBeenCalledWith([expect.objectContaining({ quantity: 4 })]);
    expect(free).toHaveBeenCalledWith("1");
    expect(text("free-units-message")).not.toBe("");
  });
});

/** What a device draws of each box: the web tests cannot tell these props from the `sx` they replaced. */
describe("the boxes on native", () => {
  const parent = (element: HTMLElement): HTMLElement => element.parentElement as HTMLElement;
  const at = (testId: string): HTMLElement => screen.getByTestId(testId);
  const drawn = (element: HTMLElement, ...names: (keyof CSSStyleDeclaration)[]): string => names.map((name) => String(getComputedStyle(element)[name])).join(" ");
  const FRAME = ["borderTopWidth", "borderTopColor", "borderTopLeftRadius", "paddingTop", "paddingLeft"] as const;
  const ROW = ["flexDirection", "flexWrap", "alignItems", "justifyContent", "gap"] as const;

  it("the combo's groups", () => {
    render(<ComboSlotBuilder slots={[blankSlot()]} groups={GROUPS} copy={copy} onChange={() => {}} />);
    const add = at("combo-add-slot");
    expect(drawn(at("combo-slot-0"), ...FRAME)).toBe("1px rgb(211, 47, 47) 4px 16px 16px");
    expect(drawn(parent(at("combo-slot-0-remove")), ...ROW)).toBe("row  center space-between 8px");
    expect(drawn(at("combo-slots"), "gap", "marginTop")).toBe("16px 8px");
    expect(drawn(parent(parent(add)), ...ROW, "columnGap", "rowGap")).toBe("row wrap center   16px 8px");
    expect(drawn(parent(add), "flexShrink")).toBe("0");
    expect(drawn(screen.getByText(copy.combo.addSlot), "whiteSpace")).toBe("nowrap");
    expect(drawn(parent(at("combo-summary")), "flexGrow", "flexShrink", "flexBasis", "minWidth")).toBe("1 1 200px 0px");
    expect(drawn(parent(at("combo-slot-0-message")), "marginTop")).toBe("-4px");
  });

  it("the schedule's rows", () => {
    render(<ScheduleBuilder schedule={{ windows: [blankWindow(), blankWindow()] }} copy={copy} timezone="America/Sao_Paulo" error={null} onChange={() => {}} />);
    const from = parent(screen.getAllByText(copy.schedule.fromLabel)[0] as HTMLElement);
    const to = parent(screen.getAllByText(copy.schedule.toLabel)[0] as HTMLElement);
    const preset = at(`schedule-preset-${copy.schedule.presetWeekend}`);
    expect(drawn(at("schedule-window-0"), "gap", ...FRAME)).toBe("8px 1px rgba(0, 0, 0, 0.12) 4px 8px 8px");
    expect(drawn(parent(at("schedule-remove-0")), "flexDirection", "justifyContent")).toBe("row flex-end");
    for (const label of [from, to]) expect(drawn(label, "paddingTop")).toBe("8px");
    expect(drawn(parent(from), ...ROW)).toBe("row wrap flex-start  8px");
    expect(drawn(at("schedule-builder"), "gap")).toBe("8px");
    for (const row of [at("schedule-days-0"), parent(parent(preset))]) expect(drawn(row, "gap")).toBe("2px");
    for (const [chip, size] of [[at("schedule-day-0-Seg"), "13px"], [preset, "12px"]] as const) {
      expect(drawn(chip, "minWidth", "paddingLeft")).toBe("0px 0px");
      const words = chip.firstElementChild as HTMLElement;
      expect([words.style.fontSize, drawn(words, "whiteSpace")]).toEqual([size, "nowrap"]);
    }
  });

  it("the notice and the other two builders", () => {
    render(<DaysUnknownListNotice rows={[{ record: { daysUnknown: true } }]} copy={copy} />);
    render(<FreeUnitsBuilder slots={[]} groups={GROUPS} copy={copy} freeUnits="" error={undefined} targetRefused onChange={() => {}} onFreeUnitsChange={() => {}} />);
    const notice = at("discounts-days-unknown-notice");
    expect(drawn(notice, "paddingTop")).toBe("12px");
    expect(drawn(parent(parent(parent(notice))), "marginBottom")).toBe("16px");
    expect(drawn(at("free-units-builder"), "gap", "marginTop")).toBe("16px 8px");
  });
});

describe("the combo's reward on native", () => {
  function CurrencyField({ name, label }: { name: string; label: string }): JSX.Element {
    return <Fields.TextField name={name} label={label} />;
  }

  const draw = (reward: string): void =>
    void render(
      <FormContainer initialValues={{ comboReward: reward }} onSubmit={() => {}}>
        <ComboRewardFields copy={copy} currencyField={CurrencyField} />
      </FormContainer>,
    );

  it.each(COMBO_REWARDS)("%s: the choice is said, with its own value field", (reward) => {
    draw(reward);
    expect(text("combo-reward-row")).toContain(copy.comboRewards.labels[reward]);
    expect(screen.queryAllByTestId("total-form-field-percentOff")).toHaveLength(reward === "PERCENTAGE" ? 1 : 0);
  });

  /** react-native-web reads `onLayout` from one shared ResizeObserver and the element's offset box; jsdom has neither. */
  const layout: { notify?: ResizeObserverCallback } = {};
  class LayoutObserver {
    constructor(notify: ResizeObserverCallback) {
      layout.notify = notify;
    }
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  const layOut = (element: HTMLElement, width: number): void => {
    Object.defineProperty(element, "offsetWidth", { configurable: true, value: width });
    Object.defineProperty(element, "offsetHeight", { configurable: true, value: 100 });
    act(() => layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver));
  };
  /** The ui's measured grid gives each cell its share of the row: about 100% alone, about half beside another. */
  const shape = (): { choice: string; columns: number[] } => ({
    choice: screen.queryAllByTestId(/^total-form-field-comboReward-item-/u).length === COMBO_REWARDS.length ? "toggle" : "select",
    columns: [...screen.getByTestId("combo-reward-row").children].map((cell) => Math.round(100 / parseFloat(getComputedStyle(cell).flexBasis))),
  });

  it("is a select over its value until a layout, and takes its shape from the width the layout gives", async () => {
    vi.stubGlobal("ResizeObserver", LayoutObserver);
    draw("PERCENTAGE");
    const row = screen.getByTestId("combo-reward-row");
    // The row's own layout comes first: with the box's still to come, one column fills it.
    layOut(row, 900);
    await waitFor(() => expect(shape()).toEqual({ choice: "select", columns: [1, 1] }));
    // Three parts of 136px fit from 408; two columns of 408 and their 16px gap from 832.
    // Each width changes the shape the one before it left: a layout lands a tick later, so an unchanged shape proves nothing.
    for (const [width, choice, columns] of [[408, "toggle", 1], [407, "select", 1], [832, "toggle", 2], [831, "toggle", 1]] as const) {
      layOut(row.parentElement as HTMLElement, width);
      layOut(row, width);
      await waitFor(() => expect([width, shape()]).toEqual([width, { choice, columns: [columns, columns] }]));
    }
  });
});
