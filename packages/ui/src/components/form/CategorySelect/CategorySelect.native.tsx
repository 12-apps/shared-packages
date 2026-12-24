import * as React from 'react';
import { useWindowDimensions, type View } from 'react-native';

import { buildCategoryGroups, removeChip, summarizeSelection } from './category-tree';
import { CategoryPanelBody } from './CategoryPanelBody.native';
import { CategoryMultiFoot, CategorySingleFoot } from './CategoryPanelFoot.native';
import { CategoryPanelHead, CategoryPinnedTray } from './CategoryPanelHead.native';
import { CategoryPanelList } from './CategoryPanelList.native';
import { CategoryPanelSurface } from './CategoryPanelSurface.native';
import { METRICS } from './CategorySelect.metrics';
import { appliedIds, draftChanged, resolveConfig, singleLabel } from './CategorySelect.model';
import type { CategorySelectProps } from './CategorySelect.types.native';
import { CategoryTrigger, shownText } from './CategoryTrigger.native';
import { useCategoryCommit, type CategoryActions } from './useCategoryCommit';
import { useCategorySelect, type CategorySelectState } from './useCategorySelect';
import { controlHandle } from '../../../platform/control-handle.native';
import type { KeepsTouch } from '../../../platform/control-press';
import { useFocusOnShow } from '../../../platform/focus-on-show.native';
import { focusOn } from '../../../platform/focus.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { readsValue, type NoPressRuled } from '../../../platform/takes-no-press';
import { FormControl, FormLabel, FormMessage } from '../Form/Form.native';
import { tooltipHold, type TooltipHoldRuled } from '../../../platform/tooltip-press';

interface PanelProps {
  props: CategorySelectProps;
  state: CategorySelectState;
  actions: CategoryActions;
  sheet: boolean;
  focus: ReturnType<typeof useFocusOnShow>;
  safeBottom: number;
}

/** The search and the footer stay whole; in a short room what is between them gives way. */
function CategoryPanel({ props, state, actions, sheet, focus, safeBottom }: PanelProps): React.JSX.Element {
  const { copy } = props;
  const { single, loading, showCounts, allowParentSelection, dataTestId } = resolveConfig(props);
  const { allGroups, draft, setDraft, setQuery } = state;
  const chips = React.useMemo(() => summarizeSelection(allGroups, draft), [allGroups, draft]);
  // The × goes with the query, and a browser would leave the focus nowhere.
  const clearQuery = (): void => {
    setQuery('');
    focus.fieldRef.current?.focus();
  };
  const foot = { sheet, safeBottom, dataTestId, copy };
  return (
    <>
      <CategoryPanelHead
        state={state}
        single={single}
        sheet={sheet}
        fieldRef={focus.fieldRef}
        autoFocus={focus.autoFocus}
        onClearQuery={clearQuery}
        dataTestId={dataTestId}
        copy={copy}
      />
      <CategoryPanelBody
        sheet={sheet}
        dataTestId={dataTestId}
        tray={
          single || loading || chips.length === 0 ? null : (
            <CategoryPinnedTray
              chips={chips}
              onRemove={(chipId) => setDraft(removeChip(allGroups, chipId, draft))}
              dataTestId={dataTestId}
              copy={copy}
            />
          )
        }
      >
        <CategoryPanelList
          copy={copy}
          state={state}
          actions={actions}
          sheet={sheet}
          single={single}
          loading={loading}
          showCounts={showCounts}
          allowParentSelection={allowParentSelection}
          onClearQuery={clearQuery}
          onCreateCategory={props.onCreateCategory}
          dataTestId={dataTestId}
        />
      </CategoryPanelBody>
      {single ? (
        <CategorySingleFoot {...foot} onCancel={actions.cancel} />
      ) : (
        <CategoryMultiFoot
          {...foot}
          count={draft.size}
          changed={draftChanged(draft, appliedIds(props))}
          onClear={() => setDraft(new Set())}
          onApply={actions.commit}
        />
      )}
    </>
  );
}

/**
 * Gives the focus back to the trigger once the panel is gone: while it is up,
 * react-native-web's focus trap takes back any focus that leaves it.
 */
function useTriggerFocusBack(open: boolean, trigger: React.RefObject<View | null>): void {
  const wasOpen = React.useRef(false);
  React.useEffect(() => {
    if (wasOpen.current && !open) focusOn(trigger.current);
    wasOpen.current = open;
  }, [open, trigger]);
}

/** What the closed field shows: the picked label in single-select, a count in multi. */
function selectionOf(props: CategorySelectProps): { selectionLabel: string | undefined; count: number } {
  if (props.mode !== 'single') return { selectionLabel: undefined, count: appliedIds(props).length };
  return { selectionLabel: singleLabel(buildCategoryGroups(props.options), props.value), count: 0 };
}

/**
 * THE NATIVE `CategorySelect`, behind the web's API: a trigger that opens a
 * searchable tree, as a bottom sheet in a window narrower than
 * {@link METRICS.sheetBreakpoint} and as a panel beside the trigger from it.
 *
 * `multi` marks into a draft that reaches `onChange` on Apply alone; `single`
 * commits the row that is pressed. Every way out but those two (Back, Escape, a
 * press outside, Cancel) leaves the value as it was.
 */
export function CategorySelect(props: CategorySelectProps): React.JSX.Element {
  const { options, label, copy } = props;
  // An empty string is no error, as on the web.
  const error = props.error || undefined;
  const { single, placeholder, disabled, fullWidth, allowParentSelection, clearable, dataTestId } = resolveConfig(props);
  const sheet = useWindowDimensions().width < METRICS.sheetBreakpoint;
  const insets = useOptionalSafeAreaInsets();
  const applied = appliedIds(props);
  const state = useCategorySelect({ options, selected: applied });
  const actions = useCategoryCommit({ props, state, single, allowParentSelection });
  const triggerRef = React.useRef<View>(null);
  React.useImperativeHandle(props.inputRef, () => controlHandle(() => (disabled ? null : triggerRef.current)), [disabled]);
  const focus = useFocusOnShow(state.open, true);
  const errorId = React.useId();
  useTriggerFocusBack(state.open, triggerRef);

  const clear = (): void => {
    actions.clearSelection();
    // The × goes with the selection, so its focus goes to the trigger.
    focusOn(triggerRef.current);
  };

  return (
    <FormControl fullWidth={fullWidth}>
      {label ? <FormLabel error={error !== undefined}>{label}</FormLabel> : null}
      <CategoryTrigger
        {...selectionOf(props)}
        name={label || undefined}
        placeholder={placeholder}
        error={error}
        errorId={errorId}
        open={state.open}
        disabled={disabled}
        fullWidth={fullWidth}
        size={props.size}
        onOpen={state.openPanel}
        onClear={clearable && applied.length > 0 ? clear : undefined}
        triggerRef={triggerRef}
        hold={tooltipHold(props)}
        dataTestId={dataTestId}
        copy={copy}
      />
      <CategoryPanelSurface
        open={state.open}
        sheet={sheet}
        anchor={triggerRef}
        label={label || placeholder}
        onClose={actions.cancel}
        onShow={focus.onShow}
        dataTestId={dataTestId}
      >
        {(overlap) => (
          <CategoryPanel
            props={props}
            state={state}
            actions={actions}
            sheet={sheet}
            focus={focus}
            // The keyboard stands on the system's strip, so under it there is none.
            safeBottom={sheet && overlap === 0 ? insets.bottom : 0}
          />
        )}
      </CategoryPanelSurface>
      {error === undefined ? null : (
        <FormMessage error id={errorId} dataTestId={`${dataTestId}-message`}>
          {error}
        </FormMessage>
      )}
    </FormControl>
  );
}

(CategorySelect as TooltipHoldRuled).takesTooltipHold = true;
(CategorySelect as InlineLevel).inlineLevel = false;
(CategorySelect as KeepsTouch).keepsItsTouch = true;
(CategorySelect as NoPressRuled<CategorySelectProps>).readsWhenOffAs = (props) =>
  readsValue(shownText({ ...selectionOf(props), placeholder: resolveConfig(props).placeholder, copy: props.copy }));
