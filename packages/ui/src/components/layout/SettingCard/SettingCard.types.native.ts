import type { StyleProp, ViewStyle } from 'react-native';

import type {
  SettingCardBaseProps,
  SettingGridBaseProps,
  SettingGroupBaseProps,
  SettingToggleBaseProps,
} from './SettingCard.base';
import type { TestIdProps } from '../../../platform/test-id';

export type { SettingCardCopy, SettingSwitchCopy } from '../../../copy';
export type {
  SettingErrorFormatter,
  SettingGridColumns,
  SettingHeadingLevel,
  SettingSaveResult,
  SettingStatus,
  SettingToggleVariant,
} from './SettingCard.base';

/** Native's own way in to a card's root element, where the web takes `className` and `sx`. */
interface SettingRootProps extends TestIdProps {
  style?: StyleProp<ViewStyle>;
}

export interface SettingCardProps extends SettingCardBaseProps, SettingRootProps {}

export interface SettingToggleProps extends SettingToggleBaseProps, SettingRootProps {}

export interface SettingGroupProps extends SettingGroupBaseProps, SettingRootProps {}

export interface SettingGridProps extends SettingGridBaseProps, SettingRootProps {}
