import type { StyleProp, ViewStyle } from 'react-native';

import type {
  BlockedNoticeBaseProps,
  DisabledNoticeBaseProps,
  EnabledNoticeBaseProps,
  UnavailableNoticeBaseProps,
} from './NotificationStatusNotice.base';

export type {
  BlockedNoticeBaseProps,
  DisabledNoticeBaseProps,
  EnabledNoticeBaseProps,
  NotificationBrowser,
  NotificationBrowserFamily,
  NotificationPlatform,
  NotificationStatus,
  NotificationStatusNoticeBaseFields,
  NotificationStatusNoticeBaseProps,
  UnavailableNoticeBaseProps,
} from './NotificationStatusNotice.base';

/**
 * What only the React Native renderer takes: `style` on the root. The web's
 * `className` and `sx` mean nothing here and are left out (NATIVE-NOTES.md).
 */
interface NotificationStatusNoticeNative {
  style?: StyleProp<ViewStyle>;
}

export interface EnabledNoticeProps extends EnabledNoticeBaseProps, NotificationStatusNoticeNative {}

export interface DisabledNoticeProps extends DisabledNoticeBaseProps, NotificationStatusNoticeNative {}

export interface BlockedNoticeProps extends BlockedNoticeBaseProps, NotificationStatusNoticeNative {}

export interface UnavailableNoticeProps extends UnavailableNoticeBaseProps, NotificationStatusNoticeNative {}

/** The native `NotificationStatusNotice`: the shared contract, one variant per status. */
export type NotificationStatusNoticeProps =
  | EnabledNoticeProps
  | DisabledNoticeProps
  | BlockedNoticeProps
  | UnavailableNoticeProps;
