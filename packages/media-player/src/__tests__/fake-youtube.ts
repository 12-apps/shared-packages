import { vi } from 'vitest';

/** What the player tells its page. */
interface PlayerEvent {
  target: FakePlayer;
  data: number;
}

/** What the player is built with: the slice these tests read. */
interface PlayerOptions {
  videoId: string;
  host: string;
  playerVars: Record<string, string | number>;
  events: Record<'onReady' | 'onStateChange' | 'onError', (event: PlayerEvent) => void>;
}

/** The fake timers' time. */
const clock = (): number => vi.getMockedSystemTime()?.getTime() ?? 0;

/**
 * A stand-in for the IFrame Player API's `YT.Player`: like the real one it
 * replaces the element it is given with an `<iframe>`, keeps the options it was
 * built with, and lets a test fire the player's events by hand.
 */
export class FakePlayer {
  static instances: FakePlayer[] = [];
  readonly frame: HTMLIFrameElement;
  duration = 0;
  state = -1;
  /** The picture stands still whatever the state says, as on a slow network. */
  frozen = false;
  private from = { time: 0, at: 0 };
  destroyed = false;
  readonly destroy = vi.fn(() => {
    this.destroyed = true;
    this.frame.remove();
  });
  readonly mute = vi.fn();
  readonly unloadModule = vi.fn();
  readonly playVideo = vi.fn();
  readonly seekTo = vi.fn((seconds: number) => {
    this.time = seconds;
  });

  constructor(
    element: HTMLElement,
    readonly options: PlayerOptions,
  ) {
    this.frame = element.ownerDocument.createElement('iframe');
    element.replaceWith(this.frame);
    FakePlayer.instances.push(this);
  }

  /** The playhead: it moves with the clock while the player plays, to the end of the video at most. */
  get time(): number {
    const { time, at } = this.from;
    if (this.state !== 1 || this.frozen) return time;
    const now = time + (clock() - at) / 1000;
    return time < this.duration ? Math.min(now, this.duration) : now;
  }
  set time(seconds: number) {
    this.from = { time: seconds, at: clock() };
  }
  /** Stops the playhead where it is, or lets it go on. */
  freeze = (frozen: boolean): void => {
    const { time } = this;
    this.frozen = frozen;
    this.time = time;
  };

  getCurrentTime = (): number => this.time;
  getDuration = (): number => this.duration;
  getPlayerState = (): number => this.state;
  getIframe = (): HTMLIFrameElement => this.frame;

  private event(data: number): PlayerEvent {
    return { target: this, data };
  }
  ready = (): void => this.options.events.onReady(this.event(0));
  /** The player moves to `state` (and, for a playing one, its playhead to `time`). */
  emitState = (state: number): void => {
    const { time } = this;
    this.state = state;
    this.time = time;
    this.options.events.onStateChange(this.event(state));
  };
  /** The real player's loop (`loop: 1` with a one-video playlist), measured: unstarted, buffering, the playhead back to 0, playing. It never sends ENDED. */
  wrap = (): void => {
    this.emitState(-1);
    this.emitState(3);
    this.time = 0;
    this.emitState(1);
  };
  emitError = (code: number): void => this.options.events.onError(this.event(code));
}

export function installFakeYouTube(): void {
  FakePlayer.instances = [];
  (window as unknown as { YT?: unknown }).YT = { Player: FakePlayer };
}

export function removeFakeYouTube(): void {
  delete (window as unknown as { YT?: unknown }).YT;
  delete (window as unknown as { onYouTubeIframeAPIReady?: unknown }).onYouTubeIframeAPIReady;
  for (const script of Array.from(document.querySelectorAll('script'))) script.remove();
  FakePlayer.instances = [];
}
