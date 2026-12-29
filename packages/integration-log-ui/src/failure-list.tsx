import { Chip } from '@12-apps/ui/data-display/Chip';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { Text } from '@12-apps/ui/typography/Text';
import type { FailureGroup } from '@12-apps/integration-log/query';
import { useEffect, useRef, type ComponentRef, type JSX } from 'react';

import { WINDOW_HOURS, groupKey, type WindowHours } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { Breakable } from './breakable';
import { OutcomeChip } from './outcome-chip';
import { WORDS_BASIS, focusInPlace } from './platform';
import { EdgeBar, INSET_FOCUS_RING } from './selected-row';
import { StateMessage } from './state-message';
import type { FailureGroupsState } from './use-diagnostics-data';

interface FailureListProps {
  state: FailureGroupsState;
  messages: IntegrationDiagnosticsMessages;
  hours: WindowHours;
  /** The empty state's next step: a wider window. */
  onHours: (hours: WindowHours) => void;
  selectedKey: string | null;
  onSelect: (group: FailureGroup) => void;
  integrationName: (integration: string) => string;
  /** The chosen store's name, shown on every row while the list is filtered to it. */
  tenantName: string | undefined;
  now: Date;
  /** The row focus returns to when the detail drawn over the list closes. */
  focusKey?: string | null;
}

interface GroupRowProps {
  group: FailureGroup;
  selected: boolean;
  onSelect: (group: FailureGroup) => void;
  messages: IntegrationDiagnosticsMessages;
  integrationName: (integration: string) => string;
  tenantName: string | undefined;
  now: Date;
  focus: boolean;
}

/**
 * One line of a row. It WRAPS, never cuts: a phone has no tooltip, so nothing
 * may hide behind one (draft ADR 0350). Ids break after a `.` before mid-word.
 */
function Line(props: { text: string; strong?: boolean; secondary?: boolean }): JSX.Element {
  return (
    <Box grow={1} basis={WORDS_BASIS} minWidth={0}>
      <Text
        size={props.strong ? 'md' : 'sm'}
        lineHeight={props.strong ? 1.5 : 1.43}
        weight={props.strong ? 'bold' : 'normal'}
        color={props.secondary ? 'secondary' : 'neutral'}
        align="start"
        wrapAnywhere
      >
        <Breakable text={props.text} />
      </Text>
    </Box>
  );
}

/** The count, in the failure's red; a refusal's count is neutral. */
function Count({ refused, label }: { refused: boolean; label: string }): JSX.Element {
  return (
    <Box direction="row" shrink={0}>
      <Chip size="sm" color={refused ? 'neutral' : 'danger'} label={label} />
    </Box>
  );
}

function GroupRow(props: GroupRowProps): JSX.Element {
  const { group, selected, messages, integrationName, tenantName, now } = props;
  const row = useRef<ComponentRef<typeof BoxButton>>(null);
  const refused = group.outcome === 'refused';
  const when = messages.ago(Math.max(0, now.getTime() - group.lastSeen.getTime()));
  useEffect(() => {
    // Back from the detail: focus without scrolling, the screen restores the exact scroll itself.
    if (props.focus) focusInPlace(row.current);
  }, [props.focus]);
  return (
    <Box component="li" direction="column" align="stretch">
      <BoxButton
        ref={row}
        type="button"
        onClick={() => props.onSelect(group)}
        aria-current={selected ? 'true' : undefined}
        dataTestId="integration-failure-group"
        data-outcome={group.outcome}
        position="relative"
        direction="column"
        align="stretch"
        width="100%"
        minWidth={0}
        px={1.75}
        py={1.5}
        bordered="bottom"
        bg={selected ? 'selected' : 'paper'}
        cursor="pointer"
        focusRing={INSET_FOCUS_RING}
      >
        {selected ? <EdgeBar color="primary" width={3} /> : null}
        <Box direction="row" wrap align="start" gap={1} minWidth={0}>
          <Line text={`${integrationName(group.integration)} · ${group.operation}`} strong />
          <Count refused={refused} label={messages.failureCount(group.count)} />
        </Box>
        {/* The refusal sits on the error's line, so the name line keeps its whole width. */}
        <Box direction="row" wrap align="center" gap={1} minWidth={0} mt={refused ? 0.5 : 0}>
          {refused ? <OutcomeChip outcome="refused" messages={messages} testId="integration-failure-group-refused" /> : null}
          <Line text={messages.errorClass(group.errorClass)} />
        </Box>
        <Box direction="row">
          <Line text={[when, tenantName].filter(Boolean).join(' · ')} secondary />
        </Box>
      </BoxButton>
    </Box>
  );
}

/** The windows wider than the chosen one: the empty state's next step. */
function widerWindows(hours: WindowHours): readonly WindowHours[] {
  return WINDOW_HOURS.filter((candidate) => candidate > hours);
}

function LoadMore({ state, messages }: { state: FailureGroupsState; messages: IntegrationDiagnosticsMessages }): JSX.Element | null {
  if (!state.canLoadMore && !state.loadingMore) return null;
  return (
    <Box p={1.5}>
      <Button
        fullWidth
        variant="outline"
        size="sm"
        minTapHeight={40}
        disabled={state.loadingMore}
        onClick={state.loadMore}
        dataTestId="integration-failures-load-more"
      >
        {state.loadingMore ? messages.loading : messages.loadMore}
      </Button>
    </Box>
  );
}

/** The failures list: one row per integration + operation + error + outcome, as the reader orders them. */
export function FailureList(props: FailureListProps): JSX.Element {
  const { state, messages } = props;
  if (state.status === 'loading') {
    return <StateMessage kind="loading" text={messages.loading} testId="integration-failures-loading" />;
  }
  if (state.status === 'error') {
    return (
      <StateMessage
        kind="error"
        text={messages.loadFailed}
        actions={[{ label: messages.retry, onClick: state.retry }]}
        testId="integration-failures-error"
      />
    );
  }
  if (state.groups.length === 0) {
    const actions = widerWindows(props.hours).map((hours) => ({
      label: messages.widenWindow(hours),
      onClick: () => props.onHours(hours),
      testId: `integration-failures-widen-${hours}`,
    }));
    return <StateMessage kind="empty" text={messages.empty(props.hours)} actions={actions} testId="integration-failures-empty" />;
  }
  return (
    <Box bg="paper" bordered radius="1x" overflow="hidden" minWidth={0} dataTestId="integration-failures-list">
      <Box component="ul" aria-label={messages.title} m={0} p={0}>
        {state.groups.map((group) => {
          const key = groupKey(group);
          return (
            <GroupRow
              key={key}
              group={group}
              selected={key === props.selectedKey}
              focus={key === props.focusKey}
              onSelect={props.onSelect}
              messages={messages}
              integrationName={props.integrationName}
              tenantName={props.tenantName}
              now={props.now}
            />
          );
        })}
      </Box>
      <LoadMore state={state} messages={messages} />
    </Box>
  );
}
