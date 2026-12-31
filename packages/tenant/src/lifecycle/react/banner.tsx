/**
 * The banner every screen of the host's app shows while the tenant is
 * closing: since when, when the data goes, that the app is read-only, and the
 * reopen. Only whoever holds the close permission still reaches a closing
 * tenant's app, so only they ask; an open tenant draws nothing. Amber, never
 * red: the close is still reversible. Not on the close page itself, whose own
 * card says all of this (one place per thing).
 */
import type { JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { useBreakpointUp } from '@12-apps/ui/provider';
import { InlineText } from '@12-apps/ui/typography/InlineText';
import { Text } from '@12-apps/ui/typography/Text';

import { ButtonFit } from './button-fit';
import { TAP } from './close-cards';
import { useReopenWithToast, useShortDay } from './close-states';
import { useClosingConfig } from './context';
import type { TenantLifecycleCopy } from './copy';
import { ALERT_NOTE, drawnAs } from './platform';

export interface ClosingBannerProps {
  slug: string;
  /** The resolved pack for this render. */
  copy: TenantLifecycleCopy;
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

export function ClosingBannerScreen({ slug, copy }: ClosingBannerProps): JSX.Element | null {
  const { hooks, statuses, paths } = useClosingConfig();
  const holds = hooks.useHoldsClose();
  const state = hooks.useClosingState(slug, holds && slug !== '');
  const reopen = useReopenWithToast(slug, copy);
  const pathname = hooks.usePathname();
  const day = useShortDay();
  const wide = useBreakpointUp('md');
  const onClosePage = new RegExp(`/${escapeRegExp(paths.closePage)}/?$`, 'u').test(pathname);
  if (state.data?.status !== statuses.closing || onClosePage) return null;
  return (
    <Box px={wide ? 3 : 2} pt={2} dataTestId="closing-banner">
      <Alert variant="warning" title={copy.bannerTitle} description={copy.bannerBody(day(state.data.requestedAt), day(state.data.purgeAt))}>
        <Box mt={0.5} dataTestId="closing-banner-read-only">
          <InlineText {...ALERT_NOTE}>{copy.bannerReadOnly}</InlineText>
        </Box>
        {reopen.isError ? (
          <Box role="alert" mt={1} dataTestId="closing-banner-error">
            <Text {...drawnAs('div')} color="danger" ink="onTint" size="sm" lineHeight={1.43}>{reopen.error?.message}</Text>
          </Box>
        ) : null}
        <Box direction="row" mt={1}>
          <ButtonFit>
            <Button wrapLabel size="sm" loading={reopen.isPending} onClick={reopen.run} labelSize={13} dataTestId="closing-banner-reopen" minTapHeight={TAP}>
              {copy.reopen}
            </Button>
          </ButtonFit>
        </Box>
      </Alert>
    </Box>
  );
}
