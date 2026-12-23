/**
 * The reports area's visual surface (`docs/reports-builder/visual-pass.md`).
 *
 * One module for the handful of values that must agree across every reports
 * screen — the canvas, the two radii, the one control height, the type scale's
 * top step — because the alternative is what the visual pass found: four radii
 * in one subtree, four control heights in one toolbar row, and a card title
 * sized like body text.
 *
 * They live here rather than in `report-grid` so the renderer can reach them
 * too: `report-grid` renders `report-render`, so anything the renderer imports
 * back out of it would close a module cycle and leave these constants in the
 * temporal dead zone at import time.
 */
import { useMemo, type CSSProperties } from "react";

import { createTheme, useTheme, type Theme } from "@12-apps/ui/mui/styles";
import { fieldHeight, surfaces } from "@12-apps/ui/tokens";

/** The canvas gap, in px, so a block's flex basis can subtract it exactly. */
export const GRID_GAP_PX = 16;

/**
 * TWO radii, and only two (`visual-pass.md` §Components): everything that is a
 * CONTAINER — a card, a dialog, the canvas itself — rounds by one value, and
 * everything that is a CONTROL inside one rounds by the other. The editor
 * subtree used to carry four (4px, 8px, 2px and a 50%), which is what makes a
 * screen read as assembled from parts rather than designed.
 */
export const CONTAINER_RADIUS_PX = 12;
export const CONTROL_RADIUS_PX = 8;

/**
 * One height for every control that shares a row. A 36px button beside a 40px
 * select reads as broken, and the toolbars measured 36.5 / 38.5 / 40 / 44.5 —
 * four heights in one line, none of them chosen.
 *
 * It is the THEME's field height (`@12-apps/ui/tokens`' `fieldHeight`, a
 * multiple of the default font size), not a number of these screens' own: a
 * report toolbar is a field row like any other, and a private 36px was a second
 * standard beside the one every field now stands at (FUT-2555). Used as an `sx`
 * value, it resolves against the theme in force.
 */
export const CONTROL_HEIGHT = fieldHeight;

/**
 * The ground the reports' cards stand on, and the sentence box inside a panel.
 *
 * `grey.100` in light. The grey ladder does not turn with the mode, so in dark
 * it stayed near-white under text the theme had already turned light: a saved
 * report's title, drawn straight on the canvas, could not be read. Dark asks
 * for the ground a board of cards stands on instead, the host's own when it
 * states one.
 */
export const canvasGround = (theme: Theme): string =>
  theme.palette.mode === "dark" ? surfaces(theme).sunken : theme.palette.grey[100];

/**
 * The reports area's surface: what makes the screens look like one product.
 *
 * A page applies it to its outermost element. It carries three things nothing
 * smaller can:
 *
 *  - **a canvas** (`visual-pass.md` §Depth). Cards were white on a white page
 *    with a 1px border, so a block was separated from the page by its border
 *    ALONE. The prototype's canvas is grey and its surfaces are white; this is
 *    that, in theme tokens.
 *  - **one radius family**, applied to controls wherever they come from —
 *    including the ones this package does not render itself.
 *  - **one field style and one type size for a field's value.** MUI's outlined
 *    field renders its value at 16px, which was LARGER than the block titles
 *    and section headings labelling it.
 */
const REPORT_SURFACE_SX = {
  bgcolor: canvasGround,
  borderRadius: `${CONTAINER_RADIUS_PX}px`,
  p: { xs: 2, md: 3 },
  // Digits line up in a column wherever they are rendered — table cells, KPI
  // tiles and (inherited into the SVG) axis ticks.
  fontVariantNumeric: "tabular-nums",
  // `[aria-keyshortcuts]` is the block's focusable group — a container, so it
  // rounds like one. Matched by that attribute rather than by `role="group"`,
  // which a `ToggleButtonGroup` also carries and which is a CONTROL.
  "& .MuiPaper-root, & .MuiCard-root, & .MuiTable-root, & [aria-keyshortcuts]": {
    borderRadius: `${CONTAINER_RADIUS_PX}px`,
  },
  "& .MuiButtonBase-root, & .MuiToggleButton-root, & .MuiChip-root": {
    borderRadius: `${CONTROL_RADIUS_PX}px`,
  },
  "& .MuiInputBase-root, & .MuiOutlinedInput-root, & .MuiSelect-select": {
    borderRadius: `${CONTROL_RADIUS_PX}px`,
  },
  // A shadow means "this floats above the page". A button does not.
  "& .MuiButton-root": { boxShadow: "none" },
  // A secondary button stands ON the canvas, so it carries the surface colour
  // (`prototype.html`'s `.btn` is `background:var(--surface)`). Left transparent
  // it borrowed the tint, and its accent label measured 4.10:1 there against
  // 4.47:1 on paper — the canvas introduced above cost contrast the rule in
  // `visual-pass.md` §Colour asks for. It also stops reading as a bare label.
  "& .MuiButton-outlined": { bgcolor: "background.paper" },
  "& .MuiInputBase-input, & .MuiInputLabel-root": { fontSize: "0.875rem" },
} as const;

/** WCAG 1.4.3 for body-sized text. */
const MIN_TEXT_CONTRAST = 4.5;

type Rgb = readonly [number, number, number];

function parseColor(value: string): Rgb | null {
  const text = value.trim();

  // SHORT hex matters: MUI's own `background.paper` is `#fff`, so a parser that
  // only took six digits silently failed on the default theme (FUT-755) — and
  // "unparseable" then meant "no contrast", which darkened the accent all the
  // way to black on every screen. Verified in a browser; unit cases that all
  // passed `#ffffff` could not see it.
  const short = /^#([0-9a-f]{3})$/i.exec(text);
  if (short?.[1] !== undefined) {
    const [r, g, b] = [...short[1]].map((c) => Number.parseInt(c + c, 16));
    return [r ?? 0, g ?? 0, b ?? 0];
  }

  const hex = /^#?([0-9a-f]{6})$/i.exec(text);
  if (hex?.[1] !== undefined) {
    const n = Number.parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  const rgb = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(text);
  if (rgb === null) return null;
  return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
}

function relativeLuminance([r, g, b]: Rgb): number {
  const channel = (raw: number): number => {
    const c = raw / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast between two CSS colours; 1 when either cannot be parsed. */
export function contrastRatio(foreground: string, background: string): number {
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  if (fg === null || bg === null) return 1;
  const a = relativeLuminance(fg);
  const b = relativeLuminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * The accent, darkened just far enough to be legible AS TEXT on `background`.
 *
 * `visual-pass.md` §Colour asks for 4.5:1 on body text. The shipped accent
 * lands at 4.47:1 on white — 0.03 short — so every accent-coloured label in the
 * area failed the rule by a hair, including the report-list card title, which
 * is the primary click target on the landing screen.
 *
 * Derived rather than hardcoded, because the accent is NOT fixed: the origin host
 * layers a tenant's brand colour onto this same token, so a literal hex would
 * fix the default palette and leave every branded store failing. Darkening in
 * small steps keeps the hue and stops at the first shade that clears the bar,
 * so a brand that already passes is returned untouched.
 *
 * FILLS are left alone — a large block of colour is not body text, and the rule
 * it answers to (§Colour, "large fills never at full saturation") is a
 * different one.
 */
export function accessibleAccent(accent: string, background: string): string {
  const parsed = parseColor(accent);
  // Fail SAFE, not black. If either colour cannot be read, the honest answer is
  // "leave the brand alone" — darkening against an unknown background walks the
  // loop to black and silently repaints the whole area, which is a worse defect
  // than the 0.03 this exists to close.
  if (parsed === null || parseColor(background) === null) return accent;

  // Verbatim when it already passes: a caller's `#RRGGBB` should come back as
  // it went in, not reformatted into `rgb()` for no reason.
  if (contrastRatio(accent, background) >= MIN_TEXT_CONTRAST) return accent;

  let [r, g, b] = parsed;
  for (let step = 0; step < 40; step += 1) {
    r *= 0.94;
    g *= 0.94;
    b *= 0.94;
    const candidate = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
    if (contrastRatio(candidate, background) >= MIN_TEXT_CONTRAST) return candidate;
  }
  return "rgb(0, 0, 0)";
}

/**
 * `REPORT_SURFACE_SX` plus the one rule that cannot be a constant: the accent
 * has to be read off the live theme before it can be checked against the
 * surface it is drawn on.
 */
export function useReportSurfaceSx(): Record<string, unknown> {
  const theme = useTheme();
  return useMemo(() => {
    const paper = theme.palette.background.paper;
    const accentText = accessibleAccent(theme.palette.primary.main, paper);
    return {
      ...REPORT_SURFACE_SX,
      // Text and outline uses only. `contained` keeps the brand: white on the
      // undarkened accent is the same 4.47:1, but it is the FILL that carries
      // the brand and darkening it would recolour the product's primary action.
      "& .MuiButton-text, & .MuiButton-outlined, & .MuiLink-root": { color: accentText },
      "& .MuiButton-outlined": {
        ...REPORT_SURFACE_SX["& .MuiButton-outlined"],
        color: accentText,
      },
    };
  }, [theme]);
}

/** How far a state chip's fill is pulled toward the surface behind it. */
const CHIP_TINT = 0.88;

/** `tone` blended `amount` of the way toward `surface`, as an `rgb()` string. */
function mixToward(tone: Rgb, surface: Rgb, amount: number): string {
  const channel = (from: number, to: number): number => Math.round(from + (to - from) * amount);
  return `rgb(${channel(tone[0], surface[0])}, ${channel(tone[1], surface[1])}, ${channel(tone[2], surface[2])})`;
}

/**
 * A status chip that reads as a STATE: a soft tint of its own tone, with a
 * label dark enough to be legible ON that tint.
 *
 * MUI's filled chip paints `warning.main` and picks its label by MUI's own
 * `contrastThreshold` of 3 — which lands white on `#ed6c02` at **3.11:1**,
 * measured in a browser at 13px. That is a body-sized label under the 4.5:1
 * floor `visual-pass.md` §Colour sets, on the one element whose whole job is to
 * be read at a glance. The outlined variant is no better: the same hue AS TEXT
 * on white is 3.1:1 too.
 *
 * So the fill is the tone pulled most of the way to the surface — which is what
 * `prototype.html`'s `.chip.draft` is (`#fff3e0` on `#95560a`) — and the label
 * is {@link accessibleAccent} against that fill, darkening exactly as far as it
 * must and no further. Derived rather than hardcoded for the same reason
 * `accessibleAccent` is: a tenant's brand colour flows through these tokens.
 */
export function stateChipSx(tone: string, surface: string): { bgcolor: string; color: string } {
  const toneRgb = parseColor(tone);
  const surfaceRgb = parseColor(surface);
  // Unreadable input means "leave it alone" — a chip in MUI's own colours is a
  // smaller defect than one painted from a colour we misread.
  if (toneRgb === null || surfaceRgb === null) return { bgcolor: surface, color: tone };
  const bgcolor = mixToward(toneRgb, surfaceRgb, CHIP_TINT);
  return { bgcolor, color: accessibleAccent(tone, bgcolor) };
}

/**
 * The SECTION level of the type scale — "Agrupar por", "Medidas", "Filtros".
 *
 * It is the level `visual-pass.md` §Type lists between the page title and a
 * card title, and the one this area did not have: these headings rendered at
 * 12px/600 beside field labels at 12px/400, so two levels sat at exactly the
 * same size and WEIGHT was the only thing telling them apart — which is the
 * rule's other half ("One weight per level").
 *
 * Rather than invent a fifth size and squeeze the ladder (24 / 18 / 14 / 12,
 * whose steps are 6 / 4 / 2), the section becomes a different KIND of label:
 * uppercase and letterspaced, the way `prototype.html`'s `.eyebrow` sets every
 * group heading in this panel. Case and tracking are visible at a glance where
 * a 1px size difference is not, and the ladder keeps four steps.
 */
export const SECTION_LABEL_STYLE: CSSProperties = {
  textTransform: "uppercase",
  letterSpacing: "0.06em",
  fontSize: "0.75rem",
  fontWeight: 600,
};

/**
 * The reports surface, plus the two things only the EDITOR needs.
 *
 * **One field style** (`visual-pass.md` §Components). The editor's own metadata
 * fields render at MUI's `medium` metric (56px tall) while the block panel's
 * selects render at `small` (40px), in a single column — two field styles in
 * one form, which is the "default component identity" failure the visual pass
 * ranks third. The rules below give every field in the editor one shape,
 * whatever rendered it, and they reach the config panel because a docked or
 * overlay panel is a persistent drawer: a real element inside that tree.
 *
 * **A block's title is a title, not a field.** In edit mode the frame's title
 * slot is an `Input`, so without this the block title would read at body size
 * in the editor and at title size in the viewer — the one difference between
 * the two modes `ReportGrid` exists to prevent.
 */
export const EDITOR_SURFACE_SX = {
  ...REPORT_SURFACE_SX,
  // No height, padding or label offset here: `Input` and `Select` stand at the
  // theme's field height themselves, label centred (FUT-2555).
  '& input[data-testid$="-title"]': { fontSize: "1.125rem", fontWeight: 600 },
  // …and it is not a BOX either. Sized like a title but framed like a field, a
  // block's title slot put an outlined input in the one row that is supposed to
  // read as a heading — a second field style in the block header, on top of the
  // panel's. `prototype.html`'s `.title-input` is a transparent border that
  // appears on hover and focus: editable when you reach for it, a title until
  // then. The sibling combinator does the work MUI's DOM order allows — the
  // notched outline is rendered after the input inside the same root.
  '& input[data-testid$="-title"] ~ .MuiOutlinedInput-notchedOutline': {
    borderColor: "transparent",
  },
  '& input[data-testid$="-title"]:hover ~ .MuiOutlinedInput-notchedOutline': {
    borderColor: "divider",
  },
  '& input[data-testid$="-title"]:focus ~ .MuiOutlinedInput-notchedOutline': {
    borderColor: "primary.main",
  },
} as const;

/**
 * The same field shape, for the panels that render through a PORTAL.
 *
 * {@link EDITOR_SURFACE_SX} is a descendant selector, so it stops at the edge
 * of the editor's DOM — and below 760px the block's configuration panel becomes
 * a modal bottom sheet, which MUI portals to `<body>`. Its selects measured
 * 40px at a 4px radius while every field on the page behind it measured 36px at
 * 8px: one field style on a desktop and two on a phone, which is the defect
 * with a viewport attached.
 *
 * A theme reaches it because React context crosses a portal even though the DOM
 * does not. Same numbers, stated once more where a selector cannot go — and the
 * radius family with them: measured inside the sheet, `.MuiSelect-select` came
 * back at MUI's own 4px and the header's close control at 50%, so the phone saw
 * FOUR radii where the desktop saw two.
 */
export function useReportPortalTheme(): Theme {
  const base = useTheme();
  return useMemo(
    () =>
      createTheme(base, {
        components: {
          // The height and label offset are the fields' own (the theme's
          // field height, FUT-2555); only the type and the radius are stated.
          MuiOutlinedInput: {
            styleOverrides: {
              root: { borderRadius: CONTROL_RADIUS_PX },
              input: { fontSize: "0.875rem" },
            },
          },
          MuiInputLabel: { styleOverrides: { root: { fontSize: "0.875rem" } } },
          // The select's inner display box rounds on its own, under the
          // outlined root — 4px, MUI's default, visible at the corners.
          MuiSelect: { styleOverrides: { select: { borderRadius: CONTROL_RADIUS_PX } } },
          // A circle is not one of the two values (`visual-pass.md`
          // §Components). The page's own rule squares it; the sheet is
          // portaled out of reach of that rule and was the last 50% left.
          MuiIconButton: { styleOverrides: { root: { borderRadius: CONTROL_RADIUS_PX } } },
        },
      }),
    [base],
  );
}

/**
 * The page title, and the top of the ONE type scale these screens use.
 *
 * Four levels, and the gap between them is the point: page title 24, title
 * (report name, card name, block title) 18, body 14, caption 12. Every step
 * used to be exactly 2px — 18/16/14/12, all at weight 600 — so "page title",
 * "card title" and "body" were the same size to a reader and the hierarchy was
 * carried by weight alone.
 *
 * The size is the theme's `h5`, not a number: `Text`'s own scale stops at 20px,
 * which is not far enough from a block title to read as a different level.
 */
export const PAGE_TITLE_SX = { typography: "h5", fontWeight: 600, m: 0 } as const;

/**
 * The controls in one toolbar row, all exactly {@link CONTROL_HEIGHT} tall. A
 * text field's own inset is already sized to that height by `@12-apps/ui`, so
 * only the boxes are pinned here.
 */
export const CONTROL_ROW_SX = {
  "& .MuiButtonBase-root, & .MuiInputBase-root, & .MuiToggleButtonGroup-root": {
    height: CONTROL_HEIGHT,
    minHeight: CONTROL_HEIGHT,
    boxSizing: "border-box",
  },
} as const;
