import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';

import { testId } from './StackedModal.content';
import {
  STACKED_MODAL_BAR_PADDING_UNITS,
  STACKED_MODAL_HEADER_MIN_HEIGHT,
  STACKED_MODAL_ICON,
  STACKED_MODAL_ICON_HIT_SLOP,
} from './StackedModal.metrics';
import { EN_US_COMMON_LABELS } from '../../../copy/en-US.common';
import { Icon } from '../../../icons/Icon.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';

function GlyphButton({
  glyph,
  label,
  onPress,
  testID,
  mirrored,
}: {
  glyph: 'ChevronLeft' | 'Close';
  label: string;
  onPress: () => void;
  testID?: string;
  mirrored?: boolean;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      role="button"
      aria-label={label}
      testID={testID}
      onPress={onPress}
      // Drawn at the web's 30px, pressed across 40px on a phone.
      hitSlop={STACKED_MODAL_ICON_HIT_SLOP}
      style={({ pressed }) => [
        styles.glyph,
        mirrored ? styles.mirrored : null,
        pressed ? { backgroundColor: theme.palette.action.hover } : null,
      ]}
    >
      <Icon name={glyph} size={STACKED_MODAL_ICON.size} color={theme.palette.text.primary} />
    </Pressable>
  );
}

interface HeaderProps {
  titleId: string;
  navigationTitle?: React.ReactNode;
  fillTitle?: boolean;
  canGoBack: boolean;
  onBack: () => void;
  onClose: () => void;
  backLabel: string;
  closeLabel?: string;
  hideClose?: boolean;
  headerActions?: React.ReactNode;
  gutter?: number;
  rtl?: boolean;
  dataTestId?: string;
}

/** The leading control: back at depth ≥2, otherwise close — nothing with `hideClose`. */
function Leading(props: HeaderProps): React.JSX.Element | null {
  const { canGoBack, onBack, onClose, backLabel, closeLabel = EN_US_COMMON_LABELS.close, hideClose, rtl, dataTestId } = props;
  if (canGoBack) {
    return (
      <GlyphButton glyph="ChevronLeft" label={backLabel} onPress={onBack} mirrored={rtl} testID={testId(dataTestId, 'back-button')} />
    );
  }
  if (hideClose) return null;
  return <GlyphButton glyph="Close" label={closeLabel} onPress={onClose} testID={testId(dataTestId, 'close-button')} />;
}

/**
 * The panel's one heading. A node that fills the bar is held by a `View`: a
 * `Text` gives what it holds the room of a word, never the width of the bar.
 */
function Title({ titleId, navigationTitle, fillTitle, dataTestId }: HeaderProps): React.JSX.Element | null {
  const theme = useUiTheme();
  if (!navigationTitle) return null;
  const heading = { nativeID: titleId, id: titleId, role: 'heading', 'aria-level': 2, testID: testId(dataTestId, 'title') } as const;
  const look = [muiTypeStyle(theme, 'h6'), styles.title, fillTitle ? styles.fill : null, { color: theme.palette.text.primary }];
  if (fillTitle && typeof navigationTitle === 'object') {
    return (
      <View {...heading} style={[styles.title, styles.fill]}>
        {renderTextChildren(navigationTitle, muiTypeStyle(theme, 'h6'))}
      </View>
    );
  }
  return (
    <RNText {...heading} numberOfLines={1} style={look}>
      {navigationTitle}
    </RNText>
  );
}

/** The panel's bar: the leading control, the title and the header actions. */
export function PanelHeader(props: HeaderProps): React.JSX.Element {
  const theme = useUiTheme();
  const { fillTitle, headerActions, gutter, rtl, dataTestId } = props;
  return (
    <View
      testID={testId(dataTestId, 'header')}
      style={[
        styles.header,
        rtl ? styles.rowReverse : null,
        { paddingHorizontal: theme.spacing(STACKED_MODAL_BAR_PADDING_UNITS), borderBottomColor: theme.palette.divider },
        gutter === undefined ? null : { minHeight: 0, paddingHorizontal: theme.spacing(gutter), paddingVertical: theme.spacing(gutter) },
      ]}
    >
      <View style={[styles.headerLeft, fillTitle ? styles.fill : null, rtl ? styles.rowReverse : null, { gap: theme.spacing(1) }]}>
        <Leading {...props} />
        <Title {...props} />
      </View>
      <View testID={testId(dataTestId, 'header-actions')} style={[styles.headerRight, { gap: theme.spacing(1) }]}>
        {renderTextChildren(headerActions, muiTypeStyle(theme, 'body2'))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: STACKED_MODAL_HEADER_MIN_HEIGHT,
    flexShrink: 0,
    borderBottomWidth: 1,
    borderStyle: 'solid',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0 },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  rowReverse: { flexDirection: 'row-reverse' },
  title: { flexShrink: 1 },
  fill: { flexGrow: 1, minWidth: 0 },
  glyph: { padding: STACKED_MODAL_ICON.padding, borderRadius: 9999, alignItems: 'center', justifyContent: 'center' },
  mirrored: { transform: [{ rotate: '180deg' }] },
});
