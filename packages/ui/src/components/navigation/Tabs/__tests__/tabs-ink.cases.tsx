import type * as React from 'react';

import type { Draws } from '../../../../test-utils/__tests__/contrast-grid';
import type { TabItem, TabsBaseProps } from '../Tabs.base';

const VARIANTS = ['default', 'pills', 'underline', 'enclosed'] as const;
/** The tab picked in each colour: every one that carries something of its own, and in the other colour a plain one. */
const PICKED = { primary: ['a', 'c', 'd', 'e'], secondary: ['a'] } as const;

const ITEMS: TabItem[] = [
  { id: 'a', label: 'Picked', content: '', count: { value: 1 }, closable: true },
  { id: 'b', label: 'Idle', content: '', count: { value: 2 }, closable: true },
  { id: 'c', label: 'Warned', content: '', count: { value: 3, tone: 'warning' } },
  { id: 'd', label: 'Alarmed', content: '', count: { value: 4, tone: 'danger' } },
  { id: 'e', label: 'Badged', content: '', badge: 5 },
  { id: 'f', label: 'Off', content: '', disabled: true, count: { value: 6 } },
];

type Strip = TabsBaseProps & { onChange: () => void };

/** A strip with each count, a badge and a close button, in each variant and colour. */
export const tabsDraws = (Tabs: React.ComponentType<Strip>): Draws =>
  Object.fromEntries(
    VARIANTS.flatMap((variant) =>
      (['primary', 'secondary'] as const).flatMap((color) =>
        PICKED[color].map((value) => [`${variant} ${color}, ${value} picked`, <Tabs key={value} closeTabLabel="Close" items={ITEMS} value={value} variant={variant} color={color} onChange={() => undefined} onTabClose={() => undefined} />]),
      ),
    ),
  );
