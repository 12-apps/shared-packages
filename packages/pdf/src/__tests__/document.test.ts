import { describe, expect, it } from "vitest";

import { createPdf, mm, PAGE_SIZES } from "..";
import { readBack } from "./read-back";

const PNG_1X1 = Uint8Array.from(
  Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
);
const JPEG_1X1 = Uint8Array.from(
  Buffer.from(
    "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
    "base64",
  ),
);

function joined(pages: string[][]): string {
  return pages.map((runs) => runs.join(" ")).join("\n");
}

describe("createPdf", () => {
  it("writes one A4 page by default and parses back", async () => {
    const doc = await createPdf();
    doc.text("Hello");
    const back = await readBack(await doc.toBytes());
    expect(back.pageCount).toBe(1);
    const size = back.doc.getPage(0).getSize();
    expect(size.width).toBeCloseTo(PAGE_SIZES.A4[0]);
    expect(size.height).toBeCloseTo(PAGE_SIZES.A4[1]);
    expect(back.pages[0]).toEqual(["Hello"]);
  });

  it("takes a named size, a custom size and margins", async () => {
    const letter = await createPdf({ size: "LETTER", margins: 36 });
    expect(letter.contentWidth).toBe(612 - 72);
    const receipt = await createPdf({ size: [mm(80), mm(200)], margins: { left: 4, right: 4 } });
    const back = await readBack(await receipt.toBytes());
    expect(back.doc.getPage(0).getSize().width).toBeCloseTo(mm(80));
  });

  it("refuses margins that leave no room", async () => {
    await expect(createPdf({ size: [100, 100], margins: 60 })).rejects.toThrow(RangeError);
  });

  it("is byte-for-byte repeatable for the same input", async () => {
    const render = async (): Promise<Uint8Array> => {
      const doc = await createPdf({ title: "Same", creationDate: new Date("2026-01-02T03:04:05Z") });
      doc.text("Same text", { bold: true });
      return doc.toBytes();
    };
    expect(Buffer.from(await render()).equals(Buffer.from(await render()))).toBe(true);
  });

  it("records the metadata it is given", async () => {
    const doc = await createPdf({ title: "A title", author: "An author", subject: "A subject" });
    const back = await readBack(await doc.toBytes());
    expect(back.doc.getTitle()).toBe("A title");
    expect(back.doc.getAuthor()).toBe("An author");
    expect(back.doc.getSubject()).toBe("A subject");
  });
});

describe("text", () => {
  it("sets accented Latin text whole in the bundled face", async () => {
    const doc = await createPdf();
    const typed = "Ação, coração, pão — São Paulo: R$ 1.234,56 · Ñandú € ß Łódź";
    doc.text(typed);
    doc.text("Negrito ÇÃO", { bold: true });
    const back = await readBack(await doc.toBytes());
    expect(back.pages[0]).toEqual([typed, "Negrito ÇÃO"]);
  });

  it("drops characters the face lacks, never printing a stand-in box", async () => {
    const doc = await createPdf();
    doc.text("a 🍺 b → c");
    const back = await readBack(await doc.toBytes());
    expect(back.pages[0]).toEqual(["a b -> c"]);
  });

  it("wraps to the block width and honours line breaks", async () => {
    const doc = await createPdf({ size: [200, 400], margins: 20 });
    doc.text("one two three four five six seven eight nine ten eleven twelve\nlast");
    const back = await readBack(await doc.toBytes());
    const runs = back.pages[0] ?? [];
    expect(runs.length).toBeGreaterThan(2);
    expect(runs.at(-1)).toBe("last");
    expect(runs.join(" ")).toBe("one two three four five six seven eight nine ten eleven twelve last");
  });

  it("breaks a word wider than the whole block instead of overflowing", async () => {
    const doc = await createPdf({ size: [120, 400], margins: 10 });
    const lines = doc.wrap("x".repeat(200), doc.contentWidth);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((line) => doc.measure(line) <= doc.contentWidth)).toBe(true);
  });

  it("cuts to maxLines with an ellipsis", async () => {
    const doc = await createPdf({ size: [200, 400], margins: 20 });
    doc.text("alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu", { maxLines: 1 });
    const back = await readBack(await doc.toBytes());
    expect(back.pages[0]).toHaveLength(1);
    expect(back.pages[0]?.[0]?.endsWith("…")).toBe(true);
  });

  it("continues on a new page when the text runs past the bottom margin", async () => {
    const doc = await createPdf({ size: "A6" });
    const paragraph = Array.from({ length: 60 }, (_, i) => `Line ${i + 1}`).join("\n");
    doc.text(paragraph);
    const back = await readBack(await doc.toBytes());
    expect(back.pageCount).toBeGreaterThan(1);
    expect(joined(back.pages)).toContain("Line 60");
    expect(back.pages[1]?.[0]).toMatch(/^Line \d+$/);
  });

  it("aligns right inside the block", async () => {
    const doc = await createPdf();
    const width = doc.measure("Right");
    const spots: number[] = [];
    const original = doc.drawLine.bind(doc);
    doc.drawLine = (line, x, w, top, style) => {
      spots.push(x + (style.align === "right" ? w - doc.measure(line, style) : 0));
      original(line, x, w, top, style);
    };
    doc.text("Right", { align: "right" });
    expect(spots[0]).toBeCloseTo(doc.margins.left + doc.contentWidth - width);
  });

  it("places one line at a spot, cut to maxWidth, without moving the cursor", async () => {
    const doc = await createPdf();
    const before = doc.cursor;
    doc.textAt("A long label that will not fit", { x: 100, top: 100 }, { maxWidth: 60, align: "center" });
    expect(doc.cursor).toBe(before);
    const back = await readBack(await doc.toBytes());
    expect(back.pages[0]?.[0]?.endsWith("…")).toBe(true);
  });
});

describe("drawing", () => {
  it("draws lines, rules and boxes, and refuses a colour that is not hex", async () => {
    const doc = await createPdf();
    doc.line({ x: 10, top: 10 }, { x: 100, top: 10 }, { color: "#f00", dash: [2, 1] });
    doc.rule({ color: "#cccccc" });
    doc.box({ x: 20, top: 200, width: 50, height: 30 }, { fill: "#eeeeee", stroke: "#333" });
    expect(() => doc.box({ x: 0, top: 0, width: 1, height: 1 }, { fill: "red" as `#${string}` })).toThrow(TypeError);
    const back = await readBack(await doc.toBytes());
    expect(back.pageCount).toBe(1);
  });

  it("embeds PNG and JPEG, keeping the aspect ratio from one side", async () => {
    const doc = await createPdf();
    const start = doc.cursor;
    await doc.image(PNG_1X1, { width: 40 });
    expect(doc.cursor - start).toBeCloseTo(40);
    await doc.image(JPEG_1X1, { x: 300, top: 300, height: 20 });
    expect(doc.cursor - start).toBeCloseTo(40);
    await expect(doc.image(new Uint8Array([1, 2, 3, 4]))).rejects.toThrow(TypeError);
    const back = await readBack(await doc.toBytes());
    const xObjects = back.doc.getPage(0).node.Resources()?.toString() ?? "";
    expect(xObjects.match(/\/Image-\d+/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it("draws a square module matrix and refuses a ragged one", async () => {
    const doc = await createPdf();
    const modules = [
      [true, false, true],
      [false, true, false],
      [true, false, true],
    ];
    const start = doc.cursor;
    doc.matrix(modules, { size: 60, quiet: 1 });
    expect(doc.cursor - start).toBeCloseTo(60);
    expect(() => doc.matrix([[true, false]], { size: 10 })).toThrow(RangeError);
  });
});

describe("pageNumbers", () => {
  it("stamps every page with its number and the total, in the caller's words", async () => {
    const doc = await createPdf({ size: "A6" });
    doc.text("first");
    doc.addPage().text("second");
    doc.addPage().text("third");
    doc.pageNumbers({ format: (page, total) => `Página ${page} de ${total}` });
    const back = await readBack(await doc.toBytes());
    expect(back.pageCount).toBe(3);
    expect(back.pages.map((runs) => runs.at(-1))).toEqual(["Página 1 de 3", "Página 2 de 3", "Página 3 de 3"]);
  });

  it("defaults to a number-only label", async () => {
    const doc = await createPdf();
    doc.pageNumbers({ align: "right" });
    const back = await readBack(await doc.toBytes());
    expect(back.pages[0]).toEqual(["1 / 1"]);
  });
});
