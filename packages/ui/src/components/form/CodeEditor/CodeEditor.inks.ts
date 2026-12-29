import { alpha } from '../../../tokens/color';
import { CODE_EDITOR_CHROME, CODE_EDITOR_SYNTAX, MONACO_INKS } from '../../../tokens/ink.core';
import { inkFor, type InkLayer } from '../../../tokens/ink-for';
import { type EditorTheme, pressedToolInk, toolInk, type ToolTone } from '../editor-inks';

type Chrome = Record<keyof (typeof CODE_EDITOR_CHROME)['light'], string>;
type Syntax = Record<keyof (typeof CODE_EDITOR_SYNTAX)['light'], string>;

/** The web frame's gradient: the paper at these two shares, over the page. */
export const frameStops = (theme: EditorTheme): [string, string] => [
  alpha(theme.palette.background.paper, 0.98),
  alpha(theme.palette.background.paper, 0.95),
];

/** The toolbar's ground: the page's colour, half laid over the frame. */
export const toolbarGround = (theme: EditorTheme): string => alpha(theme.palette.background.default, 0.4);

/** The language badge's ground: the primary's wash. */
export const badgeGround = (theme: EditorTheme): string => alpha(theme.palette.primary.main, 0.1);

const toolbarLayers = (theme: EditorTheme): InkLayer[] => [frameStops(theme), toolbarGround(theme)];

/** The language badge's words and glyph. */
export const badgeInk = (theme: EditorTheme): string =>
  inkFor(theme, { ink: theme.palette.primary.main, on: [...toolbarLayers(theme), badgeGround(theme)] });

/** The read-only marker, on the toolbar. */
export const captionInk = (theme: EditorTheme): string =>
  inkFor(theme, { ink: theme.palette.text.secondary, on: toolbarLayers(theme) });

/** The words the web draws while Monaco loads, on the frame. */
export const loadingInk = (theme: EditorTheme): string =>
  inkFor(theme, { ink: theme.palette.text.secondary, on: [frameStops(theme)] });

/** A toolbar action's glyph. */
export const actionInk = (theme: EditorTheme, tone: ToolTone): string => toolInk(theme, tone, toolbarLayers(theme));

/** The same glyph while MUI's ripple is drawn over the toolbar. */
export const pressedActionInk = (theme: EditorTheme, tone: ToolTone): string => pressedToolInk(theme, tone, toolbarLayers(theme));

/** Where a line's ink stands: the editor's own ground, and the current line's. */
const lineGrounds = (chrome: Chrome): InkLayer[] => [[chrome.background, chrome.lineHighlight]];

const heldAll = <T extends Record<string, string>>(theme: EditorTheme, inks: T, chrome: Chrome, over: InkLayer[] = []): T =>
  Object.fromEntries(Object.entries(inks).map(([name, ink]) => [name, inkFor(theme, { ink, on: [...lineGrounds(chrome), ...over] })])) as T;

/** The editor's chrome with its code and its line numbers held on its own grounds. */
export const heldChrome = <T extends Chrome>(theme: EditorTheme, chrome: T): T => {
  const { foreground, lineNumber, lineNumberActive } = chrome;
  return { ...chrome, ...heldAll(theme, { foreground, lineNumber, lineNumberActive }, chrome) };
};

/** The highlighted words' inks, held on the editor's grounds. */
export const syntaxInks = (theme: EditorTheme, scheme: 'light' | 'dark', chrome: Chrome): Syntax =>
  heldAll(theme, CODE_EDITOR_SYNTAX[scheme], chrome);

/** The words the highlighter takes from Monaco's own theme, held on the same grounds. */
export const monacoWordInks = (theme: EditorTheme, scheme: 'light' | 'dark', chrome: Chrome): Record<string, string> =>
  heldAll(theme, MONACO_INKS[scheme].words, chrome);

/** Monaco's bracket colours, held on the editor's grounds and on the box of a matched pair. */
export const bracketInks = (theme: EditorTheme, scheme: 'light' | 'dark', chrome: Chrome): Record<string, string> =>
  heldAll(theme, MONACO_INKS[scheme].brackets, chrome, [[alpha(MONACO_INKS.matchWash, 0), MONACO_INKS.matchWash]]);

/**
 * The placeholder: the theme's secondary text while the editor follows the theme's mode. An editor
 * forced to the other scheme sits on a background that ink was not made for, so it takes the
 * editor's own muted ink, its line numbers'.
 */
export const placeholderInk = (theme: EditorTheme, scheme: 'light' | 'dark', chrome: Chrome): string =>
  inkFor(theme, {
    ink: scheme === theme.palette.mode ? theme.palette.text.secondary : chrome.lineNumber,
    on: lineGrounds(chrome),
  });
