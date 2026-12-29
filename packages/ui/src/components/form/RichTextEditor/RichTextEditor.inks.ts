import { ACTIVE_FORMAT_ALPHA, CODE_BACKGROUND_ALPHA, QUOTE_BACKGROUND_ALPHA } from './RichTextEditor.metrics';
import { alpha } from '../../../tokens/color';
import { inkFor, type InkLayer } from '../../../tokens/ink-for';
import { type EditorTheme, toolInk } from '../editor-inks';

/** A quote's ground: the primary's wash. */
export const quoteGround = (theme: EditorTheme): string => alpha(theme.palette.primary.main, QUOTE_BACKGROUND_ALPHA);

/** A code block's ground: the text ink's wash. */
export const codeGround = (theme: EditorTheme): string => alpha(theme.palette.text.primary, CODE_BACKGROUND_ALPHA);

/** A switched-on format's ground. */
export const activeGround = (theme: EditorTheme): string => alpha(theme.palette.primary.main, ACTIVE_FORMAT_ALPHA);

const paper = (theme: EditorTheme): string => theme.palette.background.paper;

/** Where the body's words stand: the paper, a quote and a code block. */
const bodyLayers = (theme: EditorTheme): InkLayer[] => [paper(theme), [alpha(paper(theme), 0), quoteGround(theme), codeGround(theme)]];

export const textInk = (theme: EditorTheme): string => inkFor(theme, { ink: theme.palette.text.primary, on: bodyLayers(theme) });

export const linkInk = (theme: EditorTheme): string => inkFor(theme, { ink: theme.palette.primary.main, on: bodyLayers(theme) });

/** The empty field's hint, on the paper. */
export const hintInk = (theme: EditorTheme): string => inkFor(theme, { ink: theme.palette.text.secondary, on: [paper(theme)] });

/** The counter on the toolbar, in `error` as the limit nears. */
export const counterInk = (theme: EditorTheme, warning?: string): string =>
  inkFor(theme, { ink: warning ?? theme.palette.text.secondary, on: [paper(theme)] });

/** A toolbar glyph's ink, on its own ground while its format is on. */
export const formatInk = (theme: EditorTheme, active: boolean): string =>
  toolInk(theme, active ? 'primary' : 'default', active ? [paper(theme), activeGround(theme)] : [paper(theme)]);
