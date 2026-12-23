import * as React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { EditorLanguage } from './CodeEditor.base';
import { actionInk, badgeStyle, badgeTextStyle, captionStyle, toolbarStyle } from './CodeEditor.look.native';
import { CODE_EDITOR_ACTION, CODE_EDITOR_BADGE } from './CodeEditor.metrics';
import type { CodeEditorCopy } from '../../../copy/form';
import { Icon } from '../../../icons/Icon.native';
import Code from '../../../icons/glyphs/Code';
import ContentCopy from '../../../icons/glyphs/ContentCopy';
import Fullscreen from '../../../icons/glyphs/Fullscreen';
import FullscreenExit from '../../../icons/glyphs/FullscreenExit';
import WrapText from '../../../icons/glyphs/WrapText';
import type { IconGlyph } from '../../../icons/Icon.types';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { BREAKPOINTS } from '../../../tokens/breakpoints';

interface ActionProps {
  glyph: IconGlyph;
  /** The web's tooltip, which is also the button's name. */
  label: string;
  tone: 'default' | 'primary' | 'success';
  testID: string;
  onPress: () => void;
  /** A toggle says whether it is on. */
  pressed?: boolean;
  /** The button itself, for focus to come back to. */
  actionRef?: React.Ref<View>;
}

/** Below `sm`, a phone's width, a button is a full tap target and not the web's 30px. */
const phoneTarget = { minWidth: TAP_FLOOR_PX, minHeight: TAP_FLOOR_PX, alignItems: 'center', justifyContent: 'center' } as const;

/** A `size="small"` `IconButton`: the glyph in its round, pressed and focused states. */
function Action({ glyph, label, tone, testID, onPress, pressed, actionRef }: ActionProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const isPhone = useWindowDimensions().width < BREAKPOINTS.sm;
  return (
    <Pressable
      {...handlers}
      ref={actionRef}
      role="button"
      aria-label={label}
      aria-pressed={pressed}
      testID={testID}
      onPress={onPress}
      style={({ pressed: down }) => [
        styles.action,
        isPhone ? phoneTarget : null,
        down ? { backgroundColor: theme.palette.action.hover } : null,
        { outlineColor: theme.palette.primary.main, outlineWidth: focused ? 2 : 0 },
      ]}
    >
      <Icon glyph={glyph} size={CODE_EDITOR_ACTION.glyph} color={actionInk(theme, tone)} />
    </Pressable>
  );
}

export interface EditorToolbarProps {
  copy: CodeEditorCopy;
  language: EditorLanguage;
  readOnly: boolean;
  isWrapped: boolean;
  isCopied: boolean;
  isFullscreen: boolean;
  /** Where the platform has no clipboard there is no copy button. */
  canCopy: boolean;
  testId: (suffix: string) => string;
  onCopy: () => void;
  onWrapToggle: () => void;
  onFullscreenToggle: () => void;
  /** The fullscreen button, for focus to come back to as fullscreen closes. */
  fullscreenRef?: React.Ref<View>;
}

/** The language badge and the read-only marker on the start side. */
function EditorBadges({ copy, language, readOnly, testId }: Pick<EditorToolbarProps, 'copy' | 'language' | 'readOnly' | 'testId'>) {
  const theme = useUiTheme();
  return (
    <View style={[styles.side, { gap: theme.spacing(2) }]}>
      <View testID={testId('language-badge')} style={badgeStyle(theme)}>
        <Icon glyph={Code} size={CODE_EDITOR_BADGE.glyph} color={theme.palette.primary.main} />
        <Text style={badgeTextStyle(theme)}>{language}</Text>
      </View>
      {readOnly ? <Text style={captionStyle(theme)}>{copy.readOnly}</Text> : null}
    </View>
  );
}

/**
 * The web's toolbar: the language badge, the read-only marker, and wrap, copy
 * and fullscreen. The format button is not drawn: it runs Monaco's formatter,
 * which has no native build (see NATIVE-NOTES.md).
 */
export function EditorToolbar(props: EditorToolbarProps): React.JSX.Element {
  const { copy, isWrapped, isCopied, isFullscreen, canCopy, testId } = props;
  const theme = useUiTheme();
  return (
    <View testID={testId('toolbar')} style={toolbarStyle(theme)}>
      <EditorBadges {...props} />
      <View style={[styles.side, { gap: theme.spacing(1) }]}>
        <Action
          glyph={WrapText}
          label={isWrapped ? copy.disableWrap : copy.enableWrap}
          tone={isWrapped ? 'primary' : 'default'}
          pressed={isWrapped}
          testID={testId('wrap-btn')}
          onPress={props.onWrapToggle}
        />
        {canCopy ? (
          <Action
            glyph={ContentCopy}
            label={isCopied ? copy.copied : copy.copyToClipboard}
            tone={isCopied ? 'success' : 'default'}
            testID={testId('copy-btn')}
            onPress={props.onCopy}
          />
        ) : null}
        <Action
          glyph={isFullscreen ? FullscreenExit : Fullscreen}
          label={isFullscreen ? copy.exitFullscreen : copy.enterFullscreen}
          tone="default"
          testID={testId('fullscreen-btn')}
          onPress={props.onFullscreenToggle}
          actionRef={props.fullscreenRef}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  side: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  action: { padding: CODE_EDITOR_ACTION.padding, borderRadius: 9999, outlineStyle: 'solid', outlineOffset: 0 },
});
