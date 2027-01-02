/** The overview frame's notices list, "needs attention": it draws from its props and keeps no copy of the data. */
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Card, CardContent } from '@12-apps/ui/layout/Card';
import { List } from '@12-apps/ui/layout/List';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Heading } from '@12-apps/ui/typography/Heading';
import { Text } from '@12-apps/ui/typography/Text';
import { useEffect, useState, type JSX } from 'react';

import { useFocusPlace, type FocusPlace } from '../../lifecycle/react/focus-place';
import type { TenantOverviewCopy } from './copy';
import { shownGroups, type TenantOverviewNotice, type TenantOverviewNoticeGroup } from './model';

interface NoticesProps {
  readonly copy: TenantOverviewCopy;
  readonly groups: readonly TenantOverviewNoticeGroup[];
  readonly onSeeNotice: (notice: TenantOverviewNotice) => void;
}

interface NoticeGroupProps extends Omit<NoticesProps, 'groups'> {
  readonly group: TenantOverviewNoticeGroup;
  /** Given to the first group "more" reveals: its first action takes the focus. */
  readonly focusPlace?: FocusPlace;
}

function NoticeGroup({ copy, group, onSeeNotice, focusPlace }: NoticeGroupProps): JSX.Element {
  const { unit } = group;
  return (
    <List.Item bordered="bottom" py={2} dataTestId={`tenant-overview-notices-${unit.id}`}>
      <Stack gap={1}>
        <Text weight="semibold" wrapAnywhere>
          {unit.name}
        </Text>
        {group.notices.map((notice, index) => (
          <Box key={notice.id} direction="row" align="center" gap={2} dataTestId={`tenant-overview-notice-${notice.id}`}>
            <Stack gap={0} grow={1} minWidth={0}>
              <Text wrapAnywhere>{notice.title}</Text>
              {notice.detail ? (
                <Text color="secondary" size="sm" wrapAnywhere>
                  {notice.detail}
                </Text>
              ) : null}
            </Stack>
            {/* A device keeps a button at the top of its row; its own box takes the row's alignment. */}
            <Box direction="column">
              <Button
                ref={index === 0 ? focusPlace?.attach : undefined}
                variant="text"
                aria-label={copy.seeLabel(notice.title, unit.name)}
                onClick={() => onSeeNotice(notice)}
                dataTestId={`tenant-overview-see-${notice.id}`}
              >
                {copy.see}
              </Button>
            </Box>
          </Box>
        ))}
      </Stack>
    </List.Item>
  );
}

/**
 * "Needs attention": always open, by unit, the most urgent first, the rest
 * behind "more". "More" goes once pressed, so the focus moves to the first
 * unit it revealed rather than falling to the page.
 */
export function OverviewNotices({ copy, groups, onSeeNotice }: NoticesProps): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const { shown, more } = shownGroups(groups, expanded);
  const [revealedFrom, setRevealedFrom] = useState<number | undefined>(undefined);
  const revealed = useFocusPlace();
  useEffect(() => {
    if (revealedFrom !== undefined) revealed.node()?.focus();
  }, [revealedFrom, revealed]);
  return (
    <Card variant="outlined" dataTestId="tenant-overview-attention">
      <CardContent>
        <Stack gap={1}>
          <Heading level="h2" size="h6">
            {copy.attentionHeading}
          </Heading>
          {groups.length === 0 ? (
            <Text color="secondary" dataTestId="tenant-overview-nothing">
              {copy.nothingPending}
            </Text>
          ) : (
            <List dataTestId="tenant-overview-notices">
              {shown.map((group, index) => (
                <NoticeGroup
                  key={group.unit.id}
                  copy={copy}
                  group={group}
                  onSeeNotice={onSeeNotice}
                  focusPlace={index === revealedFrom ? revealed : undefined}
                />
              ))}
            </List>
          )}
          {more > 0 ? (
            <Box>
              <Button
                variant="text"
                inline
                onClick={() => {
                  setRevealedFrom(shown.length);
                  setExpanded(true);
                }}
                dataTestId="tenant-overview-more"
              >
                {copy.more(more)}
              </Button>
            </Box>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
