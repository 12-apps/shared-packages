import * as React from 'react';
import { View } from 'react-native';
import type { WebView } from 'react-native-webview';

import { callScript, readWord, VIDEO_WORDS, videoPage, type VideoWord } from './MediaStage.pages.native';
import { STAGE_VIDEO_TEST_ID } from './MediaStage.metrics';
import type { StageFailReason } from './MediaStage.base';
import type { StageVideoProps } from './MediaStage.types.native';
import { PageView, usePageTurn } from './PageView.native';
import { appSight } from './screen-sight.native';
import { FILL, sightStyle, spokenAs } from './stage-view.native';
import { createStallClock, type StallClock } from './stall-clock';
import { useAttempt, useLatest } from './use-attempt';
import { refusalOf } from './video-refusal';
import { resolveTestId } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';

/** The web's `StageVideo` on a device: the same element, in a page of `react-native-webview`. */
export function StageVideo(props: StageVideoProps): React.JSX.Element {
  return <VideoAttempt key={props.src} {...props} />;
}

(StageVideo as InlineLevel).inlineLevel = false;

/** The reason a word of the page ends the attempt for, or `null` when it does not. */
function endOf(word: VideoWord): StageFailReason | null {
  if (word.type === 'error') return 'error';
  return word.type === 'refused' ? refusalOf(word.name) : null;
}

function VideoAttempt({ src, poster, fit, alt = '', stallSeconds, onFail, ...ids }: StageVideoProps): React.JSX.Element {
  const view = React.useRef<WebView>(null);
  const clock = React.useRef<StallClock | null>(null);
  const { over, fail } = useAttempt(onFail);
  const seconds = useLatest(stallSeconds);
  const [turn, begin] = usePageTurn();
  const look = { fit, poster: poster ?? null };

  const end = React.useCallback(
    (reason: StageFailReason) => {
      if (clock.current === null) return;
      clock.current.dispose();
      clock.current = null;
      view.current?.injectJavaScript(callScript('release'));
      fail(reason);
    },
    [fail],
  );

  React.useLayoutEffect(() => {
    begin();
    clock.current = createStallClock(
      appSight,
      () => seconds.current * 1000,
      () => end('stall'),
      () => view.current?.injectJavaScript(callScript('start')),
    );
    if (src === '') end('error');
    else clock.current.arm();
    return () => {
      clock.current?.dispose();
      clock.current = null;
      // A hidden screen keeps its web view: the page lets go of its decoder, as the web's element does.
      view.current?.injectJavaScript(callScript('release'));
    };
  }, [src, end, seconds, begin]);

  const dress = React.useCallback(() => {
    view.current?.injectJavaScript(callScript('dress', { fit, poster: poster ?? null }));
  }, [fit, poster]);
  React.useEffect(dress, [dress]);

  const hear = (data: string): void => {
    const word = readWord<VideoWord>(data, VIDEO_WORDS);
    if (word === null) return;
    const reason = endOf(word);
    if (reason !== null) end(reason);
    else if (word.type === 'progress') clock.current?.arm();
  };

  return (
    <View testID={resolveTestId(ids, STAGE_VIDEO_TEST_ID)} pointerEvents="none" {...spokenAs(alt)} style={[FILL, sightStyle(over && poster === undefined)]}>
      {src === '' || turn === 0 ? null : <PageView key={turn} ref={view} html={videoPage(src, look)} onWord={hear} onOpen={dress} onLost={() => end('error')} />}
    </View>
  );
}
