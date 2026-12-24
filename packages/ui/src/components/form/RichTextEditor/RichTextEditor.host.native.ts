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
  /** The host's HTML value: the `value` prop, or `''` when there is none. */
  value: string;
  /** A `value` prop was given; without one, a page that loads again gets the text it last reported. */
  controlled: boolean;
  /** Everything `init` carries, from the latest props. */
  init: RichTextPageInit;
  onChange?: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** The caret's bottom, px from the page's top, when it moves while the field has focus. */
  onCaret: (caretBottom: number) => void;
}

type Latest = HostOptions & { lastValue: string };
type Message = Exclude<PageMessage, { type: 'ready' }>;
type Reducer<T extends Message['type']> = (state: PageState, message: Extract<Message, { type: T }>) => PageState;
type Effect<T extends Message['type']> = (previous: PageState, message: Extract<Message, { type: T }>, latest: Latest) => void;

/** The state each page message leaves: pure, so React may run it as often as it likes; `ready` is the host's own. */
const REDUCERS: { [T in Message['type']]: Reducer<T> } = {
  change: (state, message) => ({ ...state, count: message.length, limitReached: false }),
  length: (state, message) => ({ ...state, count: message.length }),
  selection: (state, message) => ({ ...state, active: new Set(message.active) }),
  height: (state, message) => ({ ...state, height: message.height }),
  limit: (state) => ({ ...state, limitReached: true }),
  focus: (state) => ({ ...state, focused: true }),
  blur: (state) => ({ ...state, focused: false }),
};

/** What a page message tells the caller, run once per message, outside any render. */
const EFFECTS: { [T in Message['type']]?: Effect<T> } = {
  change: (_previous, message, latest) => {
    latest.lastValue = message.value;
    latest.onChange?.(message.value);
  },
  height: (previous, message, latest) => {
    if (previous.focused && message.caretBottom !== null) latest.onCaret(message.caretBottom);
  },
  focus: (_previous, _message, latest) => latest.onFocus?.(),
  blur: (_previous, _message, latest) => latest.onBlur?.(),
};

function reduce(state: PageState, message: Message): PageState {
  const reducer = REDUCERS[message.type] as Reducer<typeof message.type>;
  return reducer(state, message);
}

function tell(previous: PageState, message: Message, latest: Latest): void {
  const effect = EFFECTS[message.type] as Effect<typeof message.type> | undefined;
  effect?.(previous, message, latest);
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
 * what the page says. A value the page itself reported is never sent back,
 * and nothing is sent to a page that is not ready.
 */
export function useEditorHost(options: HostOptions) {
  const view = React.useRef<WebView>(null);
  const [state, setState] = React.useState<PageState>(START);
  // The state as the last message left it, so each message reduces from it and its effects run once.
  const current = React.useRef<PageState>(START);
  const latest = React.useRef<Latest>({ ...options, lastValue: options.value });
  const sent = React.useRef<Record<string, string>>({});
  React.useEffect(() => {
    latest.current = { ...options, lastValue: latest.current.lastValue };
  });

  const commit = React.useCallback((next: PageState) => {
    current.current = next;
    setState(next);
  }, []);
  const send = React.useCallback((message: HostMessage) => {
    if (current.current.ready) view.current?.injectJavaScript(hostScript(message));
  }, []);

  const onMessage = React.useCallback(
    (event: WebViewMessageEvent) => {
      const message = parsePageMessage(event.nativeEvent.data);
      if (!message) return;
      if (message.type !== 'ready') {
        const previous = current.current;
        commit(reduce(previous, message));
        tell(previous, message, latest.current);
        return;
      }
      // A page that loads again starts over from the props, and keeps the text an uncontrolled editor had.
      const { controlled, lastValue } = latest.current;
      const init = controlled ? latest.current.init : { ...latest.current.init, value: lastValue };
      latest.current.lastValue = init.value;
      sent.current = keysOf(settingsOf(init));
      commit({ ...START, ready: true });
      send({ type: 'init', init });
    },
    [commit, send],
  );

  /** The page's process ended: nothing is known of the next page until its `ready`, and a focused field lost its focus. */
  const reset = React.useCallback(() => {
    const wasFocused = current.current.focused;
    commit(START);
    if (wasFocused) latest.current.onBlur?.();
  }, [commit]);

  useSettings(state.ready, options.init, sent, send);

  React.useEffect(() => {
    if (!state.ready || !options.controlled || options.value === latest.current.lastValue) return;
    latest.current.lastValue = options.value;
    send({ type: 'setValue', value: options.value });
  }, [state.ready, options.controlled, options.value, send]);

  return { view, state, send, onMessage, reset };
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
