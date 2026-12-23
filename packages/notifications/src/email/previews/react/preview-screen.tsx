import { useCallback, useMemo, useState, type JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Input } from '@12-apps/ui/form/Input';
import { ToggleGroup } from '@12-apps/ui/form/ToggleGroup';
import { Box } from '@12-apps/ui/layout/Box';
import { Heading } from '@12-apps/ui/typography/Heading';
import { Text } from '@12-apps/ui/typography/Text';

import type { EmailPreviewCoverage, EmailPreviewDetail, EmailPreviewIndex } from '../catalog';

import { readChoice, writeChoice, type PreviewChoice } from './address-bar';
import type { EmailPreviewScreenCopy } from './copy';
import { Failure, useLoadable } from './loadable';
import { MessageList, matchesFilter } from './message-list';
import { MessageView, type PreviewTab, type PreviewWidth } from './message-view';
import { fetchEmailPreview, fetchEmailPreviewIndex } from './transport';

/**
 * The operator screen over the `./email/previews` catalogue.
 *
 * ## What a host supplies, and what it does not
 *
 * `apiBase` — where the routes are mounted — and `copy`, by name. Nothing else:
 * the owners, the languages, the messages and their subjects all arrive from
 * the surface, because they are facts about the host's own mail that no prop
 * could usefully restate.
 *
 * ## The selection lives in the URL, without a router
 *
 * `?id=` and `?locale=`, read and written through `history.replaceState`. A
 * link to one mail in one language is the actual workflow this screen serves —
 * "look at what the reset mail says now" — and local state would make every
 * such conversation a set of instructions instead of a link.
 *
 * Deliberately NOT a router integration: this package cannot know whether a
 * host runs react-router, TanStack Router or a framework's own, and a screen
 * that imported one would be unmountable in the other two. `replaceState` is
 * the one API all of them are built on, and `replace` rather than `push` so
 * browsing twenty mails is not twenty back-button steps. Where there is no
 * address (a React Native app) the screen keeps the two choices itself.
 *
 * ## One page for the web and React Native
 *
 * Everything here is drawn from `@12-apps/ui`'s own props, so a device gets
 * these same components. The page draws no scroll container of its own: the
 * host's screen frame scrolls it, on both.
 */

export interface EmailPreviewScreenConfig {
  /** Where the routes are mounted, e.g. `/api/platform/email-previews`. */
  readonly apiBase: string;
  /** The screen's words. REQUIRED — see `./copy`. */
  readonly copy: EmailPreviewScreenCopy;
}

/** The surface's honest report about what it cannot show. */
function CoverageNotice({
  coverage,
  copy,
}: {
  coverage: EmailPreviewCoverage;
  copy: EmailPreviewScreenCopy;
}): JSX.Element | null {
  if (coverage.missing.length === 0 && coverage.orphan.length === 0) return null;
  return (
    <Alert variant="warning" testID="email-preview-coverage">
      <Box direction="column" gap={1}>
        <Text size="sm" weight="medium">
          {copy.coverageTitle}
        </Text>
        {coverage.missing.length > 0 ? (
          <Text size="sm">{copy.missingSamples(coverage.missing.join(', '))}</Text>
        ) : null}
        {coverage.orphan.length > 0 ? (
          <Text size="sm">{copy.orphanSamples(coverage.orphan.join(', '))}</Text>
        ) : null}
      </Box>
    </Alert>
  );
}

/** The right-hand pane: the selected message, or an invitation to pick one. */
function PreviewPane({
  apiBase,
  id,
  locale,
  copy,
  tab,
  width,
  onTabChange,
  onWidthChange,
}: {
  apiBase: string;
  id: string | null;
  locale: string;
  copy: EmailPreviewScreenCopy;
  tab: PreviewTab;
  width: PreviewWidth;
  onTabChange: (tab: PreviewTab) => void;
  onWidthChange: (width: PreviewWidth) => void;
}): JSX.Element {
  const load = useCallback(
    () =>
      id === null
        ? Promise.resolve(null as EmailPreviewDetail | null)
        : fetchEmailPreview(apiBase, id, locale),
    [apiBase, id, locale],
  );
  const detail = useLoadable(load);

  if (id === null) {
    return (
      <Text size="sm" color="secondary" testID="email-preview-empty">
        {copy.pickOne}
      </Text>
    );
  }
  if (detail.error !== null) {
    return <Failure message={detail.error} copy={copy} onRetry={detail.reload} />;
  }
  if (detail.data === null) {
    return (
      <Text size="sm" color="secondary" testID="email-preview-detail-loading">
        {copy.loading}
      </Text>
    );
  }
  return (
    <MessageView
      detail={detail.data}
      copy={copy}
      tab={tab}
      width={width}
      onTabChange={onTabChange}
      onWidthChange={onWidthChange}
    />
  );
}

/** The left column: the filter, and the rows under their owners. */
function CatalogueColumn({
  index,
  copy,
  selectedId,
  onSelect,
}: {
  index: EmailPreviewIndex;
  copy: EmailPreviewScreenCopy;
  selectedId: string | null;
  onSelect: (id: string) => void;
}): JSX.Element {
  const [filter, setFilter] = useState('');
  const visible = useMemo(
    () => index.items.filter((row) => matchesFilter(row, filter)),
    [index.items, filter],
  );
  return (
    /*
      The list owns its OWN scroll rather than growing the page.

      A host's console is typically a fixed-viewport shell whose centre column
      scrolls, and a twenty-mail catalogue then scrolls the preview frame off
      the screen — the two things this screen exists to show side by side
      cannot both be on it. `sticky` keeps the list put while the frame is
      read; the height is the viewport minus the chrome above it, so the column
      ends where the window does rather than at an arbitrary pixel count.

      It sticks inside the column `Browser` gives it. Beside the preview that
      column is as tall as the preview; once the preview wraps below, it is as
      tall as the list, so there is nowhere to stick and the list scrolls away.
    */
    <Box
      direction="column"
      gap={1.5}
      position="sticky"
      top={0}
      maxHeight={{ viewportMinus: 220 }}
      minHeight={240}
    >
      <Input
        label={copy.searchLabel}
        placeholder={copy.searchPlaceholder}
        value={filter}
        testID="email-preview-filter"
        onChange={(event) => setFilter(event.target.value)}
        fullWidth
      />
      {/* Only the ROWS scroll — the filter field stays reachable. */}
      <Box direction="column" scroll grow={1} shrink={1} basis="auto" minHeight={0} pr={0.5}>
        <MessageList rows={visible} selectedId={selectedId} copy={copy} onSelect={onSelect} />
      </Box>
    </Box>
  );
}

/** The catalogue and the preview, once the index has loaded. */
function Browser({
  apiBase,
  index,
  copy,
  locale,
  selectedId,
  onPatch,
}: {
  apiBase: string;
  index: EmailPreviewIndex;
  copy: EmailPreviewScreenCopy;
  locale: string;
  selectedId: string | null;
  onPatch: (patch: PreviewChoice) => void;
}): JSX.Element {
  const [tab, setTab] = useState<PreviewTab>('html');
  const [width, setWidth] = useState<PreviewWidth>('desktop');

  return (
    <Box direction="column" gap={2}>
      <CoverageNotice coverage={index.coverage} copy={copy} />
      <ToggleGroup
        dataTestId="email-preview-locale"
        variant="exclusive"
        value={locale}
        size="sm"
        options={index.locales.map((tag) => ({ value: tag, label: tag }))}
        onChange={(_event, value) => {
          if (value) onPatch({ locale: String(value) });
        }}
      />
      {/* Side by side from 704 px of room (320 + 24 + 360), one under the other below it, never wider than the room. */}
      <Box direction="row" wrap gap={3} align="stretch">
        <Box width={320} maxWidth="100%" shrink={0}>
          <CatalogueColumn
            index={index}
            copy={copy}
            selectedId={selectedId}
            onSelect={(id) => onPatch({ id })}
          />
        </Box>
        <Box direction="column" grow={1} shrink={1} basis={360} minWidth={0}>
          <PreviewPane
            apiBase={apiBase}
            id={selectedId}
            locale={locale}
            copy={copy}
            tab={tab}
            width={width}
            onTabChange={setTab}
            onWidthChange={setWidth}
          />
        </Box>
      </Box>
    </Box>
  );
}

/**
 * Build the screen. One call, one config object — the shape every factory in
 * this estate has.
 */
export function createEmailPreviewScreen(config: EmailPreviewScreenConfig): {
  page: () => JSX.Element;
} {
  const { apiBase, copy } = config;

  function EmailPreviewsPage(): JSX.Element {
    // What was picked here. The address wins wherever there is one, so there
    // this only has to CHANGE: a new object on every pick re-renders the page
    // and the address is read again. With no address it is the choice itself.
    const [picked, setPicked] = useState<PreviewChoice>({});
    const { id: selectedId = null, locale = '' } = readChoice() ?? picked;
    // The catalogue depends on the LANGUAGE and on nothing else. `picked` is
    // deliberately absent: it changes on every pick, selection included, and
    // including it here refetched the whole catalogue on each row click — for a
    // list whose contents cannot have changed.
    // Not `apiBase`: it comes from the FACTORY's config, not from this
    // component, so it is constant for the component's whole life and listing
    // it says this callback can change when it cannot.
    const load = useCallback(() => fetchEmailPreviewIndex(apiBase, locale), [locale]);
    const index = useLoadable(load, { keepPrevious: true });

    const patch = (next: PreviewChoice): void => {
      writeChoice(next);
      // `replaceState` does not notify React, so this is also what makes the
      // screen read the address again, not a router's own subscription.
      setPicked((previous) => ({ ...previous, ...next }));
    };

    return (
      <Box testID="page-email-previews" direction="column" gap={2}>
        <Box direction="column">
          <Heading level="h2">{copy.title}</Heading>
          <Text size="sm" color="secondary">
            {copy.description}
          </Text>
        </Box>
        {index.error !== null ? (
          <Failure message={index.error} copy={copy} onRetry={index.reload} />
        ) : null}
        {index.error === null && index.data === null ? (
          <Text size="sm" color="secondary" testID="email-preview-index-loading">
            {copy.loading}
          </Text>
        ) : null}
        {index.data !== null ? (
          <Browser
            apiBase={apiBase}
            index={index.data}
            copy={copy}
            locale={index.data.locale}
            selectedId={selectedId}
            onPatch={patch}
          />
        ) : null}
      </Box>
    );
  }

  return { page: EmailPreviewsPage };
}
