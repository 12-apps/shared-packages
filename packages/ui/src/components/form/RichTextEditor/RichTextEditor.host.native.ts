import * as React from 'react';
import type { WebView, WebViewMessageEvent } from 'react-native-webview';

import {
  hostScript,
  parsePageMessage,
  type HostMessage,
  type PageMessage,
  type RichTextFormat,
  type RichTextPageInit,
} from './RichTextEditor.bridge.native';

/** What the host knows of the page, from the page's own messages. */
export interface PageState {
  /** The page script runs and has its `init`. */
  ready: boolean;
  focused: boolean;
  active: ReadonlySet<RichTextFormat>;
  /** The text length the page counted; `null` until it first says. */
  count: number | null;
  /** An input past `maxLength` was refused and none accepted since. */
  limitReached: boolean;
  /** The content's height, px; `null` until the page first says. */
  height: number | null;
}

const START: PageState = { ready: false, focused: false, active: new Set(), count: null, limitReached: false, height: null };

export interface HostOptions {
  /** The host's HTML value, the controlled prop. */
  value: string;
  /** Everything `init` carries, from the latest props. */
  init: RichTextPageInit;
  onChange?: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** The caret's bottom, px from the page's top, when it moves while the field has focus. */
  onCaret: (caretBottom: number) => void;
}

type Latest = HostOptions & { lastValue: string };

type Reducer<T extends PageMessage['type']> = (state: PageState, message: Extract<PageMessage, { type: T }>, latest: Latest) => PageState;

/** The state each page message leaves, and what it tells the caller; `ready` is the host's own. */
const REDUCERS: { [T in Exclude<PageMessage['type'], 'ready'>]: Reducer<T> } = {
  change: (state, message, latest) => {
    latest.lastValue = message.value;
    latest.onChange?.(message.value);
    return { ...state, count: message.length, limitReached: false };
  },
  length: (state, message) => ({ ...state, count: message.length }),
  selection: (state, message) => ({ ...state, active: new Set(message.active) }),
  height: (state, message, latest) => {
    if (state.focused && message.caretBottom !== null) latest.onCaret(message.caretBottom);
    return { ...state, height: message.height };
  },
  limit: (state) => ({ ...state, limitReached: true }),
  focus: (state, _message, latest) => {
    latest.onFocus?.();
    return { ...state, focused: true };
  },
  blur: (state, _message, latest) => {
    latest.onBlur?.();
    return { ...state, focused: false };
  },
};

function reduce(state: PageState, message: Exclude<PageMessage, { type: 'ready' }>, latest: Latest): PageState {
  const reducer = REDUCERS[message.type] as Reducer<typeof message.type>;
  return reducer(state, message, latest);
}

/** The settings sent after `init` only when they change, each keyed by what it carries. */
function settingsOf(init: RichTextPageInit): Record<string, HostMessage> {
  return {
    editable: { type: 'setEditable', readOnly: init.readOnly, disabled: init.disabled },
    theme: { type: 'setTheme', theme: init.theme },
    limit: { type: 'setLimit', maxLength: init.maxLength },
  };
}

const keysOf = (settings: Record<string, HostMessage>): Record<string, string> =>
  Object.fromEntries(Object.entries(settings).map(([name, message]) => [name, JSON.stringify(message)]));

/**
 * The host half of the bridge: it sends `init` once the page is ready, then
 * only what changed (an outside value, editability, theme, limit), and keeps
 * what the page says. A value the page itself reported is never sent back.
 */
export function useEditorHost(options: HostOptions) {
  const view = React.useRef<WebView>(null);
  const [state, setState] = React.useState<PageState>(START);
  const latest = React.useRef<Latest>({ ...options, lastValue: options.value });
  const sent = React.useRef<Record<string, string>>({});
  React.useEffect(() => {
    latest.current = { ...options, lastValue: latest.current.lastValue };
  });

  const send = React.useCallback((message: HostMessage) => view.current?.injectJavaScript(hostScript(message)), []);

  const onMessage = React.useCallback(
    (event: WebViewMessageEvent) => {
      const message = parsePageMessage(event.nativeEvent.data);
      if (!message) return;
      if (message.type !== 'ready') {
        setState((previous) => reduce(previous, message, latest.current));
        return;
      }
      // A page that loads again (a process the system reclaimed) starts over from the props.
      const { init } = latest.current;
      latest.current.lastValue = init.value;
      sent.current = keysOf(settingsOf(init));
      send({ type: 'init', init });
      setState({ ...START, ready: true });
    },
    [send],
  );

  useSettings(state.ready, options.init, sent, send);

  React.useEffect(() => {
    if (!state.ready || options.value === latest.current.lastValue) return;
    latest.current.lastValue = options.value;
    send({ type: 'setValue', value: options.value });
  }, [state.ready, options.value, send]);

  return { view, state, send, onMessage };
}

/** Sends each setting whose content changed since `init` or since it was last sent. */
function useSettings(
  ready: boolean,
  init: RichTextPageInit,
  sent: React.RefObject<Record<string, string>>,
  send: (message: HostMessage) => void,
): void {
  // The content, not the object: a new object with the same content sends nothing.
  const signature = JSON.stringify(settingsOf(init));
  React.useEffect(() => {
    if (!ready) return;
    const settings = JSON.parse(signature) as Record<string, HostMessage>;
    for (const [name, key] of Object.entries(keysOf(settings))) {
      if (sent.current[name] === key) continue;
      sent.current[name] = key;
      const message = settings[name];
      if (message) send(message);
    }
  }, [ready, signature, sent, send]);
}
