import * as React from 'react';
import type { View } from 'react-native';

import {
  filterOptions,
  isClearDisabled,
  triggerText,
  type MultiSelectDropdownProps,
} from './MultiSelectDropdown.base';
import { MULTI_SELECT } from './MultiSelectDropdown.metrics';
import { MultiSelectMenu } from './MultiSelectMenu.native';
import { InlineTrigger, PillTrigger, StackedTrigger } from './MultiSelectTriggers.native';
import { useHeldPillFace } from './useHeldPillFace';
import { EN_US_CONTENT_TOOLBAR_LABELS } from '../../../copy/en-US.content-toolbar';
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
  allLabel = EN_US_CONTENT_TOOLBAR_LABELS.all,
  clearLabel,
  clearText,
  extraOptionsHeading,
  extraOptions,
  searchable,
  searchPlaceholder = EN_US_CONTENT_TOOLBAR_LABELS.search,
  noResultsLabel = EN_US_CONTENT_TOOLBAR_LABELS.noResults,
  layout = 'inline',
  namesSelection,
  holdsStill = namesSelection,
  'data-testid': testId,
  onOpenChange,
}: MultiSelectDropdownProps<TValue>): React.JSX.Element {
  const anchorRef = React.useRef<View>(null);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const { triggerLabel, names } = triggerText({ label, options, selected, allLabel, namesSelection });
  const still = holdsStill === true && layout === 'pill';
  const { pillFace, holdFace, releaseFace } = useHeldPillFace(label, still, { selectedCount: selected.size, names });
  const show = (): void => {
    setOpen(true);
    holdFace();
    onOpenChange?.(true);
  };
  // Reset the query each time the menu closes so it reopens showing everything.
  const close = (): void => {
    setOpen(false);
    releaseFace();
    setQuery('');
    onOpenChange?.(false);
  };
  const trigger = { label, triggerLabel, open, onOpen: show, anchorRef, testId };

  const renderTrigger = (): React.JSX.Element => {
    if (layout === 'stacked') return <StackedTrigger {...trigger} />;
    if (layout === 'pill')
      return <PillTrigger {...trigger} {...pillFace} onClear={onClear} clearLabel={clearLabel} />;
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
        staysPut={still}
        testId={testId}
      />
    </>
  );
}

(MultiSelectDropdown as InlineLevel).inlineLevel = ({ layout }) => layout === 'pill';
