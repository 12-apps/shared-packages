/**
 * A range filter as a PILL in the inline filter bar, on the native renderer
 * (the web's is `data-views-range-pill.tsx`), and the same range on the panel.
 *
 * The pill's label carries the applied window and its tone the state: the
 * field's edge at rest, the brand when applied, the danger ink when the window
 * is inverted (applied, and matching nothing). The ✕ is a button BESIDE the
 * trigger at its left end, as on every native pill (`PillTrigger`): a screen
 * reader reaches both, and a tap on it opens nothing.
 *
 * Bounds commit on change and the popover stays open, so "De" and then "Até"
 * are set without re-opening it. Closing it (an outside tap, Android's back)
 * commits nothing more: the popover's content unmounts, and a half-typed draft
 * with it.
 */
import * as React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useDataViewsCopy } from './data-views-copy-context';
import { RangePresets } from './data-views-preset-chips.native';
import { RangeBounds } from './data-views-range-bounds.native';
import { presetsFor } from './data-views-range-presets';
import { RangeSummary } from './data-views-range-summary.native';
import { isRangeInverted, isRangeSet, numericRange, rangeChipLabel } from './data-views-range-values';
import { useHeldRange } from './data-views-held-range';
import { useStillAnchor } from './data-views-still-anchor.native';
import type { RangeFieldConfig, RangeValue } from './data-views-types';
import { Icon } from '../../../icons/Icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useBreakpointDown, useBreakpointUp } from '../../../provider/use-breakpoint.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import { Box } from '../../layout/Box/Box.native';
import { MULTI_SELECT } from '../../layout/ContentToolbar/MultiSelectDropdown.metrics';
import { TableFilter, TableFilterContext } from '../../layout/TableFilter/index.native';
import { Text } from '../../typography/Text/Text.native';
import { Popover } from '../Popover/index.native';
import { POPOVER_BORDER } from '../Popover/Popover.metrics';

/** The popover's width: one month and the boxes (the web's 400 from `sm`), or two months side by side. */
const ONE_MONTH_WIDTH = 400;
const TWO_MONTHS_WIDTH = 680;
/** The body inside the two-month paper: all of it but the paper's border. */
const TWO_MONTHS_CONTENT = TWO_MONTHS_WIDTH - 2 * POPOVER_BORDER.width;

const styles = StyleSheet.create({ trigger: { flexShrink: 1, minWidth: 0 } });

type Tone = 'rest' | 'active' | 'inverted';

/** The pill's state, as the web's trigger draws it. */
const toneOf = (value: RangeValue): Tone => (isRangeInverted(value) ? 'inverted' : isRangeSet(value) ? 'active' : 'rest');

const EDGE = { rest: 'field', active: 'primary', inverted: 'danger' } as const;
/**
 * An icon's ink: the body's own (the icon default) unless the window is inverted. The label keeps the
 * body ink even then: the danger hue on the raised night paper reads 3.2:1, under AA for text, and the
 * edge and the icons (3:1 for a graphic) carry the state (FUT-7935 F13).
 */
const iconInk = (tone: Tone): { color?: 'danger' } => (tone === 'inverted' ? { color: 'danger' } : {});

/** One end of the pill: its outlined face, pressed or not. */
function PillFace({
  tone,
  pressed,
  children,
}: {
  tone: Tone;
  pressed: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Box
      direction="row"
      align="center"
      gap={0.5}
      minHeight={fieldHeightPx(theme.fieldHeight)}
      px={1.5}
      radius="field"
      bordered
      borderColor={EDGE[tone]}
      bg={tone === 'rest' ? (pressed ? 'hover' : 'paper') : 'selected'}
    >
      {children}
    </Box>
  );
}

/** The pill itself: the ✕ beside the trigger once a window is applied, and the trigger the popover hangs from. */
function PillTriggerRow<T extends Record<string, unknown>>({
  field,
  value,
  onChange,
  anchorRef,
  open,
  spoken,
  onOpen,
  testId,
}: {
  field: RangeFieldConfig<T>;
  value: RangeValue;
  onChange: (range: RangeValue) => void;
  anchorRef: React.RefObject<View | null>;
  open: boolean;
  /** The accessible name, where it is not the text. */
  spoken: string | undefined;
  onOpen: () => void;
  testId: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const tone = toneOf(value);
  const { fontSize, chevron, clear } = MULTI_SELECT.pill;
  return (
    <Box direction="row" align="center" gap={0.5} maxWidth="100%">
      {tone !== 'rest' ? (
        <Pressable
          role="button"
          aria-label={copy.filters.clearRange(field.label)}
          testID={`${testId}-clear-inline`}
          onPress={() => onChange({})}
        >
          {({ pressed }) => (
            <PillFace tone={tone} pressed={pressed}>
              <Icon name="Close" size={clear} {...iconInk(tone)} />
            </PillFace>
          )}
        </Pressable>
      ) : null}
      <View ref={anchorRef} collapsable={false} style={styles.trigger}>
        <Pressable
          role="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={spoken}
          accessibilityState={{ expanded: open }}
          testID={testId}
          onPress={onOpen}
        >
          {({ pressed }) => (
            <PillFace tone={tone} pressed={pressed}>
              {/* The applied bounds, in the label: a pill reading only "Valor" hides what narrows the list. */}
              <Text size={fontSize} weight="semibold" color="neutral" noWrap testID={`${testId}-label`}>
                {tone === 'rest' ? field.label : rangeChipLabel(field, value)}
              </Text>
              <Icon name="KeyboardArrowDown" size={chevron} {...iconInk(tone)} />
            </PillFace>
          )}
        </Pressable>
      </View>
    </Box>
  );
}

/** Props of {@link RangePill}: the web's. */
export interface RangePillProps<T extends Record<string, unknown>> {
  field: RangeFieldConfig<T>;
  value: RangeValue;
  onChange: (range: RangeValue) => void;
  /** So a measured toolbar can hold still while this is open. */
  onOpenChange?: (open: boolean) => void;
  /** The bar has a bound pill (`hasBoundPill`): this one keeps its text while open. */
  holdsStill?: boolean;
  testIdPrefix: string;
}

export function RangePill<T extends Record<string, unknown>>({
  field,
  value,
  onChange,
  onOpenChange,
  holdsStill,
  testIdPrefix,
}: RangePillProps<T>): React.JSX.Element {
  const anchorRef = React.useRef<View>(null);
  const still = useStillAnchor();
  const { drawn, spoken, hold, release } = useHeldRange(field, value, holdsStill);
  const testId = `${testIdPrefix}-range-${field.id}`;
  // Two months from `md` up, where the popover has the room; one below it.
  const calendarMonths = useBreakpointUp('md') ? 2 : 1;
  const phone = useBreakpointDown('sm');
  const twoMonths = field.kind === 'day' && calendarMonths === 2;
  return (
    <>
      <PillTriggerRow
        field={field}
        value={drawn}
        spoken={spoken}
        onChange={onChange}
        anchorRef={anchorRef}
        open={still.anchor != null}
        onOpen={() => {
          if (!anchorRef.current) return;
          still.open(anchorRef.current);
          hold();
          onOpenChange?.(true);
        }}
        testId={testId}
      />
      <Popover
        {...still.popoverProps}
        onClose={() => {
          still.close();
          release();
          onOpenChange?.(false);
        }}
        maxWidth={twoMonths ? TWO_MONTHS_WIDTH : ONE_MONTH_WIDTH}
        aria-label={field.label}
        dataTestId={`${testId}-popover`}
      >
        {/* Two months need the paper's whole width: a paper that hugs its content would stack them (FUT-7935 F11). */}
        <Box p={phone ? 1 : 2} width={twoMonths ? TWO_MONTHS_CONTENT : undefined} testID={`${testId}-popover-body`}>
          <RangeBounds
            field={field}
            value={value}
            onChange={onChange}
            testId={testId}
            calendarMonths={calendarMonths}
            calendarBleed={phone}
            summaryOnHint
          />
          <RangeSummary field={field} value={value} onClear={() => onChange({})} testId={testId} />
        </Box>
      </Popover>
    </>
  );
}
(RangePill as InlineLevel).inlineLevel = true;

/** Props of {@link PanelRangeField}: the web's. */
export interface PanelRangeFieldProps<T extends Record<string, unknown>> {
  field: RangeFieldConfig<T>;
  value: RangeValue;
  onChange: (range: RangeValue) => void;
  testId: string;
}

/**
 * One range on the slide-in panel (and the narrow-screen sheet): the panel's
 * own numeric control, or, for a day range, the pill's `De`/`Até` pair.
 */
export function PanelRangeField<T extends Record<string, unknown>>({
  field,
  value,
  onChange,
  testId,
}: PanelRangeFieldProps<T>): React.JSX.Element {
  const copy = useDataViewsCopy();
  // The panel stays mounted while closed; its calendar does not. Outside a `TableFilter` the pair is on screen.
  const panel = React.useContext(TableFilterContext);
  if (field.kind === 'day') {
    return (
      <Box gap={1}>
        <Text size={12} weight="medium" color="secondary">
          {field.label}
        </Text>
        <RangeBounds
          field={field}
          value={value}
          onChange={onChange}
          testId={testId}
          showCalendar={panel ? panel.open : true}
        />
      </Box>
    );
  }
  return (
    <Box gap={1}>
      <TableFilter.RangeField
        label={field.label}
        unit={field.unit}
        value={numericRange(value)}
        onChange={(range) => onChange(range)}
        testId={testId}
      />
      {/* Below the numeric control, unlike the pill's popover: this one renders its own label. */}
      <RangePresets presets={presetsFor(field, copy)} value={value} onChange={onChange} testId={testId} />
    </Box>
  );
}
(PanelRangeField as InlineLevel).inlineLevel = false;
