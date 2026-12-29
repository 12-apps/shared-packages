import * as React from 'react';
import type { View } from 'react-native';

import { COMPACT_ACTION_UNITS, COMPACT_PADDING_UNITS } from './CompactAlert.metrics';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiTheme } from '../../../tokens/theme';
import type { AlertProps } from '../Alert/Alert.types.native';
import { useAlertView, type AlertRoom } from '../Alert/Alert.native';

export type CompactAlertProps = AlertProps;

function compactRoom(theme: UiTheme): AlertRoom {
  const target = fieldHeightPx(theme.fieldHeight);
  return {
    root: {
      paddingVertical: theme.spacing(COMPACT_PADDING_UNITS.vertical),
      paddingHorizontal: theme.spacing(COMPACT_PADDING_UNITS.horizontal),
    },
    action: {
      paddingTop: 0,
      paddingLeft: theme.spacing(COMPACT_ACTION_UNITS.paddingLeft),
      marginRight: theme.spacing(COMPACT_ACTION_UNITS.marginRight),
    },
    close: { minWidth: target, minHeight: target, alignItems: 'center', justifyContent: 'center' },
  };
}

/**
 * An `Alert` for a tight place, such as over a sticky foot: less air around the
 * words, and a close button as tall and as wide as a field, so that a thumb
 * finds it. It takes every prop `Alert` takes.
 */
export const CompactAlert = React.forwardRef<View, CompactAlertProps>((props, ref) =>
  useAlertView(props, ref, compactRoom(useUiTheme())),
);

CompactAlert.displayName = 'CompactAlert';
(CompactAlert as InlineLevel).inlineLevel = false;
