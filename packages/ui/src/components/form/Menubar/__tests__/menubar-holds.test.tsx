/** A control of the library's own hung on the web `Menubar` is calculated on the bar, not on the page around it (FUT-8241). */
import { barDraws, HOLDING, readsAsWellAsAlone } from './menubar.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { Button } from '../../Button/Button';
import { Menubar, MenubarGroup } from '../Menubar';

readsEverywhere(
  webShell,
  barDraws(
    Menubar,
    // The paper bar keeps its paper on a fill: what it holds reads there as on the page.
    { ...HOLDING, 'default neutral': {} },
    <>
      <Button variant="gradient" color="neutral">Gradient</Button>
      <MenubarGroup label="Group" items={[]} />
    </>,
  ),
);

readsAsWellAsAlone(
  webShell,
  Menubar,
  <>
    <Button variant="outline">Outline</Button>
    <Button variant="ghost" color="danger">Ghost</Button>
  </>,
);
