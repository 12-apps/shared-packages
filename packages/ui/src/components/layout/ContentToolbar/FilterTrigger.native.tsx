import * as React from 'react';

import type { FilterTriggerProps } from './ContentToolbar.types';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { Icon } from '../../../icons/Icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { PT_BR_UI_LABELS } from '../../../pt-BR.labels';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';
import { buttonPalette, quietInk } from '../../form/Button/Button.metrics';
import { Text } from '../../typography/Text/Text.native';
import { Box } from '../Box/Box.native';

/** The funnel's size, as the web draws it. */
const ICON_PX = 16;
/** The count pill's side and type, as the web's (18px, 11.2px bold). */
const COUNT_PX = 18;
const COUNT_TYPE_PX = 11.2;

/** The toggle's accessible name for its state: the caller's, else the English one. */
const toggleName = (open: boolean, openLabel?: string, closeLabel?: string): string =>
  open
    ? (closeLabel ?? EN_US_UI_LABELS.contentToolbar.closeFilters)
    : (openLabel ?? EN_US_UI_LABELS.contentToolbar.openFilters);

/**
 * The native `FilterTrigger`: the labeled "Filtros" toggle, with the funnel
 * and, while filters are on, their count in a pill. Same props as the web's;
 * the panel it opens is the caller's. Every colour goes through a prop
 * (`color`, `bg`), never a style, so Android draws it as iOS does.
 */
export function FilterTrigger({
  open,
  onOpenChange,
  hasActiveFilters = false,
  activeCount = 0,
  label = PT_BR_UI_LABELS.contentToolbar.filters,
  openFiltersLabel,
  closeFiltersLabel,
  'data-testid': testId = 'toggle-filters-btn',
}: FilterTriggerProps): React.JSX.Element {
  const theme = useUiTheme();
  const active = activeCount > 0 || hasActiveFilters;
  const color = active ? 'primary' : 'neutral';
  // The funnel takes the label's own ink, as `currentColor` gives it on the web.
  const ink = quietInk(theme, buttonPalette(theme, color));
  return (
    <Button
      variant="text"
      size="sm"
      color={color}
      active={open}
      data-testid={testId}
      aria-expanded={open}
      aria-label={toggleName(open, openFiltersLabel, closeFiltersLabel)}
      onPress={() => onOpenChange(!open)}
      icon={<Icon name="FilterList" size={ICON_PX} color={ink} />}
      iconPosition="left"
    >
      {label}
      {activeCount > 0 ? (
        <Box
          ml={0.5}
          px={0.5}
          minWidth={COUNT_PX}
          height={COUNT_PX}
          radius="full"
          bg="primary"
          align="center"
          justify="center"
          testID={`${testId}-count`}
        >
          <Text color="primary" ink="onFill" size={COUNT_TYPE_PX} weight="bold" lineHeight={1}>
            {activeCount}
          </Text>
        </Box>
      ) : null}
    </Button>
  );
}

(FilterTrigger as InlineLevel).inlineLevel = true;
