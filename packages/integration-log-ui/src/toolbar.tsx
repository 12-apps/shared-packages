import { Button } from '@12-apps/ui/form/Button';
import { NativeSelect } from '@12-apps/ui/form/NativeSelect';
import { Box } from '@12-apps/ui/layout/Box';
import { useCompact } from '@12-apps/ui/layout/useCompact';
import { Text } from '@12-apps/ui/typography/Text';
import { VisuallyHidden } from '@12-apps/ui/utility/VisuallyHidden';
import { forwardRef, type ComponentRef, type JSX } from 'react';

import type { TenantOption } from './client';
import { WINDOW_HOURS, type WindowHours } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { Segments } from './segments';

export type CopyState = 'idle' | 'copied' | 'failed';

interface HeaderBarProps {
  messages: IntegrationDiagnosticsMessages;
  canCopy: boolean;
  copyState: CopyState;
  /** Absent where nothing can copy (a phone whose host passes no `copyText`): the button is not drawn. */
  onCopy: (() => void) | undefined;
  /**
   * The bar stays on screen at every width, this many px from the top of the scrolling element,
   * so "copy" is one tap from anywhere in a long list or detail.
   */
  stickyTop: number;
}

/** The prototype's top bar: the title and "Copiar p/ suporte". */
export const HeaderBar = forwardRef<ComponentRef<typeof Box>, HeaderBarProps>(function HeaderBar(
  { messages, canCopy, copyState, onCopy, stickyTop },
  ref,
) {
  const label =
    copyState === 'copied' ? messages.copied : copyState === 'failed' ? messages.copyFailed : messages.copyForSupport;
  return (
    <Box
      ref={ref}
      dataTestId="integration-header"
      direction="row"
      align="center"
      gap={1.5}
      px={2}
      py={1.5}
      bg="paper"
      bordered="bottom"
      position="sticky"
      top={`px(${stickyTop})`}
      zIndex={2}
    >
      <Box component="h1" m={0} flex={1} minWidth={0}>
        <Text size="xl" lineHeight={1.6} weight="semibold" align="start">
          {messages.title}
        </Text>
      </Box>
      {onCopy ? (
        <Box direction="row" shrink={0}>
          <Button
            variant="outline"
            size="sm"
            minTapHeight={40}
            color={copyState === 'failed' ? 'danger' : 'primary'}
            disabled={!canCopy}
            onClick={onCopy}
            dataTestId="integration-copy-support"
          >
            {label}
          </Button>
        </Box>
      ) : null}
      {/* Out of the row's flow, so the hidden words take none of its gap. */}
      <Box role="status" position="absolute">
        <VisuallyHidden>{copyState === 'idle' ? '' : label}</VisuallyHidden>
      </Box>
    </Box>
  );
});

interface FilterBarProps {
  messages: IntegrationDiagnosticsMessages;
  hours: WindowHours;
  onHours: (hours: WindowHours) => void;
  tenants: readonly TenantOption[];
  tenantId: string | undefined;
  onTenant: (tenantId: string | undefined) => void;
  integrations: readonly string[];
  integration: string | undefined;
  onIntegration: (integration: string | undefined) => void;
  integrationName: (integration: string) => string;
}

interface FilterProps {
  label: string;
  /** The first option, which filters nothing. */
  all: string;
  options: readonly { value: string; label: string }[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  testId: string;
}

/** One filter: a value too long for a narrow select ends in "…" rather than mid-word (320/390). */
function Filter({ label, all, options, value, onChange, testId }: FilterProps): JSX.Element {
  return (
    <Box flex={1} minWidth={0}>
      <NativeSelect
        aria-label={label}
        size="sm"
        fullWidth
        options={[{ value: '', label: all }, ...options]}
        value={value ?? ''}
        onChange={(next) => onChange(next || undefined)}
        dataTestId={testId}
      />
    </Box>
  );
}

/** The window selector and the filters, on ONE line at every width. */
export function FilterBar(props: FilterBarProps): JSX.Element {
  const { messages } = props;
  const phone = useCompact(600);
  return (
    // Two questions: the window, then the filters. Each keeps its options on one line; at 320 the
    // filters take a line of their own, wide enough to read which select is which.
    // The layer is React Native's, where an open list hangs in the bar and must draw over the
    // failures after it; it stays below the header's.
    <Box direction="row" wrap align="center" gap={1} px={phone ? 1.5 : 2} py={1.25} zIndex={1}>
      <Segments
        label={messages.windowLabel}
        segments={WINDOW_HOURS.map((hours) => ({
          value: String(hours),
          label: messages.windowOption(hours),
          testId: `integration-window-${hours}`,
        }))}
        value={String(props.hours)}
        onChange={(value) => {
          const chosen = WINDOW_HOURS.find((hours) => String(hours) === value);
          if (chosen) props.onHours(chosen);
        }}
      />
      <Box direction="row" gap={1} grow={1} shrink={1} basis={200} minWidth={0}>
        {props.tenants.length > 0 ? (
          <Filter
            label={messages.tenantFilterLabel}
            all={messages.allTenants}
            options={props.tenants.map((tenant) => ({ value: tenant.id, label: tenant.name }))}
            value={props.tenantId}
            onChange={props.onTenant}
            testId="integration-filter-tenant"
          />
        ) : null}
        <Filter
          label={messages.integrationFilterLabel}
          all={messages.allIntegrations}
          options={props.integrations.map((integration) => ({ value: integration, label: props.integrationName(integration) }))}
          value={props.integration}
          onChange={props.onIntegration}
          testId="integration-filter-integration"
        />
      </Box>
    </Box>
  );
}
