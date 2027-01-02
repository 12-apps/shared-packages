/** The native `Menubar` with a ground of its own reads at the number its theme declares on every surface that paints itself (FUT-8241). */
import { barDraws, FILLED } from './menubar.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { Menubar } from '../Menubar.native';

/** A native spinner is drawn by the platform, which hands the reader no ink: `Menubar.native.test.tsx` reads the one it is given. */
const written = Object.fromEntries(Object.entries(FILLED).filter(([, { loading }]) => !loading));

readsEverywhere(nativeShell, barDraws(Menubar, written));
