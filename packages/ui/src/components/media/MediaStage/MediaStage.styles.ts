import type { CSSProperties } from 'react';

import type { StageFit } from './MediaStage.base';
import { BACKDROP_BLEED, BACKDROP_DOWNSCALE, BACKDROP_FILTER, type StageSize } from './MediaStage.metrics';
import { MEDIA_GROUND } from '../../../tokens/media-ground';

/**
 * The web's drawing, as inline styles: a stage carries no stylesheet of its own.
 *
 * Every length is a percentage of the stage's OWN box or a px measured from it,
 * never the viewport and never a container query: the TV box this exists for runs
 * Chrome 90, which has no `cq*` unit, no `aspect-ratio` and no `inset`.
 */
export const FILL: CSSProperties = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' };

const CENTRED: CSSProperties = { position: 'absolute', left: '50%', top: '50%', pointerEvents: 'none' };

export const stageStyle: CSSProperties = {
  position: 'relative',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  backgroundColor: MEDIA_GROUND,
};

export const backdropBoxStyle: CSSProperties = {
  ...CENTRED,
  width: `${100 / BACKDROP_DOWNSCALE}%`,
  height: `${100 / BACKDROP_DOWNSCALE}%`,
  transform: `translate(-50%, -50%) scale(${BACKDROP_DOWNSCALE * BACKDROP_BLEED})`,
};

export const backdropImageStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  filter: BACKDROP_FILTER,
};

/** A picture in the stage, whole or covering, centred either way. */
export function mediaStyle(fit: StageFit, hidden: boolean): CSSProperties {
  return { ...FILL, display: 'block', objectFit: fit, objectPosition: 'center', visibility: hidden ? 'hidden' : 'visible' };
}

/** The player's frame, centred on the stage. */
export function playerFrameStyle(size: StageSize | null, visible: boolean): CSSProperties {
  return {
    ...CENTRED,
    transform: 'translate(-50%, -50%)',
    border: 0,
    visibility: visible ? 'visible' : 'hidden',
    ...(size ?? { width: '100%', height: '100%' }),
  };
}
