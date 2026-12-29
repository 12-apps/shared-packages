/** One inbox row: unread accent, content (opens/marks read), timestamp, delete. */
import type { JSX } from 'react';

import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Text } from '@12-apps/ui/typography/Text';

import type { NotificationMessages } from '../messages';
import type { InboxNotification } from '../wire';

import { hasActions } from '../has-actions';

import { relativeTime } from './relative-time';
import type { NotificationActionsRenderer } from './row-actions';
import { RowActionsSlot } from './row-actions-slot';

/** The wash an unread row sits on. */
const UNREAD_TINT = { color: 'primary', alpha: 0.06 } as const;

export function NotificationRow({
  notification,
  messages,
  onOpen,
  onDelete,
  renderActions,
}: {
  notification: InboxNotification;
  messages: NotificationMessages;
  onOpen: (notification: InboxNotification) => void;
  onDelete: (id: string) => void;
  renderActions?: NotificationActionsRenderer;
}): JSX.Element {
  const unread = notification.readAt === null;
  const actions = renderActions?.(notification);
  const withActions = hasActions(actions);
  return (
    <Box
      data-testid={`notification-${notification.id}`}
      direction="row"
      align="start"
      gap={1}
      {...(withActions ? { wrap: true } : {})}
      py={1.5}
      px={1}
      bordered="bottom"
      {...(unread ? { tint: UNREAD_TINT } : {})}
    >
      <RowButton
        plain
        flex={1}
        minWidth={0}
        direction="column"
        gap={0.25}
        onClick={() => onOpen(notification)}
        aria-label={
          unread ? `${notification.title} (${messages.unreadSuffix})` : notification.title
        }
      >
        <Box direction="row" align="center" gap={0.75}>
          {unread ? <Box aria-hidden width={8} height={8} radius="full" bg="primary" shrink={0} /> : null}
          <Text variant="body" size="sm" weight={unread ? 'bold' : 'medium'} wrapAnywhere>
            {notification.title}
          </Text>
        </Box>
        <Text variant="caption" size="xs" color="secondary" wrapAnywhere>
          {notification.body}
        </Text>
        <Text variant="caption" size="xs" color="secondary" italic>
          {relativeTime(notification.createdAt, messages)}
        </Text>
      </RowButton>

      <Button
        variant="ghost"
        color="neutral"
        size="xs"
        aria-label={messages.deleteOne(notification.title)}
        onClick={() => onDelete(notification.id)}
        dataTestId={`notification-delete-${notification.id}`}
      >
        ✕
      </Button>

      {withActions ? (
        <RowActionsSlot label={notification.title} testId={`notification-actions-${notification.id}`}>
          {actions}
        </RowActionsSlot>
      ) : null}
    </Box>
  );
}
