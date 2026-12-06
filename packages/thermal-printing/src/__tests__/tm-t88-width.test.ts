import { describe, expect, it } from "vitest";

import { encodeTicket } from "../escpos";
import { renderTicketHtml } from "../html";
import { band, box, columnsFor, row, rule, textLines } from "../index";

/**
 * FUT-4719: the layout width follows the printer model. On a TM-T88
 * (`inch-360`) an 80 mm roll is 42 Font A columns, so a full-width box, band
 * or row is 42 wide and no longer wraps there; with no unit every line is
 * what it always was.
 */

const widths = (lines: readonly { text: string }[]): number[] => lines.map((entry) => [...entry.text].length);

describe("blocks at the TM-T88 width", () => {
  it("draws a box, a band and a row 42 columns wide on 80 mm", () => {
    expect(new Set(widths(box("ORDER 42", 80, { unit: "inch-360" })))).toEqual(new Set([42]));
    expect(new Set(widths(band("ORDER 42", 80, { unit: "inch-360" })))).toEqual(new Set([42]));
    expect(widths(row("Total", "R$ 10,00", 80, { unit: "inch-360" }))).toEqual([42]);
  });

  it("wraps text at the size's own TM-T88 count", () => {
    const long = "one two three four five six seven eight nine ten eleven twelve";
    for (const size of ["small", "medium", "large", "xlarge"] as const) {
      for (const produced of textLines(long, 80, { size, unit: "inch-360" })) {
        expect(produced.text.length).toBeLessThanOrEqual(columnsFor(80, size, "inch-360"));
      }
    }
  });

  it("is today's 48 wide with no unit, the dot unit or an unknown one", () => {
    const base = box("ORDER 42", 80);
    expect(widths(base)[0]).toBe(48);
    expect(box("ORDER 42", 80, { unit: "dot" })).toEqual(base);
    expect(box("ORDER 42", 80, { unit: "inch-720" as never })).toEqual(base);
    expect(band("x", 58, { unit: "inch-360" })).toEqual(band("x", 58));
  });

  it("changes no encoder byte for lines already laid out", () => {
    const lines = [...box("ORDER 42", 80, { unit: "inch-360" }), rule(42)];
    expect(encodeTicket(lines)).toEqual(encodeTicket(lines, {}));
  });
});

describe("the HTML page at the TM-T88 width", () => {
  const body = (html: string): string => /body\{[^}]*\}/.exec(html)?.[0] ?? "";

  it("keeps the 72 mm page and sets the type for 42 columns", () => {
    const dot = body(renderTicketHtml([], 80));
    const t88 = body(renderTicketHtml([], 80, "en", "inch-360"));
    expect(dot).toContain("width:72mm");
    expect(t88).toContain("width:72mm");
    expect(t88).toContain("font-size:2.8mm");
    expect(dot).toContain("font-size:2.45mm");
  });

  it("scales a sized line against the TM-T88 body count", () => {
    const html = renderTicketHtml(textLines("x", 80, { size: "small", unit: "inch-360" }), 80, "en", "inch-360");
    expect(html).toContain("font-size:0.75em");
  });

  it("renders a document with no unit exactly as before", () => {
    const lines = box("A", 80);
    expect(renderTicketHtml(lines, 80, "en", undefined)).toBe(renderTicketHtml(lines, 80));
  });
});
