import * as React from 'react';

import type { FilterTriggerProps } from './ContentToolbar.types';
import { filterToggleName } from './FilterTrigger.base';
import { Icon } from '../../../icons/Icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { PT_BR_CONTENT_TOOLBAR_LABELS } from '../../../copy/pt-BR.content-toolbar';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';
import { buttonPalette, quietInk } from '../../form/Button/Button.metrics';
import { Text } from '../../typography/Text/Text.native';
import { Box } from '../Box/Box.native';
import { tooltipHint, tooltipHold, type TooltipHoldRuled } from '../../../platform/tooltip-press';
import { ownWords } from '../../../platform/words-around';

/** The funnel's size, as the web draws it. */
const ICON_PX = 16;
/** The count pill's side and type, as the web's (18px, 11.2px bold). */
const COUNT_PX = 18;
const COUNT_TYPE_PX = 11.2;

/**
 * The native `FilterTrigger`: the labeled "Filtros" toggle, with the funnel
 * and, while filters are on, their count in a pill. Same props as the web's;
 * the panel it opens is the caller's. Every colour goes through a prop
 * (`color`, `bg`), never a style, so Android draws it as iOS does. The pill
 * sits on the brand's solid step, whose ink holds 4.5:1 (white on the
 * platform's indigo read 4.47:1, FUT-9056).
 */
export function FilterTrigger(props: FilterTriggerProps): React.JSX.Element {
  const {
    open,
    onOpenChange,
    hasActiveFilters = false,
    activeCount = 0,
    label = PT_BR_CONTENT_TOOLBAR_LABELS.filters,
    openFiltersLabel,
    closeFiltersLabel,
    'data-testid': testId = 'toggle-filters-btn',
  } = props;
  const theme = useUiTheme();
  const active = activeCount > 0 || hasActiveFilters;
  const color = active ? 'primary' : 'neutral';
  // The funnel takes the label's own ink, as `currentColor` gives it on the web.
  const ink = quietInk(theme, buttonPalette(theme, color));
  return ownWords(
    <Button
      variant="text"
      size="sm"
      color={color}
      active={open}
      data-testid={testId}
      aria-expanded={open}
      aria-label={filterToggleName(open, openFiltersLabel, closeFiltersLabel)}
      onPress={() => onOpenChange(!open)}
      accessibilityHint={tooltipHint(props)}
      {...tooltipHold(props)}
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
          bgStep="solid"
          align="center"
          justify="center"
          testID={`${testId}-count`}
        >
          <Text color="primary" ink="onSolid" size={COUNT_TYPE_PX} weight="bold" lineHeight={1}>
            {activeCount}
          </Text>
        </Box>
      ) : null}
    </Button>
  );
}

(FilterTrigger as TooltipHoldRuled).takesTooltipHold = true;
(FilterTrigger as InlineLevel).inlineLevel = true;
