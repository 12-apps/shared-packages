/**
 * One tap floor (FUT-9016, after FUT-8990), on native: the Colunas tab's move
 * arrows and the row's disclosure chevron reach the shared tap floor through a
 * `hitSlop` worked out by `tapReach` from what each one draws, never a 6 or a
 * 10 of their own. The floor is moved to 52 here, so a slop that went back to
 * a literal fails; the arrows' reach also follows the theme's spacing unit,
 * which their padding is drawn with.
 */
import { render } from '@testing-library/react';
import * as React from 'react';
import type { PressableProps, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { PT_BR_DATA_VIEWS_COPY } from '../../../../pt-BR.data-display';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { DiscloseSlot } from '../base-list-card-slots.native';
import { DataViewsCopyProvider } from '../data-views-copy-context';
import { ColumnsTab } from '../data-views-core.native';

/** What each `Pressable` was last given: react-native-web drops `hitSlop` from the DOM. */
const pressables = vi.hoisted(() => new Map<string, PressableProps>());

vi.mock('../../../../platform/tap-reach', () => ({
  TAP_FLOOR_PX: 52,
  tapReach: (size: number): number => Math.max(0, Math.ceil((52 - size) / 2)),
}));

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Pressable = forwardRef<View, PressableProps>(function Pressable(props, ref) {
    const name = props.testID ?? props['aria-label'];
    if (name) pressables.set(name, props);
    return createElement(native.Pressable, { ...props, ref });
  });
  return { ...native, Pressable };
});

const copy = PT_BR_DATA_VIEWS_COPY;
/** The arrow's glyph, drawn in `p={0.75}` on each side. */
const ARROW_GLYPH = 16;

function renderColumns(spacingUnit?: number): void {
  render(
    <UiProvider theme={spacingUnit === undefined ? undefined : { spacingUnit }}>
      <DataViewsCopyProvider copy={copy}>
        <ColumnsTab
          columns={[{ id: 'name', label: 'Nome' }]}
          order={['name']}
          visibleColumns={['name']}
          onToggle={() => undefined}
          onReorder={() => undefined}
          onShowAll={() => undefined}
          onReset={() => undefined}
          testIdPrefix="dv"
        />
      </DataViewsCopyProvider>
    </UiProvider>,
  );
}

const slopOf = (name: string): number => Number(pressables.get(name)?.hitSlop);

describe('DataViews Colunas tab (native): the move arrows follow the shared tap floor', () => {
  it('reaches the floor from the 28 px box the default theme draws', () => {
    renderColumns();
    for (const label of [copy.columns.moveUp('Nome'), copy.columns.moveDown('Nome')]) {
      expect(slopOf(label)).toBe(12);
      expect(ARROW_GLYPH + 2 * 6 + 2 * slopOf(label)).toBe(52);
    }
  });

  it('reaches the floor from a smaller box when the spacing unit shrinks', () => {
    renderColumns(4);
    // 0.75 of a 4 px unit is 3 px each side: a 22 px box, 15 px short of the floor on each side.
    expect(slopOf(copy.columns.moveUp('Nome'))).toBe(15);
    expect(ARROW_GLYPH + 2 * 3 + 2 * slopOf(copy.columns.moveUp('Nome'))).toBe(52);
  });
});

describe('DataViews row chevron (native): the disclosure follows the shared tap floor', () => {
  it('reaches the floor from its 20 px glyph', () => {
    render(
      <UiProvider>
        <DataViewsCopyProvider copy={copy}>
          <DiscloseSlot expanded={false} onToggle={() => undefined} controls="body" testId="dv-disclose" />
        </DataViewsCopyProvider>
      </UiProvider>,
    );
    expect(slopOf('dv-disclose')).toBe(16);
    expect(20 + 2 * slopOf('dv-disclose')).toBe(52);
  });
});
