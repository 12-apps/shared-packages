/**
 * The native `UserAvatar` and `UserMenu`: the web's signed-in user, on the
 * native `Avatar`, `Card`, `Box`, `Stack`, `Text` and `Button`. The same
 * contract: initials (or `?`) when there is no portrait, the name naming the
 * image, and a card with the user and one sign-out action whose words are the
 * host's.
 */
import * as React from 'react';

import { getInitials } from './user-avatar.base';
import type { UserAvatarProps, UserMenuProps } from './user-avatar.types.native';
import { Avatar } from '../components/data-display/Avatar/Avatar.native';
import { Button } from '../components/form/Button/Button.native';
import { Box } from '../components/layout/Box/Box.native';
import { Card } from '../components/layout/Card/Card.native';
import { Stack } from '../components/layout/Stack/Stack.native';
import { Text } from '../components/typography/Text/Text.native';
import { EN_US_USER_AVATAR_COPY } from '../en-US.utility';
import type { InlineLevel } from '../platform/inline-level';
import { tooltipHold, type TakesTooltipPress } from '../platform/tooltip-press';

/** A round avatar of the user: the portrait, else the initials. Pressable when `onClick` is given. */
export function UserAvatar(props: UserAvatarProps): React.ReactElement {
  const { src, name, size = 'md', onClick, interactive = false, copy, style } = props;
  // Pressable, its own press takes the touch; else the `Avatar` takes the press that opens the hint.
  const { tooltipPress } = props as UserAvatarProps & TakesTooltipPress;
  const avatarAlt = copy?.avatarAlt ?? EN_US_USER_AVATAR_COPY.avatarAlt;
  return (
    <Avatar
      src={src ?? undefined}
      alt={name ?? avatarAlt}
      fallback={name ? getInitials(name) : '?'}
      size={size}
      variant="circle"
      interactive={interactive || !!onClick}
      onClick={onClick}
      {...(onClick ? tooltipHold(props) : { tooltipPress })}
      style={style}
    />
  );
}
<<<<<<< ours
=======
(UserAvatar as TooltipHoldRuled).takesTooltipHold = true;
(UserAvatar as TooltipHoldRuled<UserAvatarProps>).drawsNoControlWith = ({ onClick }) => onClick === undefined;
>>>>>>> theirs
(UserAvatar as InlineLevel).inlineLevel = true;

/** The signed-in user on a card: avatar, name and e-mail, and the sign-out action. */
export function UserMenu({ user, onSignOut, copy, style }: UserMenuProps): React.ReactElement {
  return (
    <Card variant="elevated" borderRadius="md" style={style}>
      <Box p={2}>
        <Stack direction="row" gap={2} align="center">
          <UserAvatar src={user.image} name={user.name} size="md" copy={copy} />
          <Stack gap={0.5} flex={1} minWidth={0}>
            <Text weight="semibold" size="sm">
              {user.name ?? copy.unnamedUser ?? EN_US_USER_AVATAR_COPY.unnamedUser}
            </Text>
            {user.email ? (
              <Text color="secondary" size="xs">
                {user.email}
              </Text>
            ) : null}
          </Stack>
          <Button variant="outline" color="danger" size="sm" onClick={onSignOut}>
            {copy.signOut}
          </Button>
        </Stack>
      </Box>
    </Card>
  );
}
(UserMenu as InlineLevel).inlineLevel = false;
