/**
 * The open tenant's three cards on the close page: what still blocks the
 * close (each with its shortcut), the data export, and the close itself.
 */
import { useState, type JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Card, CardContent } from '@12-apps/ui/layout/Card';
import { Heading } from '@12-apps/ui/typography/Heading';
import { Text } from '@12-apps/ui/typography/Text';

import { ButtonFit } from './button-fit';
import { CloseDialog } from './close-dialog';
import { useClosingConfig } from './context';
import type { TenantLifecycleCopy } from './copy';
import { useFocusWhen } from './focus';
import { useFocusPlace, type FocusPlace } from './focus-place';
import { linkTo } from './platform';
import type { TenantClosingBlocker, TenantClosingView } from './types';

/** The height of a phone's touch target. */
export const TAP = 40;

interface CardProps {
  view: TenantClosingView;
  slug: string;
  copy: TenantLifecycleCopy;
}

interface BlockerRowProps {
  blocker: TenantClosingBlocker;
  slug: string;
  copy: TenantLifecycleCopy;
  last: boolean;
}

/** The least room the blocker's words keep beside the shortcut; with less, the shortcut goes under them, whole. */
const WORDS = 'px(96)';

function BlockerRow({ blocker, slug, copy, last }: BlockerRowProps): JSX.Element {
  const { components, paths, navigate } = useClosingConfig();
  return (
    <Box
      direction="row"
      gap={1}
      align="center"
      justify="between"
      wrap
      py={1}
      bordered={last ? undefined : 'bottom'}
      dataTestId={`close-blocker-${blocker.kind}`}
    >
      <Box basis="min-content" grow={1} shrink={1} minWidth={WORDS}>
        <Text>{copy.blocker(blocker.kind, blocker.count)}</Text>
      </Box>
      {blocker.path === undefined ? null : (
        <Box shrink={1}>
          <Button
            variant="text"
            size="sm"
            labelSize={13}
            paddingX="px(5)"
            {...linkTo({
              Link: components.Link,
              to: `/${slug}/${blocker.path}`,
              path: `${paths.app}${slug}/${blocker.path}`,
              navigate,
            })}
            dataTestId={`close-blocker-${blocker.kind}-go`}
            minTapHeight={TAP}
            wrapLabel
          >
            {copy.shortcut(blocker.kind)}
          </Button>
        </Box>
      )}
    </Box>
  );
}

/** The first card, which takes the focus when a reopen turns the page back to the open tenant. */
export function PendingCard({ view, slug, copy, place }: CardProps & { place: FocusPlace }): JSX.Element {
  return (
    <Box ref={place.attach} focusable direction="row" share="equal" dataTestId="close-pending">
      <Card variant="outlined">
        <CardContent>
          <Heading level="h3" size="h6">{copy.pendingTitle}</Heading>
          {view.blockers.length === 0 ? (
            <Box mt={1}><Text color="secondary">{copy.pendingNone}</Text></Box>
          ) : (
            <Box mt={0.5}>
              {view.blockers.map((blocker, index) => (
                <BlockerRow
                  key={blocker.kind}
                  blocker={blocker}
                  slug={slug}
                  copy={copy}
                  last={index === view.blockers.length - 1}
                />
              ))}
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}

export function DataCard({ slug, copy, numbered = true }: { slug: string; copy: TenantLifecycleCopy; numbered?: boolean }): JSX.Element {
  const config = useClosingConfig();
  const exportData = config.hooks.useRequestExport(slug);
  // Once asked, the job runs: the button stays off for this visit (a second ask would only answer the running one).
  const asked = exportData.isSuccess;
  // The pressed button goes disabled and drops focus: it lands on the sentence that says what happens next.
  const preparing = useFocusPlace();
  useFocusWhen(asked, preparing);
  // The server's refusal says why; a request that never reached it is a connection to check, not a "no".
  const failure = exportData.isError ? (config.errorAnswer(exportData.error)?.message ?? copy.dataOffline) : null;
  return (
    <Card variant="outlined" data-testid="close-data">
      <CardContent>
        <Heading level="h3" size="h6">{numbered ? copy.dataTitle : copy.dataTitlePlain}</Heading>
        <Box mt={1}><Text color="secondary">{copy.dataNote}</Text></Box>
        {failure === null ? null : (
          <Box mt={1.5}>
            <Alert variant="danger" description={failure} dataTestId="close-data-failed" />
          </Box>
        )}
        <Box direction="row" gap={1.5} align="center" wrap mt={2}>
          <ButtonFit>
            <Button
              variant="outline"
              disabled={asked}
              loading={exportData.isPending}
              onClick={() => exportData.mutate()}
              labelSize={14}
              dataTestId="close-data-export"
              minTapHeight={TAP}
              wrapLabel
            >
              {copy.dataAction}
            </Button>
          </ButtonFit>
          {asked ? (
            <Box ref={preparing.attach} focusable role="status" shrink={1} dataTestId="close-data-preparing">
              <Text color="secondary">{copy.dataPreparing}</Text>
            </Box>
          ) : null}
        </Box>
      </CardContent>
    </Card>
  );
}

export function CloseCard({ view, slug, copy }: CardProps): JSX.Element {
  const config = useClosingConfig();
  const [asking, setAsking] = useState(false);
  const close = config.hooks.useClose(slug);
  const pending = view.blockers.length;
  return (
    <Card variant="outlined" data-testid="close-act">
      <CardContent>
        <Heading level="h3" size="h6">{copy.closeTitle}</Heading>
        <Box mt={1}><Text color="secondary">{copy.closeExplain}</Text></Box>
        <Box direction="row" gap={1.5} align="center" wrap mt={2}>
          <ButtonFit>
            <Button color="danger" wrapLabel disabled={pending > 0} onClick={() => setAsking(true)} dataTestId={`close-${config.testIdWord}-open`}>
              {copy.closeAction}
            </Button>
          </ButtonFit>
          {pending > 0 ? <Text color="secondary" dataTestId="close-missing">{copy.missing(pending)}</Text> : null}
        </Box>
      </CardContent>
      {asking ? (
        <CloseDialog
          name={view.name}
          copy={copy}
          onCancel={() => setAsking(false)}
          onConfirm={async (answer) => {
            await close.mutateAsync(answer);
            setAsking(false);
          }}
        />
      ) : null}
    </Card>
  );
}
