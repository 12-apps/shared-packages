import * as React from 'react';
import {
  StyleSheet,
  Text as RNText,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import {
  DIALOG_ACTIONS,
  DIALOG_CONTENT_PADDING_UNITS,
  DIALOG_HEADER_CHILDREN_PADDING_UNITS,
  DIALOG_TITLE,
  DIALOG_TITLED_BODY_PADDING_TOP_UNITS,
} from './Dialog.metrics';
import type {
  DialogActionsAlignment,
  DialogActionsProps,
  DialogContentProps,
  DialogHeaderProps,
} from './Dialog.types.native';
import { EN_US_COMMON_LABELS } from '../../../copy/en-US.common';
import { CloseButton } from '../../../platform/close-button.native';
import { HUGGED_BODY, PaperHugsContext } from '../../../platform/paper-hug.native';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { childTestId, slotTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * THE THREE SLOTS A DIALOG IS BUILT OUT OF, ON REACT NATIVE.
 *
 * The web overrides only padding, alignment and the dividers, so the rest of
 * the numbers are MUI's own and are restated in `Dialog.metrics.ts` rather than
 * re-invented.
 */

/**
 * Is there a title above this body?
 *
 * The web asks the DOM — `.MuiDialogTitle-root + &` — because only the CSS knows
 * which `DialogContent` actually FOLLOWS the title. React Native has no sibling
 * selector, so `Dialog` says so through context instead; the difference is that
 * a second `DialogContent` further down gets the tighter top padding too.
 */
export const DialogTitledContext = React.createContext(false);

/** Whether the placement folds the footer away. Every `Dialog` answers, so one inside another asks its own. */
export const DialogFooterHiddenContext = React.createContext(false);

/** The body text of a slot, in MUI's `body1`, so a bare string is not unstyled. */
export const dialogBodyTextStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body1'),
  color: theme.palette.text.primary,
});

/** MUI's dialog title: `h6`, in the body ink. */
export const dialogTitleStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'h6'),
  color: theme.palette.text.primary,
});

/** The subtitle under it: `body2`, muted, one half-unit down. */
export const dialogSubtitleStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  color: theme.palette.text.secondary,
  marginTop: theme.spacing(DIALOG_TITLE.subtitleGapUnits),
});

export function DialogHeader({
  children,
  title,
  subtitle,
  showCloseButton = true,
  closeLabel = EN_US_COMMON_LABELS.close,
  onClose,
  ...others
}: DialogHeaderProps): React.JSX.Element {
  const theme = useUiTheme();
  const { style, ...viewProps } = withoutTestIdProps(others);

  if (children) {
    return (
      <View
        testID={slotTestId(others, 'header', 'dialog')}
        style={[
          {
            padding: theme.spacing(DIALOG_HEADER_CHILDREN_PADDING_UNITS),
            borderBottomWidth: 1,
            borderBottomColor: theme.palette.divider,
            borderStyle: 'solid',
          },
          style,
        ]}
        {...viewProps}
      >
        {renderTextChildren(children, dialogBodyTextStyle(theme))}
      </View>
    );
  }

  const paddingBottom = theme.spacing(
    subtitle ? DIALOG_TITLE.paddingBottomUnits.withSubtitle : DIALOG_TITLE.paddingBottomUnits.plain,
  );

  return (
    <View
      testID={slotTestId(others, 'title', 'dialog')}
      style={[styles.header, { paddingBottom }, style]}
      {...viewProps}
    >
      <View style={styles.headerText}>
        {/*
          MUI's `DialogTitle` renders `component: "h2"`, so the web dialog has a
          heading and the native one had none. `role`/`aria-level` are what
          react-native-web maps to an `<h2>`; a device reads the same pair
          through `accessibilityRole="header"`, which RN derives from `role`.
        */}
        <RNText role="heading" aria-level={2} style={dialogTitleStyle(theme)}>
          {title}
        </RNText>
        {subtitle ? <RNText style={dialogSubtitleStyle(theme)}>{subtitle}</RNText> : null}
      </View>
      {showCloseButton && onClose ? (
        <CloseButton
          onPress={onClose}
          label={closeLabel}
          color={theme.palette.text.secondary}
          testID={childTestId(others, 'close', 'dialog')}
        />
      ) : null}
    </View>
  );
}

DialogHeader.displayName = 'DialogHeader';
(DialogHeader as InlineLevel).inlineLevel = false;

export function DialogContent({
  children,
  dividers = false,
  dense = false,
  ...others
}: DialogContentProps): React.JSX.Element {
  const theme = useUiTheme();
  const titled = React.useContext(DialogTitledContext);
  const hug = React.useContext(PaperHugsContext);
  const { style, ...viewProps } = withoutTestIdProps(others);
  const padding = theme.spacing(
    dense ? DIALOG_CONTENT_PADDING_UNITS.dense : DIALOG_CONTENT_PADDING_UNITS.normal,
  );
  const paddingTop = titled
    ? theme.spacing(DIALOG_TITLED_BODY_PADDING_TOP_UNITS)
    : padding;

  return (
    <FieldScrollView
      testID={slotTestId(others, 'content', 'dialog')}
      style={[
        styles.content,
        hug ? HUGGED_BODY : null,
        dividers
          ? {
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderStyle: 'solid',
              borderColor: theme.palette.divider,
            }
          : null,
        style,
      ]}
      contentContainerStyle={{ padding, paddingTop }}
      {...viewProps}
    >
      {/* A row of actions in the body is the body's, not the dialog's footer. */}
      <DialogFooterHiddenContext.Provider value={false}>
        {renderTextChildren(children, dialogBodyTextStyle(theme))}
      </DialogFooterHiddenContext.Provider>
    </FieldScrollView>
  );
}

DialogContent.displayName = 'DialogContent';
(DialogContent as InlineLevel).inlineLevel = false;

const JUSTIFY: Record<DialogActionsAlignment, NonNullable<ViewStyle['justifyContent']>> = {
  left: 'flex-start',
  center: 'center',
  right: 'flex-end',
  'space-between': 'space-between',
};

export function DialogActions({
  children,
  alignment = 'right',
  spacing = DIALOG_ACTIONS.defaultSpacingUnits,
  ...others
}: DialogActionsProps): React.JSX.Element {
  const theme = useUiTheme();
  const folded = React.useContext(DialogFooterHiddenContext);
  const { style, ...viewProps } = withoutTestIdProps(others);

  return (
    <View
      testID={slotTestId(others, 'actions', 'dialog')}
      style={[
        styles.actions,
        {
          padding: theme.spacing(DIALOG_ACTIONS.paddingUnits),
          justifyContent: JUSTIFY[alignment],
          gap: theme.spacing(spacing),
        },
        style,
        folded && styles.folded,
      ]}
      {...viewProps}
    >
      {renderTextChildren(children, dialogBodyTextStyle(theme))}
    </View>
  );
}

DialogActions.displayName = 'DialogActions';
(DialogActions as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexGrow: 0,
    flexShrink: 0,
    paddingTop: DIALOG_TITLE.padding.top,
    paddingHorizontal: DIALOG_TITLE.padding.horizontal,
  },
  headerText: {
    flexShrink: 1,
  },
  content: {
    flexGrow: 1,
    flexShrink: 1,
  },
  folded: {
    display: 'none',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 0,
    flexShrink: 0,
  },
});
