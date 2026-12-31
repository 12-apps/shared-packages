/**
 * The step form's frame as a React Native app renders it (FUT-7310, part A):
 * the files are imported by path, under the `react-native` condition, so
 * `@12-apps/ui` answers with its native pieces and `./form-pieces` and
 * `./scroll-area` with their device twins. Each case asserts what a person can
 * do there, not only that the file loads.
 */
import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import type { JSX, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FormContainer, useFormContext } from "@12-apps/ui/form/total-form";
import { Text } from "@12-apps/ui/typography/Text";
import { REVEAL_SETTLE_MS } from "@12-apps/ui/utils";

import { ComboPreviewLayout, asideMinPx } from "../combo-cart-preview";
import { DateField } from "../date-field";
import { DISCOUNT_KINDS } from "../form-kind";
import { createFormatters } from "../format";
import { FormChrome } from "../form-chrome";
import { FieldGrid, LabelledRadios } from "../form-pieces";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import { ClipAcross, StickyFoot, StickyTop, oneLineWidth, useFormReveal, useHeight, useInsets, useScrollArea } from "../scroll-area";
import { UNMEASURED_AREA } from "../scroll-area.types";
import type { Pendencia, StripChip } from "../step-keys";
import { TipoCards } from "../tipo-cards";

const copy = PT_BR_DISCOUNTS_WEB_COPY;
const { chrome } = copy.steps;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** No class of the web renderer: the native pieces drew this. */
const expectNoWebRenderer = (root: HTMLElement): void => expect(root.innerHTML).not.toContain("Mui");

const NAME_ISSUE: Pendencia = { step: 1, key: "name", where: chrome.where.identity, text: "Informe o nome" };
const ISSUES: Pendencia[] = [
  NAME_ISSUE,
  { step: 3, key: "percentOff", where: chrome.where.price, text: "Informe o valor" },
];

const STRIP: StripChip[] = [
  { id: "active", label: "Pausado", warn: true },
  { id: "period", label: "Sem data de fim", warn: false },
];

function mountChrome(over: Partial<Parameters<typeof FormChrome>[0]> = {}) {
  const onIssue = vi.fn();
  const onChip = vi.fn();
  const view = render(
    <FormChrome copy={copy} editing={false} dirty={false} issues={[]} strip={[]} seeAll={null} onIssue={onIssue} onChip={onChip} {...over} />,
  );
  return { ...view, onIssue, onChip };
}

describe("the form's chrome on native", () => {
  it("says the state of the discount: not saved, saved, changed", () => {
    const { container, rerender } = mountChrome();
    expect(screen.getByTestId("discount-state-pill").textContent).toBe(chrome.unsaved);
    expectNoWebRenderer(container);

    const editing = { copy, issues: [], strip: STRIP, seeAll: null, onIssue: vi.fn(), onChip: vi.fn() };
    rerender(<FormChrome {...editing} editing dirty={false} />);
    expect(screen.getByTestId("discount-state-pill").textContent).toBe(chrome.saved);
    rerender(<FormChrome {...editing} editing dirty />);
    expect(screen.getByTestId("discount-state-pill").textContent).toBe(chrome.dirty);
  });

  it("opens the pendências, and pressing one answers with it and closes the list", () => {
    const { container, onIssue } = mountChrome({ issues: ISSUES });
    expect(screen.queryAllByTestId("discount-issues-panel")).toHaveLength(0);

    fireEvent.click(screen.getByTestId("discount-issues-button"));
    const panel = screen.getByTestId("discount-issues-panel");
    expect(within(panel).getByText("Informe o nome")).toBeTruthy();
    expect(within(panel).getByText("Informe o valor")).toBeTruthy();
    expect(within(panel).getByText(chrome.issuesFoot)).toBeTruthy();
    expectNoWebRenderer(container);

    fireEvent.click(screen.getByTestId("discount-issue-1"));
    expect(onIssue).toHaveBeenCalledTimes(1);
    expect(onIssue).toHaveBeenCalledWith(ISSUES[1]);
    expect(screen.queryAllByTestId("discount-issues-panel")).toHaveLength(0);
  });

  it("counts the pendências on the button, one and many", () => {
    const { rerender } = mountChrome({ issues: [NAME_ISSUE] });
    expect(screen.getByTestId("discount-issues-button").textContent).toBe(chrome.issuesOne.replace("{count}", "1"));
    rerender(<FormChrome copy={copy} editing={false} dirty={false} issues={ISSUES} strip={[]} seeAll={null} onIssue={vi.fn()} onChip={vi.fn()} />);
    expect(screen.getByTestId("discount-issues-button").textContent).toBe(chrome.issuesOther.replace("{count}", "2"));
  });

  it("has no pendências button when nothing is pending", () => {
    mountChrome();
    expect(screen.queryAllByTestId("discount-issues-button")).toHaveLength(0);
  });

  it("an existing discount shows its rules as chips, and pressing one answers with it", () => {
    const { container, onChip } = mountChrome({ editing: true, strip: STRIP });
    const strip = screen.getByTestId("discount-status-strip");
    expect(within(strip).getByText("Pausado")).toBeTruthy();
    expect(within(strip).getByText("Sem data de fim")).toBeTruthy();
    expectNoWebRenderer(container);

    fireEvent.click(screen.getByTestId("discount-strip-period"));
    expect(onChip).toHaveBeenCalledTimes(1);
    expect(onChip).toHaveBeenCalledWith(STRIP[1]);
  });

  it("a new discount has no strip, and its 'see all' link says where it goes and toggles", () => {
    const onToggle = vi.fn();
    const { rerender } = mountChrome({ seeAll: { all: false, onToggle } });
    expect(screen.queryAllByTestId("discount-status-strip")).toHaveLength(0);
    expect(screen.getByTestId("discount-see-all").textContent).toBe(copy.steps.seeAll);

    fireEvent.click(screen.getByTestId("discount-see-all"));
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(
      <FormChrome copy={copy} editing={false} dirty={false} issues={[]} strip={[]} seeAll={{ all: true, onToggle }} onIssue={vi.fn()} onChip={vi.fn()} />,
    );
    expect(screen.getByTestId("discount-see-all").textContent).toBe(copy.steps.backToSteps);
  });
});

/** What the form holds, read back the way a submit would. */
function Held({ name }: { name: string }): JSX.Element {
  const { values } = useFormContext();
  return <Text dataTestId={`held-${name}`}>{values[name] ?? ""}</Text>;
}

function InForm({ initial, children }: { initial: Record<string, string>; children: ReactNode }): JSX.Element {
  return (
    <FormContainer initialValues={initial} onSubmit={() => undefined}>
      {children}
    </FormContainer>
  );
}

const DAY = { name: "startsAt", label: "Início", placeholder: "DD/MM/AAAA", invalidMessage: "Esse dia não existe", incompleteMessage: "Data incompleta" };
const dayBox = (): HTMLInputElement => screen.getByTestId("total-form-field-startsAt") as HTMLInputElement;
const heldDay = (): string | null => screen.getByTestId("held-startsAt").textContent;

describe("a day typed on native", () => {
  it("masks the digits day first and holds the ISO day once it is whole", () => {
    const { container } = render(
      <InForm initial={{ startsAt: "" }}>
        <DateField {...DAY} />
        <Held name="startsAt" />
      </InForm>,
    );
    expect(screen.getByText("Início")).toBeTruthy();
    expectNoWebRenderer(container);

    fireEvent.change(dayBox(), { target: { value: "2510" } });
    expect(dayBox().value).toBe("25/10");
    expect(heldDay()).toBe("25/10");

    fireEvent.change(dayBox(), { target: { value: "25102026" } });
    expect(dayBox().value).toBe("25/10/2026");
    expect(heldDay()).toBe("2026-10-25");
    expect(screen.queryAllByTestId("total-form-field-startsAt-message")).toHaveLength(0);
  });

  it("shows a stored day day first", () => {
    render(
      <InForm initial={{ startsAt: "2026-03-09" }}>
        <DateField {...DAY} />
      </InForm>,
    );
    expect(dayBox().value).toBe("09/03/2026");
  });

  it("marks a whole day no calendar has while it is typed, and never holds it as a day", () => {
    render(
      <InForm initial={{ startsAt: "" }}>
        <DateField {...DAY} />
        <Held name="startsAt" />
      </InForm>,
    );
    fireEvent.change(dayBox(), { target: { value: "31022026" } });
    expect(screen.getByTestId("total-form-field-startsAt-message").textContent).toBe("Esse dia não existe");
    expect(heldDay()).toBe("31/02/2026");
  });

  it("calls a half-typed day unfinished only once the box is left", () => {
    render(
      <InForm initial={{ startsAt: "" }}>
        <DateField {...DAY} />
      </InForm>,
    );
    fireEvent.change(dayBox(), { target: { value: "251" } });
    expect(screen.queryAllByTestId("total-form-field-startsAt-message")).toHaveLength(0);
    fireEvent.blur(dayBox());
    expect(screen.getByTestId("total-form-field-startsAt-message").textContent).toBe("Data incompleta");
  });

  it("a read-only day is shown and takes no typing", () => {
    render(
      <InForm initial={{ startsAt: "2026-03-09" }}>
        <DateField {...DAY} readOnly />
        <Held name="startsAt" />
      </InForm>,
    );
    fireEvent.change(dayBox(), { target: { value: "01012027" } });
    expect(heldDay()).toBe("2026-03-09");
    expect(dayBox().value).toBe("09/03/2026");
  });
});

describe("the kind of promotion on native", () => {
  it("offers the four kinds with their examples, and choosing one sets it once", () => {
    const onKindChange = vi.fn();
    const onRowMin = vi.fn();
    const { container } = render(
      <InForm initial={{ kind: "PERCENTAGE" }}>
        <TipoCards copy={copy} onKindChange={onKindChange} onRowMin={onRowMin} />
        <Held name="kind" />
      </InForm>,
    );
    const cards = screen.getByTestId("discount-kind-cards");
    expect(DISCOUNT_KINDS).toHaveLength(4);
    for (const kind of DISCOUNT_KINDS) {
      const card = screen.getByTestId(`discount-kind-${kind}`);
      expect(within(cards).getByText(copy.labels.kind[kind])).toBeTruthy();
      expect(within(cards).getByText(copy.steps.kindExamples[kind])).toBeTruthy();
      expect(card).toBeTruthy();
    }
    expectNoWebRenderer(container);
    // Nothing is measured on a device: the side column's threshold comes from the fallback card width.
    expect(onRowMin).toHaveBeenCalledWith(4 * 132 + 3 * 8);

    fireEvent.click(screen.getByTestId("discount-kind-COMBO"));
    expect(onKindChange).toHaveBeenCalledTimes(1);
    expect(onKindChange).toHaveBeenCalledWith("COMBO");
    expect(screen.getByTestId("held-kind").textContent).toBe("COMBO");

    // The kind already chosen asks nothing again.
    fireEvent.click(screen.getByTestId("discount-kind-COMBO"));
    expect(onKindChange).toHaveBeenCalledTimes(1);
  });
});

describe("the form's pieces on native", () => {
  it("a labelled radio list names itself and answers with the value pressed", () => {
    const onChange = vi.fn();
    const { container } = render(
      <LabelledRadios
        label="Como ativa"
        name="trigger"
        value="AUTOMATIC"
        options={[
          { value: "AUTOMATIC", label: "Sozinha", dataTestId: "trigger-auto" },
          { value: "CODE", label: "Com cupom", dataTestId: "trigger-code" },
        ]}
        onChange={onChange}
        dataTestId="trigger"
      />,
    );
    expect(screen.getByText("Como ativa")).toBeTruthy();
    expect(screen.getByText("Sozinha")).toBeTruthy();
    expectNoWebRenderer(container);

    fireEvent.click(screen.getByTestId("trigger-code"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("CODE");
  });

  it("fields that sit side by side in a browser are all drawn, one under the other", () => {
    render(
      <FieldGrid columns={3}>
        <Text>um</Text>
        <Text>dois</Text>
        <Text>três</Text>
      </FieldGrid>,
    );
    expect(screen.getByText("um")).toBeTruthy();
    expect(screen.getByText("dois")).toBeTruthy();
    expect(screen.getByText("três")).toBeTruthy();
  });
});

describe("the scroll service on native", () => {
  const frame = () => {
    const { chrome: head, bar, insets } = renderHook(() => useInsets()).result.current;
    return { root: { current: null }, chrome: head, bar, insets };
  };

  it("measures nothing: the bars cover none of the form", () => {
    const { insets, root } = frame();
    expect(insets.topInset()).toBe(0);
    expect(insets.bottomInset()).toBe(0);
    expect(renderHook(() => useScrollArea(root)).result.current).toBe(UNMEASURED_AREA);
    expect(renderHook(() => useHeight(root)).result.current).toBe(0);
    expect(oneLineWidth(null as never)).toBeNull();
  });

  it("draws the bars in place, around what they hold", () => {
    const holder = { current: null };
    const { container } = render(
      <ClipAcross>
        <StickyTop holder={holder} area={UNMEASURED_AREA}>
          <Text>cabeça</Text>
        </StickyTop>
        <StickyFoot holder={holder} area={UNMEASURED_AREA}>
          <Text>pé</Text>
        </StickyFoot>
      </ClipAcross>,
    );
    expect(screen.getByText("cabeça")).toBeTruthy();
    expect(within(screen.getByTestId("discount-submit-bar")).getByText("pé")).toBeTruthy();
    expect(container.innerHTML).not.toContain("sticky");
    expectNoWebRenderer(container);
  });

  it("a chip's block gets a new reveal key each time it is asked for, and loses it once the move has settled", () => {
    vi.useFakeTimers();
    const held = frame();
    const { result } = renderHook(() => useFormReveal(held));
    expect(result.current.blockProps("limits")).toEqual({});
    expect(result.current.barProps).toEqual({});

    act(() => void result.current.followChip({ block: "limits" }, "discount-step-4"));
    const first = result.current.blockProps("limits").revealKey;
    expect(first).toBeTypeOf("number");
    expect(result.current.blockProps("window")).toEqual({});

    act(() => void result.current.followChip({ block: "limits" }, "discount-step-4"));
    const second = result.current.blockProps("limits").revealKey;
    expect(second).not.toBe(first);

    act(() => void vi.advanceTimersByTime(REVEAL_SETTLE_MS));
    expect(result.current.blockProps("limits")).toEqual({});
  });

  it("stopping a chip's reveal takes its key back at once", () => {
    vi.useFakeTimers();
    const held = frame();
    const { result } = renderHook(() => useFormReveal(held));
    const stops: Array<(() => void) | undefined> = [];
    act(() => {
      stops.push(result.current.followChip({ block: "window" }, "discount-step-4"));
    });
    expect(result.current.blockProps("window").revealKey).toBeTypeOf("number");
    act(() => stops.forEach((stop) => stop?.()));
    expect(result.current.blockProps("window")).toEqual({});
  });

  it("the submit bar is brought into view by its own key", () => {
    vi.useFakeTimers();
    const held = frame();
    const { result } = renderHook(() => useFormReveal(held));
    act(() => result.current.bar());
    expect(result.current.barProps.revealKey).toBeTypeOf("number");
    act(() => void vi.advanceTimersByTime(REVEAL_SETTLE_MS));
    expect(result.current.barProps).toEqual({});
  });

  it("says what a device does not do yet, by doing nothing", () => {
    const held = frame();
    const { result } = renderHook(() => useFormReveal(held));
    expect(result.current.focusField("discount-step-1")).toBeUndefined();
    expect(result.current.followAppeared("[data-testid='x']")).toBeUndefined();
    expect(result.current.listProps).toEqual({});
  });
});

describe("the form's body and its side column on native", () => {
  const formatters = createFormatters("pt-BR", "BRL");
  const mount = (wide: boolean) =>
    render(
      <InForm initial={{ kind: "PERCENTAGE" }}>
        <ComboPreviewLayout copy={copy} formatters={formatters} groups={[]} slots={[]} wide={wide} aside={<Text>Resumo</Text>} stickyTop={56}>
          <Text>os passos</Text>
        </ComboPreviewLayout>
      </InForm>,
    );

  it("a narrow form is its body alone", () => {
    const { container } = mount(false);
    expect(screen.getByTestId("combo-preview-layout")).toBeTruthy();
    expect(screen.getByText("os passos")).toBeTruthy();
    expect(screen.queryAllByTestId("discount-form-aside")).toHaveLength(0);
    expect(screen.queryAllByText("Resumo")).toHaveLength(0);
    expectNoWebRenderer(container);
  });

  it("a wide form shows the Resumo beside its body", () => {
    const { container } = mount(true);
    expect(screen.getByTestId("combo-preview-layout")).toBeTruthy();
    expect(screen.getByText("os passos")).toBeTruthy();
    expect(within(screen.getByTestId("discount-form-aside")).getByText("Resumo")).toBeTruthy();
    expectNoWebRenderer(container);
  });

  it("the side column asks for the row of four, the gap and its own width", () => {
    expect(asideMinPx(552)).toBeGreaterThan(552);
  });
});
