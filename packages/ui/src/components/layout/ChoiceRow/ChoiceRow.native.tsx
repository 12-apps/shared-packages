import * as React from 'react';
import { View, type ViewStyle } from 'react-native';

import { CHOICE_ROW_GAP, choiceRowMaxWidth, dataAttributes, fitsSideBySide } from './ChoiceRow.metrics';
import type { ChoiceRowProps } from './ChoiceRow.types.native';
import { OptionSlotContext, type OptionSlot } from './option-slot.native';
import { flatChildren } from '../../../platform/flat-children';
import { resolveTestId } from '../../../platform/test-id';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useMeasure } from '../WidthQuery/useMeasure.native';

/** Each measurable option's natural width by its key; `null` until its copy is laid out. */
type NaturalWidths = Readonly<Record<string, number | null>>;

interface Decision {
  /** Both widths are not known yet: the options hold their place, unseen. */
  waiting: boolean;
  stacked: boolean;
  /** Between the columns, in px. */
  gap: number;
}

/**
 * Where the options go. A pair counted as fitting while up to half a px over
 * takes that half px out of the gap, never out of a label, which would lose
 * its end to an ellipsis.
 */
function decide(count: number, room: number | null, widths: (number | null)[], gap: number): Decision {
  if (count !== 2) return { waiting: false, stacked: true, gap };
  const known = widths.filter((width): width is number => width !== null);
  if (!room || known.length < widths.length) return { waiting: true, stacked: false, gap };
  const widest = Math.max(0, ...known);
  if (!fitsSideBySide(widest, gap, room)) return { waiting: false, stacked: true, gap };
  return { waiting: false, stacked: false, gap: Math.max(0, Math.min(gap, room - widest * 2)) };
}

const COLUMN: ViewStyle = { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 };

interface SlotProps {
  name: string;
  wrap: boolean;
  measure: boolean;
  setWidths: React.Dispatch<React.SetStateAction<NaturalWidths>>;
  children: React.ReactNode;
}

/** One option's place in the row: the same view in both layouts, so an option is never remounted. */
function Slot({ name, wrap, measure, setWidths, children }: SlotProps): React.JSX.Element {
  const register = React.useCallback(() => {
    setWidths((widths) => ({ ...widths, [name]: widths[name] ?? null }));
    return () => setWidths(({ [name]: _gone, ...widths }) => widths);
  }, [name, setWidths]);
  const report = React.useCallback(
    (width: number) => setWidths((widths) => (widths[name] === width ? widths : { ...widths, [name]: width })),
    [name, setWidths],
  );
  const slot = React.useMemo<OptionSlot>(() => ({ wrap, measure, register, report }), [wrap, measure, register, report]);
  return (
    <OptionSlotContext.Provider value={slot}>
      <View style={wrap ? undefined : COLUMN}>{children}</View>
    </OptionSlotContext.Provider>
  );
}

/**
 * The native `ChoiceRow`. The row learns its width from `onLayout`, each
 * `Button` or `RowButton` in it reports what it needs on one line
 * (`option-slot.native.tsx`), and two of them sit in equal columns when both
 * fit. Until both are known they are laid out side by side and transparent,
 * in the tree, so nothing jumps and a test finds them.
 */
export const ChoiceRow: React.FC<ChoiceRowProps> = ({ children, label, maxWidth, gap = CHOICE_ROW_GAP, ...others }) => {
  const theme = useUiTheme();
  const { width: room, onLayout } = useMeasure<View>();
  const [widths, setWidths] = React.useState<NaturalWidths>({});
  const options = flatChildren(children);
  const count = options.length;
  if (count === 0) return null;

  // An option the row cannot measure (neither a Button nor a RowButton) registers no width and asks for no room.
  const registered = options.flatMap(({ key }) => (key in widths ? [widths[key] ?? null] : []));
  const space = theme.spacing(gap);
  const { waiting, stacked, gap: columnGap } = decide(count, room, registered, space);
  const data = Object.fromEntries(Object.entries(dataAttributes(others)).map(([name, value]) => [name.slice('data-'.length), value]));

  return (
    <View
      role={label === undefined ? undefined : 'group'}
      aria-label={label}
      testID={resolveTestId(others)}
      onLayout={onLayout}
      {...webData(data)}
      style={{
        width: '100%',
        minWidth: 0,
        maxWidth: choiceRowMaxWidth(count, maxWidth),
        flexDirection: stacked ? 'column' : 'row',
        rowGap: space,
        columnGap,
        opacity: waiting ? 0 : 1,
      }}
    >
      {options.map(({ key, child }) => (
        <Slot key={key} name={key} wrap={stacked} measure={count === 2 && Boolean(room)} setWidths={setWidths}>
          {child}
        </Slot>
      ))}
    </View>
  );
};
