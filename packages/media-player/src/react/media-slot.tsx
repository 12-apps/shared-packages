import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';

import { guardVideo } from '../guard';
import { createStallTimer } from '../stall-timer';
import type { MediaFailReason, MediaFit, MediaKind } from '../types';
import { blurBoxStyle, blurImageStyle, mediaStyle, rootStyle } from './layout';

interface MediaSlotBase {
  /** The media's URL. A new value is a new attempt: it plays from the start with its own verdict, and nothing from the old source reaches `onFail`. */
  src: string;
  /**
   * A still of the media. It is what shows before a video has a frame, what shows
   * after a failure, and what the blurred copy of a VIDEO is made from (see the
   * README: a second decoding video is the cost this avoids). Without one a video
   * has a plain dark ground behind it.
   */
  poster?: string;
  fit: MediaFit;
  /**
   * Seconds a source may go without a sign of life before it is a `stall`: no
   * playback progress for a video, no load for an image. Range rules in the README.
   */
  stallSeconds: number;
  /**
   * Called at most once per attempt (a mount, or a change of `src` or `kind`), with the reason. The slot has already
   * stopped and released the media when it is called, and it never retries.
   */
  onFail?: (reason: MediaFailReason) => void;
  /** What the picture shows, in the host's words. Empty (the default) is decorative. */
  alt?: string;
  dataTestId?: string;
}

export interface MediaSlotImageProps extends MediaSlotBase {
  kind: Extract<MediaKind, 'image'>;
}

export interface MediaSlotVideoProps extends MediaSlotBase {
  kind: Extract<MediaKind, 'video'>;
}

/** Discriminated on `kind`, so a later kind adds a member and nothing here moves. */
export type MediaSlotProps = MediaSlotImageProps | MediaSlotVideoProps;

/**
 * The verdict of ONE ATTEMPT. An attempt is a mount, or a change of `src` or
 * `kind` (`MediaSlot` keys this component on both, so React makes a new one):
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
  return <MediaAttempt key={`${props.kind} ${props.src}`} {...props} />;
}

/**
 * What the blurred copy is made from: a video's from its poster; an image's from
 * the image itself (the browser decodes it once), or from the poster once the
 * image failed. Nothing for an empty source.
 */
function blurSourceOf(props: MediaSlotProps, failed: boolean): string | undefined {
  const source = props.kind === 'image' && !failed ? props.src : props.poster;
  return source === '' ? undefined : source;
}

function MediaAttempt(props: MediaSlotProps): ReactElement {
  const { src, poster, fit, stallSeconds, alt = '', dataTestId = 'media-slot' } = props;
  const { failed, fail } = useVerdict(props.onFail);
  const blurSource = blurSourceOf(props, failed);
  const view: MediaViewProps = { src, poster, objectFit: fit === 'cover' ? 'cover' : 'contain', alt, dataTestId, failed, fail, stallSeconds };

  return (
    <div style={rootStyle} data-testid={dataTestId} data-media-kind={props.kind} data-media-fit={fit} data-media-failed={failed ? 'true' : 'false'}>
      {fit === 'contain-on-blur' && blurSource !== undefined ? <BlurFill key={blurSource} src={blurSource} /> : null}
      {props.kind === 'video' ? <VideoView {...view} /> : <ImageView {...view} />}
    </div>
  );
}
