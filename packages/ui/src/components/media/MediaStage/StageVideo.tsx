import * as React from 'react';

import { STAGE_VIDEO_TEST_ID } from './MediaStage.metrics';
import { mediaStyle } from './MediaStage.styles';
import type { StageVideoProps } from './MediaStage.types';
import { spokenAs, stageAttributes } from './stage-attributes';
import { useAttempt, useLatest } from './use-attempt';
import { guardVideo } from './video-guard';

/** A muted, looping video with no controls. It plays from its mount to its unmount and lets go of its decoder. */
export function StageVideo(props: StageVideoProps): React.JSX.Element {
  return <VideoAttempt key={props.src} {...props} />;
}

/**
 * The guard starts and is released in a LAYOUT effect, so on a new source the old
 * guard is gone before the new one's first paint and before any timer of the old
 * one can fire.
 */
function VideoAttempt({ src, poster, fit, alt = '', stallSeconds, onFail, ...rest }: StageVideoProps): React.JSX.Element {
  const ref = React.useRef<HTMLVideoElement>(null);
  const { over, fail } = useAttempt(onFail);
  const seconds = useLatest(stallSeconds);
  React.useLayoutEffect(() => {
    if (ref.current === null) return undefined;
    return guardVideo(ref.current, src, { stallMs: () => seconds.current * 1000, onFail: fail });
  }, [src, fail, seconds]);
  return (
    <video
      ref={ref}
      poster={poster}
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      {...spokenAs(alt)}
      style={mediaStyle(fit, over && poster === undefined)}
      {...stageAttributes(rest, STAGE_VIDEO_TEST_ID)}
    />
  );
}
