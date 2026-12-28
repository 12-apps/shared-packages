import type * as React from 'react';
import { Platform, type PressableProps } from 'react-native';

import type { PressChildProps } from '../../../platform/press-holder.native';
import { holdsOwnControl, readsWhenOffAs, takesNoPress, visibleText } from '../../../platform/takes-no-press';
import type { TakesTooltipPress, TooltipHold } from '../../../platform/tooltip-press';

/** What the tooltip reads from its child and adds to it. */
export interface ChildProps extends PressChildProps, TakesTooltipPress, TooltipHold {
  'aria-describedby'?: string;
  /** What a `SubmitButton` calls it; on a component of the caller's it may be anything. */
  describedBy?: unknown;
  'aria-checked'?: PressableProps['aria-checked'];
  'aria-selected'?: boolean;
  'aria-pressed'?: PressableProps['aria-checked'];
  'aria-expanded'?: boolean;
  accessibilityValue?: PressableProps['accessibilityValue'];
}

/** The states and the value the child element itself is given, as a `BoxButton` is. */
function givenState(props: ChildProps): PressableProps {
  const { 'aria-checked': checked, 'aria-selected': selected, 'aria-pressed': pressed, 'aria-expanded': expanded, accessibilityValue } = props;
  return defined({
    'aria-checked': checked,
    'aria-selected': selected ?? (typeof pressed === 'boolean' ? pressed : undefined),
    'aria-expanded': expanded,
    accessibilityValue,
  });
}

/** A state nobody gave is left off the wrapper, not handed to it empty. */
function defined(state: PressableProps): PressableProps {
  return Object.fromEntries(Object.entries(state).filter(([, value]) => value !== undefined));
}

/**
 * The role, state and value: what the child element is given, else what its
 * component rules, else a button.
 */
function offRole(child: React.ReactElement<ChildProps>): PressableProps {
  const { role, accessibilityRole } = child.props;
  const { role: ruledRole, ...ruled } = readsWhenOffAs(child) ?? {};
  const state = { ...defined(ruled), ...givenState(child.props) };
  if (accessibilityRole !== undefined) return { ...state, accessibilityRole, role };
  return { ...state, role: role ?? ruledRole ?? 'button' };
}

/** The name the control itself was handed. */
function givenName({ props }: React.ReactElement<ChildProps>): string | undefined {
  return props['aria-label'] ?? props.accessibilityLabel;
}

/**
 * The words a control that is off shows, on Android: there a wrapper with no
 * name and the control inside it are read as two stops.
 */
function shownName(child: React.ReactElement<ChildProps>): string | undefined {
  return Platform.OS === 'android' && !holdsOwnControl(child) ? visibleText(child) : undefined;
}

/** The name the wrapper of a control that is off is given: its own, else the words it shows. */
export function offName(child: React.ReactElement<ChildProps>): string | undefined {
  return givenName(child) ?? shownName(child);
}

/**
 * Whether the wrapper is named by the words the control shows, and so stands for
 * all of it. A name the control was given need not say them.
 */
export function namedByShownWords(child: React.ReactElement<ChildProps>): boolean {
  return givenName(child) === undefined && shownName(child) !== undefined;
}

/**
 * What the wrapper of a control that is off is read as. iOS and Android read the
 * wrapper in place of what is inside it, so it carries the control's role (a
 * button unless it declares or rules another) and checked state, its name, that
 * it is disabled and whether it is loading. react-native-web reads the control itself and draws a `button`
 * role as a `<button>`, which would remount the child: there the wrapper is no
 * tab stop.
 */
export function asOffControl(child: React.ReactElement<ChildProps>): PressableProps {
  if (!takesNoPress(child)) return {};
  if (Platform.OS === 'web') return { tabIndex: null as unknown as undefined };
  const { loading } = child.props;
  return {
    ...offRole(child),
    // `aria-disabled`, not `disabled`: the wrapper still takes the tap that opens the bubble.
    'aria-disabled': true,
    ...(loading === true && { 'aria-busy': true }),
    'aria-label': offName(child),
  };
}
