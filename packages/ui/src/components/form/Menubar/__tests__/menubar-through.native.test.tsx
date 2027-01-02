/** The native `Menubar` that lets what lies around it through, and its group, read at the number its theme declares on every surface that paints itself (FUT-8241). */
import { barDraws, SEE_THROUGH } from './menubar.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { Card } from '../../../layout/Card/Card.native';
import { Menubar, MenubarGroup } from '../Menubar.native';

/** A native spinner is drawn by the platform, which hands the reader no ink: `Menubar.native.test.tsx` reads the one it is given. */
const written = Object.fromEntries(Object.entries(SEE_THROUGH).filter(([, { loading }]) => !loading));

const act = (): void => undefined;

readsEverywhere(nativeShell, {
  ...barDraws(Menubar, written),
  'glass in a clickable card': (
    <Card interactive onPress={act}>
      <Menubar ariaLabel="Glass" items={[{ id: 'help', label: 'Help' }]} logo="Logo" variant="glass" glass glow />
    </Card>
  ),
  group: <MenubarGroup label="Group" items={[]} />,
});
