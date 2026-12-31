import * as React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import type { WebView } from 'react-native-webview';

import { buildScript, pagePlayer, PLAYER_WORDS, readWord, youtubePage, type PlayerReading, type PlayerWord } from './MediaStage.pages.native';
import { playerFrameSize, STAGE_EMBED_TEST_ID, type StageSize } from './MediaStage.metrics';
import type { StageEmbedProps } from './MediaStage.types.native';
import { PageView, usePageTurn } from './PageView.native';
import { guardPlayer, PLAYER_ORIGIN, type PlayerPlace, type YouTubePlayer, type YouTubePlayerEvents } from './player-guard';
import { appSight } from './screen-sight.native';
import { FILL, sightStyle, spokenAs } from './stage-view.native';
import { useAttempt, useLatest } from './use-attempt';
import { resolveTestId } from '../../../platform/test-id';
import type { InlineLevel } from '../../../platform/inline-level';

/** The web's `StageEmbed` on a device: the same player under the same guard, in a page of `react-native-webview`. */
export function StageEmbed(props: StageEmbedProps): React.JSX.Element {
  return <EmbedAttempt key={props.videoId} {...props} />;
}

(StageEmbed as InlineLevel).inlineLevel = false;

interface PageLink {
  place: PlayerPlace;
  hear: (word: PlayerWord) => void;
  /** The page did not open. */
  lose: () => void;
}

const EVENTS = { ready: 'onReady', state: 'onStateChange', error: 'onError' } as const;

/** The player inside the web view's page: scripts one way, the page's words the other. */
function linkPage(run: (script: string) => void): PageLink {
  let reading: PlayerReading = { time: 0, duration: 0, state: -1 };
  let built: { player: YouTubePlayer; events: YouTubePlayerEvents } | null = null;
  let arrive: () => void = () => undefined;
  let lose: () => void = () => undefined;
  const api = new Promise<void>((resolve, reject) => {
    arrive = resolve;
    lose = () => reject(new Error('The player page did not load'));
  });
  // An attempt that never asked for the API (an invalid id) leaves nobody to hear that it is gone.
  api.catch(() => undefined);
  return {
    place: {
      sight: appSight,
      origin: () => PLAYER_ORIGIN,
      load: async () => {
        await api;
        return (setup, events) => {
          const player = pagePlayer(run, () => reading);
          built = { player, events };
          run(buildScript(setup));
          return player;
        };
      },
      // The web view is out of reach as a whole, so its frame is too; it goes with the attempt.
      quiet: () => undefined,
      clear: () => {
        built = null;
      },
    },
    hear: (word) => {
      if (word.type === 'api') arrive();
      else if (word.type === 'offline') lose();
      else {
        reading = { time: word.time, duration: word.duration, state: word.state };
        if (word.type !== 'reading' && built !== null) built.events[EVENTS[word.type]]({ target: built.player, data: word.data });
      }
    },
    lose: () => lose(),
  };
}

function EmbedAttempt(props: StageEmbedProps): React.JSX.Element {
  const { provider: _provider, videoId, shape, fit, alt = '', stallSeconds, onFail, onShown, ...ids } = props;
  const view = React.useRef<WebView>(null);
  const link = React.useRef<PageLink | null>(null);
  const [box, setBox] = React.useState<StageSize | null>(null);
  const [shown, setShown] = React.useState(false);
  const { over, fail } = useAttempt(onFail);
  const [turn, begin] = usePageTurn();
  const latest = useLatest({ stallSeconds, onShown });
  const told = React.useRef(false);

  const show = React.useCallback(
    (playing: boolean) => {
      if (told.current === playing) return;
      told.current = playing;
      setShown(playing);
      latest.current.onShown?.(playing);
    },
    [latest],
  );

  React.useLayoutEffect(() => {
    begin();
    // A new page has its overlays to draw again.
    show(false);
    const made = linkPage((script) => view.current?.injectJavaScript(script));
    link.current = made;
    const release = guardPlayer(made.place, videoId, {
      stallMs: () => latest.current.stallSeconds * 1000,
      onFail: fail,
      onPlaying: show,
    });
    return () => {
      link.current = null;
      release();
    };
  }, [videoId, fail, latest, begin, show]);

  const hear = (data: string): void => {
    const word = readWord<PlayerWord>(data, PLAYER_WORDS);
    if (word !== null) link.current?.hear(word);
  };
  const measure = ({ nativeEvent: { layout } }: LayoutChangeEvent): void => setBox({ width: layout.width, height: layout.height });

  return (
    <View onLayout={measure} pointerEvents="none" style={[FILL, { alignItems: 'center', justifyContent: 'center' }]}>
      <View
        testID={resolveTestId(ids, STAGE_EMBED_TEST_ID)}
        {...spokenAs(alt)}
        style={[{ flexShrink: 0 }, playerFrameSize(box, fit, shape) ?? { width: '100%', height: '100%' }, sightStyle(!shown || over)]}
      >
        {over || turn === 0 ? null : <PageView key={turn} ref={view} html={youtubePage()} baseUrl={PLAYER_ORIGIN} onWord={hear} onLost={() => link.current?.lose()} />}
      </View>
    </View>
  );
}
