/**
 * The stream half of the web camera (FUT-6993): what a `getUserMedia`
 * rejection means to the reader, and stopping every track of a stream, even
 * one that arrives after its session ended. Split from `./use-qr-camera`,
 * which opens the lens and reads the frames.
 */
import type { CameraFault } from './QrCamera.base';

/** A `getUserMedia` rejection, read as something worth telling the reader. */
export function faultFor(error: unknown): CameraFault {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'failed';
}

/** Stop every track, which is what puts the camera light out. */
export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}

/**
 * Hold the stream the moment it opens, not when the decoder is ready too: a
 * decoder that fails to load (a chunk that will not download) rejects the
 * pair, and the stream that opened beside it must still be stopped
 * (FUT-6993). The returned `end` marks the session over, so a stream that
 * arrives after it is stopped on arrival.
 */
export function holdStream(opening: Promise<MediaStream>, hold: (stream: MediaStream) => void): () => void {
  let ended = false;
  void opening.then(
    (opened) => {
      hold(opened);
      if (ended) stopStream(opened);
    },
    () => undefined,
  );
  return () => {
    ended = true;
  };
}
