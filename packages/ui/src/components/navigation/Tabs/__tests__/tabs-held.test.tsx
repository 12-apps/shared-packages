/** The web `Tabs` under a press and under the keyboard's focus: MUI's ripple takes no label or close glyph under the theme's number (FUT-8234). */
import { readsWhileHeld } from '../../../../test-utils/__tests__/held-paint';
import { Tabs } from '../Tabs';
import type { TabItem, TabsVariant } from '../Tabs.base';

const VARIANTS = ['default', 'pills', 'underline', 'enclosed'] as const;
const ITEMS: TabItem[] = [
  { id: 'a', label: 'Picked', content: '', closable: true },
  { id: 'b', label: 'Idle', content: '', closable: true },
];
const strip = (variant: TabsVariant): React.ReactElement => (
  <Tabs closeTabLabel="Close" items={ITEMS} value="a" variant={variant} onChange={() => undefined} onTabClose={() => undefined} />
);

readsWhileHeld(Object.fromEntries(VARIANTS.map((variant) => [variant, strip(variant)])));
