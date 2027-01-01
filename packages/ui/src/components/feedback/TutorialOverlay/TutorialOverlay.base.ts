import type { TutorialCopy } from '../../../copy';
import { inkOver, LIGHT_TEXT_PRIMARY } from '../../../tokens/ink-over';

/**
 * THE TOUR'S SHAPE, BOTH RENDERERS'. Nothing here imports MUI or React Native:
 * the web step names its target by a CSS selector (`TutorialOverlay.types.ts`),
 * the native one by a `TutorialTarget` key or a ref (`TutorialOverlay.types.native.ts`).
 */

/** The side of the target the card goes on; `auto` picks the one with the most room. */
export type TutorialPosition = 'top' | 'right' | 'bottom' | 'left' | 'auto';

/** A step, less how it names its target. */
export interface TutorialStepBase {
  id: string;
  title: string;
  content: string;
  position?: TutorialPosition;
  action?: {
    label: string;
    onClick: () => void;
  };
  spotlightPadding?: number;
  disableInteraction?: boolean;
  requiresAction?: boolean;
}

/** The props, less the steps' target. */
export interface TutorialOverlayBaseProps {
  /** The tour's four controls. REQUIRED — all four were English literals. */
  copy: TutorialCopy;
  steps: TutorialStepBase[];
  onComplete?: () => void;
  onSkip?: () => void;
  onStepComplete?: (stepId: string) => void;
  /** Delegate navigation to the owner. Remount with the acknowledged initialStep. */
  /** Called when the current card is visible. */
  onShown?: () => void;
  /** Allow a controlled tour to recover if the target unmounts. */
  onTargetLost?: () => void;
  onNavigate?: (index: number) => void;
  initialStep?: number;
  active?: boolean;
  showProgress?: boolean;
  allowKeyboardNavigation?: boolean;
  allowClickThrough?: boolean;
  variant?: 'tooltip' | 'modal' | 'highlight' | 'spotlight';
  allowSkip?: boolean;
  animated?: boolean;
}

type TutorialDefaultedKeys =
  | 'initialStep'
  | 'active'
  | 'showProgress'
  | 'allowKeyboardNavigation'
  | 'allowClickThrough'
  | 'variant'
  | 'allowSkip'
  | 'animated';

export type ResolvedTutorialProps<P extends TutorialOverlayBaseProps> = P &
  Required<Pick<TutorialOverlayBaseProps, TutorialDefaultedKeys>>;

const TUTORIAL_DEFAULTS: Required<Pick<TutorialOverlayBaseProps, TutorialDefaultedKeys>> = {
  initialStep: 0,
  active: true,
  showProgress: true,
  allowKeyboardNavigation: true,
  allowClickThrough: false,
  variant: 'tooltip',
  allowSkip: false,
  animated: true,
};

/**
 * Strips explicitly-undefined props before the merge, so `prop={undefined}` still
 * falls back to the default exactly as a destructuring default would. Applied as
 * a merge rather than destructuring defaults, which would otherwise put eight
 * branches into the component's own complexity budget.
 */
export const resolveTutorialProps = <P extends TutorialOverlayBaseProps>(props: P): ResolvedTutorialProps<P> =>
  ({
    ...TUTORIAL_DEFAULTS,
    ...(Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)) as Partial<P>),
  }) as ResolvedTutorialProps<P>;

/** The variants that dim the page, and the ones that also ring the target. */
export const ringsTheTarget = (variant: TutorialOverlayBaseProps['variant']): boolean =>
  variant === 'spotlight' || variant === 'highlight';
export const dimsThePage = (variant: TutorialOverlayBaseProps['variant']): boolean =>
  variant === 'modal' || ringsTheTarget(variant);

/**
 * The ink "Finalizar" writes in over its celebration fill, on both renderers:
 * of the product's two inks, the one that reads best over every stop
 * (`inkOver`). Over the default mint that is the dark ink, about 13:1; white
 * there was 1.3:1.
 */
export const finishInk = (stops: readonly string[]): string => inkOver(stops, LIGHT_TEXT_PRIMARY);
