/** The native `Stepper` reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { stepperDraws } from './stepper-ink.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { Stepper } from '../Stepper.native';

readsEverywhere(nativeShell, stepperDraws(Stepper));
