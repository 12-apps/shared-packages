import type { GroundedTheme } from '../../../tokens/hold-contrast';
import { surfaceAround, type Surfaced, type SurfaceKeys } from '../../../tokens/page-around';

/** `theme` with what is really behind a tint of the brand stated: a Box or a Card around the trigger, else the page. */
export const onWashGround = <T extends GroundedTheme & SurfaceKeys & { pageTheme?: Surfaced }>(theme: T): T => {
  const around = surfaceAround(theme);
  return around ? { ...theme, heldOn: around.grounds } : theme;
};
