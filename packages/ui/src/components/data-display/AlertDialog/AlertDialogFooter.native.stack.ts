import * as React from 'react';
import type { LayoutChangeEvent, View, ViewStyle } from 'react-native';

import type { AlertDialogButton } from './AlertDialog.base';
import { REPORT_ERROR_PX } from '../../layout/ChoiceRow/decide.native';
import type { OptionSlot } from '../../layout/ChoiceRow/option-slot.native';
import { useMeasure } from '../../layout/WidthQuery/useMeasure.native';

/** Three widths are reported, the row's and two buttons', and each may be off by this much. */
const ROUNDING = REPORT_ERROR_PX * 3;

interface StackInput {
  /** Both buttons are drawn: a lone one never stacks. */
  pair: boolean;
  loading: boolean;
  gap: number;
  /** What the spinner and its gap add to the confirm. */
  spinnerRoom: number;
}

interface Stack {
  /** One above the other, or not: the same answer before, during and after `loading`. */
  stacked: boolean;
  onRowLayout: (event: LayoutChangeEvent) => void;
  /** For each button: its label may take a second line, and it tells its width on one. */
  slots: Record<AlertDialogButton, OptionSlot>;
  /** A view of no height that has a paper as wide as its content leave room for the spinner. */
  reserve: ViewStyle | null;
}

const nothing = (): void => undefined;

/**
 * Whether the two buttons stack. Wrapping by what is drawn would stack a pair
 * that just fitted the moment the spinner widens the confirm, and move the
 * whole dialog under the finger that tapped it. So the confirm is always
 * counted with its spinner, there or not.
 */
export function useStack({ pair, loading, gap, spinnerRoom }: StackInput): Stack {
  const { width: room, onLayout } = useMeasure<View>();
  const [cancel, setCancel] = React.useState<number | null>(null);
  const [confirm, setConfirm] = React.useState<number | null>(null);
  const measure = pair && Boolean(room);
  const slots = React.useMemo(() => {
    const slot = (report: OptionSlot['report']): OptionSlot => ({ wrap: true, measure, register: () => nothing, report });
    return {
      cancel: slot(setCancel),
      confirm: slot((width) => setConfirm(loading ? width : width + spinnerRoom)),
    };
  }, [measure, loading, spinnerRoom]);
  const needed = pair && cancel !== null && confirm !== null ? cancel + confirm + gap + ROUNDING : null;
  return {
    stacked: Boolean(room) && needed !== null && needed > (room as number),
    onRowLayout: onLayout,
    slots,
    reserve: needed === null ? null : { height: 0, width: Math.ceil(needed), maxWidth: '100%' },
  };
}
