import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { buildEntries } from "../../scripts/build-entries.mjs";

/**
 * Every source module is its OWN build entry, and stays one.
 *
 * tsup BUNDLES an entry, so a barrel like `navigation/AppHeader/index.ts` used
 * to flatten the bar, its brand row, its identity row and the details panel
 * behind its disclosure into one `dist/navigation/AppHeader.js`. Once they are
 * one module a consumer's bundler cannot separate them: an app rendering only
 * the bar still shipped the panel, and through it the sheet, the dialog and
 * some fifty `@mui/material` component modules underneath. That is not a
 * tree-shaking failure — it is a module boundary that no longer exists to shake
 * along.
 *
 * Naming every source file as an entry gives this package `@mui/material`'s own
 * shape: one component per module, a barrel that only re-exports, and therefore
 * an unused export that is an unused MODULE and disappears.
 *
 * This is a COMPLETENESS property, so it is asserted the way the other budgets
 * here are: against the real tree rather than a list. A narrowed glob, a new
 * directory the ignore patterns happen to swallow, or a `src/` layout change
 * would each quietly restore the old shape — and nothing else in this package
 * would go red, because the output would still be correct, just re-fused.
 */

/**
 * Vitest runs with the package as its working directory.
 *
 * `import.meta.url` is not a file URL under this package's jsdom environment,
 * so the usual `fileURLToPath` idiom throws here. The guard below is what makes
 * `cwd` safe to rely on: a wrong root would otherwise find no source files and
 * report a clean sweep.
 */
const PACKAGE_ROOT = `${process.cwd()}/`;

/** Every shipped source module, found the same way a reader would. */
function sourceModules(directory: string): string[] {
  // The claim is about the real tree; a mocked one would assert only what this
  // file put in it.
  // eslint-disable-next-line test-flakiness/no-unmocked-fs
  return readdirSync(directory).flatMap((entry) => {
    if (entry === "__tests__") return [];
    const full = join(directory, entry);
    // eslint-disable-next-line test-flakiness/no-unmocked-fs
    if (statSync(full).isDirectory()) return sourceModules(full);
    if (!/\.tsx?$/.test(entry)) return [];
    if (/\.(stories|test)\./.test(entry) || entry.endsWith(".d.ts")) return [];
    // The native half is the other build's (tsup.native.config.ts, from
    // entries.native.json); the web build must not emit it.
    if (/\.native\./.test(entry)) return [];
    return [full.slice(PACKAGE_ROOT.length)];
  });
}

describe("the build emits one module per component", () => {
  // eslint-disable-next-line test-flakiness/no-unmocked-fs
  if (!existsSync(join(PACKAGE_ROOT, "entries.json"))) {
    throw new Error(`expected the @12-apps/ui package root, got ${PACKAGE_ROOT}`);
  }

  const entries = buildEntries(PACKAGE_ROOT);
  const built = new Set(Object.values(entries));

  it("names every shipped source module as an entry", () => {
    const missing = sourceModules(join(PACKAGE_ROOT, "src")).filter((file) => !built.has(file));

    expect(missing).toEqual([]);
  });

  it("names each module exactly once, so nothing is emitted twice", () => {
    // Two names for one module is how a build ends up with two copies of it —
    // which is the duplicate-context failure `splitting: true` exists to
    // prevent, arriving by a different door.
    expect(built.size).toBe(Object.values(entries).length);
  });

  it("keeps every PUBLIC subpath at the output path its exports map names", () => {
    // The internal half is namespaced away from the public keys on purpose: a
    // collision would move a published subpath's file and break the manifest
    // that `sync-exports.mjs` generates from the same list.
    const internal = Object.keys(entries).filter((key) => key.startsWith("_internal/"));

    expect(internal.length).toBeGreaterThan(0);
    // Pinned on purpose: a public subpath is a published promise, so adding or
    // removing one should be a visible edit here. 142 → 144 added
    // `form/NumberField` and `layout/SettingCard` (FUT-2823); 144 → 145 added
    // `navigation/SectionNav`; 145 → 146 added `form/MenuSelect` (FUT-2930);
    // 146 → 147 adds the cross-platform `layout/Screen` viewport; 147 → 148
    // adds `form/PickerSheet` (FUT-3239); 148 → 149 adds the pinned
    // `form/Input/outlined` (FUT-1054); 149 → 150 adds
    // `feedback/SequenceResolver` (FUT-3671); 150 → 151 adds
    // `data-display/RegionMap` (FUT-2729); 151 → 153 adds
    // `data-display/ScheduleGrid` and `data-display/DayRuler` (FUT-3825);
    // 153 → 154 adds `feedback/UsableModal` (FUT-4394); 154 → 155 adds
    // `data-display/StepCardList` (FUT-4476); 155 → 157 adds
    // `form/FormHold` and `feedback/UploadProgress` (FUT-4574); 157 → 158
    // adds `data-display/DataViews/wire`, the saved-view schema (FUT-4867);
    // 158 → 159 adds `data-display/HeatMap` (FUT-4063); 159 → 160 adds
    // `data-display/ShareBar` (FUT-145); 160 → 161 adds
    // `feedback/InlineConfirm` (FUT-5615); 161 → 164 adds the portable
    // `navigation/Link`, `data-display/QRCode` and `data-display/Image`
    // (FUT-6984); 164 → 165 adds `layout/Panel` (FUT-6792); 165 → 168 adds
    // the portable `layout/AppFrame`, `layout/List` and `layout/useCompact`
    // (FUT-7008); 168 → 173 adds `data-display/StatusMark`,
    // `utility/VisuallyHidden`, `data-display/FactList`, `layout/RowButton`
    // and `layout/WidthQuery` (FUT-7017); 173 → 174 adds `utility/TopLayer`,
    // the overlay above the modal stack (FUT-6992); 174 → 175 adds
    // `layout/Columns` (FUT-6991); 175 → 176 adds `utility/Storage`, the
    // key-value store a screen keeps across reloads (FUT-6802); 176 → 177
    // adds `utility/lazyComponent`, lazyRoute's portable seam (FUT-7026).
    // 177 → 178 adds `media/QrCamera`, the camera that reads codes (FUT-6993).
    // 178 → 179 adds `utility/FixedLayer`, the layer held to a screen edge (FUT-7331).
    // 179 → 180 adds `layout/TargetCard`, the card whose heading's button is the
    // whole card's target (FUT-7062).
    // 180 → 181 adds `media/VideoEmbed`, a provider's player (FUT-7886).
    // 181 → 182 adds `form/FilePicker`, the file picker (FUT-7764).
    // 182 → 183 adds `layout/ChoiceRow`, two choices side by side or stacked (FUT-7948).
    // 183 → 184 adds `data-display/Drawing`, an SVG document drawn from its
    // text (FUT-7070).
    // 184 → 188 adds `layout/BoxButton`, `layout/BoxForm`, `layout/BoxInput` and
    // `layout/BoxImage`, the layout Box as one element (FUT-7895).
    // 188 → 189 adds `media/HtmlFrame`, one inert HTML document (FUT-8178).
    // 189 → 190 adds `layout/BoxLink`, the layout Box as an anchor (FUT-7896).
    // 190 → 191 adds `form/NativeSelect`, the browser's own select (FUT-7303).
    // 191 → 192 adds `typography/BreakAfter`, a text that may break after a mark (FUT-7303).
    // 192 → 193 adds `utility/PullRefresh`, the pull that refreshes a page (FUT-8525).
    // 193 → 194 adds `data-display/CornerSeal`, a drawing pinned over a corner (FUT-9127).
    // 194 → 195 adds `button-extras`, what a Button takes as a value, so an app that uses neither does not ship it (FUT-7256).
    // 195 → 196 adds `icons/GlyphIcon`, an imported glyph without the table of names (FUT-7299).
    // 196 → 197 adds `feedback/ToastLayer`, the pieces a toast host is composed of, web and native.
    // 197 → 198 adds `utility/copyText`, a text put on the clipboard, web and native (FUT-9317).
    // 198 → 199 adds `typography/InlineText`, words that take the look of the text around them (FUT-9319).
    // 199 → 200 adds `box-extras`, what a Box takes as a value, for the same reason as `button-extras` (FUT-7262).
    // 200 → 201 adds `toggle-group-extras`, what a ToggleGroup takes as a value, for the same reason (FUT-7262).
    // 201 → 202 adds `tokens/color`, the contrast formula with no framework behind it, web and native (FUT-8227).
    // 202 → 203 adds `media/MediaStage`, the pieces of a display nobody touches (FUT-9438).
    // 203 → 204 adds `typography/KeepTogether`, a few words held on one line (FUT-7309).
    // 204 → 205 adds `tokens/brand-palette`, the solver of a brand's colours, web and native.
    // 205 → 206 adds `dialog-placement`, `Dialog`'s opt-in placement by window width, web and native (FUT-9457).
    // 206 → 207 adds `utility/Draggable`, a box held over the page that a person can drag, web and native (FUT-9324).
    expect(Object.keys(entries).length - internal.length).toBe(207);
  });

  it("builds no story or spec — each would drag a test runner into dist", () => {
    expect(Object.values(entries).filter((file) => /\.(stories|test)\./.test(file))).toEqual([]);
  });

  it("builds no native module — each would drag react-native into the web bundle", () => {
    expect(Object.values(entries).filter((file) => /\.native\./.test(file))).toEqual([]);
  });
});
