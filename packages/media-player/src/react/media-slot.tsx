import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';

import { guardVideo } from '../guard';
import { createStallTimer } from '../stall-timer';
import type { MediaFailReason, MediaFit, MediaKind } from '../types';
import { guardYouTube } from '../youtube-guard';
import { isYouTubeVideoId, youtubeThumbnailUrl } from '../youtube-url';
import { blurBoxStyle, blurImageStyle, mediaStyle, playerFrameStyle, rootStyle } from './layout';

interface MediaSlotBase {
  /**
   * A still of the media. It is what shows before a video has a frame, what shows
   * after a failure, and what the blurred copy of a VIDEO is made from (see the
   * README: a second decoding video is the cost this avoids). Without one a video
   * has a plain dark ground behind it. A YouTube slot defaults to the video's own
   * thumbnail (`''` for none).
   */
  poster?: string;
  fit: MediaFit;
  /**
   * Seconds a source may go without a sign of life before it is a `stall`: no
   * playback progress for a video, no load for an image. Range rules in the README.
   */
  stallSeconds: number;
  /**
   * Called at most once per attempt (a mount, or a change of `src`, `videoId` or `kind`), with the reason. The slot has already
   * stopped and released the media when it is called, and it never retries.
   */
  onFail?: (reason: MediaFailReason) => void;
  /** What the picture shows, in the host's words. Empty (the default) is decorative. */
  alt?: string;
  dataTestId?: string;
}

interface MediaSlotFileBase extends MediaSlotBase {
  /** The media's URL. A new value is a new attempt: it plays from the start with its own verdict, and nothing from the old source reaches `onFail`. */
  src: string;
}

export interface MediaSlotImageProps extends MediaSlotFileBase {
  kind: Extract<MediaKind, 'image'>;
}

export interface MediaSlotVideoProps extends MediaSlotFileBase {
  kind: Extract<MediaKind, 'video'>;
}

export interface MediaSlotYouTubeProps extends MediaSlotBase {
  kind: Extract<MediaKind, 'youtube'>;
  /**
   * The video's 11-character id (`parseYouTubeUrl` reads it off a link). A new
   * value is a new attempt, as a new `src` is. An id of any other shape fails at
   * once with `invalid`.
   */
  videoId: string;
}

/** Discriminated on `kind`, so a later kind adds a member and nothing here moves. */
export type MediaSlotProps = MediaSlotImageProps | MediaSlotVideoProps | MediaSlotYouTubeProps;

/**
 * The verdict of ONE ATTEMPT. An attempt is a mount, or a change of `src`,
 * `videoId` or `kind` (`MediaSlot` keys this component on both, so React makes a new one):
 * its verdict, its `reported` latch and its guard live and die with it, and a
 * verdict from an old attempt can never reach the new one's `onFail`. No other
 * prop starts an attempt: a new `onFail` is read from `latest` when the verdict
 * lands, and `stallSeconds` when the stall timer arms.
 */
function useVerdict(onFail: ((reason: MediaFailReason) => void) | undefined) {
  const [failure, setFailure] = useState<MediaFailReason | null>(null);
  const reported = useRef(false);
  const latest = useRef(onFail);
  useLayoutEffect(() => {
    latest.current = onFail;
  });
  const fail = useCallback((reason: MediaFailReason) => {
    if (reported.current) return;
    reported.current = true;
    setFailure(reason);
    latest.current?.(reason);
  }, []);
  return { failed: failure !== null, fail };
}

/**
 * Plays the video for this attempt. The guard starts and is released in a LAYOUT
 * effect, so on a new source the old guard is gone before the new attempt's
 * first paint and before any timer of the old one can fire. The cleanup is the
 * release: unmount, and between StrictMode's two mounts. `stallSeconds` is held
 * in a ref the guard reads when it arms, so changing it never restarts playback.
 */
function useVideoGuard(
  ref: RefObject<HTMLVideoElement | null>,
  active: boolean,
  src: string,
  stallSeconds: number,
  fail: (reason: MediaFailReason) => void,
): void {
  const seconds = useRef(stallSeconds);
  useLayoutEffect(() => {
    seconds.current = stallSeconds;
  });
  useLayoutEffect(() => {
    const video = ref.current;
    if (!active || video === null) return undefined;
    const guard = guardVideo(video, src, { stallMs: () => seconds.current * 1000, onFail: fail });
    return guard.release;
  }, [ref, active, src, fail]);
}

/**
 * An image that already failed before this code could listen (a server-rendered
 * page: the `error` event fired before React attached its handler) is complete
 * with no pixels. An image still loading is not `complete`. The main image's empty
 * `src` is judged before this runs; a decorative image with no address has nothing
 * to show, so dropping it changes nothing.
 */
function failedBeforeListening(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth === 0;
}

/**
 * Whether a decorative image (the poster, the blurred copy) is broken: on its
 * own `error` event, or already at mount. A broken one is removed, never shown.
 */
function useBroken(ref: RefObject<HTMLImageElement | null>): { broken: boolean; markBroken: () => void } {
  const [broken, setBroken] = useState(false);
  useLayoutEffect(() => {
    const image = ref.current;
    if (image !== null && failedBeforeListening(image)) setBroken(true);
  }, [ref]);
  const markBroken = useCallback(() => setBroken(true), []);
  return { broken, markBroken };
}

/**
 * The blurred copy. It is keyed by its source, so a new source never leaves the
 * old copy behind, and it removes itself when its own image fails: a broken
 * image must never be visible, here or in the slot.
 */
function BlurFill({ src }: { src: string }): ReactElement | null {
  const ref = useRef<HTMLImageElement>(null);
  const { broken, markBroken } = useBroken(ref);
  if (broken) return null;
  return (
    <div style={blurBoxStyle} aria-hidden="true" data-media-blur="">
      <img ref={ref} src={src} alt="" style={blurImageStyle} draggable={false} onError={markBroken} />
    </div>
  );
}

interface MediaViewProps {
  src: string;
  poster: string | undefined;
  objectFit: 'contain' | 'cover';
  alt: string;
  dataTestId: string;
  failed: boolean;
  fail: (reason: MediaFailReason) => void;
  stallSeconds: number;
}

function VideoView(props: MediaViewProps): ReactElement {
  const { src, poster, objectFit, alt, dataTestId, failed, fail, stallSeconds } = props;
  const videoRef = useRef<HTMLVideoElement>(null);
  useVideoGuard(videoRef, !failed, src, stallSeconds, fail);
  return (
    <video
      ref={videoRef}
      poster={poster}
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      aria-label={alt === '' ? undefined : alt}
      aria-hidden={alt === '' ? true : undefined}
      style={mediaStyle(objectFit, failed && poster === undefined)}
      data-testid={`${dataTestId}-video`}
    />
  );
}

/** The slot's own box, re-measured when it changes size. `null` until the first measure, and in an engine with no `ResizeObserver`. */
function useBoxSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } | null {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null || typeof ResizeObserver === 'undefined') return undefined;
    const measure = (): void => {
      const { clientWidth: width, clientHeight: height } = element;
      setSize((old) => (old !== null && old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/**
 * Plays the YouTube video for this attempt, as `useVideoGuard` does a file: in a
 * layout effect, released by its cleanup, with `stallSeconds` read when the timer arms.
 */
function useYouTubeGuard(
  ref: RefObject<HTMLDivElement | null>,
  active: boolean,
  videoId: string,
  stallSeconds: number,
  fail: (reason: MediaFailReason) => void,
  setPlaying: (playing: boolean) => void,
): void {
  const seconds = useRef(stallSeconds);
  useLayoutEffect(() => {
    seconds.current = stallSeconds;
  });
  useLayoutEffect(() => {
    const host = ref.current;
    if (!active || host === null) return undefined;
    const guard = guardYouTube(host, videoId, { stallMs: () => seconds.current * 1000, onFail: fail, onPlaying: setPlaying });
    return guard.release;
  }, [ref, active, videoId, fail, setPlaying]);
}

/**
 * The YouTube player over its poster. The frame is hidden until the first frame
 * plays and has had time to lose its title bar (and again whenever the video
 * stops showing frames, and before each loop wrap), so YouTube's own spinner,
 * title bar and end screen are never on screen: the poster is. The
 * frame takes no clicks and no focus, and it is `aria-hidden` unless the host
 * gave an `alt`.
 */
function YouTubeView(props: MediaViewProps): ReactElement {
  const { src: videoId, poster, objectFit, alt, dataTestId, failed, fail, stallSeconds } = props;
  const [playing, setPlaying] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const size = useBoxSize(boxRef);
  useYouTubeGuard(hostRef, !failed, videoId, stallSeconds, fail, setPlaying);
  return (
    <div ref={boxRef} style={mediaStyle(objectFit, false)}>
      {poster !== undefined && poster !== '' ? <PosterImage key={poster} src={poster} objectFit={objectFit} hidden={playing && !failed} dataTestId={dataTestId} /> : null}
      <div
        ref={hostRef}
        role={alt === '' ? undefined : 'img'}
        aria-label={alt === '' ? undefined : alt}
        aria-hidden={alt === '' ? true : undefined}
        style={playerFrameStyle(size, objectFit, playing && !failed)}
        data-testid={`${dataTestId}-youtube`}
      />
    </div>
  );
}

/** How long an image may load before its poster is drawn, so a fast load shows no flash of the poster. */
const POSTER_GRACE_MS = 200;

/**
 * The image's own clock while it loads: a stall when it has not loaded in
 * `stallSeconds` (same range and hidden-page rules as the video), an error at
 * once for an empty `src`, and the poster's grace period.
 */
function useImageLoad(
  ref: RefObject<HTMLImageElement | null>,
  src: string,
  stallSeconds: number,
  fail: (reason: MediaFailReason) => void,
  failed: boolean,
): { loaded: boolean; markLoaded: () => void; graceOver: boolean } {
  const [loaded, setLoaded] = useState(false);
  const [graceOver, setGraceOver] = useState(false);
  const seconds = useRef(stallSeconds);
  useLayoutEffect(() => {
    seconds.current = stallSeconds;
  });
  const markLoaded = useCallback(() => setLoaded(true), []);
  const waiting = !failed && !loaded;
  useLayoutEffect(() => {
    if (!waiting) return undefined;
    if (src === '') {
      fail('error');
      return undefined;
    }
    const image = ref.current;
    if (image !== null && failedBeforeListening(image)) {
      fail('error');
      return undefined;
    }
    if (image !== null && image.complete && image.naturalWidth > 0) {
      setLoaded(true);
      return undefined;
    }
    const timer = createStallTimer(() => seconds.current * 1000, () => fail('stall'));
    timer.arm();
    const grace = setTimeout(() => setGraceOver(true), POSTER_GRACE_MS);
    return () => {
      timer.dispose();
      clearTimeout(grace);
    };
  }, [ref, waiting, src, fail]);
  return { loaded, markLoaded, graceOver };
}

interface PosterProps {
  src: string;
  objectFit: 'contain' | 'cover';
  hidden: boolean;
  dataTestId: string;
}

/** The image's poster, keyed by its URL by the caller so a new poster is drawn even after a broken one. */
function PosterImage({ src, objectFit, hidden, dataTestId }: PosterProps): ReactElement | null {
  const ref = useRef<HTMLImageElement>(null);
  const { broken, markBroken } = useBroken(ref);
  if (broken) return null;
  return (
    <img
      ref={ref}
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      onError={markBroken}
      style={mediaStyle(objectFit, hidden)}
      data-testid={`${dataTestId}-poster`}
    />
  );
}

/**
 * An image, with its poster under it while it loads (after a short grace) and
 * after it failed. Nothing broken is ever visible: the image is hidden until it
 * has loaded, and a poster that fails is dropped.
 */
function ImageView(props: MediaViewProps): ReactElement {
  const { src, poster, objectFit, alt, dataTestId, failed, fail, stallSeconds } = props;
  const imageRef = useRef<HTMLImageElement>(null);
  const { loaded, markLoaded, graceOver } = useImageLoad(imageRef, src, stallSeconds, fail, failed);
  const posterShown = failed || (graceOver && !loaded);
  return (
    <>
      {poster !== undefined ? <PosterImage key={poster} src={poster} objectFit={objectFit} hidden={!posterShown} dataTestId={dataTestId} /> : null}
      <img
        ref={imageRef}
        src={failed || src === '' ? undefined : src}
        alt={alt}
        draggable={false}
        onLoad={markLoaded}
        onError={() => fail('error')}
        style={mediaStyle(objectFit, failed || !loaded)}
        data-testid={`${dataTestId}-image`}
      />
    </>
  );
}

/**
 * A slot's worth of media, for a screen whose HOST owns the timer: the slot
 * fills its parent's box (give the parent a size) and plays until it is
 * unmounted. A video is muted, inline and looping with no controls; an image just
 * sits. See the README for the failure rules.
 */
export function MediaSlot(props: MediaSlotProps): ReactElement {
  return <MediaAttempt key={`${props.kind} ${sourceOf(props).src}`} {...props} />;
}

/**
 * What the blurred copy is made from: a video's from its poster; an image's from
 * the image itself (the browser decodes it once), or from the poster once the
 * image failed. Nothing for an empty source.
 */
function blurSourceOf(props: MediaSlotProps, poster: string | undefined, failed: boolean): string | undefined {
  const source = props.kind === 'image' && !failed ? props.src : poster;
  return source === '' ? undefined : source;
}

/** The source the attempt plays and its poster: a YouTube slot's default poster is the video's own thumbnail. */
function sourceOf(props: MediaSlotProps): { src: string; poster: string | undefined } {
  if (props.kind !== 'youtube') return { src: props.src, poster: props.poster };
  const fallback = isYouTubeVideoId(props.videoId) ? youtubeThumbnailUrl(props.videoId) : undefined;
  return { src: props.videoId, poster: props.poster ?? fallback };
}

function MediaAttempt(props: MediaSlotProps): ReactElement {
  const { fit, stallSeconds, alt = '', dataTestId = 'media-slot' } = props;
  const { src, poster } = sourceOf(props);
  const { failed, fail } = useVerdict(props.onFail);
  const blurSource = blurSourceOf(props, poster, failed);
  const view: MediaViewProps = { src, poster, objectFit: fit === 'cover' ? 'cover' : 'contain', alt, dataTestId, failed, fail, stallSeconds };

  return (
    <div style={rootStyle} data-testid={dataTestId} data-media-kind={props.kind} data-media-fit={fit} data-media-failed={failed ? 'true' : 'false'}>
      {fit === 'contain-on-blur' && blurSource !== undefined ? <BlurFill key={blurSource} src={blurSource} /> : null}
      {props.kind === 'video' ? <VideoView {...view} /> : null}
      {props.kind === 'image' ? <ImageView {...view} /> : null}
      {props.kind === 'youtube' ? <YouTubeView {...view} /> : null}
    </div>
  );
}
