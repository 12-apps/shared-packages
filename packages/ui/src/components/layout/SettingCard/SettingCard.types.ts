import type { SxProps, Theme } from '@mui/material/styles/index.js';
import type { ReactNode } from 'react';

import type { SettingCardCopy } from '../../../copy';
import type { ColorValue } from '../../../tokens/vocabulary';

import type {
  SettingGroupBaseProps,
  SettingSaveResult,
  SettingSurfaceBaseProps,
  SettingToggleBaseProps,
} from './SettingCard.base';

export type { SettingCardCopy, SettingSwitchCopy } from '../../../copy';
export type {
  SettingErrorFormatter,
  SettingHeadingLevel,
  SettingSaveResult,
  SettingToggleVariant,
} from './SettingCard.base';

/** The pill beside a closed card's title: the setting's current state, in words. */
export interface SettingStatus {
  /** What the state IS, in the host's language: "On", "Not configured". */
  label: string;
  /** A house colour. Colour is never the only carrier: `label` is always shown. Defaults to `neutral`. */
  color?: ColorValue;
}

/** The web's own way in to a card's root element. */
interface SettingRootProps {
  className?: string;
  sx?: SxProps<Theme>;
}

export interface SettingCardProps extends SettingSurfaceBaseProps, SettingRootProps {
  /** The chrome words (Edit, Cancel, Save, …). REQUIRED — no default copy. */
  copy: SettingCardCopy;
  /** The one line a closed card shows under its title: the setting's current value. */
  summary?: ReactNode;
  /** Optional rich preview below the summary, shown only while closed. */
  closedPreview?: ReactNode;
  /** The pill beside the title. Omit for none. */
  status?: SettingStatus;
  /** The form, rendered only while the card is open (so an uncontrolled draft is discarded on close). */
  children: ReactNode;
  /** Longer explanation behind a "learn more" disclosure in the open card. Omit for no disclosure. */
  learnMore?: ReactNode;
  /**
   * Persist the draft. The card stays in its saving state while a returned
   * promise is pending, closes when it resolves, and STAYS OPEN showing the
   * error when it rejects.
   */
  onSave: () => SettingSaveResult;
  /** The card closed without saving — reset the host's draft here. */
  onCancel?: () => void;
  /** Controlled open state. Pair with `onOpenChange`. */
  open?: boolean;
  /** Uncontrolled initial open state. */
  defaultOpen?: boolean;
  /** Every open/close request: Edit, Cancel, Escape, and a successful save. */
  onOpenChange?: (open: boolean) => void;
  /** Disables Edit on a closed card (the setting cannot be changed from here). */
  disabled?: boolean;
  /** Disables Save — for a draft the host knows is invalid. */
  saveDisabled?: boolean;
}

export interface SettingToggleProps extends SettingToggleBaseProps, SettingRootProps {}

export interface SettingGroupProps extends SettingGroupBaseProps, SettingRootProps {}

/** The most columns a `SettingGrid` lays out. */
export type SettingGridColumns = 1 | 2 | 3;

export interface SettingGridProps {
  children: ReactNode;
  /**
   * The narrowest a column may get, in design px (scaled with the type
   * scale). The grid adds a column each time its OWN width fits one more.
   * Defaults to 320.
   */
  minColumnWidth?: number;
  /** Defaults to 3. */
  maxColumns?: SettingGridColumns;
  /** Gap between cards, in theme spacing units. Defaults to 2. */
  gap?: number;
  /** Accessible name. When set the grid renders as a labelled `region`. */
  'aria-label'?: string;
  dataTestId?: string;
  className?: string;
  sx?: SxProps<Theme>;
}
