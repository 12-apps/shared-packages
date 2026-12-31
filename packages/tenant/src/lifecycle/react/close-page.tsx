/**
 * The owner's close page, in the order a person goes through it:
 *
 * 1. **Pending** — what still blocks the close, computed on the server, each
 *    line with the shortcut that resolves it.
 * 2. **Your data** — what the export holds and the button that asks for it: a
 *    job builds it and mails the link, so the card then says so and the button
 *    stays off. Shown while closing too: the data can be taken until the purge.
 * 3. **Close** — what happens, and the button, disabled with the count of what
 *    is missing while anything is pending. It opens the dangerous act's popup.
 *
 * While closing, the page says since when and until when, and offers the
 * reopen; once closed, one notice. A tenant neither open nor closing gets one
 * notice: it cannot be closed from here.
 */
import { useRef, type JSX } from 'react';

import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';
import { Box } from '@12-apps/ui/layout/Box';

import { CloseCard, DataCard, PendingCard } from './close-cards';
import { ClosingCard, NotClosableNotice } from './close-states';
import { useClosingConfig } from './context';
import { useFocusOnChange } from './focus';
import { useFocusPlace, type FocusPlace } from './focus-place';
import type { TenantLifecycleCopy } from './copy';
import type { TenantClosingView } from './types';

/** A paragraph never runs a whole wide line. */
const PAGE_MAX = 960;
/** Two columns from this width of the page's own box, one below it, never the viewport's. */
const COLUMNS = [{ from: 720, columns: 2 }] as const;

export interface ClosePageProps {
  /** The tenant's slug: the hooks' key and the shortcuts' root. */
  slug: string;
  /** The resolved pack for this render. */
  copy: TenantLifecycleCopy;
}

interface BodyProps extends ClosePageProps {
  data: TenantClosingView;
  sawOpen: boolean;
  sawClosing: boolean;
  firstCard: FocusPlace;
}

function PageBody({ data, slug, copy, sawOpen, sawClosing, firstCard }: BodyProps): JSX.Element {
  const { statuses } = useClosingConfig();
  if (data.status === statuses.active) {
    return (
      <>
        <Box columns={1} below={COLUMNS} gap={2}>
          <PendingCard view={data} slug={slug} copy={copy} place={firstCard} />
          <DataCard slug={slug} copy={copy} />
        </Box>
        <CloseCard view={data} slug={slug} copy={copy} />
      </>
    );
  }
  if (data.status !== statuses.closing && data.status !== statuses.closed) {
    return <NotClosableNotice copy={copy} justReopened={sawClosing} />;
  }
  return (
    <>
      <ClosingCard view={data} slug={slug} copy={copy} focusOnMount={sawOpen} />
      {data.status === statuses.closing ? <DataCard slug={slug} copy={copy} numbered={false} /> : null}
    </>
  );
}

/**
 * What the page saw before, which says what just happened, and the focus a
 * reopen to the open tenant needs.
 */
function useStatusMemory(status: string, firstCard: FocusPlace): { sawOpen: boolean; sawClosing: boolean } {
  const { statuses } = useClosingConfig();
  // Set once the page saw the tenant open: a later closing is the close this person just confirmed.
  const sawOpen = useRef(false);
  if (status === statuses.active) sawOpen.current = true;
  // Set once the page saw it closing: a later live-but-not-open status is the reopen that restored a suspension.
  const sawClosing = useRef(false);
  if (status === statuses.closing) sawClosing.current = true;
  // A reopen to the open tenant takes away the reopen button: focus goes to the first card, never to <body>.
  // (Every other turn already places it: the closing heading, the not-closable notice.)
  useFocusOnChange(status, () => (status === statuses.active ? firstCard.node() : null));
  return { sawOpen: sawOpen.current, sawClosing: sawClosing.current };
}

export function ClosePageScreen({ slug, copy }: ClosePageProps): JSX.Element {
  const { hooks, statuses, components } = useClosingConfig();
  const { Frame } = components;
  const view = hooks.useClosingView(slug);
  const firstCard = useFocusPlace();
  const { sawOpen, sawClosing } = useStatusMemory(view.data?.status ?? '', firstCard);
  if (view.isPending) return <LoadingState dataTestId="close-loading" />;
  const data = view.data;
  if (view.isError || data === undefined) {
    return (
      <ErrorState title={copy.loadFailed} message={view.error?.message ?? ''} retryLabel={copy.retry} onRetry={() => void view.refetch()} />
    );
  }
  return (
    <Frame eligible={data.status === statuses.active}>
      <Box container="close-page" maxWidth={PAGE_MAX} dataTestId="config-close">
        <Box direction="column" gap={2}>
          <PageBody data={data} slug={slug} copy={copy} sawOpen={sawOpen} sawClosing={sawClosing} firstCard={firstCard} />
        </Box>
      </Box>
    </Frame>
  );
}
