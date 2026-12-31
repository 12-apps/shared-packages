/**
 * The removed list: each removed domain, who removed it and when, that its
 * name is free, and the restore button, which works while nobody has taken the
 * name; otherwise the refusal is told in that domain's row. Open, as drawn.
 *
 * The toggle is a `BoxButton` rather than the library's `CollapsibleTrigger`,
 * which has no 44px row, paints the open state with a selected wash and pushes
 * its children apart, and sets neither `type="button"` nor `aria-controls`.
 */
import { useState, type JSX } from 'react';

import { Button } from '@12-apps/ui/form/Button';
import { GlyphIcon } from '@12-apps/ui/icons/GlyphIcon';
import ChevronRight from '@12-apps/ui/icons/glyphs/ChevronRight';
import ExpandMore from '@12-apps/ui/icons/glyphs/ExpandMore';
import { Collapsible } from '@12-apps/ui/layout/Collapsible';
import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { Stack } from '@12-apps/ui/layout/Stack';
import { useUiTheme } from '@12-apps/ui/provider';
import { Text } from '@12-apps/ui/typography/Text';

import { useDomainsScreen, type TenantDomainItem } from './context';
import { domainName } from './records';
import { RowRefusal } from './row';

/** The day a domain was removed, as day and month in the pack's language. */
function removedOn(iso: string | null, locale: string): string {
  if (iso === null) return '';
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' }).format(new Date(iso));
}

/** One removed domain: its name, who removed it and when, a refused restore's reason, and the restore button. */
function RemovedRow({
  domain,
  busy,
  refusal,
  onDismissRefusal,
  onRestore,
}: {
  domain: TenantDomainItem;
  busy: boolean;
  refusal: string | null;
  onDismissRefusal: () => void;
  onRestore: () => void;
}): JSX.Element {
  const pair = useDomainsScreen().copy.pair;
  const refused = refusal !== null;
  return (
    <Box
      direction={refused ? 'column' : 'row'}
      gap={refused ? 1 : 2}
      align={refused ? 'start' : 'center'}
      justify="between"
      wrap
      data-testid="domain-removed-row"
    >
      <Stack gap={0.25} minWidth={0} shrink={1}>
        <Text variant="body" size="sm" as="span" wrapAnywhere>
          {domainName(domain, pair)}
        </Text>
        <Text variant="caption" size="xs" as="span">
          {pair.removedLine(removedOn(domain.archivedAt, pair.locale), domain.archivedBy?.name ?? null)}
        </Text>
      </Stack>
      {/* Told here, under the name and above the button tapped. */}
      {refusal !== null ? <RowRefusal message={refusal} testId="domain-restore-error" onDismiss={onDismissRefusal} /> : null}
      {/* A device keeps a button at the top of its row; its own box takes the row's alignment. */}
      <Box direction="column">
        <Button variant="outline" color="primary" size="sm" disabled={busy} onClick={onRestore} dataTestId="domain-restore">
          {pair.restore}
        </Button>
      </Box>
    </Box>
  );
}

export function RemovedList<D extends TenantDomainItem>({
  removed,
  isBusy,
  refusalOf,
  onDismissRefusal,
  onRestore,
}: {
  removed: D[];
  isBusy: (domain: D) => boolean;
  /** A refused restore's sentence for this domain, or null. */
  refusalOf: (domain: D) => string | null;
  onDismissRefusal: (domain: D) => void;
  onRestore: (domain: D) => void;
}): JSX.Element | null {
  const pair = useDomainsScreen().copy.pair;
  const [open, setOpen] = useState(true);
  // A browser's button has an ink of its own, black by night too: the chevron takes the words'.
  const { primary: ink } = useUiTheme().palette.text;
  if (removed.length === 0) return null;
  return (
    <Box bordered radius="1x" px={2} py={0.5} data-testid="domains-removed">
      <BoxButton
        type="button"
        aria-expanded={open}
        aria-controls="domains-removed-list"
        onClick={() => setOpen(!open)}
        data-testid="domains-removed-toggle"
        direction="row"
        align="center"
        gap={1}
        width="100%"
        minHeight={44}
        p={0}
        bordered
        borderWidth={0}
        bg="transparent"
        cursor="pointer"
      >
        <GlyphIcon glyph={open ? ExpandMore : ChevronRight} size="sm" color={ink} />
        <Text as="span" weight="semibold" align="start" tracking={0}>
          {pair.removedTitle(removed.length)}
        </Text>
      </BoxButton>
      <Collapsible open={open} keepMounted>
        <Stack id="domains-removed-list" gap={1.5} pb={1.5}>
          {removed.map((domain) => (
            <RemovedRow
              key={domain.id}
              domain={domain}
              busy={isBusy(domain)}
              refusal={refusalOf(domain)}
              onDismissRefusal={() => onDismissRefusal(domain)}
              onRestore={() => onRestore(domain)}
            />
          ))}
        </Stack>
      </Collapsible>
    </Box>
  );
}
