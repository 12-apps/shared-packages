import type { SxProps, Theme } from '@mui/material/styles/index.js';

import type {
  SettingCardBaseProps,
  SettingGridBaseProps,
  SettingGroupBaseProps,
  SettingToggleBaseProps,
} from './SettingCard.base';

export type { SettingCardCopy, SettingSwitchCopy } from '../../../copy';
export type {
  SettingErrorFormatter,
  SettingGridColumns,
  SettingHeadingLevel,
  SettingSaveResult,
  SettingStatus,
  SettingToggleVariant,
} from './SettingCard.base';

/** The web's own way in to a card's root element. */
interface SettingRootProps {
  className?: string;
  sx?: SxProps<Theme>;
}

export interface SettingCardProps extends SettingCardBaseProps, SettingRootProps {}

export interface SettingToggleProps extends SettingToggleBaseProps, SettingRootProps {}

export interface SettingGroupProps extends SettingGroupBaseProps, SettingRootProps {}

export interface SettingGridProps extends SettingGridBaseProps, SettingRootProps {}
