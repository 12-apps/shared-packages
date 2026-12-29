import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { EditorLanguage } from './CodeEditor.base';
import { actionInk, badgeInk } from './CodeEditor.inks';
import { badgeStyle, badgeTextStyle, captionStyle, toolbarStyle } from './CodeEditor.look.native';
import { CODE_EDITOR_BADGE } from './CodeEditor.metrics';
import type { CodeEditorCopy } from '../../../copy/form';
import { Icon } from '../../../icons/Icon.native';
import Code from '../../../icons/glyphs/Code';
import ContentCopy from '../../../icons/glyphs/ContentCopy';
import Fullscreen from '../../../icons/glyphs/Fullscreen';
import FullscreenExit from '../../../icons/glyphs/FullscreenExit';
import WrapText from '../../../icons/glyphs/WrapText';
import type { IconGlyph } from '../../../icons/Icon.types';
import { SMALL_ICON_ACTION_REACH, SmallIconAction } from '../../../platform/small-icon-action.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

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

/** How far each 40dp press box reaches past the drawn round, on each side. */
export const ACTION_REACH = SMALL_ICON_ACTION_REACH;

/** A `size="small"` `IconButton` in the tone the web gives it. */
function Action({ tone, ...rest }: ActionProps): React.JSX.Element {
  const theme = useUiTheme();
  return <SmallIconAction {...rest} ink={actionInk(theme, tone)} />;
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
    <View testID={testId('badges')} style={[styles.side, styles.giveWay, { gap: theme.spacing(2) }]}>
      <View testID={testId('language-badge')} style={[badgeStyle(theme), styles.giveWay]}>
        <Icon glyph={Code} size={CODE_EDITOR_BADGE.glyph} color={badgeInk(theme)} />
        <Text numberOfLines={1} style={[badgeTextStyle(theme), styles.giveWay]}>
          {language}
        </Text>
      </View>
      {readOnly ? <Text style={[captionStyle(theme), styles.giveWay]}>{copy.readOnly}</Text> : null}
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
  // The 40dp boxes take their reach out of the toolbar's padding, so the toolbar keeps the web's height.
  return (
    <View testID={testId('toolbar')} style={[toolbarStyle(theme), { paddingVertical: Math.max(0, theme.spacing(1) - ACTION_REACH) }]}>
      <EditorBadges {...props} />
      <View testID={testId('actions')} style={[styles.side, styles.actions]}>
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
  /** No gap: the boxes' own reach already sets the rounds 10dp apart. The end box reaches into the toolbar's padding, so the last round stays where the web's is. */
  actions: { gap: 0, marginEnd: -ACTION_REACH, flexShrink: 0 },
  /** On a narrow toolbar the badges wrap or truncate; the actions never shrink, so their last box stays inside the editor. */
  giveWay: { flexShrink: 1, minWidth: 0 },
});
