import * as React from 'react';

import { shapeOf, STAGE_IMAGE_TEST_ID } from './MediaStage.metrics';
import { backdropBoxStyle, backdropImageStyle, mediaStyle } from './MediaStage.styles';
import type { StageImageProps } from './MediaStage.types';
import { pageSight } from './screen-sight';
import { stageAttributes } from './stage-attributes';
import { createStallClock } from './stall-clock';
import { useAttempt, useLatest } from './use-attempt';

/** A still that fills its stage, or the blurred ground behind one. */
export function StageImage(props: StageImageProps): React.JSX.Element {
  return <ImageAttempt key={props.src} {...props} />;
}

/** What an image already says before anything could listen to it: a server-rendered page's may have loaded, or failed. */
function settledBefore(image: HTMLImageElement): 'loaded' | 'failed' | null {
  if (!image.complete) return null;
  return image.naturalWidth > 0 ? 'loaded' : 'failed';
}

/** One source's load: its first word, an error or a stall, and whether it is over. */
function useImageLoad({ src, stallSeconds, onLoad, onFail }: StageImageProps) {
  const ref = React.useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = React.useState(false);
  const { over, fail } = useAttempt(onFail);
  const latest = useLatest({ onLoad, stallSeconds });
  const succeed = React.useCallback(() => {
    setLoaded(true);
    latest.current.onLoad?.(shapeOf(ref.current?.naturalWidth ?? 0, ref.current?.naturalHeight ?? 0));
  }, [latest]);

  const waiting = !loaded && !over;
  React.useLayoutEffect(() => {
    if (!waiting || ref.current === null) return undefined;
    const before = src === '' ? 'failed' : settledBefore(ref.current);
    if (before === 'failed') fail('error');
    if (before === 'loaded') succeed();
    if (before !== null) return undefined;
    const clock = createStallClock(pageSight, () => (latest.current.stallSeconds ?? 0) * 1000, () => fail('stall'));
    clock.arm();
    return clock.dispose;
  }, [waiting, src, fail, succeed, latest]);
  return { ref, over, fail, succeed };
}

function ImageAttempt(props: StageImageProps): React.JSX.Element {
  const { src, fit, alt, hidden, treatment = 'plain', stallSeconds: _stall, onLoad: _load, onFail: _fail, ...rest } = props;
  const { ref, over, fail, succeed } = useImageLoad(props);

  const unseen = hidden === true || over;
  const attributes = stageAttributes(rest, STAGE_IMAGE_TEST_ID);
  const picture = { ref, src: over ? undefined : src || undefined, draggable: false, onLoad: succeed, onError: () => fail('error') };
  if (treatment === 'plain') return <img {...picture} alt={alt ?? ''} aria-hidden={alt ? undefined : true} style={mediaStyle(fit, unseen)} {...attributes} />;
  return (
    <div {...attributes} aria-hidden="true" style={{ ...backdropBoxStyle, visibility: unseen ? 'hidden' : 'visible' }}>
      <img {...picture} alt="" style={backdropImageStyle} />
    </div>
  );
}
