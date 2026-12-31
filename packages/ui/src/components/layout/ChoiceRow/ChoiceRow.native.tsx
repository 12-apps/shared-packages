import * as React from 'react';
import { View, type ViewStyle } from 'react-native';

import { CHOICE_ROW_GAP, choiceColumns, choiceRowMaxWidth, dataAttributes, drawnOrder, layoutName } from './ChoiceRow.metrics';
import type { ChoiceRowProps } from './ChoiceRow.types.native';
import { decide } from './decide.native';
import { OptionSlotContext, type OptionSlot } from './option-slot.native';
import { flatChildren } from '../../../platform/flat-children';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useMeasure } from '../WidthQuery/useMeasure.native';

/** Each measurable option's natural width by its key; `null` until its copy is laid out. */
type NaturalWidths = Readonly<Record<string, number | null>>;

const COLUMN: ViewStyle = { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 };
/** An option as wide as its own label: any but the main one, on a `mainFirst` line. */
const HUG: ViewStyle = { flexGrow: 0, flexShrink: 0 };

interface SlotProps {
  name: string;
  wrap: boolean;
  /** On the line, as wide as its label rather than a column. */
  hugs: boolean;
  measure: boolean;
  setWidths: React.Dispatch<React.SetStateAction<NaturalWidths>>;
  children: React.ReactNode;
}

/** One option's place in the row: the same view in both layouts, so an option is never remounted. */
function Slot({ name, wrap, hugs, measure, setWidths, children }: SlotProps): React.JSX.Element {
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
      <View style={wrap ? undefined : hugs ? HUG : COLUMN}>{children}</View>
    </OptionSlotContext.Provider>
  );
}

/**
 * The native `ChoiceRow`. The row learns its width from `onLayout`, each
 * `Button` or `RowButton` in it reports what it needs on one line
 * (`option-slot.native.tsx`), and two of them, or more under
 * `oneLineWhenAllFit`, sit in equal columns when all fit; under `mainFirst`,
 * each at its own width and the main one over the rest. Until all are known
 * they are laid out side by side and transparent, in the tree, so nothing jumps
 * and a test finds them.
 */
export const ChoiceRow: React.FC<ChoiceRowProps> = ({ children, label, oneLineWhenAllFit, mainFirst = false, maxWidth, gap = CHOICE_ROW_GAP, ...others }) => {
  const theme = useUiTheme();
  const { width: room, onLayout } = useMeasure<View>();
  const [widths, setWidths] = React.useState<NaturalWidths>({});
  const options = flatChildren(children);
  const count = options.length;
  if (count === 0) return null;

  // An option the row cannot measure (neither a Button nor a RowButton) registers no width and asks for no room.
  const registered = options.flatMap(({ key }) => (key in widths ? [widths[key] ?? null] : []));
  const space = theme.spacing(gap);
  const columns = choiceColumns(count, oneLineWhenAllFit || mainFirst);
  const layout = columns > 1 ? decide(room, registered, space, columns, mainFirst) : 'stacked';
  const stacked = layout === 'stacked';
  const data = Object.fromEntries(Object.entries({ ...dataAttributes(others), ...layoutName(mainFirst, stacked) }).map(([name, value]) => [name.slice('data-'.length), value]));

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
        maxWidth: choiceRowMaxWidth(count, maxWidth, columns),
        flexDirection: stacked ? 'column' : 'row',
        rowGap: space,
        columnGap: space,
        opacity: layout === null ? 0 : 1,
      }}
    >
      {drawnOrder(options, mainFirst && !stacked).map(({ key, child }) => (
        <Slot key={key} name={key} wrap={stacked} hugs={mainFirst && key !== options[0]?.key} measure={columns > 1 && Boolean(room)} setWidths={setWidths}>
          {child}
        </Slot>
      ))}
    </View>
  );
};

(ChoiceRow as InlineLevel).inlineLevel = ({ children }) => flatChildren(children as React.ReactNode).length === 0;
