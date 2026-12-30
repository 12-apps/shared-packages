/**
 * The pieces the platform's archive confirmation and its card share: the
 * read-only pending list, a section heading, a fact line with its icon, and a
 * sentence with a part in bold.
 */
import type { JSX, ReactNode } from 'react';

import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';
import { GlyphIcon, type IconGlyphProps } from '@12-apps/ui/icons/GlyphIcon';
import CheckCircleOutline from '@12-apps/ui/icons/glyphs/CheckCircleOutline';
import InfoOutlined from '@12-apps/ui/icons/glyphs/InfoOutlined';
import { Box } from '@12-apps/ui/layout/Box';
import { useUiTheme } from '@12-apps/ui/provider';
import { Text } from '@12-apps/ui/typography/Text';

import type { TenantEmphasis, TenantLifecycleCopy } from './copy';
import { drawnAs } from './platform';
import type { TenantClosingBlocker, TenantQuery } from './types';

/** A sentence with its bold part. */
export function Emphasis({ value }: { value: TenantEmphasis }): JSX.Element {
  return (
    <Text {...drawnAs('div')}>
      {value.before}
      <Text {...drawnAs('b')} weight="bold">{value.bold}</Text>
      {value.after}
    </Text>
  );
}

/** A section's small heading inside the panel or the card. */
export function SectionTitle({ children, first = false, level = 'h3' }: { children: string; first?: boolean; level?: 'h3' | 'h4' }): JSX.Element {
  return (
    <Box mt={first ? 0 : 2} mb={1}>
      <Text {...drawnAs(level)} size="sm" weight="medium" lineHeight={1.57} color="secondary">{children}</Text>
    </Box>
  );
}

/** A row's icon at its own size: on a device a long text beside it would press it narrower. */
function Mark(props: Pick<IconGlyphProps, 'glyph' | 'color'>): JSX.Element {
  return (
    <Box direction="row" shrink={0}>
      <GlyphIcon {...props} size="sm" />
    </Box>
  );
}

/** One fact with its icon, the icon in the secondary ink. */
export function Fact({ glyph, children, dataTestId }: { glyph: IconGlyphProps['glyph']; children: ReactNode; dataTestId: string }): JSX.Element {
  return (
    <Box direction="row" gap={1.25} align="start" py={0.75} dataTestId={dataTestId}>
      <Mark glyph={glyph} color="neutral" />
      <Box shrink={1}>{children}</Box>
    </Box>
  );
}

const ROW = { direction: 'row', gap: 1.25, align: 'center', py: 1.125 } as const;

function BlockerRows({ blockers, copy }: { blockers: readonly TenantClosingBlocker[]; copy: TenantLifecycleCopy }): JSX.Element {
  const theme = useUiTheme();
  if (blockers.length === 0) {
    return (
      <Box {...ROW} dataTestId="archive-pending-none">
        <Mark glyph={CheckCircleOutline} color="neutral" />
        <Box shrink={1}>
          <Text {...drawnAs('div')}>{copy.platformPendingNone}</Text>
        </Box>
      </Box>
    );
  }
  return (
    <>
      {blockers.map((blocker, index) => (
        <Box
          key={blocker.kind}
          {...ROW}
          bordered={index === blockers.length - 1 ? undefined : 'bottom'}
          dataTestId={`archive-blocker-${blocker.kind}`}
        >
          <Mark glyph={InfoOutlined} color={theme.palette.warning.dark} />
          <Box shrink={1}>
            <Text {...drawnAs('div')}>{copy.blocker(blocker.kind, blocker.count)}</Text>
          </Box>
        </Box>
      ))}
      <Box pb={1.125} pl={3.75} dataTestId="archive-pending-hint">
        <Text {...drawnAs('div')} size="sm" lineHeight={1.43} color="secondary">{copy.platformPendingHint}</Text>
      </Box>
    </>
  );
}

/**
 * What still blocks the archive, read-only: the owner resolves it in their
 * own app. Loading and a failed read say so in place, with the retry.
 */
export function PendingList({ blockers, copy }: { blockers: TenantQuery<readonly TenantClosingBlocker[]>; copy: TenantLifecycleCopy }): JSX.Element {
  if (blockers.isPending) return <LoadingState dataTestId="archive-pending-loading" />;
  if (blockers.isError || blockers.data === undefined) {
    return (
      <ErrorState
        title={copy.loadFailed}
        message={blockers.error?.message ?? ''}
        retryLabel={copy.retry}
        onRetry={() => void blockers.refetch()}
      />
    );
  }
  return (
    <Box bordered radius="md" bg="paper" px={1.5} py={0.5} dataTestId="archive-pending">
      <BlockerRows blockers={blockers.data} copy={copy} />
    </Box>
  );
}
