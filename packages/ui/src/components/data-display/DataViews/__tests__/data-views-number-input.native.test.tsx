import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import type { InlineLevel } from "../../../../platform/inline-level";
import { NumberBoundInput } from "../data-views-core.native";

/** FUT-7934: the native numeric bound, on the web's pt-BR parse and text rule. */

function withUi(children: ReactNode): React.JSX.Element {
  return <UiProvider>{children}</UiProvider>;
}

function field(value: number | string | undefined, onChange = vi.fn()) {
  const view = render(withUi(<NumberBoundInput label="Mínimo" value={value} unit="R$" onChange={onChange} testId="min" />));
  return { ...view, onChange, input: screen.getByTestId("min") };
}

describe("NumberBoundInput (native)", () => {
  it("reads a comma as the decimal point", () => {
    const { input, onChange } = field(undefined);
    fireEvent.change(input, { target: { value: "50,00" } });
    expect(onChange).toHaveBeenLastCalledWith(50);
    fireEvent.change(input, { target: { value: "1.234,56" } });
    expect(onChange).toHaveBeenLastCalledWith(1234.56);
  });

  it("rejects letters rather than letting them move the number", () => {
    const { input, onChange } = field(undefined);
    fireEvent.change(input, { target: { value: "5a0" } });
    expect(input).toHaveValue("50");
    expect(onChange).toHaveBeenLastCalledWith(50);
  });

  it("holds a bare separator without touching the bound, and clears on empty", () => {
    const { input, onChange } = field(50);
    fireEvent.change(input, { target: { value: "50," } });
    expect(input).toHaveValue("50,");
    expect(onChange).toHaveBeenLastCalledWith(50);
    onChange.mockClear();
    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it("tidies on blur only what does not mean the applied bound", () => {
    const { input, rerender, onChange } = field(20);
    fireEvent.change(input, { target: { value: "20" } });
    fireEvent.blur(input);
    expect(input).toHaveValue("20");
    rerender(withUi(<NumberBoundInput label="Mínimo" value={20} unit="R$" onChange={onChange} testId="min" />));
    fireEvent.change(input, { target: { value: "20,," } });
    fireEvent.blur(input);
    expect(input).toHaveValue("20");
  });

  it("re-syncs when the bound moves from outside, a string bound included", () => {
    const { input, rerender, onChange } = field("17.5");
    expect(input).toHaveValue("17,5");
    rerender(withUi(<NumberBoundInput label="Mínimo" value={undefined} unit="R$" onChange={onChange} testId="min" />));
    expect(input).toHaveValue("");
  });

  it("asks for the decimal keypad with no autofill, and shows the unit beside the value", () => {
    const { input } = field(undefined);
    expect(input).toHaveAttribute("inputmode", "decimal");
    expect(input).toHaveAttribute("autocomplete", "off");
    expect(screen.getByText("R$")).toBeInTheDocument();
    expect(screen.getByText("Mínimo")).toBeInTheDocument();
  });

  it("shares a line unless it fills its cell", () => {
    const level = (NumberBoundInput as InlineLevel).inlineLevel as (props: Record<string, unknown>) => boolean;
    expect(level({})).toBe(true);
    expect(level({ fill: true })).toBe(false);
  });

  it("gives up width beside its pair on a narrow phone instead of running past the edge", () => {
    const { input } = field(undefined);
    let box: HTMLElement | null = input;
    while (box && box.style.width !== "140px") box = box.parentElement;
    expect(box).not.toBeNull();
    expect(box?.style.flexShrink).toBe("1");
    expect(box?.style.minWidth).toBe("0px");
  });
  it("lays the bare field straight into a full-width host, with no fixed-width box around it", () => {
    render(withUi(<NumberBoundInput label="Mínimo" value={undefined} unit="R$" onChange={vi.fn()} fill testId="min" />));
    const widths: string[] = [];
    for (let box = screen.getByTestId("min").parentElement; box; box = box.parentElement) widths.push(box.style.width);
    expect(widths).not.toContain("140px");
    expect((NumberBoundInput as InlineLevel).inlineLevel).toBeInstanceOf(Function);
  });
});
