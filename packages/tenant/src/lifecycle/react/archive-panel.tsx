/**
 * The platform's archive confirmation: the dangerous act done on the owner's
 * behalf. It says what happens and until when it can be undone, lists what
 * still blocks it (read-only: the owner resolves it), what follows, what cannot
 * be undone, and asks the reason (it goes to the owner by e-mail) and the
 * presser's PIN. No typed name: the platform's entry does not ask it.
 *
 * It fills the host's overlay shell (a side panel on a computer, a bottom sheet
 * on a phone): the title row, a body that is the ONLY scroller (so the PIN
 * field is never cut by the actions), and the actions pinned to the bottom.
 * While the act is with the server the close button, the way back, the veil and
 * Escape are inert. A refusal stays inside the panel, above the actions.
 */
import { useState, type JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Textarea } from '@12-apps/ui/form/Textarea';
import { GlyphIcon } from '@12-apps/ui/icons/GlyphIcon';
import CalendarTodayOutlined from '@12-apps/ui/icons/glyphs/CalendarTodayOutlined';
import Close from '@12-apps/ui/icons/glyphs/Close';
import MailOutline from '@12-apps/ui/icons/glyphs/MailOutline';
import PersonOutline from '@12-apps/ui/icons/glyphs/PersonOutline';
import { Box } from '@12-apps/ui/layout/Box';
import { Heading } from '@12-apps/ui/typography/Heading';
import { Text } from '@12-apps/ui/typography/Text';

import { ButtonFit } from './button-fit';
import { REASON_MAX, REASON_MIN, messageOf } from './close-dialog';
import { usePlatformConfig } from './context';
import type { TenantLifecycleCopy } from './copy';
import { drawnAs } from './platform';
import { Emphasis, Fact, PendingList, SectionTitle } from './platform-parts';
import type { TenantClosingBlocker, TenantLifecyclePin, TenantQuery } from './types';

export interface ArchivePanelProps<P extends TenantLifecyclePin> {
  open: boolean;
  /** The tenant's name, as the title asks it. */
  name: string;
  /** The deletion day, long (the last day it can be restored). */
  purgeDay: string;
  /** The same day, short, as the owner's e-mail fact says it. */
  purgeShortDay: string;
  /** What still blocks the archive (the host's read). */
  blockers: TenantQuery<readonly TenantClosingBlocker[]>;
  /** The presser's PIN (the host's hook, for this tenant's unlock). */
  pin: P;
  /** The resolved pack for this render. */
  copy: TenantLifecycleCopy;
  /** Sends the archive with the trimmed reason; resolves once it landed and the host re-read; throws the refusal. */
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}

const GUTTER = 2.5;
/** The height of the panel's buttons, for a finger. */
const TAP = 44;

interface ContentProps extends Omit<ArchivePanelProps<TenantLifecyclePin>, 'open'> {
  /** Closes after the act landed (the guarded close refuses while busy). */
  onDone: () => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}

function Facts({ copy, purgeDay, purgeShortDay }: Pick<ContentProps, 'copy' | 'purgeDay' | 'purgeShortDay'>): JSX.Element {
  return (
    <Box dataTestId="archive-facts">
      <Fact glyph={MailOutline} dataTestId="archive-fact-email">
        <Emphasis value={copy.platformFactEmail(purgeShortDay)} />
      </Fact>
      <Fact glyph={CalendarTodayOutlined} dataTestId="archive-fact-purge">
        <Emphasis value={copy.platformFactPurge(purgeDay)} />
      </Fact>
      <Fact glyph={PersonOutline} dataTestId="archive-fact-audit">
        <Text {...drawnAs('div')}>{copy.platformFactAudit}</Text>
      </Fact>
    </Box>
  );
}

interface FormState {
  reason: string;
  setReason: (reason: string) => void;
  held: boolean;
  refusal: Refusal | null;
}

/** What the server refused, and which try it was: the same words twice are two refusals. */
interface Refusal {
  message: string;
  attempt: number;
}

function PanelHeader({ copy, name, held, onClose }: { copy: TenantLifecycleCopy; name: string; held: boolean; onClose: () => void }): JSX.Element {
  return (
    <Box direction="row" gap={1.25} align="start" px={GUTTER} pt={2.25} pb={1.25}>
      <Box flex={1} minWidth={0}>
        <Heading level="h2" size="h5">{copy.platformArchiveTitle(name)}</Heading>
      </Box>
      <Button variant="ghost" color="neutral" size="sm" aria-label={copy.closeLabel} disabled={held} onClick={onClose} dataTestId="archive-close" minTapHeight={TAP} paddingX="px(10)">
        <GlyphIcon glyph={Close} size="md" color="inherit" />
      </Button>
    </Box>
  );
}

function PanelBody(props: Pick<ContentProps, 'copy' | 'purgeDay' | 'purgeShortDay' | 'blockers' | 'pin'> & FormState): JSX.Element {
  const { copy, purgeDay, purgeShortDay, blockers, pin, reason, setReason, held, refusal } = props;
  const { PinFields, UndoNote } = usePlatformConfig().components;
  return (
    <Box flex={1} minHeight={0} scroll px={GUTTER} pb={1.5} dataTestId="archive-panel-body">
      <Text>{copy.platformArchiveLead(purgeDay)}</Text>
      <SectionTitle>{copy.platformPendingTitle}</SectionTitle>
      <PendingList blockers={blockers} copy={copy} />
      <SectionTitle>{copy.platformAfterTitle}</SectionTitle>
      <Facts copy={copy} purgeDay={purgeDay} purgeShortDay={purgeShortDay} />
      <Box mt={1.25}>
        <UndoNote text={copy.platformUndo(purgeDay)} dataTestId="archive-undo" />
      </Box>
      <Box mt={1.75}>
        <Textarea
          label={copy.reasonLabel}
          placeholder={copy.platformReasonPlaceholder}
          helperText={copy.platformReasonHelp}
          variant="autosize"
          minRows={2}
          maxRows={6}
          maxLength={REASON_MAX}
          required
          value={reason}
          disabled={held}
          onChange={(event) => setReason(event.target.value)}
          dataTestId="archive-reason"
        />
      </Box>
      <PinFields pin={pin} />
      {refusal === null ? null : (
        <Box mt={1.5} revealKey={refusal.attempt}>
          <Alert variant="danger" description={refusal.message} dataTestId="archive-error" />
        </Box>
      )}
    </Box>
  );
}

interface ActionsProps {
  copy: TenantLifecycleCopy;
  ready: boolean;
  held: boolean;
  pending: number;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * The buttons' sides, which stay as they are when the text grows: at 200% the
 * two still share a line, and the refusal above them stays in sight. The
 * outline one gives a pixel a side to its border, so the two weigh the same.
 */
const SIDES = 'px(16)';
const OUTLINE_SIDES = 'px(15)';

/** The verb first, then the way back, from the left; what is missing beside them (or under them, when it does not fit). */
function PanelActions({ copy, ready, held, pending, onConfirm, onClose }: ActionsProps): JSX.Element {
  return (
    <Box direction="row" gap={1.5} align="center" wrap bordered="top" px={GUTTER} pt={1.5} pb={2} dataTestId="archive-actions">
      <ButtonFit>
        <Button wrapLabel color="danger" disabled={!ready} loading={held} onClick={onConfirm} labelSize={14} paddingX={SIDES} dataTestId="archive-confirm" minTapHeight={TAP}>
          {copy.closeAction}
        </Button>
      </ButtonFit>
      <ButtonFit>
        <Button wrapLabel variant="outline" disabled={held} onClick={onClose} labelSize={14} paddingX={OUTLINE_SIDES} dataTestId="archive-back" minTapHeight={TAP}>
          {copy.cancel}
        </Button>
      </ButtonFit>
      {pending > 0 ? <Text color="secondary" dataTestId="archive-missing">{copy.missing(pending)}</Text> : null}
    </Box>
  );
}

function PanelContent(props: ContentProps): JSX.Element {
  const { name, blockers, pin, copy, onConfirm, onClose, onDone, busy, setBusy } = props;
  const { toast } = usePlatformConfig();
  const [reason, setReason] = useState('');
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [attempt, setAttempt] = useState(1);
  const pending = blockers.data?.length ?? 0;
  const held = busy || pin.busy;
  const ready = blockers.data !== undefined && pending === 0 && reason.trim().length >= REASON_MIN && pin.ready;

  async function confirm(): Promise<void> {
    if (!ready || held || !(await pin.confirm())) return;
    setBusy(true);
    setRefusal(null);
    try {
      await onConfirm(reason.trim());
      setBusy(false);
      toast(copy.platformArchivedToast(name), { severity: 'success', testId: 'archive-toast' });
      onDone();
    } catch (failure) {
      setBusy(false);
      setRefusal({ message: messageOf(failure, copy.actFailed), attempt });
      setAttempt(attempt + 1);
    }
  }

  return (
    <Box direction="column" flex={1} minHeight={0} height="100%" dataTestId="archive-panel-content">
      <PanelHeader copy={copy} name={name} held={held} onClose={onClose} />
      <PanelBody {...props} reason={reason} setReason={setReason} held={held} refusal={refusal} />
      <PanelActions copy={copy} ready={ready} held={held} pending={pending} onConfirm={() => void confirm()} onClose={onClose} />
    </Box>
  );
}

export function ArchivePanelScreen<P extends TenantLifecyclePin>(props: ArchivePanelProps<P>): JSX.Element {
  const { Overlay } = usePlatformConfig().components;
  const [busy, setBusy] = useState(false);
  const { open, onClose, ...rest } = props;
  // Nothing closes the panel while the act is with the server: the veil, Escape, the close button and the way back.
  const close = () => {
    if (!busy && !props.pin.busy) onClose();
  };
  return (
    <Overlay open={open} onClose={close} label={props.copy.platformArchiveTitle(props.name)} dataTestId="archive-panel">
      {/* Mounted only while open: a panel opened again starts empty. */}
      {open ? <PanelContent {...rest} onClose={close} onDone={onClose} busy={busy} setBusy={setBusy} /> : null}
    </Overlay>
  );
}
