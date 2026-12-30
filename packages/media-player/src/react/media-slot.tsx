import { MediaStage, StageEmbed, StageImage, StageVideo } from '@12-apps/ui/media/MediaStage';
import type { StageFit, StageShape } from '@12-apps/ui/media/MediaStage';
import { useCallback, useLayoutEffect, useState } from 'react';
import type { ReactElement } from 'react';

import type { MediaFailReason, MediaFit, MediaKind } from '../types';
import { isYouTubeVideoId, youtubeShapedStillUrl, youtubeThumbnailUrl } from '../youtube-url';

interface MediaSlotBase {
  /**
   * A still of the media. It is what shows before a video has a frame, what shows
   * after a failure, and what the blurred copy of a VIDEO is made from (see the
   * README: a second decoding video is the cost this avoids). Without one a video
   * has a plain dark ground behind it. A YouTube slot defaults to the video's own
   * thumbnail (`''` for none), and only that default tells it the video's shape: with
   * a poster of the host's the player's frame is 16:9.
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
  /**
   * The video is on screen with clean frames (`true`), or no longer is (`false`, at
   * the end of each pass, or once its picture stands still for more than a moment): the poster shows in between. An attempt starts with it not
   * shown, and says nothing about that. A failure is told by `onFail` only.
   */
  onShown?: (shown: boolean) => void;
}

/** Discriminated on `kind`, so a later kind adds a member and nothing here moves. */
export type MediaSlotProps = MediaSlotImageProps | MediaSlotVideoProps | MediaSlotYouTubeProps;

/** One attempt's props, the same for every kind. An attempt is a mount, or a change of `src`, `videoId` or `kind`. */
interface MediaViewProps {
  src: string;
  poster: string | undefined;
  fit: StageFit;
  alt: string;
  dataTestId: string;
  failed: boolean;
  fail: (reason: MediaFailReason) => void;
  stallSeconds: number;
}

/** Whether a decorative image (the poster, the blurred copy) is broken. A broken one is removed, never shown. */
function useBroken(): { broken: boolean; markBroken: () => void } {
  const [broken, setBroken] = useState(false);
  const markBroken = useCallback(() => setBroken(true), []);
  return { broken, markBroken };
}

/**
 * The blurred copy. It is keyed by its source, so a new source never leaves the
 * old copy behind, and it removes itself when its own image fails.
 */
function BlurFill({ src }: { src: string }): ReactElement | null {
  const { broken, markBroken } = useBroken();
  if (broken) return null;
  return <StageImage src={src} fit="cover" treatment="backdrop" onFail={markBroken} data-media-blur="" />;
}

interface PosterProps {
  src: string;
  fit: StageFit;
  hidden: boolean;
  dataTestId: string;
  onLoad?: (shape: StageShape | null) => void;
  onBroken?: () => void;
}

/** The poster, keyed by its URL by the caller so a new poster is drawn even after a broken one. */
function PosterImage({ src, fit, hidden, dataTestId, onLoad, onBroken }: PosterProps): ReactElement | null {
  const { broken, markBroken } = useBroken();
  if (broken) return null;
  const drop = (): void => {
    markBroken();
    onBroken?.();
  };
  return <StageImage src={src} fit={fit} hidden={hidden} onLoad={onLoad} onFail={drop} dataTestId={dataTestId} />;
}

function VideoView({ src, poster, fit, alt, dataTestId, fail, stallSeconds }: MediaViewProps): ReactElement {
  return <StageVideo src={src} poster={poster} fit={fit} alt={alt} stallSeconds={stallSeconds} onFail={fail} dataTestId={`${dataTestId}-video`} />;
}

/** The size of the grey picture YouTube answers with, as an image that loads, for a still it does not have. */
const NO_STILL = { width: 120, height: 90 };

/** The still in the video's own shape: on its way, loaded (with the shape it told), or not to be had. */
type ShapedStill = { is: 'coming' } | { is: 'loaded'; shape: StageShape | undefined } | { is: 'absent' };

const COMING: ShapedStill = { is: 'coming' };
const ABSENT: ShapedStill = { is: 'absent' };

/** The video's own still, and what it tells: the picture to show now, the video's shape once told, and the still on its way. */
interface OwnStill {
  poster: string | undefined;
  shape: StageShape | undefined;
  /** The address of the still in the video's shape while it loads, out of sight. */
  coming?: string;
  read: (shape: StageShape | null) => void;
  drop: () => void;
  /** The player is on screen: from here its frame and its poster stay as they are. */
  settle: () => void;
}

const ignore = (): void => undefined;

/**
 * The still a YouTube slot draws with no poster of the host's: the 16:9 thumbnail,
 * until the one in the video's shape has loaded. That one may take as long as the
 * player does: only an answer that there is none, or the first clean frame, ends the
 * wait. It lives as long as the attempt, so the poster and its blurred copy always agree.
 */
function useOwnStill(props: MediaSlotProps): OwnStill {
  const [still, setStill] = useState(COMING);
  const drop = useCallback(() => setStill((now) => (now.is === 'coming' ? ABSENT : now)), []);
  const id = props.kind === 'youtube' && props.poster === undefined && isYouTubeVideoId(props.videoId) ? props.videoId : null;
  // The first clean frame counts under a host's poster too: taking that poster away never changes a frame that was on screen.
  if (id === null) return { poster: props.poster, shape: undefined, read: ignore, drop: ignore, settle: drop };
  const read = (own: StageShape | null): void => {
    const none = own?.width === NO_STILL.width && own.height === NO_STILL.height;
    if (none) drop();
    else setStill((now) => (now.is === 'coming' ? { is: 'loaded', shape: own ?? undefined } : now));
  };
  const shaped = youtubeShapedStillUrl(id);
  if (still.is === 'loaded') return { poster: shaped, shape: still.shape, read, drop, settle: drop };
  return { poster: youtubeThumbnailUrl(id), shape: undefined, coming: still.is === 'coming' ? shaped : undefined, read, drop, settle: drop };
}

interface YouTubeViewProps extends MediaViewProps {
  still: OwnStill;
  onShown: ((shown: boolean) => void) | undefined;
}

/**
 * The YouTube player over its poster. The player is out of sight until its first
 * clean frame (and again whenever it stops showing frames or is about to wrap), so
 * YouTube's own spinner, title bar and end screen are never on screen: the poster is.
 */
function YouTubeView({ src: videoId, poster, fit, alt, dataTestId, failed, fail, stallSeconds, still, onShown }: YouTubeViewProps): ReactElement {
  const [shown, setShown] = useState(false);
  const show = (next: boolean): void => {
    if (next) still.settle();
    setShown(next);
    onShown?.(next);
  };
  const posterId = `${dataTestId}-poster`;
  // One list, so the still that was on its way is the same picture when it becomes the poster.
  const pictures = [
    ...(poster !== undefined && poster !== '' ? [{ src: poster, hidden: shown && !failed, testId: posterId }] : []),
    ...(still.coming !== undefined ? [{ src: still.coming, hidden: true, testId: `${dataTestId}-still` }] : []),
  ];
  return (
    <>
      {pictures.map(({ src, hidden, testId }) => (
        <PosterImage key={src} src={src} fit={fit} hidden={hidden} dataTestId={testId} onLoad={src === still.coming ? still.read : undefined} onBroken={src === still.coming ? still.drop : undefined} />
      ))}
      <StageEmbed
        provider="youtube"
        videoId={videoId}
        shape={still.shape}
        fit={fit}
        alt={alt}
        stallSeconds={stallSeconds}
        onFail={fail}
        onShown={show}
        dataTestId={`${dataTestId}-youtube`}
      />
    </>
  );
}

/** How long an image may load before its poster is drawn, so a fast load shows no flash of the poster. */
const POSTER_GRACE_MS = 200;

/** Whether the poster's grace period ran out while the image was still `waiting`. */
function usePosterGrace(waiting: boolean): boolean {
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    if (!waiting) return undefined;
    const grace = setTimeout(() => setOver(true), POSTER_GRACE_MS);
    return () => clearTimeout(grace);
  }, [waiting]);
  return over;
}

/**
 * An image, with its poster under it while it loads (after a short grace) and
 * after it failed. The image is out of sight until it has loaded.
 */
function ImageView({ src, poster, fit, alt, dataTestId, failed, fail, stallSeconds }: MediaViewProps): ReactElement {
  const [loaded, setLoaded] = useState(false);
  const graceOver = usePosterGrace(!failed && !loaded);
  const posterShown = failed || (graceOver && !loaded);
  return (
    <>
      {poster !== undefined ? <PosterImage key={poster} src={poster} fit={fit} hidden={!posterShown} dataTestId={`${dataTestId}-poster`} /> : null}
      <StageImage
        src={src}
        fit={fit}
        alt={alt}
        hidden={!loaded}
        stallSeconds={stallSeconds}
        onLoad={() => setLoaded(true)}
        onFail={fail}
        dataTestId={`${dataTestId}-image`}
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
  return <MediaAttempt key={`${props.kind} ${sourceOf(props)}`} {...props} />;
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

/** What the attempt plays: a file's address, or a video's id. */
const sourceOf = (props: MediaSlotProps): string => (props.kind === 'youtube' ? props.videoId : props.src);

function MediaAttempt(props: MediaSlotProps): ReactElement {
  const { fit, stallSeconds, onFail, alt = '', dataTestId = 'media-slot' } = props;
  const still = useOwnStill(props);
  const { poster } = still;
  // The stage reports each attempt's failure once, to the `onFail` of the last render.
  const [failed, setFailed] = useState(false);
  const fail = (reason: MediaFailReason): void => {
    setFailed(true);
    onFail?.(reason);
  };
  const blurSource = blurSourceOf(props, poster, failed);
  const view: MediaViewProps = { src: sourceOf(props), poster, fit: fit === 'cover' ? 'cover' : 'contain', alt, dataTestId, failed, fail, stallSeconds };

  return (
    <MediaStage dataTestId={dataTestId} data-media-kind={props.kind} data-media-fit={fit} data-media-failed={failed ? 'true' : 'false'}>
      {fit === 'contain-on-blur' && blurSource !== undefined ? <BlurFill key={blurSource} src={blurSource} /> : null}
      {props.kind === 'video' ? <VideoView {...view} /> : null}
      {props.kind === 'image' ? <ImageView {...view} /> : null}
      {props.kind === 'youtube' ? <YouTubeView {...view} still={still} onShown={props.onShown} /> : null}
    </MediaStage>
  );
}
