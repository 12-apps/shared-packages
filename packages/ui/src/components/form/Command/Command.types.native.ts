import type { StyleProp, ViewStyle } from 'react-native';

import type {
  CommandBaseProps,
  CommandEmptyBaseProps,
  CommandGroupBaseProps,
  CommandInputBaseProps,
  CommandItemBaseProps,
  CommandListBaseProps,
  CommandLoadingBaseProps,
} from './Command.base';

export type { CommandItem } from './Command.base';

/** What every native part takes on top of the shared contract; `className` is `style`. */
interface NativeStyleProps {
  /** Added to the part's own style. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
  'data-testid'?: string;
}

interface ClearLabelProps {
  /** The name a screen reader gives the button that empties the field. */
  clearLabel?: string;
}

export interface CommandProps extends CommandBaseProps, NativeStyleProps, ClearLabelProps {
  /** The scrolling area's height: dp, or a share of the window. */
  maxHeight?: number | `${number}%`;
}

/**
 * The web's `onKeyDown` is absent. React Native reports no arrow key to a text
 * field, so no row is highlighted; it does report Enter, as `onSubmitEditing`,
 * which here only puts the keyboard away.
 */
export interface CommandInputProps extends CommandInputBaseProps, NativeStyleProps, ClearLabelProps {}

export interface CommandListProps extends CommandListBaseProps, NativeStyleProps {}

export interface CommandGroupProps extends CommandGroupBaseProps, NativeStyleProps {}

export interface CommandItemProps extends CommandItemBaseProps, NativeStyleProps {}

export interface CommandEmptyProps extends CommandEmptyBaseProps, NativeStyleProps {}

export interface CommandLoadingProps extends CommandLoadingBaseProps, NativeStyleProps {}

export type CommandSeparatorProps = Pick<NativeStyleProps, 'style'>;
