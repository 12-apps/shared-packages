/**
 * The platform's archive card, the last card of the tenant's settings.
 *
 * - Open (a status the platform may archive from): the pending list, what
 *   happens, and the entry to the confirmation (the secondary button, never
 *   red: the red is the confirmation's own). The entry is never disabled: the
 *   confirmation says what is missing.
 * - Archived (closing): who archived it, when and why, the deletion day, and
 *   the restore.
 * - Any other status (not approved yet, purged): nothing to archive or
 *   restore, so no card.
 *
 * The buttons only call the host: it opens the one confirmation (the same
 * component its menu opens) and its own restore confirmation.
 */
import type { JSX } from 'react';

import { Button } from '@12-apps/ui/form/Button';
import CalendarTodayOutlined from '@12-apps/ui/icons/glyphs/CalendarTodayOutlined';
import { Box } from '@12-apps/ui/layout/Box';
import { Card, CardContent } from '@12-apps/ui/layout/Card';
import { Heading } from '@12-apps/ui/typography/Heading';
import { Text } from '@12-apps/ui/typography/Text';

import { ButtonFit } from './button-fit';
import { usePlatformConfig } from './context';
import { useFocusOnChange } from './focus';
import { useFocusPlace, type FocusPlace } from './focus-place';
import type { TenantArchivedFacts, TenantLifecycleCopy } from './copy';
import { drawnAs } from './platform';
import { Emphasis, Fact, PendingList, SectionTitle } from './platform-parts';
import type { TenantClosingBlocker, TenantQuery } from './types';

export interface ArchiveCardProps {
  /** The tenant's status, the host's value. */
  status: string;
  /** The resolved pack for this render. */
  copy: TenantLifecycleCopy;
  /** Open: what still blocks the archive (the host's read). */
  blockers: TenantQuery<readonly TenantClosingBlocker[]>;
  /** Open: the last day an archive made now could be restored. Archived: the deletion day. Long form. */
  purgeDay: string;
  /** Archived: who, when and why; null while open. */
  archived: TenantArchivedFacts | null;
  /** The presser may archive (the host's permission). Without it the card still says what it says. */
  canArchive: boolean;
  /** The presser may restore (the host's permission). */
  canRestore: boolean;
  /** Open the archive confirmation. */
  onArchive: () => void;
  /** Open the host's restore confirmation. */
  onRestore: () => void;
}

/** Two equal columns from this container width, one below it. */
const COLUMNS = [{ from: 600, columns: 2 }] as const;

/** Where focus goes when the card turns over under the person: the new state's own first line or action. */
interface Places {
  /** Archived: who, when and why. */
  facts: FocusPlace;
  /** The state's button. */
  action: FocusPlace;
}

interface BodyProps extends ArchiveCardProps {
  places: Places;
}

function OpenBody({ copy, blockers, purgeDay, canArchive, onArchive, places }: BodyProps): JSX.Element {
  return (
    <>
      <Box container="archive-columns">
        <Box columns={1} rowGap={1.5} columnGap={3} below={COLUMNS}>
          <Box>
            <SectionTitle first level="h4">{copy.platformPendingTitle}</SectionTitle>
            <PendingList blockers={blockers} copy={copy} />
          </Box>
          <Box>
            <SectionTitle first level="h4">{copy.platformCardWhat}</SectionTitle>
            <Text {...drawnAs('div')}>{copy.platformArchiveLead(purgeDay)}</Text>
          </Box>
        </Box>
      </Box>
      {canArchive ? (
        <Box direction="row" mt={2}>
          <ButtonFit>
            <Button wrapLabel ref={places.action.attach} variant="outline" minTapHeight={44} onClick={onArchive} labelSize={14} dataTestId="archive-open">
              {copy.closeAction}
            </Button>
          </ButtonFit>
        </Box>
      ) : null}
    </>
  );
}

function ArchivedBody({ copy, archived, purgeDay, canRestore, onRestore, places }: BodyProps): JSX.Element {
  return (
    <>
      {archived === null ? null : (
        <Box ref={places.facts.attach} focusable dataTestId="archive-archived">
          <Emphasis value={copy.platformArchived(archived)} />
        </Box>
      )}
      <Box mt={0.75}>
        <Fact glyph={CalendarTodayOutlined} dataTestId="archive-purge">
          <Emphasis value={copy.platformPurgeFact(purgeDay)} />
        </Fact>
      </Box>
      {canRestore ? (
        <Box direction="row" mt={2}>
          <ButtonFit>
            <Button wrapLabel ref={places.action.attach} variant="outline" minTapHeight={44} onClick={onRestore} labelSize={14} dataTestId="archive-restore">
              {copy.platformRestore}
            </Button>
          </ButtonFit>
        </Box>
      ) : null}
    </>
  );
}

export function ArchiveCardScreen(props: ArchiveCardProps): JSX.Element | null {
  const { statuses } = usePlatformConfig();
  const open = statuses.closableFrom.includes(props.status);
  const archived = props.status === statuses.closing;
  const card = useFocusPlace();
  const facts = useFocusPlace();
  const action = useFocusPlace();
  const shown = archived ? 'archived' : open ? 'open' : 'none';
  // The archive's entry (or the restore) is gone with the body it sat in, and the overlay or dialog it
  // opened cannot hand focus back to it: focus goes to what the card says now, never to <body>.
  useFocusOnChange(shown, () => facts.node() ?? action.node() ?? card.node());
  if (shown === 'none') return null;
  const places = { facts, action };
  return (
    <Box ref={card.attach} focusable dataTestId="archive-card">
      <Card variant="outlined">
        <CardContent>
          <Box mb={1.5}>
            <Heading level="h3" size="h6">{props.copy.platformCardTitle}</Heading>
          </Box>
          {archived ? <ArchivedBody {...props} places={places} /> : <OpenBody {...props} places={places} />}
        </CardContent>
      </Card>
    </Box>
  );
}
