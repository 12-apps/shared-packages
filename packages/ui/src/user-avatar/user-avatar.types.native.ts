import type { StyleProp, ViewStyle } from 'react-native';

import type { UserAvatarBaseProps, UserMenuBaseProps } from './user-avatar.base';

export type { UserAvatarBaseProps, UserMenuBaseProps } from './user-avatar.base';

/** The native `UserAvatar`: the shared contract, plus the outer box's `style`. */
export type UserAvatarProps = UserAvatarBaseProps & {
  style?: StyleProp<ViewStyle>;
};

/** The native `UserMenu`: the shared contract, plus the card's `style`. */
export type UserMenuProps = UserMenuBaseProps & {
  style?: StyleProp<ViewStyle>;
};
