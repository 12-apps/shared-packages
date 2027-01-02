/** The web `Menubar` reads at the number its theme declares on every surface that paints itself (FUT-8241). */
import { barDraws, FILLED, SEE_THROUGH } from './menubar.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { Card } from '../../../layout/Card/Card';
import { Menubar, MenubarGroup } from '../Menubar';

const act = (): void => undefined;
const inCard = (look: 'glass' | 'transparent') => (
  <Card interactive onClick={act}>
    <Menubar ariaLabel={look} items={[{ id: 'help', label: 'Help' }]} logo="Logo" sticky glow blur {...(look === 'glass' ? { variant: 'glass', glass: true } : { transparent: true })} />
  </Card>
);

readsEverywhere(webShell, {
  ...barDraws(Menubar, { ...FILLED, ...SEE_THROUGH }),
  'glass in a clickable card': inCard('glass'),
  'transparent in a clickable card': inCard('transparent'),
  group: <MenubarGroup label="Group" items={[]} />,
});
