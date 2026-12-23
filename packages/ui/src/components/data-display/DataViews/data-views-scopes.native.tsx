/**
 * The scope strip on the native renderer: the web's horizontally scrolling tab
 * list (`data-views-scopes.tsx`), with the same names, counts and test ids.
 * It scrolls rather than collapsing into a select, because the counts are why
 * the tabs exist; a count the server did not send draws no badge at all.
 */
import * as React from 'react';
import { Pressable, ScrollView, type LayoutChangeEvent } from 'react-native';

import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

import { useDataViewsCopy } from './data-views-copy-context';
import { tabLabel, type ScopeConfig } from './data-views-scopes.core';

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
  /** The RESOLVED active scope id (see `resolveScope`). */
  value: string | undefined;
  onChange: (id: string) => void;
  /** Server-supplied per-scope totals. Absent: the tabs draw no numbers. */
  counts?: Record<string, number>;
  testIdPrefix: string;
}

/** The tab's least height in design px: the strip is the first thing a thumb reaches. */
const SCOPE_TAB_MIN_HEIGHT = 44;

/** The count badge; its number is already in the tab's label, so it is not read twice. */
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
    >
      <Text size={11} weight="semibold" color={active ? 'primary' : 'secondary'} ink={active ? 'onFill' : 'main'}>
        {count}
      </Text>
    </Box>
  );
}

/**
 * The strip keeps the chosen tab in view: each tab reports where it sits, and
 * a change of `value` scrolls to the chosen one's start, so a deep link to a
 * late scope lands visible.
 */
function useActiveInView(value: string | undefined): {
  stripRef: React.RefObject<ScrollView | null>;
  place: (id: string) => (event: LayoutChangeEvent) => void;
} {
  const stripRef = React.useRef<ScrollView | null>(null);
  const places = React.useRef(new Map<string, number>());
  const scrollTo = React.useCallback((id: string | undefined) => {
    const x = id === undefined ? undefined : places.current.get(id);
    if (x !== undefined) stripRef.current?.scrollTo?.({ x, animated: false });
  }, []);
  React.useEffect(() => scrollTo(value), [value, scrollTo]);
  const place = (id: string) => (event: LayoutChangeEvent) => {
    places.current.set(id, event.nativeEvent.layout.x);
    if (id === value) scrollTo(id);
  };
  return { stripRef, place };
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
  const { stripRef, place } = useActiveInView(value);
  if (scopes.length === 0) return null;
  const activeIndex = Math.max(
    0,
    scopes.findIndex((scope) => scope.id === value),
  );
  return (
    <Box bordered="bottom" borderColor="divider">
      <ScrollView
        ref={stripRef}
        horizontal
        showsHorizontalScrollIndicator={false}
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
                  <Text size={13} weight={active ? 'semibold' : 'normal'} color={active ? 'primary' : 'secondary'} noWrap>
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
