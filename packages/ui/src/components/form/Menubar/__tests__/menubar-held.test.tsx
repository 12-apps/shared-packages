/** The web `Menubar` under a press and under the keyboard's focus: a ring, and no ripple that takes a word under the theme's number (FUT-8241). */
import { barDraws, FILLED, SEE_THROUGH } from './menubar.cases';
import { readsWhileHeld } from '../../../../test-utils/__tests__/held-paint';
import { Menubar, MenubarGroup } from '../Menubar';

readsWhileHeld({ ...barDraws(Menubar, { ...FILLED, ...SEE_THROUGH }), group: <MenubarGroup label="Group" items={[]} /> });
