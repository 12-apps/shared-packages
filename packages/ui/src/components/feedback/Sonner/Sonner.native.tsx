import * as React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { SonnerBaseProps, SonnerPromiseOptions, SonnerType } from './Sonner.base';
import {
  sonnerLifetime,
  sonnerShortcuts,
  toSonnerItem,
  trackPromiseWithToasts,
  visibleSonners,
} from './Sonner.core';
import { createSonnerInstance } from './Sonner.instance';
import { moreStyle, moreTextStyle } from './Sonner.look.native';
import type { SonnerContextType, SonnerItem, SonnerProps, SonnerProviderProps } from './Sonner.types.native';
import { SonnerToast } from './SonnerToast.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { seenThrough, type InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useCompact } from '../../layout/useCompact/useCompact.native';
import { useToastClocks } from '../toast-host/toast-clocks';
import { TOAST_HOST } from '../toast-host/toast-host.metrics';
import { ToastHost, ToastHostItem } from '../toast-host/ToastHost.native';

const SonnerContext = React.createContext<SonnerContextType | null>(null);

const globalSonner = createSonnerInstance<Partial<SonnerProps>>();

/** The imperative api: raises in the mounted provider, from anywhere. */
export const toast: SonnerContextType = globalSonner.toast;

/** The longest a timer holds. Past it (`Infinity` too) a timer fires at once instead of late. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** The toast's time limit, `null` for one that stays until it is dismissed. */
function lifetimeOf(item: SonnerItem): number | null {
  const lifetime = sonnerLifetime(item);
  return lifetime !== null && lifetime > LONGEST_TIMER_MS ? null : lifetime;
}

/** Tells each toast's `onClose` once that it left, however it left. */
function useOnClose(toasts: SonnerItem[]): void {
  const shown = React.useRef<SonnerItem[]>([]);
  React.useEffect(() => {
    const kept = new Set(toasts.map((item) => item.id));
    const gone = shown.current.filter((item) => !kept.has(item.id));
    shown.current = toasts;
    gone.forEach((item) => item.onClose?.(item.id));
  }, [toasts]);
}

/**
 * Mount it ONCE, around the app or in the screen's root view: the toasts are
 * drawn in the view it is written in, over what it wraps.
 */
export function SonnerProvider({ children, dismissLabel, hiddenCountLabel }: SonnerProviderProps): React.JSX.Element {
  const [toasts, setToasts] = React.useState<SonnerItem[]>([]);
  const raised = React.useRef(0);

  const dismiss = React.useCallback((id?: string) => {
    setToasts((prev) => (id === undefined ? [] : prev.filter((item) => item.id !== id)));
  }, []);

  const raise = React.useCallback((props: SonnerBaseProps, type: SonnerType): string => {
    raised.current += 1;
    const item = toSonnerItem(props, `sonner-${raised.current}`, type);
    setToasts((prev) => [...prev, item]);
    return item.id;
  }, []);

  const context = React.useMemo<SonnerContextType>(() => {
    const shortcuts = sonnerShortcuts<Partial<SonnerProps>>(dismissLabel, raise);
    return {
      ...shortcuts,
      dismiss,
      promise: <T,>(promise: Promise<T>, options: SonnerPromiseOptions<T>): Promise<T> =>
        trackPromiseWithToasts(promise, options, { ...shortcuts, dismiss }),
    };
  }, [dismissLabel, raise, dismiss]);

  useToastClocks(toasts, lifetimeOf, dismiss);
  useOnClose(toasts);
  globalSonner.useRegisterGlobalToast(context);

  return (
    <SonnerContext.Provider value={context}>
      {children}
      <SonnerStack toasts={toasts} dismiss={dismiss} hiddenCountLabel={hiddenCountLabel} />
    </SonnerContext.Provider>
  );
}

/** The provider under its other name, as on the web. */
export const Toaster = SonnerProvider;
(SonnerProvider as InlineLevel).inlineLevel = seenThrough;

export function useSonner(): SonnerContextType {
  const context = React.useContext(SonnerContext);
  if (!context) {
    throw new Error('useSonner must be used within a SonnerProvider');
  }
  return context;
}

/**
 * The newest toasts, in the native toast host. The host is there with no toast
 * up too, because it learns of the keyboard only when the keyboard moves.
 */
function SonnerStack({ toasts, dismiss, hiddenCountLabel = EN_US_UI_LABELS.sonner.hiddenCount }: {
  toasts: SonnerItem[];
  dismiss: (id: string) => void;
  hiddenCountLabel?: (hiddenCount: number) => string;
}): React.JSX.Element {
  const { visible, hiddenCount } = visibleSonners(toasts);
  const newest = visible.at(-1);

  const handleDismiss = (item: SonnerItem): void => {
    item.onDismiss?.(item.id);
    dismiss(item.id);
  };

  return (
    <ToastHost position="top-right" testID="sonner">
      {newest ? (
        <SonnerScroll newest={newest.id}>
          {hiddenCount > 0 ? <MoreLine text={hiddenCountLabel(hiddenCount)} /> : null}
          {visible.map((item) => (
            <ToastHostItem key={item.id} testID={`${item.id}-item`}>
              {/* With no time limit it always has a way out: a toast may cover the screen
                  only because it leaves or can be sent away (ADR 0128). */}
              <SonnerToast
                toast={item}
                closable={lifetimeOf(item) === null || item.closable !== false}
                onDismiss={handleDismiss}
              />
            </ToastHostItem>
          ))}
        </SonnerScroll>
      ) : null}
    </ToastHost>
  );
}

/** Scrolls when the toasts are taller than the room for them, and starts at the newest, the last one. */
function SonnerScroll({ newest, children }: { newest: string; children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  const compact = useCompact(theme.breakpoints.sm);
  const scroll = React.useRef<ScrollView>(null);
  const shown = React.useRef<string | null>(null);

  const showNewest = (): void => {
    if (shown.current === newest) return;
    shown.current = newest;
    scroll.current?.scrollToEnd({ animated: false });
  };

  return (
    <ScrollView
      ref={scroll}
      testID="sonner-scroll"
      style={styles.scroll}
      contentContainerStyle={[styles.toasts, { alignItems: compact ? 'stretch' : 'flex-end' }]}
      keyboardShouldPersistTaps="always"
      alwaysBounceVertical={false}
      onContentSizeChange={showNewest}
    >
      {children}
    </ScrollView>
  );
}

function MoreLine({ text }: { text: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID="sonner-more" style={[styles.more, moreStyle(theme)]}>
      <Text style={moreTextStyle(theme)}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // A `ScrollView` clips at its own edge: it reaches over the host's margin, so a toast's shadow is drawn whole.
  scroll: { flexGrow: 0, flexShrink: 1, margin: -TOAST_HOST.padding, pointerEvents: 'box-none' },
  toasts: { padding: TOAST_HOST.padding, gap: TOAST_HOST.gap, pointerEvents: 'box-none' },
  more: { alignSelf: 'stretch' },
});
