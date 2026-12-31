/**
 * An ACTIVE domain's three checks, always in view (FUT-6499): its TXT record,
 * where its names point, and the platform address. Each says its real state in
 * words, with a mark beside it, never by colour alone. A pointing that fails is
 * a warning, one with no answer yet is "not checked", never a problem; a pair
 * is read name by name. The platform address does not depend on the domain, so
 * it always passes.
 *
 * Nothing here repeats what the row already says below: a name pointing
 * elsewhere keeps its record and its warning in the row's records.
 */
import { useId, useState, type JSX } from 'react';

import { StatusMark } from '@12-apps/ui/data-display/StatusMark';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import type { TenantDomainItem } from './context';
import type { TenantDomainActiveCopy } from './copy';
import { VerificationRecord } from './records';

type PointingCheck =
  | { state: 'ok'; hostnames: string[] }
  | { state: 'warn'; hostnames: string[]; not: string[] }
  | { state: 'unknown'; hostnames: string[] };

/**
 * Where the domain's names point, name by name when the host sends `names`;
 * without them, the pair's folded answer stands for both names.
 */
function pointingCheck(domain: TenantDomainItem): PointingCheck {
  const hostnames = domain.wwwHostname === null ? [domain.hostname] : [domain.hostname, domain.wwwHostname];
  const answers = hostnames.map((hostname) => {
    const own = domain.names?.find((name) => name.hostname === hostname);
    return own === undefined ? domain.dnsPointsHere : own.dnsPointsHere;
  });
  const not = hostnames.filter((_, at) => answers[at] === false);
  if (not.length > 0) return { state: 'warn', hostnames, not };
  if (answers.some((answer) => answer === null)) return { state: 'unknown', hostnames };
  return { state: 'ok', hostnames };
}

const MARKS = {
  ok: { tone: 'success', glyph: '✓' },
  warn: { tone: 'warning', glyph: '!' },
  unknown: { tone: 'neutral', glyph: '?' },
} as const;

/** One check: its mark, its title in words, and the line under it. */
function CheckRow({
  state,
  title,
  detail,
  testId,
  children,
}: {
  state: keyof typeof MARKS;
  title: string;
  detail: string | null;
  testId: string;
  children?: JSX.Element | null;
}): JSX.Element {
  return (
    <Box direction="row" gap={1.5} align="start" data-testid={testId} data-state={state}>
      <StatusMark tone={MARKS[state].tone} glyph={MARKS[state].glyph} />
      <Stack gap={0.5} flex={1} minWidth={0}>
        <Text variant="body" size="sm" weight="semibold" wrapAnywhere>
          {title}
        </Text>
        {detail === null ? null : (
          <Text variant="caption" size="xs" wrapAnywhere>
            {detail}
          </Text>
        )}
        {children}
      </Stack>
    </Box>
  );
}

/**
 * The TXT check: when the record was last seen, keep it, and the record itself
 * on demand. A re-verify that did not find it (`missing`, FUT-9556) makes it a
 * warning, titled so, until a later verify finds it; a pack without that title
 * keeps the check as it was.
 */
function TxtCheck({
  domain,
  copy,
  missing,
}: {
  domain: TenantDomainItem;
  copy: TenantDomainActiveCopy;
  missing: boolean;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const region = useId();
  const seen = domain.verifiedAt === null ? copy.txtKeep : `${copy.txtSeen(domain.verifiedAt)} ${copy.txtKeep}`;
  const notFound = missing ? copy.txtNotFound : undefined;
  return (
    <CheckRow
      state={notFound === undefined ? 'ok' : 'warn'}
      title={notFound ?? copy.txtFound}
      detail={seen}
      testId="domain-check-txt"
    >
      <>
        <Box>
          <Button
            variant="text"
            color="primary"
            size="sm"
            inline
            wrapLabel
            aria-expanded={open}
            aria-controls={region}
            onClick={() => setOpen((was) => !was)}
            dataTestId="domain-txt-toggle"
          >
            {open ? copy.hideTxt : copy.showTxt}
          </Button>
        </Box>
        {open ? (
          <Box id={region} data-testid="domain-txt-record">
            <VerificationRecord domain={domain} step={false} />
          </Box>
        ) : null}
      </>
    </CheckRow>
  );
}

export function ActiveChecks({
  domain,
  copy,
  platformAddress,
  txtMissing = false,
}: {
  domain: TenantDomainItem;
  copy: TenantDomainActiveCopy;
  /** The tenant's address on the platform, when the host gives it. */
  platformAddress?: string;
  /** A re-verify of this row did not find the TXT record, and none found it since. */
  txtMissing?: boolean;
}): JSX.Element {
  const pointing = pointingCheck(domain);
  const pair = domain.wwwHostname !== null;
  const pointingTitle =
    pointing.state === 'warn'
      ? copy.pointingNot(pointing.not)
      : pointing.state === 'unknown'
        ? copy.pointingUnknown(pair)
        : pair
          ? copy.pointingPair
          : copy.pointingOne;
  return (
    <Stack gap={1.5} data-testid="domain-checks">
      <TxtCheck domain={domain} copy={copy} missing={txtMissing} />
      <CheckRow
        state={pointing.state}
        title={pointingTitle}
        detail={pointing.state === 'ok' ? copy.pointingNames(pointing.hostnames) : null}
        testId="domain-check-pointing"
      />
      <CheckRow state="ok" title={copy.platformWorks} detail={platformAddress ?? null} testId="domain-check-platform" />
    </Stack>
  );
}
