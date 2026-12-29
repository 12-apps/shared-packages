import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { DEFAULT_TOOLBAR_FORMATS, limitWordsOf, type ToolbarFormatsConfig } from './RichTextEditor.base';
import type { RichTextFormat, RichTextPageInit } from './RichTextEditor.bridge.native';
import { useEditorHost } from './RichTextEditor.host.native';
import { frameStyle, pageThemeOf } from './RichTextEditor.look.native';
import { RICH_TEXT_HEIGHT_PX } from './RichTextEditor.metrics';
import { richTextEditorPage } from './RichTextEditor.page.native';
import type { RichTextEditorProps } from './RichTextEditor.types.native';
import { RichTextEditorPrompt } from './RichTextEditorPrompt.native';
import { RichTextEditorToolbar } from './RichTextEditorToolbar.native';
import type { RichTextEditorLabels } from '../../../copy/labels';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { asPage } from '../../../platform/as-page.native';
import type { Field } from '../../../platform/focused-field.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useRevealField } from '../../../platform/scroll-scope.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';
import { VisuallyHidden } from '../../utility/VisuallyHidden/index.native';

/** The page, a document handed as a string: it lives at this address, and goes nowhere else. */
const OWN_DOCUMENT = 'about:blank';
/** Every address, so each one is asked of {@link ownDocumentOnly}: a shorter list hands the rest to the device. */
const ASK_FOR_ALL = ['*'];
const ownDocumentOnly = ({ url, navigationType }: { url: string; navigationType: string }): boolean =>
  url === OWN_DOCUMENT && navigationType !== 'click';
const openNoWindow = (): void => undefined;

/** The link and image prompts: the question, and what the field starts with, as on the web. */
const PROMPTS = {
  link: { message: 'linkPrompt', initial: 'https://' },
  image: { message: 'imagePrompt', initial: '' },
} as const;
type PromptKind = keyof typeof PROMPTS;

/** The caret, as a view the library's scrollers can bring into view: a line's height above its bottom. */
function caretField(frame: Field, caretBottom: number, lineHeight: number): Field {
  return {
    measureInWindow: (callback) =>
      frame.measureInWindow((x, y, width) => callback(x, y + Math.max(0, caretBottom - lineHeight), width, lineHeight)),
  };
}

/** The page's `init`, from the props: a new object only when one of them changes. */
function usePageInit(props: RichTextEditorProps, labels: RichTextEditorLabels, minHeightPx: number): RichTextPageInit {
  const theme = useUiTheme();
  const pageTheme = React.useMemo(() => pageThemeOf(theme), [theme]);
  const { value = '', placeholder, maxLength, readOnly = false, disabled = false } = props;
  const label = props['aria-label'] || labels.ariaLabel;
  return React.useMemo(
    () => ({ value, placeholder: placeholder ?? labels.placeholder, maxLength, readOnly, disabled, label, minHeightPx, theme: pageTheme }),
    [value, placeholder, labels.placeholder, maxLength, readOnly, disabled, label, minHeightPx, pageTheme],
  );
}

type ToolbarActions = ReturnType<typeof useToolbarActions>;

/** The prompt open, if any, and what pressing a toolbar button does. */
function useToolbarActions(send: ReturnType<typeof useEditorHost>['send']) {
  const [prompt, setPrompt] = React.useState<PromptKind | null>(null);
  const onAction = React.useCallback(
    (key: RichTextFormat) => {
      if (key === 'link' || key === 'image') setPrompt(key);
      else send({ type: 'format', format: key });
    },
    [send],
  );
  const onSubmit = React.useCallback(
    (url: string) => {
      if (prompt) send({ type: prompt, url });
      setPrompt(null);
    },
    [prompt, send],
  );
  const onCancel = React.useCallback(() => setPrompt(null), []);
  return { prompt, onAction, onSubmit, onCancel };
}

/** The polite live region that reads the limit words while an input is refused. */
function LimitStatus({ reached, labels }: { reached: boolean; labels: RichTextEditorLabels }): React.JSX.Element {
  return (
    <View role="status" aria-live="polite" testID="editor-limit-status">
      {reached ? <VisuallyHidden>{limitWordsOf(labels)}</VisuallyHidden> : null}
    </View>
  );
}

/** The link or image address dialog, open while a toolbar action asks for one. */
function EditorPrompt({ actions, labels }: { actions: ToolbarActions; labels: RichTextEditorLabels }): React.JSX.Element {
  const prompt = actions.prompt ? PROMPTS[actions.prompt] : null;
  return (
    <RichTextEditorPrompt
      title={prompt ? labels[prompt.message] : null}
      initial={prompt ? prompt.initial : ''}
      confirmLabel={labels.promptConfirm ?? ''}
      cancelLabel={labels.promptCancel ?? ''}
      onSubmit={actions.onSubmit}
      onCancel={actions.onCancel}
    />
  );
}

/**
 * The web's `RichTextEditor` on a device: the same toolbar and counter drawn
 * natively, around a web view that edits the same HTML through the bridge
 * (`RichTextEditor.bridge.native.ts`). The web view grows with its content, so
 * the screen's own scroller scrolls it, and keeps the caret in view.
 */
export const RichTextEditor = asPage(function RichTextEditor(props: RichTextEditorProps): React.JSX.Element {
  const theme = useUiTheme();
  const labels = resolveLabels(EN_US_UI_LABELS.richTextEditor, props.labels);
  const minHeightPx = props.height ?? RICH_TEXT_HEIGHT_PX;
  const init = usePageInit(props, labels, minHeightPx);
  const frame = React.useRef<View>(null);
  const reveal = useRevealField();
  const lineHeight = theme.typography.sizes.md.fontSize * theme.typography.sizes.md.lineHeight;
  const onCaret = React.useCallback(
    (caretBottom: number) => {
      if (frame.current) reveal(caretField(frame.current, caretBottom, lineHeight));
    },
    [reveal, lineHeight],
  );
  const host = useEditorHost({ value: init.value, controlled: props.value !== undefined, init, onChange: props.onChange, onFocus: props.onFocus, onBlur: props.onBlur, onCaret });
  const actions = useToolbarActions(host.send);
  const formats = React.useMemo<Required<ToolbarFormatsConfig>>(() => ({ ...DEFAULT_TOOLBAR_FORMATS, ...props.toolbar }), [props.toolbar]);
  // Written once: a new source would load the page again and lose the caret.
  const [source] = React.useState(() => ({ html: richTextEditorPage(), baseUrl: OWN_DOCUMENT }));
  // A device under memory pressure may end the page's process (Android's
  // renderer, iOS's content process), leaving a dead view: a new one is
  // mounted, the host forgets the dead page, and the new page's `ready`
  // sends the latest props again.
  const [generation, setGeneration] = React.useState(0);
  const { reset } = host;
  const remount = React.useCallback(() => {
    reset();
    setGeneration((count) => count + 1);
  }, [reset]);
  const disabled = Boolean(props.disabled);
  const { state } = host;

  return (
    <View testID={resolveTestId(props, 'rich-text-editor')} style={frameStyle(theme, { focused: state.focused, disabled })}>
      <RichTextEditorToolbar
        formats={formats}
        disabled={disabled || Boolean(props.readOnly) || !state.ready}
        activeFormats={state.active}
        labels={labels}
        maxLength={state.count === null ? undefined : props.maxLength}
        characterCount={state.count ?? 0}
        limitReached={state.limitReached}
        onAction={actions.onAction}
      />
      <View ref={frame} style={{ height: Math.max(minHeightPx, state.height ?? 0) }}>
        <WebView
          key={generation}
          ref={host.view}
          testID="editor-content"
          source={source}
          originWhitelist={ASK_FOR_ALL}
          onShouldStartLoadWithRequest={ownDocumentOnly}
          onOpenWindow={openNoWindow}
          onMessage={host.onMessage}
          onRenderProcessGone={remount}
          onContentProcessDidTerminate={remount}
          accessibilityLabel={init.label}
          aria-describedby={props['aria-describedby']}
          // The screen scrolls; the page grows to its content instead.
          scrollEnabled={false}
          // iOS: the page's own `focus()` raises the keyboard, as a tap does.
          keyboardDisplayRequiresUserAction={false}
          hideKeyboardAccessoryView
          dataDetectorTypes="none"
          allowsLinkPreview={false}
          style={styles.page}
        />
      </View>
      {props.maxLength ? <LimitStatus reached={state.limitReached} labels={labels} /> : null}
      <EditorPrompt actions={actions} labels={labels} />
    </View>
  );
});

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: 'transparent' },
});

// The web's editor is a block: a `Paper` the width of its container.
(RichTextEditor as InlineLevel).inlineLevel = false;
