# @12-apps/pdf

PDF documents for any app, built on [pdf-lib](https://pdf-lib.js.org) with no
headless browser and no network. It gives you layout primitives and nothing
else. Every word, number and colour on the page comes from your code. The
package has no copy, brand or domain of its own.

- **Pages:** A3, A4 (the default), A5, A6, Letter and Legal, or any
  `[width, height]` in points, with margins per side.
- **A font that sets accented text whole:** Noto Sans Regular and Bold are
  bundled under the SIL OFL. They cover Latin-1 and Latin Extended (so all of
  Portuguese, Spanish, French, German and Polish), Greek, Cyrillic and the
  currency signs. The fonts are embedded as a subset, and you can pass your
  own TTF/OTF bytes instead.
- **Text:** greedy word wrap, left, centre or right alignment, bold, colour,
  line height, `maxLines` with an ellipsis, and automatic page breaks.
- **Lines, rules and boxes:** stroked, filled or both, with dashes.
- **Tables:** column widths in points (columns without a width share the
  rest), wrapped cells, stripes and rules. A row is never split, and the
  header repeats on every page the table continues on.
- **Images:** PNG and JPEG, told apart by their bytes, with the aspect ratio
  kept.
- **2D codes:** `matrix()` draws any square module grid, such as a QR code or
  a Data Matrix, from the rows of booleans an encoder returns.
- **Page numbers:** stamped once the total is known, in your words.
- **Output:** the bytes come from `toBytes()`. The same input gives the same
  bytes, because nothing time-dependent is written unless you pass it.

## Install

```bash
pnpm add @12-apps/pdf
```

Node 22 or later. The package ships TypeScript source; the bundled fonts are
read from the package directory with `node:fs` the first time a document is
created.

## Usage

```ts
import { createPdf, mm } from "@12-apps/pdf";

const doc = await createPdf({
  size: "A4", // or [mm(80), mm(200)]
  margins: mm(15), // or { top, right, bottom, left }
  title: "Monthly summary",
});

doc.text("Monthly summary", { size: 16, bold: true });
doc.moveDown(6);
doc.text("A paragraph that wraps to the content width and continues on the next page when it runs out of room.");
doc.rule({ color: "#cccccc" });

doc.table({
  columns: [
    { header: "Code", width: 60 },
    { header: "Description" },
    { header: "Amount", width: 80, align: "right" },
  ],
  rows: items.map((item) => [item.code, item.description, item.amount]),
  headerFill: "#f0f0f0",
  ruleColor: "#dddddd",
  stripeFill: "#fafafa",
});

await doc.image(logoPngBytes, { x: mm(160), top: mm(10), width: mm(30) });
doc.pageNumbers({ format: (page, total) => `${page} / ${total}` });

const bytes: Uint8Array = await doc.toBytes();
```

### Coordinates

Every measure is in **points** (1/72 inch; `mm()` converts) and counts from the
page's **top-left** corner. Flowing calls write at `doc.cursor` and move it
down: `text`, `rule`, `table`, and `image` or `matrix` without `x`/`top`.
Before each piece they check `doc.remaining`, and they start a new page when
the piece does not fit. Calls at a fixed position (`textAt`, `line`, `box`,
and `image` or `matrix` with `x` and `top`) leave the cursor where it is. Use
`ensure(height)` to keep a block together, and `addPage()` to break the page
yourself.

### A QR code

The package does not encode anything. Hand it the module grid of any encoder:

```ts
import qrcode from "qrcode-generator";

const code = qrcode(0, "M");
code.addData(url);
code.make();
const n = code.getModuleCount();
const modules = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => code.isDark(r, c)));
doc.matrix(modules, { size: mm(30), quiet: 4 });
```

### Characters the font lacks

Text is NFC-composed, so a decomposed "a" plus a combining tilde sets as one
"ã". Invisible format characters are removed. A few arrows and comparison
signs the face lacks are written as their ASCII equivalent (`->`, `>=`). Any
other character with no glyph, such as an emoji or CJK, is dropped. The text
never shows a box or a question mark.

## API

| call | does |
|---|---|
| `createPdf(options)` | a new document with one empty page |
| `doc.text(text, style)` | wrapped, flowing text; returns the height used |
| `doc.textAt(text, {x, top}, style)` | one line at a spot, optionally cut to `maxWidth` |
| `doc.measure(text, style)` / `doc.wrap(text, width, style)` | measure text before laying it out |
| `doc.line(from, to, opts)` / `doc.rule(opts)` / `doc.box(rect, opts)` | strokes and fills |
| `doc.table(options)` | a flowing table, with the header repeated on every page |
| `doc.image(bytes, opts)` | a PNG or JPEG image |
| `doc.matrix(modules, opts)` | a square module grid |
| `doc.addPage()` / `doc.ensure(h)` / `doc.moveDown(h)` | page and cursor control |
| `doc.pageNumbers(opts)` | stamp every page; call it last |
| `doc.toBytes()` | the finished file |

## Fonts

`src/fonts/` holds Noto Sans Regular and Bold, pre-reduced to the Unicode
blocks listed in `src/fonts/SOURCE.txt`, under the SIL Open Font License
(`src/fonts/OFL.txt`). The fonts are kept pre-reduced because pdf-lib's own
subsetter drops glyphs from the full face.
