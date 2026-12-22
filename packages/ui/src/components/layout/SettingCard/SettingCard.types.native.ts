import type { StyleProp, ViewStyle } from 'react-native';

import type { SettingGroupBaseProps, SettingToggleBaseProps } from './SettingCard.base';
import type { TestIdProps } from '../../../platform/test-id';

export type { SettingSwitchCopy } from '../../../copy';
export type {
  SettingErrorFormatter,
  SettingHeadingLevel,
  SettingSaveResult,
  SettingToggleVariant,
} from './SettingCard.base';

/** Native's own way in to a card's root element, where the web takes `className` and `sx`. */
interface SettingRootProps extends TestIdProps {
  style?: StyleProp<ViewStyle>;
}

export interface SettingToggleProps extends SettingToggleBaseProps, SettingRootProps {}

export interface SettingGroupProps extends SettingGroupBaseProps, SettingRootProps {}
