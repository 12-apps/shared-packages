// @vitest-environment jsdom
/**
 * The step form's frame as a browser renders it (FUT-7310, part A): the same
 * pieces `form-frame.native.test.tsx` renders for a device, imported by path
 * here too, so each is held by a test of its own in the browser lane and not
 * only through the whole form.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { JSX, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FormContainer, useFormContext } from "@12-apps/ui/form/total-form";
import { Text } from "@12-apps/ui/typography/Text";

import { ComboPreviewLayout, asideMinPx } from "../combo-cart-preview";
import { DateField } from "../date-field";
import { DISCOUNT_KINDS } from "../form-kind";
import { createFormatters } from "../format";
import { FormChrome } from "../form-chrome";
import { FieldGrid, LabelledRadios } from "../form-pieces";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { Pendencia, StripChip } from "../step-keys";
import { TipoCards } from "../tipo-cards";

const copy = PT_BR_DISCOUNTS_WEB_COPY;
const { chrome } = copy.steps;

afterEach(() => {
  cleanup();
});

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

describe("the form's chrome in a browser", () => {
  it("says the state of the discount: not saved, saved, changed", () => {
    const { rerender } = mountChrome();
    expect(screen.getByTestId("discount-state-pill").textContent).toBe(chrome.unsaved);

    const editing = { copy, issues: [], strip: STRIP, seeAll: null, onIssue: vi.fn(), onChip: vi.fn() };
    rerender(<FormChrome {...editing} editing dirty={false} />);
    expect(screen.getByTestId("discount-state-pill").textContent).toBe(chrome.saved);
    rerender(<FormChrome {...editing} editing dirty />);
    expect(screen.getByTestId("discount-state-pill").textContent).toBe(chrome.dirty);
  });

  it("opens the pendências, and pressing one answers with it and closes the list", () => {
    const { onIssue } = mountChrome({ issues: ISSUES });
    expect(screen.queryAllByTestId("discount-issues-panel")).toHaveLength(0);

    fireEvent.click(screen.getByTestId("discount-issues-button"));
    const panel = screen.getByTestId("discount-issues-panel");
    expect(within(panel).getByText("Informe o nome")).toBeTruthy();
    expect(within(panel).getByText("Informe o valor")).toBeTruthy();
    expect(within(panel).getByText(chrome.issuesFoot)).toBeTruthy();
    expect(screen.getByRole("region", { name: chrome.issuesRegion })).toBe(panel);
    expect(screen.getByTestId("discount-issues-button").getAttribute("aria-controls")).toBe(panel.id);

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
    const { onChip } = mountChrome({ editing: true, strip: STRIP });
    const strip = screen.getByTestId("discount-status-strip");
    expect(within(strip).getByText("Pausado")).toBeTruthy();
    expect(within(strip).getByText("Sem data de fim")).toBeTruthy();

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

describe("a day typed in a browser", () => {
  it("masks the digits day first and holds the ISO day once it is whole", () => {
    render(
      <InForm initial={{ startsAt: "" }}>
        <DateField {...DAY} />
        <Held name="startsAt" />
      </InForm>,
    );
    expect(screen.getByText("Início")).toBeTruthy();
    expect(dayBox().placeholder).toBe("DD/MM/AAAA");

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
    expect(dayBox().getAttribute("aria-invalid")).toBe("true");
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
    expect(dayBox().readOnly).toBe(true);
    fireEvent.change(dayBox(), { target: { value: "01012027" } });
    expect(heldDay()).toBe("2026-03-09");
    expect(dayBox().value).toBe("09/03/2026");
  });

  it("a day that is switched off is shown and cannot be reached", () => {
    render(
      <InForm initial={{ startsAt: "2026-03-09" }}>
        <DateField {...DAY} disabled />
        <Held name="startsAt" />
      </InForm>,
    );
    expect(dayBox().disabled).toBe(true);
    expect(dayBox().value).toBe("09/03/2026");
  });
});

describe("the kind of promotion in a browser", () => {
  it("offers the four kinds with their examples, and choosing one sets it once", () => {
    const onKindChange = vi.fn();
    const onRowMin = vi.fn();
    render(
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
    // The test DOM lays nothing out: the side column's threshold comes from the fallback card width.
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

describe("the form's pieces in a browser", () => {
  it("a labelled radio list names itself and answers with the value pressed", () => {
    const onChange = vi.fn();
    render(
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

describe("the form's body and its side column in a browser", () => {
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
    mount(false);
    expect(screen.getByTestId("combo-preview-layout")).toBeTruthy();
    expect(screen.getByText("os passos")).toBeTruthy();
    expect(screen.queryAllByTestId("discount-form-aside")).toHaveLength(0);
    expect(screen.queryAllByText("Resumo")).toHaveLength(0);
  });

  it("a wide form shows the Resumo beside its body", () => {
    mount(true);
    expect(screen.getByTestId("combo-preview-layout")).toBeTruthy();
    expect(screen.getByText("os passos")).toBeTruthy();
    expect(within(screen.getByTestId("discount-form-aside")).getByText("Resumo")).toBeTruthy();
  });

  it("the side column asks for the row of four, the gap and its own width", () => {
    expect(asideMinPx(552)).toBeGreaterThan(552);
  });
});
