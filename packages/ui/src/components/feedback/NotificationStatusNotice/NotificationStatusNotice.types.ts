import type { SxProps, Theme } from '@mui/material/styles/index.js';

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

/** What only the MUI renderer takes: a class and `sx` on the root. */
interface NotificationStatusNoticeWeb {
  className?: string;
  sx?: SxProps<Theme>;
}

export interface EnabledNoticeProps extends EnabledNoticeBaseProps, NotificationStatusNoticeWeb {}

export interface DisabledNoticeProps extends DisabledNoticeBaseProps, NotificationStatusNoticeWeb {}

export interface BlockedNoticeProps extends BlockedNoticeBaseProps, NotificationStatusNoticeWeb {}

export interface UnavailableNoticeProps extends UnavailableNoticeBaseProps, NotificationStatusNoticeWeb {}

export type NotificationStatusNoticeProps =
  | EnabledNoticeProps
  | DisabledNoticeProps
  | BlockedNoticeProps
  | UnavailableNoticeProps;
