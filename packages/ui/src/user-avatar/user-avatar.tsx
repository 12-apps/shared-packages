"use client";

import * as React from 'react';
import Box from '@mui/material/Box/index.js';
import Stack from '@mui/material/Stack/index.js';
import { Avatar } from '../components/data-display/Avatar';
import { Button } from '../components/form/Button';
import { Text } from '../components/typography/Text';
import { Card } from '../components/layout/Card';
import { EN_US_USER_AVATAR_COPY } from '../en-US.utility';
import { getInitials, type UserAvatarBaseProps, type UserMenuBaseProps } from './user-avatar.base';

export type UserAvatarProps = UserAvatarBaseProps;

/**
 * User avatar using UI package Avatar component
 */
export function UserAvatar({
  src,
  name,
  size = 'md',
  onClick,
  interactive = false,
  copy,
}: UserAvatarProps): React.ReactElement {
  const fallbackText = name ? getInitials(name) : "?";
  const avatarAlt = copy?.avatarAlt ?? EN_US_USER_AVATAR_COPY.avatarAlt;

  return (
    <Avatar
      src={src ?? undefined}
      alt={name ?? avatarAlt}
      fallback={fallbackText}
      size={size}
      variant="circle"
      interactive={interactive || !!onClick}
      onClick={onClick}
    />
  );
}

export type UserMenuProps = UserMenuBaseProps;

/**
 * User menu with avatar, info, and sign out button
 */
export function UserMenu({ user, onSignOut, copy }: UserMenuProps): React.ReactElement {
  return (
    <Card variant="elevated" borderRadius="md">
      <Box sx={{ p: 2 }}>
        <Stack direction="row" spacing={2} alignItems="center">
          <UserAvatar
            src={user.image}
            name={user.name}
            size="md"
            copy={copy}
          />

          <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
            <Text weight="semibold" size="sm">
              {user.name ?? copy.unnamedUser ?? EN_US_USER_AVATAR_COPY.unnamedUser}
            </Text>
            {user.email && (
              <Text color="secondary" size="xs">
                {user.email}
              </Text>
            )}
          </Stack>

          <Button
            variant="outline"
            color="danger"
            size="sm"
            onClick={onSignOut}
          >
            {copy.signOut}
          </Button>
        </Stack>
      </Box>
    </Card>
  );
}
