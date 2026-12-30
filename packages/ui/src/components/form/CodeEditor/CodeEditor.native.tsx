import * as React from 'react';
import { View } from 'react-native';

import { makeTestId, resolveEditorScheme } from './CodeEditor.base';
import { heldChrome, placeholderInk } from './CodeEditor.inks';
import { frameStyle } from './CodeEditor.look.native';
import { CODE_EDITOR_COPIED_MS, CODE_EDITOR_MIN_HEIGHT, editorHeight } from './CodeEditor.metrics';
import type { CodeEditorProps } from './CodeEditor.types.native';
import { EditorBody } from './CodeEditorBody.native';
import { EditorToolbar } from './CodeEditorToolbar.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { ModalLayer } from '../../../platform/modal-layer.native';
import { onPage } from '../../../platform/on-page.native';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { CODE_EDITOR_CHROME } from '../../../tokens/ink.core';
import { withDefaults } from '../../../utils/withDefaults';
import { browserClipboard } from '../../utility/copyText/copyText.base';
import { copyText } from '../../utility/copyText/copyText.native';

const DEFAULTS = {
  theme: 'auto',
  readOnly: false,
  lineNumbers: true,
  fontSize: 14,
  wordWrap: false,
  showToolbar: true,
} as const satisfies Partial<CodeEditorProps>;

type ResolvedProps = CodeEditorProps & { -readonly [K in keyof typeof DEFAULTS]-?: NonNullable<CodeEditorProps[K]> };

/** The text being edited: the caller's `value`, and what was typed until the caller answers with a new one. */
function useDraft(value: string, onChange: ((value: string) => void) | undefined) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  const change = (next: string): void => {
    setDraft(next);
    onChange?.(next);
  };
  return [draft, change] as const;
}

/** Copied for two seconds, as the web's button says. Offered only where a browser has a clipboard: a device draws no button. */
function useCopy(text: string) {
  const [isCopied, setIsCopied] = React.useState(false);
  React.useEffect(() => {
    if (!isCopied) return undefined;
    const timer = setTimeout(() => setIsCopied(false), CODE_EDITOR_COPIED_MS);
    return () => clearTimeout(timer);
  }, [isCopied]);
  const copy = (): void => {
    copyText(text)
      .then((copied) => copied && setIsCopied(true))
      .catch(() => undefined);
  };
  return { isCopied, copy, canCopy: browserClipboard() !== undefined };
}

/** The layer the editor fills while fullscreen: the window, less its insets and the keyboard over it (ADR 0497). */
function FullscreenLayer({ onClose, background, testID, children }: { onClose: () => void; background: string; testID: string; children: React.ReactNode }) {
  const insets = useOptionalSafeAreaInsets();
  return (
    <ModalLayer
      open
      onRequestDismiss={onClose}
      backdrop={null}
      animationType="none"
      layerTestID={testID}
      layerStyle={{
        flex: 1,
        backgroundColor: background,
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
      liftStyle={(overlap) => ({ paddingBottom: Math.max(insets.bottom, overlap) })}
    >
      {children}
    </ModalLayer>
  );
}

/**
 * Back on the fullscreen button once fullscreen closes, by its toggle or by
 * Back and Escape, as the web's does. A tick later, as `MultiSelectMenu`'s: the
 * inline editor's button is mounted by then, and the modal's focus trap is gone.
 * On a device React Native's `focus()` on a view does nothing.
 */
function useFocusReturn(isFullscreen: boolean) {
  const button = React.useRef<View>(null);
  React.useEffect(() => {
    if (!isFullscreen) return undefined;
    return () => {
      setTimeout(() => button.current?.focus(), 0);
    };
  }, [isFullscreen]);
  return button;
}

/**
 * The native `CodeEditor`: the web's toolbar over a plain-text editor with
 * line numbers, in the web editor's colours.
 *
 * Monaco is a DOM editor and has no native build; what it does that this does
 * not (highlighting, the minimap, formatting, Ctrl+S) is in NATIVE-NOTES.md.
 */
export function CodeEditor(props: CodeEditorProps): React.JSX.Element {
  return onPage(<PageEditor {...props} />);
}

/** The editor in the page's inks: its frame is the page's paper, whatever fill lies around. */
function PageEditor(rawProps: CodeEditorProps): React.JSX.Element {
  const props = withDefaults(rawProps, DEFAULTS) as ResolvedProps;
  const { copy, language, readOnly, showToolbar, placeholder } = props;
  const theme = useUiTheme();
  const rootId = resolveTestId(props, 'code-editor') ?? 'code-editor';
  const testId = makeTestId(resolveTestId(props));
  const scheme = resolveEditorScheme(props.theme, theme.mode);
  const chrome = heldChrome(theme, CODE_EDITOR_CHROME[scheme]);
  const [draft, change] = useDraft(props.value, props.onChange);
  const [isWrapped, setIsWrapped] = React.useState(props.wordWrap);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const copier = useCopy(draft);
  const toggleFullscreen = (): void => setIsFullscreen((open) => !open);
  const fullscreenButton = useFocusReturn(isFullscreen);
  // The place the editor leaves while fullscreen keeps its height, so the screen under it does not move.
  const [placeHeight, setPlaceHeight] = React.useState(0);

  const editor = (fullscreen: boolean) => (
    <View
      testID={rootId}
      onLayout={fullscreen ? undefined : (event) => setPlaceHeight(event.nativeEvent.layout.height)}
      style={[frameStyle(theme), fullscreen ? { flex: 1, borderRadius: 0, borderWidth: 0 } : null]}
    >
      {showToolbar ? (
        <EditorToolbar
          copy={copy}
          language={language}
          readOnly={readOnly}
          isWrapped={isWrapped}
          isCopied={copier.isCopied}
          isFullscreen={fullscreen}
          canCopy={copier.canCopy}
          testId={testId}
          onCopy={copier.copy}
          onWrapToggle={() => setIsWrapped((wrapped) => !wrapped)}
          onFullscreenToggle={toggleFullscreen}
          fullscreenRef={fullscreenButton}
        />
      ) : null}
      <EditorBody
        value={draft}
        onChangeText={change}
        readOnly={readOnly}
        lineNumbers={props.lineNumbers}
        fontSize={props.fontSize}
        wrapped={isWrapped}
        placeholder={placeholder}
        chrome={chrome}
        placeholderColor={placeholderInk(theme, scheme, chrome)}
        height={fullscreen ? undefined : Math.max(CODE_EDITOR_MIN_HEIGHT, editorHeight(props.height))}
        testId={testId}
      />
    </View>
  );

  if (!isFullscreen) return editor(false);
  return (
    <View testID={testId('place')} style={{ height: placeHeight }}>
      <FullscreenLayer
        onClose={() => setIsFullscreen(false)}
        background={theme.palette.background.paper}
        testID={testId('fullscreen')}
      >
        {editor(true)}
      </FullscreenLayer>
    </View>
  );
}

(CodeEditor as InlineLevel).inlineLevel = false;
