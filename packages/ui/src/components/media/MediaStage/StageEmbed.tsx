import * as React from 'react';

import { nextSize, playerFrameSize, STAGE_EMBED_TEST_ID, type StageSize } from './MediaStage.metrics';
import { FILL, playerFrameStyle } from './MediaStage.styles';
import type { StageEmbedProps } from './MediaStage.types';
import { spokenAs, stageAttributes } from './stage-attributes';
import { useAttempt, useLatest } from './use-attempt';
import { guardYouTube } from './youtube-player';

/** A provider's video, muted and looping, with none of the provider's own drawing in sight. */
export function StageEmbed(props: StageEmbedProps): React.JSX.Element {
  return <EmbedAttempt key={props.videoId} {...props} />;
}

/** The box's size, read again when it changes. `null` until the first read, and in an engine with no `ResizeObserver`. */
function useBoxSize(ref: React.RefObject<HTMLElement | null>): StageSize | null {
  const [size, setSize] = React.useState<StageSize | null>(null);
  React.useLayoutEffect(() => {
    const element = ref.current;
    if (element === null || typeof ResizeObserver === 'undefined') return undefined;
    const measure = (): void => setSize((old) => nextSize(old, element.clientWidth, element.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

function EmbedAttempt(props: StageEmbedProps): React.JSX.Element {
  const { provider: _provider, videoId, shape, fit, alt = '', stallSeconds, onFail, onShown, ...rest } = props;
  const boxRef = React.useRef<HTMLDivElement>(null);
  const hostRef = React.useRef<HTMLDivElement>(null);
  const size = useBoxSize(boxRef);
  const [shown, setShown] = React.useState(false);
  const { over, fail } = useAttempt(onFail);
  const latest = useLatest({ stallSeconds, onShown });
  React.useLayoutEffect(() => {
    if (hostRef.current === null) return undefined;
    return guardYouTube(hostRef.current, videoId, {
      stallMs: () => latest.current.stallSeconds * 1000,
      onFail: fail,
      onPlaying: (playing) => {
        setShown(playing);
        latest.current.onShown?.(playing);
      },
    });
  }, [videoId, fail, latest]);
  return (
    <div ref={boxRef} style={{ ...FILL, pointerEvents: 'none' }}>
      <div
        ref={hostRef}
        role={alt === '' ? undefined : 'img'}
        {...spokenAs(alt)}
        style={playerFrameStyle(playerFrameSize(size, fit, shape), shown && !over)}
        {...stageAttributes(rest, STAGE_EMBED_TEST_ID)}
      />
    </div>
  );
}
