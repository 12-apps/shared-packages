import { describe, expect, it } from "vitest";

import { createPdf, type TableColumn } from "..";
import { readBack } from "./read-back";

const COLUMNS: TableColumn[] = [
  { header: "Código", width: 60 },
  { header: "Descrição" },
  { header: "Valor", width: 70, align: "right" },
];

function rows(count: number): string[][] {
  return Array.from({ length: count }, (_, i) => [`${i + 1}`, `Item número ${i + 1}`, `${(i + 1) * 10},00`]);
}

describe("table", () => {
  it("draws the header and every row on one page when they fit", async () => {
    const doc = await createPdf();
    doc.table({ columns: COLUMNS, rows: rows(3), headerFill: "#eeeeee", ruleColor: "#999999", stripeFill: "#fafafa" });
    const back = await readBack(await doc.toBytes());
    expect(back.pageCount).toBe(1);
    expect(back.pages[0]).toEqual([
      "Código",
      "Descrição",
      "Valor",
      "1",
      "Item número 1",
      "10,00",
      "2",
      "Item número 2",
      "20,00",
      "3",
      "Item número 3",
      "30,00",
    ]);
  });

  it("breaks across pages and repeats the header at the top of each", async () => {
    const doc = await createPdf({ size: "A6" });
    doc.table({ columns: COLUMNS, rows: rows(80) });
    const back = await readBack(await doc.toBytes());
    expect(back.pageCount).toBeGreaterThan(2);
    for (const runs of back.pages) expect(runs.slice(0, 3)).toEqual(["Código", "Descrição", "Valor"]);
    const all = back.pages.flat();
    expect(all).toContain("Item número 1");
    expect(all).toContain("Item número 80");
    expect(all.filter((run) => run.startsWith("Item número"))).toHaveLength(80);
  });

  it("does not repeat the header when asked not to", async () => {
    const doc = await createPdf({ size: "A6" });
    doc.table({ columns: COLUMNS, rows: rows(80), repeatHeader: false });
    const back = await readBack(await doc.toBytes());
    expect(back.pages.flat().filter((run) => run === "Código")).toHaveLength(1);
  });

  it("wraps a long cell inside its column and keeps the row whole", async () => {
    const doc = await createPdf({ size: "A6" });
    const long = "uma descrição bastante longa que não cabe numa linha só da coluna";
    doc.table({ columns: COLUMNS, rows: [["1", long, "1,00"]] });
    const back = await readBack(await doc.toBytes());
    const body = back.pages[0]?.slice(3) ?? [];
    expect(body.length).toBeGreaterThan(3);
    expect(body.filter((run) => run !== "1" && run !== "1,00").join(" ")).toBe(long);
  });

  it("moves the header with the first row when only the header would fit", async () => {
    const doc = await createPdf({ size: "A6" });
    doc.moveDown(doc.remaining - 5);
    doc.table({ columns: COLUMNS, rows: rows(1) });
    const back = await readBack(await doc.toBytes());
    expect(back.pageCount).toBe(2);
    expect(back.pages[0]).toEqual([]);
  });
});
