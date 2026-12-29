/**
 * EVERY RAISED SURFACE STATES ITS PLAIN PAPER, read from the sources (FUT-7379).
 *
 * The rendered tests hold the surfaces they list. This one holds a surface
 * nobody listed: each MUI overlay, and each raised `Paper`, that a component
 * opens needs its own use of the reset. Uses are counted, never the import, so
 * the reset deleted at one place of two is seen.
 */
import { expect, it } from 'vitest';

/** Papers with no wash to reset, by file: how many, and why. */
const NO_WASH: Record<string, number> = {
  'data-display/Lightbox/Lightbox.tsx': 1, // its own scrim, through the `background` shorthand
  'data-display/Popover/Popover.notice.tsx': 1, // the paper comes from Popover.tsx
  'data-display/Popover/Popover.tsx': 1, // the notice and the modal share one set of props
  'data-display/Sheet/Sheet.tsx': 1, // the two drawers share one style
  'form/AddressAutocomplete/AddressAutocompleteField.tsx': 1, // the paper is AddressSuggestionsPaper
  'form/AddressAutocomplete/AddressSuggestionsPaper.tsx': 1, // its own gradient
  'form/CategorySelect/CategoryPanelSurface.tsx': 2, // transparent papers around the panel's own
  'form/NativeSelect/NativeSelect.tsx': 1, // the browser draws the list
  'form/PhoneInput/PhoneInput.tsx': 1, // its own gradient
  'form/PickerSheet/PickerSheet.tsx': 2, // its own ground, through the `background` shorthand
  'navigation/CommandPalette/CommandPalette.tsx': 1, // its own gradient
  'navigation/NavigationMenu/NavigationMenu.tsx': 1, // a bar on the page
  'navigation/NavigationMenu/NavigationMenuItem.tsx': 1, // its own gradient
  'navigation/NavigationMenu/NavigationStandardBody.tsx': 1, // a bar on the page
};

/* eslint-disable test-flakiness/no-unmocked-fs -- the bundler inlines the sources; no file is read, and the real tree is the subject */
/** Every module under `components`, by path, as its own source text. */
const SOURCES = import.meta.glob<string>('../components/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

/** A drawn web component: no test, no story, no native half. */
const isWebComponent = (path: string): boolean =>
  path.endsWith('.tsx') && !/(test|stories|native)\.tsx$/.test(path) && !path.includes('__tests__');

const OVERLAYS = ['Autocomplete', 'Dialog', 'Drawer', 'Menu', 'Popover', 'Select', 'SwipeableDrawer'];
const IMPORT = /import\s+(?:type\s+)?([^;]*?)\s+from\s+['"]([^'"]+)['"];?/g;
const count = (source: string, pattern: RegExp): number => source.match(pattern)?.length ?? 0;

/** What `source` calls each MUI component it imports, from its own module or from the barrel. */
function muiNames(source: string): Map<string, string> {
  const names = new Map<string, string>();
  for (const [, clause = '', from = ''] of source.matchAll(IMPORT)) {
    const own = /^@mui\/material\/(\w+)/.exec(from)?.[1];
    const local = /^(\w+)/.exec(clause)?.[1];
    if (own !== undefined && local !== undefined) names.set(own, local);
    if (from !== '@mui/material') continue;
    for (const part of (/\{([^}]*)\}/.exec(clause)?.[1] ?? '').split(',')) {
      const [name = '', alias = name] = part.trim().split(/\s+as\s+/);
      names.set(name, alias);
    }
  }
  return names;
}

/** How many washed papers `source` opens, and how many times it states the plain one. */
function tally(source: string, styles = ''): { opened: number; plain: number } {
  const names = muiNames(source);
  const code = (source + styles).replace(IMPORT, '').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '');
  const opens = (name: string): number => count(code, new RegExp(`(?:<|styled\\()${name}(?=[\\s,<>)])`, 'g'));
  const overlays = OVERLAYS.flatMap((name) => names.get(name) ?? []).reduce((sum, name) => sum + opens(name), 0);
  const paper = names.get('Paper');
  // A paper on the page at MUI's own elevation 1 keeps the lift that parts it; one in a `Popper` floats.
  const raised = names.has('Popper') ? '' : '[^>]*\\selevation=\\{(?![01]\\})';
  const papers = paper === undefined ? 0 : count(code, new RegExp(`<${paper}(?=[\\s>])${raised}`, 'g'));
  return { opened: overlays + papers, plain: count(code, /\b(?:PLAIN_PAPER|RAISED_POPUP)\b|\b(?:raisedPaper|popupPaper)\(/g) };
}

const washed = ({ opened, plain }: { opened: number; plain: number }, exempt = 0): boolean => plain < opened - exempt;

it('every file that raises a paper states a plain one for each it opens', () => {
  const tallies = Object.entries(SOURCES)
    .filter(([path]) => isWebComponent(path))
    .map(([path, source]) => ({ path: path.replace('../components/', ''), ...tally(source, SOURCES[path.replace(/\.tsx$/, '.styles.ts')]) }));
  expect(tallies.filter(({ opened }) => opened > 0).length).toBeGreaterThan(Object.keys(NO_WASH).length);
  expect(tallies.filter((one) => washed(one, NO_WASH[one.path]))).toEqual([]);
});

it.each([
  ['the import alone', `import Menu from '@mui/material/Menu/index.js';\nimport { RAISED_POPUP } from 'x';\n<Menu open />`, true],
  ['one of two menus', `import Menu from '@mui/material/Menu/index.js';\n<Menu sx={RAISED_POPUP} /><Menu open />`, true],
  ['the barrel, renamed', `import { Box, Menu as MuiMenu } from '@mui/material';\n<MuiMenu open />`, true],
  ['a paper in a popper', `import Paper from '@mui/material/Paper/index.js';\nimport Popper from '@mui/material/Popper/index.js';\n<Popper><Paper>x</Paper></Popper>`, true],
  ['a raised paper', `import { Paper } from '@mui/material';\n<Paper sx={{}} elevation={8}>x</Paper>`, true],
  ['an autocomplete', `import Autocomplete from '@mui/material/Autocomplete/index.js';\n<Autocomplete options={[]} />`, true],
  ['a generic autocomplete', `import Autocomplete from '@mui/material/Autocomplete/index.js';\n<Autocomplete<Option, false> options={[]} />`, true],
  ['a comment', `import Menu from '@mui/material/Menu/index.js';\n// RAISED_POPUP\n<Menu open />`, true],
  ['each menu reset', `import Menu from '@mui/material/Menu/index.js';\n<Menu sx={RAISED_POPUP} /><Menu sx={RAISED_POPUP} />`, false],
  ['a card on the page', `import { Paper } from '@mui/material';\n<Paper elevation={1}>x</Paper>`, false],
])('the count sees %s', (_name, source, missing) => {
  expect(washed(tally(source))).toBe(missing);
});
