import * as React from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { enterSide, type ToastPosition } from './toast-host.base';
import { HOSTED_TOAST_LAYER, TOAST_LAYER } from './toast-host.layer.native';
import { TOAST_HOST } from './toast-host.metrics';
import { useKeyboardOverlapInWindow } from '../../../platform/keyboard-overlap.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Portal } from '../../utility/Portal/Portal.native';
import { CutByModalContext } from '../../utility/Portal/portal-store.native';

/**
 * WHERE RAISED TOASTS ARE DRAWN. Internal: `feedback/Toast` and
 * `feedback/Sonner` draw their toasts in it; it is in no entry file.
 *
 * It is drawn where it is written, so a container goes in the screen's ROOT
 * view, beside the `ScrollView`. Never a React Native `Modal`: a modal takes
 * every touch under it and the Android back button with them, and a toast is
 * not something to answer before going on. The layer fills that view and lets
 * every touch through; only a toast itself is pressed.
 *
 * In a modal of this library, which cuts what is drawn past its content, it goes
 * by itself to the modal's own portal host: at the edge of the window, as on the
 * web, over a notice and under an open list.
 */
export interface ToastHostProps {
  position: ToastPosition;
  /** Between two toasts, in px. */
  gap?: number;
  testID?: string;
  children?: React.ReactNode;
}

type Insets = React.ContextType<typeof SafeAreaInsetsContext>;

/** How the stack is aligned: across a phone, on the position's own side where there is room for sides. */
function alignment(position: ToastPosition, compact: boolean): ViewStyle['alignItems'] {
  if (compact) return 'stretch';
  if (position.endsWith('center')) return 'center';
  return position.endsWith('left') ? 'flex-start' : 'flex-end';
}

/**
 * The stack at its edge, clear of the notch on every side and never taller than
 * the room between them, so what scrolls in it scrolls. At the bottom the
 * keyboard's overlap already contains the home indicator's inset, so the stack
 * clears the larger of the two and never both.
 */
function stackStyle(position: ToastPosition, compact: boolean, insets: Insets, overlap: number): ViewStyle {
  const room = (inset: number | undefined): number => TOAST_HOST.padding + (inset ?? 0);
  const sides: ViewStyle = {
    alignItems: alignment(position, compact),
    paddingLeft: room(insets?.left),
    paddingRight: room(insets?.right),
    paddingTop: room(insets?.top),
    paddingBottom: room(Math.max(insets?.bottom ?? 0, overlap)),
  };
  return position.startsWith('bottom')
    ? { ...sides, bottom: 0, flexDirection: 'column-reverse' }
    : { ...sides, top: 0, flexDirection: 'column' };
}

const EnterContext = React.createContext<{ from: 'left' | 'right'; still: boolean }>({
  from: 'right',
  still: true,
});

export function ToastHost({ position, gap = TOAST_HOST.gap, testID, children }: ToastHostProps): React.JSX.Element {
  const theme = useUiTheme();
  const insets = React.useContext(SafeAreaInsetsContext);
  // The root view may start under a header, so the layer is measured in the window.
  const { overlap, onLayout, ref } = useKeyboardOverlapInWindow();
  const compact = useWindowDimensions().width < theme.breakpoints.sm;
  const still = useReducedMotion();
  const cut = React.useContext(CutByModalContext);
  const from = enterSide(position);
  const enter = React.useMemo(() => ({ from, still }), [from, still]);

  const layer = (
    <View ref={ref} style={cut ? styles.hosted : styles.layer} onLayout={onLayout}>
      <View testID={testID} style={[styles.stack, stackStyle(position, compact, insets, overlap), { gap }]}>
        <OverlayScope>
          <EnterContext.Provider value={enter}>{children}</EnterContext.Provider>
        </OverlayScope>
      </View>
    </View>
  );
  return cut ? <Portal>{layer}</Portal> : layer;
}

/** MUI's `easeOut`, the curve its `Slide` enters on. */
const EASE_OUT = Easing.bezier(0, 0, 0.2, 1);

/**
 * One toast in the host. It slides in from its side once, when it is raised,
 * and stands still from the first frame under reduced motion. Like the web's it
 * leaves with no motion, so one going away never holds back one coming in.
 */
export function ToastHostItem({ testID, children }: { testID?: string; children: React.ReactNode }): React.JSX.Element {
  const { from, still } = React.useContext(EnterContext);
  const { width } = useWindowDimensions();
  const [progress] = React.useState(() => new Animated.Value(still ? 1 : 0));

  React.useEffect(() => {
    if (still) {
      progress.setValue(1);
      return undefined;
    }
    const slide = Animated.timing(progress, {
      toValue: 1,
      duration: TOAST_HOST.slideMs,
      easing: EASE_OUT,
      useNativeDriver: Platform.OS !== 'web',
    });
    slide.start();
    return () => slide.stop();
  }, [still, progress]);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [from === 'left' ? -width : width, 0],
  });

  return (
    <Animated.View testID={testID} style={[styles.item, { transform: [{ translateX }] }]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: TOAST_LAYER,
  hosted: HOSTED_TOAST_LAYER,
  stack: { position: 'absolute', left: 0, right: 0, maxHeight: '100%', pointerEvents: 'box-none' },
  item: { maxWidth: '100%', pointerEvents: 'auto' },
});
