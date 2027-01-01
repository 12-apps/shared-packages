// @vitest-environment jsdom
/**
 * What the rule builders draw on the web, read off the page (FUT-9321): the
 * boxes, gaps and keypads they had before they were built from neutral props.
 */
import { render, screen } from "@testing-library/react";
import type { JSX } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Fields, FormContainer } from "@12-apps/ui/form/total-form";

import { STORY_GROUPS } from "../__stories__/fixtures";
import { ClockInput } from "../clock-input";
import { ComboRewardFields } from "../combo-reward-fields";
import { blankSlot, ComboSlotBuilder } from "../combo-slot-builder";
import { DaysUnknownMarker, DaysUnknownNotice } from "../days-unknown-notice";
import { FreeUnitsBuilder } from "../free-units-builder";
import { CountInput, WholeNumberField, WholeNumberInput } from "../number-fields";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import { useRewardParts } from "../reward-parts";
import { blankWindow, ScheduleBuilder } from "../schedule-builder";

const copy = PT_BR_DISCOUNTS_WEB_COPY;
const nothing = (): void => {};
const css = (element: Element | null | undefined): CSSStyleDeclaration => getComputedStyle(element as Element);
/** The nearest box around a field that lays its children out in a stack with a gap. */
const stackOf = (testId: string): Element | null => {
  let at: Element | null = screen.getByTestId(testId);
  while (at && !/^\d+px/u.test(css(at).gap)) at = at.parentElement;
  return at;
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the rule builders on the web", () => {
  it("a clock asks for digits, holds five characters, and sits 4px over its message", () => {
    render(<ClockInput value="25:00" label="Das" invalidMessage="Não existe" incompleteMessage="Falta" dataTestId="clock" onChange={nothing} />);
    const box = screen.getByLabelText("Das");
    expect(["inputmode", "maxlength", "autocomplete"].map((name) => box.getAttribute(name))).toEqual(["numeric", "5", "off"]);
    expect(css(stackOf("clock-message")).gap).toBe("4px");
  });

  it("a count asks for digits too, and sits 4px over its message", () => {
    render(<CountInput label="Quantidade" value={Number.NaN} copy={copy} invalidMessage="Falta" dataTestId="count" onChange={nothing} />);
    render(<WholeNumberInput label="Unidades" value="1" error={false} dataTestId="units" onChange={nothing} />);
    render(<FormContainer initialValues={{ uses: "" }} onSubmit={nothing}><WholeNumberField name="uses" label="Usos" /></FormContainer>);
    for (const name of ["Quantidade", "Unidades", "Usos"]) {
      const box = screen.getByLabelText(name);
      expect([box.getAttribute("inputmode"), box.getAttribute("pattern")]).toEqual(["numeric", "[0-9]*"]);
    }
    expect(css(stackOf("count-message")).gap).toBe("4px");
  });

  it("a group is a bordered box, red once it is refused", () => {
    const draw = (refused: boolean): CSSStyleDeclaration => {
      const { container } = render(<ComboSlotBuilder slots={[blankSlot()]} groups={STORY_GROUPS} copy={copy} onChange={nothing} refused={refused} />);
      return css(container.querySelector('[data-testid="combo-slot-0"]'));
    };
    const [calm, red] = [draw(false), draw(true)];
    expect([calm.border, calm.borderRadius, calm.padding]).toEqual(["1px solid rgba(0, 0, 0, 0.12)", "4px", "16px"]);
    expect(red.border).toBe("1px solid rgb(211, 47, 47)");
  });

  it("a group's head is one row, and its fields sit 16px apart under it", () => {
    render(<ComboSlotBuilder slots={[blankSlot()]} groups={STORY_GROUPS} copy={copy} onChange={nothing} />);
    const head = css(screen.getByTestId("combo-slot-0-remove").parentElement);
    expect([head.flexDirection, head.alignItems, head.justifyContent, head.gap]).toEqual(["row", "center", "space-between", "8px"]);
    const fields = css(screen.getByTestId("combo-slot-0").children[1]);
    const groups = css(screen.getByTestId("combo-slots"));
    expect(css(screen.getByTestId("combo-add-slot")).whiteSpace).toBe("nowrap");
    for (const box of [fields, groups]) expect([box.gap, box.marginTop]).toEqual(["16px", "8px"]);
  });

  it("the free units' fields sit 16px apart", () => {
    render(<FreeUnitsBuilder slots={[]} groups={STORY_GROUPS} copy={copy} freeUnits="" error={undefined} targetRefused={false} onChange={nothing} onFreeUnitsChange={nothing} />);
    const fields = css(screen.getByTestId("free-units-builder"));
    expect([fields.gap, fields.marginTop]).toEqual(["16px", "8px"]);
  });

  it("the seven days are equal parts of their row", () => {
    render(<ScheduleBuilder schedule={{ windows: [blankWindow()] }} copy={copy} timezone="America/Sao_Paulo" error={null} onChange={nothing} />);
    const day = css(screen.getByTestId("schedule-day-0-Seg"));
    expect([day.minWidth, day.paddingLeft, day.paddingRight]).toEqual(["0", "0px", "0px"]);
    expect([day.fontSize, day.whiteSpace]).toEqual(["0.875rem", "nowrap"]);
    expect(css(screen.getByTestId(`schedule-preset-${copy.schedule.presetWeekend}`)).whiteSpace).toBe("nowrap");
  });

  it("a phone's days are a step smaller", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: nothing, removeEventListener: nothing }));
    render(<ScheduleBuilder schedule={{ windows: [blankWindow()] }} copy={copy} timezone="America/Sao_Paulo" error={null} onChange={nothing} />);
    expect(css(screen.getByTestId("schedule-day-0-Seg")).fontSize).toBe("0.8125rem");
  });

  it("the two clocks share a row that wraps, 8px apart", () => {
    render(<ScheduleBuilder schedule={{ windows: [blankWindow()] }} copy={copy} timezone="America/Sao_Paulo" error={null} onChange={nothing} />);
    let row: Element | null = screen.getByTestId("schedule-from-0");
    while (row && css(row).flexWrap !== "wrap") row = row.parentElement;
    expect(row?.contains(screen.getByTestId("schedule-to-0"))).toBe(true);
    expect([css(row).flexDirection, css(row).gap, css(row).alignItems]).toEqual(["row", "8px", "flex-start"]);
  });

  it("the way to the time zone is a link's line, strong as a route, at the start", () => {
    const draw = (settings: { href: string } | { onClick: () => void }): Element => render(<DaysUnknownNotice copy={copy} message="Datas" timeZoneSettings={settings} dataTestId="notice" />).getByTestId("discounts-open-time-zone");
    const route = draw({ href: "/fuso" });
    expect([css(route.firstElementChild).fontWeight, css(route).alignSelf, css(route).textDecoration]).toEqual(["600", "flex-start", "underline"]);
    expect(css(screen.getByTestId("notice")).paddingTop).toBe("12px");
    route.remove();
    const act = draw({ onClick: nothing });
    expect([css(act).alignSelf, css(act).textDecoration, css(act).borderWidth]).toEqual(["flex-start", "underline", "0px"]);
  });

  it("the unknown-days marker is the theme's own warning.dark, unmoved", () => {
    render(<DaysUnknownMarker copy={copy} />);
    expect(css(screen.getByText(copy.window.daysUnknown)).color).toBe("rgb(230, 81, 0)");
  });

  it.each([[831, "1fr"], [832, "1fr 1fr"]])("at %ipx the reward and its value are laid out in %s, 16px apart", (width, columns) => {
    vi.stubGlobal("ResizeObserver", class {
      constructor(private readonly tell: ResizeObserverCallback) {}
      observe(): void {
        this.tell([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve(): void {}
      disconnect(): void {}
    });
    render(
      <FormContainer initialValues={{ comboReward: "PERCENTAGE" }} onSubmit={nothing}>
        <ComboRewardFields copy={copy} currencyField={({ name, label }) => <Fields.TextField name={name} label={label} />} />
      </FormContainer>,
    );
    const row = css(screen.getByTestId("combo-reward-row"));
    expect([row.gridTemplateColumns, row.gap]).toEqual([columns, "16px"]);
  });
});

describe("the reward's measuring on the web", () => {
  function Probe(): JSX.Element {
    const { measureProps, needed } = useRewardParts(3);
    return (
      <div {...measureProps} data-testid="probe" data-needed={needed} style={{ paddingLeft: 3, paddingRight: 4, columnGap: 5 }}>
        <span data-testid="total-form-field-comboReward-item-A">A</span>
        <span data-testid="total-form-field-comboReward-item-B">B</span>
      </div>
    );
  }

  it("a page that measures nothing gives each part 136px", () => {
    render(<Probe />);
    expect(screen.getByTestId("probe").dataset.needed).toBe("408");
  });

  it("the widest part sizes them all, measured by a hidden copy which is then gone", () => {
    const copies: string[] = [];
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function measure(this: HTMLElement) {
      if (this.style.whiteSpace === "nowrap") copies.push(`${this.parentElement?.dataset.testid}: ${this.style.cssText}`);
      return { width: this.textContent === "B" ? 90 : 60 } as DOMRect;
    });
    render(<Probe />);
    const hidden = "probe: position: absolute; visibility: hidden; width: auto; min-width: 0; flex: 0 0 auto; white-space: nowrap;";
    expect(copies).toEqual([hidden, hidden]);
    expect(screen.getByTestId("probe").dataset.needed).toBe(String((90 + 1) * 2 + 3 + 4 + 5));
    expect(screen.getAllByText("A")).toHaveLength(1);
  });
});
