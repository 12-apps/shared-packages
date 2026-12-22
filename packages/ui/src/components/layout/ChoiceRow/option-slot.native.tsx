import * as React from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent, type PressableProps, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';

/**
 * WHAT A `ChoiceRow` TELLS THE OPTION INSIDE IT, NATIVE ONLY.
 *
 * Yoga has no `max-content`, and a device cannot ask a laid-out button how wide
 * it would be on one line. So the option draws a copy of its own content beside
 * itself, clipped to nothing, whose layout is that width. `Button` and
 * `RowButton` read this context; outside a row it is `null` and they are
 * exactly what they were.
 */
export interface OptionSlot {
  /** The option has the whole row, so its label may take a second line. */
  wrap: boolean;
  /** The row needs this option's natural width: draw the copy. */
  measure: boolean;
  /** The option can be measured; returns the undo. */
  register: () => () => void;
  /** The option's width with its content on one line. */
  report: (width: number) => void;
}

export const OptionSlotContext = React.createContext<OptionSlot | null>(null);

/** The row's slot the component stands in, or `null` outside a `ChoiceRow`. */
export const useOptionSlot = (): OptionSlot | null => React.useContext(OptionSlotContext);

/** What a copy must not carry: an id found twice, a ref, a handler, the focus. */
const LIVE_PROP = /^(on[A-Z].*|testID|dataTestId|data-testid|id|nativeID|ref|autoFocus)$/;

/**
 * `node` with every live prop off it and off the elements it holds, in its
 * props or its children. An array keeps its shape, and an element in it with no
 * key takes its position's: a conditional child that goes away leaves its
 * `null` in place, so the copy loses that one and keeps the others mounted.
 */
export function inertCopy(node: React.ReactNode, position?: number): React.ReactNode {
  if (Array.isArray(node)) return node.map((child: React.ReactNode, index) => inertCopy(child, index));
  if (!React.isValidElement<Record<string, unknown>>(node)) return node;
  const kept = Object.fromEntries(
    Object.entries(node.props)
      .filter(([name]) => !LIVE_PROP.test(name))
      .map(([name, value]) => [name, inertCopy(value as React.ReactNode)]),
  );
  // Never `null`: React would write it as the key "null", one key for every sibling.
  const key = node.key ?? (position === undefined ? undefined : `.${position}`);
  return React.createElement(node.type, { ...kept, key });
}

/**
 * The option's hidden copy: its box and content on one line, on a canvas wide
 * enough for any label, in a view of no size. It takes no room, no press and no
 * focus, and a screen reader does not see it. Its layout changes with the
 * label, the icon and the system font, though the option's own frame does not.
 */
function OptionCopy({ slot, style, children }: { slot: OptionSlot; style: StyleProp<ViewStyle>; children: React.ReactNode }): React.JSX.Element | null {
  const { register, report, measure } = slot;
  React.useLayoutEffect(() => register(), [register]);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => report(event.nativeEvent.layout.width), [report]);
  if (!measure) return null;
  return (
    <View aria-hidden style={styles.clip}>
      <View style={styles.canvas}>
        <OptionSlotContext.Provider value={null}>
          <View onLayout={onLayout} style={[style, styles.natural]}>
            {inertCopy(children)}
          </View>
        </OptionSlotContext.Provider>
      </View>
    </View>
  );
}

interface OptionPressableProps extends Omit<PressableProps, 'style'> {
  style: (state: PressableStateCallbackType) => StyleProp<ViewStyle>;
  /** What the option holds that gives it its width. */
  copy: React.ReactNode;
}

/**
 * The `Pressable` of a component that can be an option. Outside a `ChoiceRow`
 * it is that `Pressable` and nothing else; inside one it fills its slot, over
 * whatever width it names, and draws its copy beside it.
 */
export const OptionPressable = React.forwardRef<View, OptionPressableProps>(({ copy, style, ...props }, ref) => {
  const slot = useOptionSlot();
  if (!slot) return <Pressable ref={ref} style={style} {...props} />;
  return (
    <>
      <Pressable ref={ref} style={(state) => [style(state), styles.fill]} {...props} />
      <OptionCopy slot={slot} style={style({ pressed: false } as PressableStateCallbackType)}>
        {copy}
      </OptionCopy>
    </>
  );
});

OptionPressable.displayName = 'OptionPressable';

const styles = StyleSheet.create({
  fill: { alignSelf: 'stretch', flexGrow: 1, width: 'auto' },
  clip: { position: 'absolute', top: 0, left: 0, width: 0, height: 0, overflow: 'hidden', opacity: 0, pointerEvents: 'none' },
  canvas: { position: 'absolute', top: 0, left: 0, width: 10000, flexDirection: 'row', alignItems: 'flex-start' },
  natural: { width: 'auto', alignSelf: 'flex-start', flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
});
