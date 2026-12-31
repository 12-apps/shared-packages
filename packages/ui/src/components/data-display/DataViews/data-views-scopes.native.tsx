/**
 * The scope strip on the native renderer: the web's horizontally scrolling tab
 * list (`data-views-scopes.tsx`), with the same names, counts and test ids.
 * It scrolls rather than collapsing into a select, because the counts are why
 * the tabs exist; a count the server did not send draws no badge at all.
 */
import * as React from 'react';
import {
  Pressable,
  ScrollView,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

import { useDataViewsCopy } from './data-views-copy-context';
import { activeTabIndex, tabLabel, type ScopeConfig } from './data-views-scopes.core';
import { ownWords } from '../../../platform/words-around';

export {
  assertNoScopePillOverlap,
  resolveScope,
  useScopeConfigChecks,
  warnScopesNeedServer,
  type ScopeConfig,
} from './data-views-scopes.core';

/** Props of {@link DataViewsScopeTabs}: the web's. */
export interface DataViewsScopeTabsProps {
  scopes: ScopeConfig[];
  /** The RESOLVED active scope id (see `resolveScope`); `null` lights no tab. */
  value: string | null | undefined;
  onChange: (id: string) => void;
  /** Server-supplied per-scope totals. Absent: the tabs draw no numbers. */
  counts?: Record<string, number>;
  testIdPrefix: string;
}

/** The tab's least height in design px: the strip is the first thing a thumb reaches. */
const SCOPE_TAB_MIN_HEIGHT = 44;

/**
 * The count badge; its number is already in the tab's label, so it is not read
 * twice. The active one sits on the brand's solid step, whose ink holds 4.5:1
 * (white on the platform's indigo read 4.47:1, FUT-9036).
 */
function ScopeCount({ count, active, testID }: { count: number; active: boolean; testID: string }): React.JSX.Element {
  return (
    <Box
      testID={testID}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      ml={0.75}
      px={0.75}
      radius="full"
      bg={active ? 'primary' : 'selected'}
      bgStep="solid"
    >
      <Text size={11} weight="semibold" color={active ? 'primary' : 'secondary'} ink={active ? 'onSolid' : 'main'}>
        {count}
      </Text>
    </Box>
  );
}

/** Where a tab sits in the strip's content, in px. */
interface TabBox {
  x: number;
  width: number;
}

/**
 * The offset that brings `tab` into a window of `viewport` px that starts at
 * `offset`, by its NEAREST edge, as the web's `scrollIntoView({ inline:
 * 'nearest' })`; `undefined` when the tab is already whole in view, so a tap
 * on a visible tab never moves the strip under the finger.
 */
export function nearestScrollOffset(tab: TabBox, offset: number, viewport: number): number | undefined {
  if (tab.x < offset) return tab.x;
  if (tab.x + tab.width > offset + viewport) return Math.max(0, tab.x + tab.width - viewport);
  return undefined;
}

/**
 * The strip keeps the chosen tab in view: each tab reports where it sits, the
 * strip its width and offset, and a change of `value` scrolls only when the
 * chosen tab is out of view, to its nearest edge, so a deep link to a late
 * scope lands visible and a tap on a visible tab moves nothing.
 */
function useActiveInView(value: string | null | undefined): {
  stripRef: React.RefObject<ScrollView | null>;
  place: (id: string) => (event: LayoutChangeEvent) => void;
  measureStrip: (event: LayoutChangeEvent) => void;
  trackOffset: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
} {
  const stripRef = React.useRef<ScrollView | null>(null);
  const places = React.useRef(new Map<string, TabBox>());
  const viewport = React.useRef(0);
  const offset = React.useRef(0);
  const reveal = React.useCallback((id: string | null | undefined) => {
    const tab = id === undefined || id === null ? undefined : places.current.get(id);
    if (tab === undefined || viewport.current === 0) return;
    const x = nearestScrollOffset(tab, offset.current, viewport.current);
    if (x === undefined) return;
    offset.current = x;
    stripRef.current?.scrollTo?.({ x, animated: false });
  }, []);
  React.useEffect(() => reveal(value), [value, reveal]);
  const place = (id: string) => (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    places.current.set(id, { x, width });
    if (id === value) reveal(id);
  };
  const measureStrip = (event: LayoutChangeEvent): void => {
    viewport.current = event.nativeEvent.layout.width;
    reveal(value);
  };
  const trackOffset = (event: NativeSyntheticEvent<NativeScrollEvent>): void => {
    offset.current = event.nativeEvent.contentOffset.x;
  };
  return { stripRef, place, measureStrip, trackOffset };
}

/**
 * The scope strip: one row of tabs under the toolbar that scrolls sideways,
 * the chosen one underlined in the accent. Nothing at all without scopes, so a
 * page that declares none gains no empty row.
 */
export function DataViewsScopeTabs({
  scopes,
  value,
  onChange,
  counts,
  testIdPrefix,
}: DataViewsScopeTabsProps): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  const theme = useUiTheme();
  const { stripRef, place, measureStrip, trackOffset } = useActiveInView(value);
  if (scopes.length === 0) return null;
  const activeIndex = activeTabIndex(scopes, value);
  return ownWords(
    <Box bordered="bottom" borderColor="divider">
      <ScrollView
        ref={stripRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={measureStrip}
        onScroll={trackOffset}
        scrollEventThrottle={16}
        role="tablist"
        aria-label={copy.filters.scopesLabel}
        testID={`${testIdPrefix}-scopes`}
      >
        <Box direction="row" align="stretch" gap={0.5} px={2}>
          {scopes.map((scope, index) => {
            const active = index === activeIndex;
            const count = counts?.[scope.id];
            return (
              <Pressable
                key={scope.id}
                role="tab"
                id={`${testIdPrefix}-scope-tab-${scope.id}`}
                aria-selected={active}
                accessibilityState={{ selected: active }}
                aria-label={tabLabel(scope.label, count)}
                testID={`${testIdPrefix}-scope-${scope.id}`}
                onPress={() => onChange(scope.id)}
                onLayout={place(scope.id)}
              >
                <Box
                  direction="row"
                  align="center"
                  minHeight={SCOPE_TAB_MIN_HEIGHT * theme.density.factor}
                  px={1.5}
                  py={1}
                  bordered="bottom"
                  borderWidth={2}
                  borderColor={active ? 'primary' : 'transparent'}
                >
                  <Text size={13} weight={active ? 'semibold' : 'normal'} color={active ? 'primary' : 'secondary'} ink="onPage" noWrap>
                    {scope.label}
                  </Text>
                  {count === undefined ? null : (
                    <ScopeCount count={count} active={active} testID={`${testIdPrefix}-scope-count-${scope.id}`} />
                  )}
                </Box>
              </Pressable>
            );
          })}
        </Box>
      </ScrollView>
    </Box>
  );
}
(DataViewsScopeTabs as InlineLevel).inlineLevel = false;
