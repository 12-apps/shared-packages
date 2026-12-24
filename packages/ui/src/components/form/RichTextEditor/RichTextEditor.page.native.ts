import { PAGE_GLOBAL } from './RichTextEditor.bridge.native';
import { EDIT_SCRIPT } from './RichTextEditor.page-edit.native';
import { SANITIZE_SCRIPT } from './RichTextEditor.page-sanitize.native';

/**
 * The page's link to the host: it reads each `HostMessage` (RichTextEditor.
 * bridge.native.ts) through `window.__richTextEditor.receive`, and posts each
 * `PageMessage` with `ReactNativeWebView.postMessage`. The value it posts is
 * the web editor's (`valueOfElement`), and the limit is the web's: an input
 * that would lengthen the text past `maxLength` is refused, and one the page
 * could not refuse before it landed (a composition) is undone.
 */
const BRIDGE_SCRIPT = String.raw`
var FORMAT_COMMANDS = {
  bold: function () { toggleInline('strong'); },
  italic: function () { toggleInline('em'); },
  underline: function () { toggleInline('u'); },
  strikethrough: function () { toggleInline('s'); },
  orderedList: function () { toggleList('ol'); },
  unorderedList: function () { toggleList('ul'); },
  codeBlock: function () { toggleBlock('pre'); },
  quote: function () { toggleBlock('blockquote'); }
};
var state = { maxLength: null, value: '', html: '', length: 0, selection: '', height: '' };

function post(message) {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
}

function markEmpty() {
  editor.setAttribute('data-empty', isBlank(editor) ? 'true' : 'false');
}

function accept() {
  state.html = editor.innerHTML;
  state.length = textLengthOf(editor);
  markEmpty();
}

function postHeight() {
  var range = currentRange();
  var rect = range.getBoundingClientRect ? range.getBoundingClientRect() : null;
  var height = Math.ceil(editor.scrollHeight || editor.getBoundingClientRect().height || 0);
  var caretBottom = rect && (rect.bottom || rect.top) ? Math.ceil(rect.bottom) : null;
  var key = height + ':' + caretBottom;
  if (key === state.height) return;
  state.height = key;
  post({ type: 'height', height: height, caretBottom: caretBottom });
}

function postSelection() {
  var range = currentRange();
  var message = { type: 'selection', active: activeFormats(range), collapsed: range.collapsed };
  var key = JSON.stringify(message);
  if (key === state.selection) return;
  state.selection = key;
  post(message);
}

function isOverLimit(length) {
  return state.maxLength !== null && length > state.maxLength && length > state.length;
}

// After an edit: a text that grew past the limit goes back to the last
// accepted one; anything else is the new value, posted when it changed.
function settle() {
  var length = textLengthOf(editor);
  if (isOverLimit(length)) {
    editor.innerHTML = state.html;
    caretInside(editor);
    post({ type: 'limit' });
    return;
  }
  accept();
  var value = valueOfElement(editor);
  if (value !== state.value) {
    state.value = value;
    post({ type: 'change', value: value, length: state.length });
  }
  postSelection();
  postHeight();
}

function insertedLength(event) {
  if (typeof event.data === 'string') return event.data.replace(/\u200B/g, '').length;
  var transfer = event.dataTransfer;
  return transfer ? transfer.getData('text/plain').length : 0;
}

function selectedLength() {
  return currentRange().toString().replace(/\u200B/g, '').length;
}

editor.addEventListener('beforeinput', function (event) {
  if (state.maxLength === null || event.inputType.indexOf('insert') !== 0 || event.isComposing) return;
  var next = state.length - selectedLength() + (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak' ? 0 : insertedLength(event));
  if (next > state.maxLength && next > state.length) {
    event.preventDefault();
    post({ type: 'limit' });
  }
});
editor.addEventListener('input', settle);
editor.addEventListener('compositionend', settle);
editor.addEventListener('paste', function (event) {
  event.preventDefault();
  // A read-only or disabled field still takes focus, and a paste still fires on it.
  if (!isEditable()) return;
  var data = event.clipboardData;
  var html = data ? data.getData('text/html') : '';
  var holder = freshBody();
  if (html) {
    holder.innerHTML = sanitize(html);
  } else {
    (data ? data.getData('text/plain') : '').split(/\r?\n/).forEach(function (line, index) {
      if (index > 0) holder.appendChild(holder.ownerDocument.createElement('br'));
      if (line) holder.appendChild(holder.ownerDocument.createTextNode(line));
    });
  }
  var fragment = document.createDocumentFragment();
  while (holder.firstChild) fragment.appendChild(document.importNode(holder.firstChild, true)) && holder.removeChild(holder.firstChild);
  insertFragment(fragment);
  settle();
});
editor.addEventListener('focus', function () { post({ type: 'focus' }); });
editor.addEventListener('blur', function () { post({ type: 'blur' }); });
document.addEventListener('selectionchange', function () {
  var selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !inEditor(selection.getRangeAt(0).startContainer)) return;
  savedRange = selection.getRangeAt(0).cloneRange();
  postSelection();
  postHeight();
});
if (typeof ResizeObserver === 'function') new ResizeObserver(postHeight).observe(editor);

// A value from the host: drawn unless it is the one the page last sent, and
// answered with its length only, never with a change.
function setValue(value) {
  if (value !== state.value) {
    editor.innerHTML = sanitize(value);
    state.value = valueOfElement(editor);
    savedRange = null;
    accept();
    postHeight();
  }
  post({ type: 'length', length: state.length });
}

function setTheme(theme) {
  var root = document.documentElement.style;
  root.setProperty('--rte-text', theme.text);
  root.setProperty('--rte-placeholder', theme.placeholder);
  root.setProperty('--rte-disabled-text', theme.disabledText);
  root.setProperty('--rte-accent', theme.accent);
  root.setProperty('--rte-quote-edge', theme.quoteEdge);
  root.setProperty('--rte-quote-bg', theme.quoteBackground);
  root.setProperty('--rte-code-bg', theme.codeBackground);
  root.setProperty('--rte-font', theme.fontFamily);
  root.setProperty('--rte-font-size', theme.fontSizePx + 'px');
  root.setProperty('--rte-line-height', String(theme.lineHeight));
  root.setProperty('--rte-space', theme.spacingPx + 'px');
}

function setEditable(readOnly, disabled) {
  editor.setAttribute('contenteditable', readOnly || disabled ? 'false' : 'true');
  editor.setAttribute('aria-readonly', readOnly ? 'true' : 'false');
  editor.setAttribute('aria-disabled', disabled ? 'true' : 'false');
  document.documentElement.setAttribute('data-disabled', disabled ? 'true' : 'false');
}

function setLimit(maxLength) {
  // As on the web (RichTextEditor.limit.ts): 0, or no number, means no limit.
  state.maxLength = typeof maxLength === 'number' && maxLength ? maxLength : null;
}

function isEditable() {
  return editor.getAttribute('contenteditable') === 'true';
}

function command(apply) {
  if (!isEditable()) return;
  var before = editor.innerHTML;
  apply();
  if (isOverLimit(textLengthOf(editor))) {
    editor.innerHTML = before;
    caretInside(editor);
    post({ type: 'limit' });
    return;
  }
  settle();
}

var HANDLERS = {
  init: function (message) {
    var init = message.init;
    setTheme(init.theme);
    setEditable(init.readOnly, init.disabled);
    setLimit(init.maxLength);
    editor.setAttribute('data-placeholder', init.placeholder || '');
    if (init.label) editor.setAttribute('aria-label', init.label);
    document.documentElement.style.setProperty('--rte-min-height', init.minHeightPx + 'px');
    state.value = null;
    setValue(init.value || '');
  },
  setValue: function (message) { setValue(message.value); },
  setEditable: function (message) { setEditable(message.readOnly, message.disabled); },
  setTheme: function (message) { setTheme(message.theme); },
  setLimit: function (message) { setLimit(message.maxLength); },
  format: function (message) { command(FORMAT_COMMANDS[message.format]); },
  link: function (message) { if (message.url) command(function () { insertLink(message.url); }); },
  image: function (message) { if (message.url) command(function () { insertImage(message.url); }); },
  focus: function () {
    editor.focus();
    selectRange(currentRange());
  },
  blur: function () { editor.blur(); }
};

// Each host message's shape, checked before its handler runs: anything else,
// a prototype key or a field of the wrong type, is ignored without a throw.
function owns(map, key) {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(map, key);
}
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function hasTypes(value, types) {
  return isRecord(value) && Object.keys(types).every(function (key) {
    var type = types[key];
    var optional = type.charAt(type.length - 1) === '?';
    var field = value[key];
    if (optional && (field === undefined || field === null)) return true;
    return typeof field === (optional ? type.slice(0, -1) : type);
  });
}
var THEME_TYPES = {
  text: 'string', placeholder: 'string', disabledText: 'string', accent: 'string', quoteEdge: 'string',
  quoteBackground: 'string', codeBackground: 'string', fontFamily: 'string',
  fontSizePx: 'number', lineHeight: 'number', spacingPx: 'number'
};
// An optional string field: a type tag for hasTypes, never words a person reads.
var OPTIONAL_STRING = 'string?';
var INIT_TYPES = {
  value: 'string', placeholder: 'string', maxLength: 'number?', readOnly: 'boolean', disabled: 'boolean',
  label: OPTIONAL_STRING, minHeightPx: 'number'
};
var SHAPES = {
  init: function (m) { return hasTypes(m.init, INIT_TYPES) && hasTypes(m.init.theme, THEME_TYPES); },
  setValue: function (m) { return typeof m.value === 'string'; },
  setEditable: function (m) { return hasTypes(m, { readOnly: 'boolean', disabled: 'boolean' }); },
  setTheme: function (m) { return hasTypes(m.theme, THEME_TYPES); },
  setLimit: function (m) { return hasTypes(m, { maxLength: 'number?' }); },
  format: function (m) { return owns(FORMAT_COMMANDS, m.format); },
  link: function (m) { return typeof m.url === 'string'; },
  image: function (m) { return typeof m.url === 'string'; },
  focus: function () { return true; },
  blur: function () { return true; }
};

window.__PAGE_GLOBAL__ = {
  receive: function (json) {
    var message;
    try { message = JSON.parse(json); } catch (error) { return; }
    if (!isRecord(message) || !owns(HANDLERS, message.type) || !SHAPES[message.type](message)) return;
    HANDLERS[message.type](message);
  },
  sanitize: sanitize,
  valueOf: valueOfContent
};
post({ type: 'ready' });
`;

const STYLE = `
html,body{margin:0;padding:0;background:transparent}
#editor{box-sizing:border-box;min-height:var(--rte-min-height);padding:var(--rte-space) calc(var(--rte-space) * 1.5);outline:none;
color:var(--rte-text);caret-color:var(--rte-accent);font-family:var(--rte-font);font-size:var(--rte-font-size);line-height:var(--rte-line-height);
overflow-wrap:anywhere;-webkit-user-select:text;user-select:text}
html[data-disabled="true"] #editor{color:var(--rte-disabled-text)}
#editor[data-empty="true"]::before{content:attr(data-placeholder);color:var(--rte-placeholder);pointer-events:none;position:absolute}
#editor p{margin:8px 0}
#editor p:first-of-type{margin-top:0}
#editor p:last-of-type{margin-bottom:0}
#editor ul,#editor ol{margin-left:calc(var(--rte-space) * 2)}
#editor blockquote{border-left:4px solid var(--rte-quote-edge);padding-left:calc(var(--rte-space) * 2);margin:var(--rte-space) 0;font-style:italic;background:var(--rte-quote-bg)}
#editor pre{background:var(--rte-code-bg);padding:var(--rte-space);border-radius:4px;font-family:Monaco,Menlo,"Ubuntu Mono",monospace;font-size:14px;overflow:auto;white-space:pre-wrap}
#editor a{color:var(--rte-accent);text-decoration:underline}
#editor img{max-width:100%;height:auto}
`;

/** The page script: the sanitiser, the commands and the bridge, in that order. */
export const PAGE_SCRIPT = [SANITIZE_SCRIPT, EDIT_SCRIPT, BRIDGE_SCRIPT.replace('__PAGE_GLOBAL__', PAGE_GLOBAL)].join(
  '\n',
);

/**
 * The page the native RichTextEditor's web view draws: one editable field and
 * its script. It holds no colour and no value of its own: both come from the
 * host's `init` message. The content security policy lets only the page's own
 * script run, and images load from anywhere, as on the web.
 */
export function richTextEditorPage(): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src * data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<style>${STYLE}</style></head>
<body><div id="editor" contenteditable="true" role="textbox" aria-multiline="true" data-empty="true" data-placeholder=""></div>
<script>${PAGE_SCRIPT}</script></body></html>`;
}
