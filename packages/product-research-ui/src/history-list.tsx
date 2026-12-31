'use client';

/**
 * Pesquisas recentes: resumable, freshness-stamped. Prices age, so the stamp
 * is first-class — a buyer re-opens yesterday's run knowing it is
 * yesterday's, and one click re-runs from the same query via the form.
 *
 * The block stays BOUNDED (the host hands it the newest few). Two optional
 * host seams keep it that way while answering the production feedback
 * (FUT-494): `onRepeat` re-runs one request's stored query, and `onViewAll`
 * leads to the host's full, filterable history page. Both render only when the
 * host passes them, so every existing consumer keeps compiling and looking the
 * same.
 */
import type { JSX } from 'react';

import { Chip } from '@12-apps/ui/data-display/Chip';
import { Tooltip } from '@12-apps/ui/data-display/Tooltip';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import { formatStamp } from './format';
import { resolveMessages, type ResearchMessages } from './messages';
import { drawnAs, OFF_HINT_OPEN } from './platform';
import { isResearchRepeatable } from './repeat-guard';
import type { ResearchRequestView } from './types';

export interface ResearchHistoryListProps {
  requests: ResearchRequestView[];
  onOpen: (requestId: string) => void;
  /**
   * Re-run this request's stored query as a NEW research. Receives the whole
   * view rather than an id because the query the host must re-send lives on it
   * (term, quantity, region, brand, ean, catalogRef) — an id would force the
   * host into a round-trip for data it already rendered.
   */
  onRepeat?: (request: ResearchRequestView) => void;
  /** Leave the bounded block for the host's full history page. */
  onViewAll?: () => void;
  /**
   * The recent researches could not be read: this reads them again. The list
   * then says the read failed, never that there is no research yet.
   */
  onRetry?: () => void;
  /** Every string this screen renders — the HOST's words (see `./messages`). */
  messages: ResearchMessages;
}

function statusChip(request: ResearchRequestView, t: ResearchMessages): JSX.Element {
  const status = request.latestRun?.status;
  if (status === 'COMPLETED') {
    return <Chip label={t.historyStatusDone} size="sm" variant="outlined" color="success" />;
  }
  if (status === 'FAILED') {
    return <Chip label={t.historyStatusFailed} size="sm" variant="outlined" color="danger" />;
  }
  if (status === undefined) {
    return <Chip label={t.historyStatusNone} size="sm" variant="outlined" />;
  }
  return <Chip label={t.historyStatusRunning} size="sm" variant="outlined" color="warning" />;
}

/** One request's row: what it asked for, when, how it ended, and its actions. */
function HistoryRow({
  request,
  onOpen,
  onRepeat,
  t,
}: {
  request: ResearchRequestView;
  onOpen: (requestId: string) => void;
  onRepeat?: (request: ResearchRequestView) => void;
  t: ResearchMessages;
}): JSX.Element {
  // Terminal, or in flight for so long the run is presumed abandoned — see
  // `repeat-guard.ts`. The chip keeps telling the server's story either way.
  const repeatable = isResearchRepeatable(request);
  return (
    <Box
      direction="row"
      rowGap={0}
      columnGap={1.5}
      align="center"
      wrap
      dataTestId={`research-history-${request.id}`}
    >
      <Text variant="body" {...drawnAs('span')}>
        {request.term}
      </Text>
      <Text variant="caption" {...drawnAs('span')} color="secondary">
        {t.historyQuantity(request.quantity)} · {formatStamp(request.createdAt)}
      </Text>
      <Box flow="inline" align="center" alignSelf="center">
        {statusChip(request, t)}
      </Box>
      <Button
        variant="text"
        size="sm"
        onClick={() => onOpen(request.id)}
        dataTestId={`research-history-open-${request.id}`}
      >
        {t.historyOpen}
      </Button>
      {onRepeat && (
        <Tooltip title={repeatable ? '' : t.historyRepeatRunningHint} describeChild open={OFF_HINT_OPEN}>
          <Button
            variant="text"
            size="sm"
            disabled={!repeatable}
            onClick={() => onRepeat(request)}
            dataTestId={`research-history-repeat-${request.id}`}
          >
            {t.historyRepeat}
          </Button>
        </Tooltip>
      )}
    </Box>
  );
}

/** Nothing is listed because the read failed: says so, with a button that reads again. */
function HistoryFailed({ onRetry, t }: { onRetry: () => void; t: ResearchMessages }): JSX.Element {
  const retry = t.historyRetry ?? t.runRetry;
  return (
    <Box
      direction="row"
      rowGap={0}
      columnGap={1.5}
      align="center"
      wrap
      role="alert"
      dataTestId="research-history-error"
    >
      <Text variant="body" {...drawnAs('p')}>
        {t.historyLoadFailed ?? t.runLoadFailed}
      </Text>
      {retry !== undefined && (
        <Button variant="text" size="sm" onClick={onRetry} dataTestId="research-history-retry">
          {retry}
        </Button>
      )}
    </Box>
  );
}

/** What stands where the rows would be. */
function NoRows({ onRetry, t }: { onRetry?: () => void; t: ResearchMessages }): JSX.Element {
  if (onRetry) return <HistoryFailed onRetry={onRetry} t={t} />;
  return (
    <Text variant="body" {...drawnAs('p')} color="secondary" dataTestId="research-history-empty">
      {t.historyEmpty}
    </Text>
  );
}

export function ResearchHistoryList({
  requests,
  onOpen,
  onRepeat,
  onViewAll,
  onRetry,
  messages,
}: ResearchHistoryListProps): JSX.Element {
  const t = resolveMessages(messages);

  return (
    <Stack gap={1} dataTestId="research-history">
      <Stack direction="row" gap={1} align="center" wrap>
        <Text variant="heading" {...drawnAs('h3')} size="sm">
          {t.historyTitle}
        </Text>
        {onViewAll && (
          <Button
            variant="text"
            size="sm"
            onClick={onViewAll}
            dataTestId="research-history-view-all"
          >
            {t.historyViewAll}
          </Button>
        )}
      </Stack>
      {requests.length === 0 && <NoRows onRetry={onRetry} t={t} />}
      {requests.map((request) => (
        <HistoryRow
          key={request.id}
          request={request}
          onOpen={onOpen}
          onRepeat={onRepeat}
          t={t}
        />
      ))}
    </Stack>
  );
}
