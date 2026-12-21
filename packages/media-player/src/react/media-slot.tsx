import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';

import { guardVideo } from '../guard';
import type { MediaFailReason, MediaFit, MediaKind } from '../types';
import { blurBoxStyle, blurImageStyle, mediaStyle, rootStyle } from './layout';

interface MediaSlotBase {
  /** The media's URL. A new value is a new source: it gets its own verdict. */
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
   * Called at most once per source, with the reason. The slot has already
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
  /** Seconds without playback progress before the video counts as stalled. */
  stallSeconds: number;
}

/** Discriminated on `kind`, so a later kind adds a member and nothing here moves. */
export type MediaSlotProps = MediaSlotImageProps | MediaSlotVideoProps;

interface Failure {
  src: string;
  reason: MediaFailReason;
}

/**
 * One source's verdict, kept apart from the element: `reported` is the source
 * `onFail` was last called for, so a signal that arrives twice (an `error` event
 * and a stall, a handler React runs again) calls the host once.
 */
function useVerdict(src: string, onFail: ((reason: MediaFailReason) => void) | undefined) {
  const [failure, setFailure] = useState<Failure | null>(null);
  const reported = useRef<string | null>(null);
  const latest = useRef(onFail);
  useLayoutEffect(() => {
    latest.current = onFail;
  });
  const fail = useCallback(
    (reason: MediaFailReason) => {
      if (reported.current === src) return;
      reported.current = src;
      setFailure({ src, reason });
      latest.current?.(reason);
    },
    [src],
  );
  return { failed: failure?.src === src, fail };
}

/**
 * Plays the video while the slot is mounted on a source that has not failed. The
 * effect's cleanup is the release: it runs on unmount, on a new source and
 * between StrictMode's two mounts, and each run starts a guard of its own.
 */
function useVideoGuard(
  ref: RefObject<HTMLVideoElement | null>,
  active: boolean,
  src: string,
  stallSeconds: number,
  fail: (reason: MediaFailReason) => void,
): void {
  useEffect(() => {
    const video = ref.current;
    if (!active || video === null) return undefined;
    const guard = guardVideo(video, src, { stallMs: stallSeconds * 1000, onFail: fail });
    return guard.release;
  }, [ref, active, src, stallSeconds, fail]);
}

function BlurFill({ src }: { src: string }): ReactElement {
  return (
    <div style={blurBoxStyle} aria-hidden="true" data-media-blur="">
      <img src={src} alt="" style={blurImageStyle} draggable={false} />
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
}

function VideoView(props: MediaViewProps & { stallSeconds: number }): ReactElement {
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

function ImageView(props: MediaViewProps): ReactElement {
  const { src, poster, objectFit, alt, dataTestId, failed, fail } = props;
  return (
    <img
      src={failed ? poster : src}
      alt={alt}
      draggable={false}
      onError={() => fail('error')}
      style={mediaStyle(objectFit, failed && poster === undefined)}
      data-testid={`${dataTestId}-image`}
    />
  );
}

/**
 * A slot's worth of media, for a screen whose HOST owns the timer: the slot
 * fills its parent's box (give the parent a size) and plays until it is
 * unmounted. A video is muted, inline and looping with no controls; an image just
 * sits. See the README for the failure rules.
 */
export function MediaSlot(props: MediaSlotProps): ReactElement {
  const { src, poster, fit, alt = '', dataTestId = 'media-slot' } = props;
  const { failed, fail } = useVerdict(src, props.onFail);
  // A video's copy is made from its poster; an image's from the image itself
  // (the browser decodes it once), or from the poster once the image failed.
  const blurSource = props.kind === 'image' && !failed ? src : poster;
  const view: MediaViewProps = { src, poster, objectFit: fit === 'cover' ? 'cover' : 'contain', alt, dataTestId, failed, fail };

  return (
    <div style={rootStyle} data-testid={dataTestId} data-media-kind={props.kind} data-media-fit={fit} data-media-failed={failed ? 'true' : 'false'}>
      {fit === 'contain-on-blur' && blurSource !== undefined ? <BlurFill src={blurSource} /> : null}
      {props.kind === 'video' ? <VideoView {...view} stallSeconds={props.stallSeconds} /> : <ImageView {...view} />}
    </div>
  );
}
