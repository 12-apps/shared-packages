/**
 * The rule builders as a React Native app renders them (FUT-9321, part B):
 * each imported by path under the `react-native` condition and driven by what
 * a person does on it.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

afterEach(() => cleanup());

describe("the schedule builder on native", () => {
  function mount(first: DiscountSchedule, error: string | null = null): { now: () => DiscountSchedule; container: HTMLElement } {
    let held = first;
    function Host(): JSX.Element {
      const [schedule, setSchedule] = useState(first);
      held = schedule;
      return <ScheduleBuilder schedule={schedule} copy={copy} timezone="America/Sao_Paulo" error={error} onChange={setSchedule} />;
    }
    const { container } = render(<Host />);
    return { now: () => held, container };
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

  it("a range past midnight is read back as the next day", () => {
    const { now } = mount({ windows: [{ days: [4], from: "16:00", to: "20:00" }] });
    type("schedule-from-0", "22:00");
    type("schedule-to-0", "02:00");
    expect(now().windows[0]).toMatchObject({ from: "22:00", to: "02:00" });
    expect(text("schedule-summary-0")).toBe("Toda sexta, das 22:00 às 02:00 do dia seguinte.");
  });

  it("a second range is added, and either is removed", () => {
    const { now } = mount({ windows: [{ days: [4], from: "16:00", to: "20:00" }] });
    expect(screen.queryByTestId("schedule-remove-0")).toBeNull();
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
    expect(screen.queryByTestId("discounts-open-time-zone")).toBeNull();
  });

  it("the list says it once, and not for rows whose days are known", () => {
    const unknown = { record: { daysUnknown: true } };
    render(<DaysUnknownListNotice rows={[unknown, unknown]} copy={copy} />);
    expect(text("discounts-days-unknown-notice")).toContain(copy.window.daysUnknownList);
    cleanup();
    render(<DaysUnknownListNotice rows={[{ record: {} }]} copy={copy} />);
    expect(screen.queryByTestId("discounts-days-unknown-notice")).toBeNull();
  });

  it("a long name keeps its words, with the marker of a paused rule under it", () => {
    const name = "Promoção de aniversário da loja ".repeat(4).trim();
    render(nameCell({ name, record: { daysUnknown: true, active: false } }, copy));
    expect(screen.getByText(name)).toBeTruthy();
    expect(text("discount-days-unknown-marker")).toBe(copy.window.daysUnknownPaused);
  });
});

describe("the combo's groups on native", () => {
  function mount(first: ComboRequirement[]): { now: () => ComboRequirement[] } {
    let held = first;
    function Host(): JSX.Element {
      const [slots, setSlots] = useState(first);
      held = slots;
      return <ComboSlotBuilder slots={slots} groups={GROUPS} copy={copy} onChange={setSlots} />;
    }
    render(<Host />);
    return { now: () => held };
  }

  it("from none: a group is added, counted, refused while empty, and removed", () => {
    const { now } = mount([]);
    expect(screen.queryByTestId("combo-summary")).toBeNull();
    press("combo-add-slot");
    expect(now()).toEqual([blankSlot()]);
    expect(text("combo-slot-0-message")).toBe(copy.form.comboSlotTargetRequired);
    type("combo-slot-0-quantity", "3");
    expect(now()[0]?.quantity).toBe(3);
    expect(text("combo-summary")).toContain("3");
    press("combo-slot-0-remove");
    expect(now()).toEqual([]);
  });

  it("a zero count is refused under its own box", () => {
    mount([{ ...blankSlot(), menuItemIds: ["item-cafe"] }, blankSlot()]);
    type("combo-slot-0-quantity", "0");
    expect(text("combo-slot-0-quantity-message")).toBe(copy.form.invalidComboQuantity);
    expect(screen.queryByTestId("combo-slot-0-message")).toBeNull();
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

  it("what is typed in each count is told to the form", () => {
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
    expect(counts).toHaveBeenCalledWith([expect.objectContaining({ quantity: 4 })]);
    expect(free).toHaveBeenCalledWith("1");
    expect(text("free-units-message")).not.toBe("");
  });
});

describe("the combo's reward on native", () => {
  function CurrencyField({ name, label }: { name: string; label: string }): JSX.Element {
    return <Fields.TextField name={name} label={label} />;
  }

  it.each(COMBO_REWARDS)("%s: the choice is said, with its own value field", (reward) => {
    render(
      <FormContainer initialValues={{ comboReward: reward }} onSubmit={() => {}}>
        <ComboRewardFields copy={copy} currencyField={CurrencyField} />
      </FormContainer>,
    );
    expect(text("combo-reward-row")).toContain(copy.comboRewards.labels[reward]);
    expect(screen.queryAllByTestId("total-form-field-percentOff")).toHaveLength(reward === "PERCENTAGE" ? 1 : 0);
  });
});
