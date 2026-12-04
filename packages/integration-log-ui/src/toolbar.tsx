import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { forwardRef, type JSX } from 'react';

import type { TenantOption } from './client';
import { WINDOW_HOURS, type WindowHours } from './format';
import type { IntegrationDiagnosticsMessages } from './messages';
import { BUTTON_FOCUS_RING, SEGMENT_SX, SELECT_FIELD_SX } from './segmented';

/** Read out by screen readers, never drawn (a number in `sx` would mean 100%). */
const VISUALLY_HIDDEN = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const;

export type CopyState = 'idle' | 'copied' | 'failed';

interface HeaderBarProps {
  messages: IntegrationDiagnosticsMessages;
  canCopy: boolean;
  copyState: CopyState;
  onCopy: () => void;
  /**
   * The bar stays on screen at every width, this many px from the top of the scrolling element,
   * so "copy" is one tap from anywhere in a long list or detail.
   */
  stickyTop: number;
}

/** The prototype's top bar: the title and "Copiar p/ suporte". */
export const HeaderBar = forwardRef<HTMLDivElement, HeaderBarProps>(function HeaderBar(
  { messages, canCopy, copyState, onCopy, stickyTop },
  ref,
) {
  const label =
    copyState === 'copied' ? messages.copied : copyState === 'failed' ? messages.copyFailed : messages.copyForSupport;
  return (
    <Box
      ref={ref}
      data-testid="integration-header"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        px: 2,
        py: 1.5,
        bgcolor: 'background.paper',
        borderBottom: 1,
        borderColor: 'divider',
        position: 'sticky',
        top: `${stickyTop}px`,
        zIndex: 2,
      }}
    >
      <Typography component="h1" variant="h6" fontWeight={600} sx={{ flex: 1, minWidth: 0 }}>
        {messages.title}
      </Typography>
      <Button
        variant="outlined"
        color={copyState === 'failed' ? 'error' : 'primary'}
        disabled={!canCopy}
        onClick={onCopy}
        sx={{ flex: 'none', minHeight: 40, textTransform: 'none', ...BUTTON_FOCUS_RING }}
        data-testid="integration-copy-support"
      >
        {label}
      </Button>
      <Box component="span" role="status" sx={VISUALLY_HIDDEN}>
        {copyState === 'idle' ? '' : label}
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

/** A value too long for a narrow select ends in "…" rather than mid-word (320/390). */
const SELECT_SX = {
  ...SELECT_FIELD_SX,
  '& select': { ...SELECT_FIELD_SX['& select'], overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  flex: 1,
  minWidth: 0,
  bgcolor: 'background.paper',
} as const;

/** The window selector and the filters, on ONE line at every width. */
export function FilterBar(props: FilterBarProps): JSX.Element {
  const { messages } = props;
  return (
    // Two questions: the window, then the filters. Each keeps its options on one line; at 320 the
    // filters take a line of their own, wide enough to read which select is which.
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, px: { xs: 1.5, sm: 2 }, py: 1.25 }}>
      <ToggleButtonGroup
        exclusive
        size="small"
        color="primary"
        value={props.hours}
        onChange={(_event, value: WindowHours | null) => {
          if (value) props.onHours(value);
        }}
        aria-label={messages.windowLabel}
        sx={{ flex: 'none', bgcolor: 'background.paper', '& .MuiToggleButton-root': SEGMENT_SX }}
      >
        {WINDOW_HOURS.map((hours) => (
          <ToggleButton key={hours} value={hours} data-testid={`integration-window-${hours}`}>
            {messages.windowOption(hours)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Box sx={{ display: 'flex', gap: 1, flex: '1 1 200px', minWidth: 0 }}>
        {props.tenants.length > 0 ? (
          <Select
            native
            size="small"
            value={props.tenantId ?? ''}
            onChange={(event) => props.onTenant(event.target.value || undefined)}
            inputProps={{ 'aria-label': messages.tenantFilterLabel, 'data-testid': 'integration-filter-tenant' }}
            sx={SELECT_SX}
          >
            <option value="">{messages.allTenants}</option>
            {props.tenants.map((tenant) => (
              <option key={tenant.id} value={tenant.id}>
                {tenant.name}
              </option>
            ))}
          </Select>
        ) : null}
        <Select
          native
          size="small"
          value={props.integration ?? ''}
          onChange={(event) => props.onIntegration(event.target.value || undefined)}
          inputProps={{ 'aria-label': messages.integrationFilterLabel, 'data-testid': 'integration-filter-integration' }}
          sx={SELECT_SX}
        >
          <option value="">{messages.allIntegrations}</option>
          {props.integrations.map((integration) => (
            <option key={integration} value={integration}>
              {props.integrationName(integration)}
            </option>
          ))}
        </Select>
      </Box>
    </Box>
  );
}
