import * as React from 'react';
import type { View } from 'react-native';

import {
  buildTriggerLabel,
  filterOptions,
  isClearDisabled,
  pillNames,
  selectionNames,
  type MultiSelectDropdownProps,
} from './MultiSelectDropdown.base';
import { MULTI_SELECT } from './MultiSelectDropdown.metrics';
import { MultiSelectMenu } from './MultiSelectMenu.native';
import { InlineTrigger, PillTrigger, StackedTrigger } from './MultiSelectTriggers.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * The native `MultiSelectDropdown`: a trigger and, over it, a checkbox menu
 * that stays open while options are toggled. Same props as the web's.
 */
export function MultiSelectDropdown<TValue extends string = string>({
  label,
  options,
  selected,
  onToggle,
  onClear,
  allLabel = EN_US_UI_LABELS.contentToolbar.all,
  clearLabel,
  clearText,
  extraOptionsHeading,
  extraOptions,
  searchable,
  searchPlaceholder = EN_US_UI_LABELS.contentToolbar.search,
  noResultsLabel = EN_US_UI_LABELS.contentToolbar.noResults,
  layout = 'inline',
  namesSelection = false,
  'data-testid': testId,
  onOpenChange,
}: MultiSelectDropdownProps<TValue>): React.JSX.Element {
  const anchorRef = React.useRef<View>(null);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const show = (): void => {
    setOpen(true);
    onOpenChange?.(true);
  };
  // Reset the query each time the menu closes so it reopens showing everything.
  const close = (): void => {
    setOpen(false);
    setQuery('');
    onOpenChange?.(false);
  };
  const naming = namesSelection && selected.size > 0;
  const trigger = {
    label,
    triggerLabel: naming ? selectionNames(selected, options) : buildTriggerLabel(selected, options, allLabel),
    open,
    onOpen: show,
    anchorRef,
    testId,
  };

  const renderTrigger = (): React.JSX.Element => {
    if (layout === 'stacked') return <StackedTrigger {...trigger} />;
    if (layout === 'pill')
      return (
        <PillTrigger
          {...trigger}
          selectedCount={selected.size}
          names={naming ? pillNames(label, selected, options) : undefined}
          onClear={onClear}
          clearLabel={clearLabel}
        />
      );
    return <InlineTrigger {...trigger} />;
  };

  return (
    <>
      {renderTrigger()}
      <MultiSelectMenu
        anchorRef={anchorRef}
        open={open}
        close={close}
        label={label}
        options={filterOptions(options, query)}
        selected={selected}
        onToggle={onToggle}
        extraOptions={extraOptions}
        extraOptionsHeading={extraOptionsHeading}
        clearText={clearText}
        clearDisabled={isClearDisabled(selected, extraOptions)}
        onClear={onClear}
        showSearch={searchable ?? options.length > MULTI_SELECT.autoSearchAbove}
        query={query}
        onQueryChange={setQuery}
        searchPlaceholder={searchPlaceholder}
        noResultsLabel={noResultsLabel}
        matchAnchorWidth={layout === 'stacked'}
        testId={testId}
      />
    </>
  );
}

(MultiSelectDropdown as InlineLevel).inlineLevel = ({ layout }) => layout === 'pill';
