// The message contract between the native RichTextEditor and the editing page
// its web view draws (RichTextEditor.page.native.ts). Both sides speak only
// these messages, as JSON strings: the host sends them with `hostScript`
// (`injectJavaScript`), the page answers with `ReactNativeWebView.postMessage`
// and the host reads each answer with `parsePageMessage`. No import: the page
// script is a string, so it reads the type names from the constants below.

/** The ten toolbar formats, named as the web `ToolbarConfig` keys. */
export const RICH_TEXT_FORMATS = [
  'bold',
  'italic',
  'underline',
  'strikethrough',
  'orderedList',
  'unorderedList',
  'link',
  'image',
  'codeBlock',
  'quote',
] as const;

export type RichTextFormat = (typeof RICH_TEXT_FORMATS)[number];

/** The formats a command applies with no value: every one but link and image. */
export type RichTextToggleFormat = Exclude<RichTextFormat, 'link' | 'image'>;

/**
 * The colours and type the page draws with. The host resolves each one from
 * `useUiTheme()` (a CSS colour string, never a token name); the page holds no
 * colour of its own, so light and dark come only through here.
 */
export interface RichTextPageTheme {
  /** The text, `palette.text.primary`, held like {@link accent}. */
  text: string;
  /** The empty-field hint, `palette.text.secondary`, held like {@link accent}. */
  placeholder: string;
  /** The text while disabled, `palette.text.disabled`. */
  disabledText: string;
  /** A link and the caret, `palette.primary.main` held at the contrast the theme declares. */
  accent: string;
  /** A quote's left edge, `palette.primary.main` (its tint after #1398). */
  quoteEdge: string;
  /** A quote's background, the primary at alpha 0.05. */
  quoteBackground: string;
  /** A code block's background, the text colour at alpha 0.08. */
  codeBackground: string;
  /** The body font family. */
  fontFamily: string;
  /** The body font size, px. */
  fontSizePx: number;
  /** The body line height, unitless. */
  lineHeight: number;
  /** One spacing step, px (`theme.spacing(1)`). */
  spacingPx: number;
}

/** What the page needs before the first keystroke. */
export interface RichTextPageInit {
  /** The host's HTML value; the page sanitises it as the web does. */
  value: string;
  placeholder: string;
  /** Characters a person may write; absent, no limit. */
  maxLength?: number;
  readOnly: boolean;
  disabled: boolean;
  /** The text field's accessible name, `aria-label` on the web. */
  label?: string;
  /** Height the field keeps at least, px. */
  minHeightPx: number;
  theme: RichTextPageTheme;
}

/** Host to page. */
export type HostMessage =
  | { type: 'init'; init: RichTextPageInit }
  | { type: 'setValue'; value: string }
  | { type: 'setEditable'; readOnly: boolean; disabled: boolean }
  | { type: 'setTheme'; theme: RichTextPageTheme }
  | { type: 'setLimit'; maxLength?: number }
  | { type: 'format'; format: RichTextToggleFormat }
  | { type: 'link'; url: string }
  | { type: 'image'; url: string }
  | { type: 'focus' }
  | { type: 'blur' };

/** Page to host. */
export type PageMessage =
  /** The page script runs and waits for `init`. */
  | { type: 'ready' }
  /** A change a person made: the HTML value (`''` when blank) and its text length. */
  | { type: 'change'; value: string; length: number }
  /** The formats on at the caret or across the selection, and whether text is selected. */
  | { type: 'selection'; active: RichTextFormat[]; collapsed: boolean }
  /** The content's height, px, for the host to size or scroll the web view. */
  | { type: 'height'; height: number; caretBottom: number | null }
  /** The text length after `init` or `setValue`, counted as `change` counts it; no `change` follows. */
  | { type: 'length'; length: number }
  /** An input refused because it would pass `maxLength`. */
  | { type: 'limit' }
  | { type: 'focus' }
  | { type: 'blur' };

export type PageMessageType = PageMessage['type'];

/** The global the page installs; `hostScript` calls its `receive`. */
export const PAGE_GLOBAL = '__richTextEditor';

/** The script that hands one message to the page; one sent before the page exists is dropped. */
export function hostScript(message: HostMessage): string {
  return `window.${PAGE_GLOBAL} && window.${PAGE_GLOBAL}.receive(${JSON.stringify(JSON.stringify(message))}); true;`;
}

const FORMAT_SET: ReadonlySet<string> = new Set(RICH_TEXT_FORMATS);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFormatList = (value: unknown): value is RichTextFormat[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string' && FORMAT_SET.has(item));

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const PAYLOAD_CHECKS: Readonly<Record<PageMessageType, (message: Record<string, unknown>) => boolean>> = {
  ready: () => true,
  change: (message) => typeof message.value === 'string' && isFiniteNumber(message.length),
  selection: (message) => isFormatList(message.active) && typeof message.collapsed === 'boolean',
  height: (message) =>
    isFiniteNumber(message.height) && (message.caretBottom === null || isFiniteNumber(message.caretBottom)),
  length: (message) => isFiniteNumber(message.length),
  limit: () => true,
  focus: () => true,
  blur: () => true,
};

/**
 * The page message a web view `onMessage` string carries, or null for anything
 * else (a malformed string, an unknown type, a wrong payload): the host acts
 * only on what this contract names.
 */
export function parsePageMessage(raw: string): PageMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  // An own key only: a prototype name ('constructor', '__proto__') is not a type.
  if (!isRecord(data) || typeof data.type !== 'string' || !Object.prototype.hasOwnProperty.call(PAYLOAD_CHECKS, data.type)) return null;
  const check = (PAYLOAD_CHECKS as Readonly<Record<string, (message: Record<string, unknown>) => boolean>>)[data.type];
  return check !== undefined && check(data) ? (data as PageMessage) : null;
}
