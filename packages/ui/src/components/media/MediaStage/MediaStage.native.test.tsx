import { act, render, screen } from "@testing-library/react";
import * as React from "react";
import { AppState } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MediaStage, StageEmbed, StageImage, StageVideo } from "./index.native";

/**
 * THE NATIVE STAGE, with `react-native-webview` replaced by a real page: jsdom
 * runs the HTML the component wrote, scripts go in and words come out, so the
 * page's own code is under test with the app's.
 */
interface ViewProps {
  source: { html: string; baseUrl?: string };
  mediaPlaybackRequiresUserAction?: boolean;
  onMessage: (event: { nativeEvent: { data: string } }) => void;
  onError: () => void;
  onLoad: () => void;
  onShouldStartLoadWithRequest: (request: {
    url: string;
    isTopFrame: boolean;
  }) => boolean;
}
type Page = Window & typeof globalThis & Record<string, unknown>;

const device = vi.hoisted(() => ({
  view: null as unknown,
  run: null as ((script: string) => void) | null,
  scripts: [] as string[],
  mounted: 0,
  opened: 0,
}));
const view = (): ViewProps => device.view as ViewProps;

vi.mock("react-native-webview", async () => {
  const react = await import("react");
  return {
    WebView: react.forwardRef((props: ViewProps, ref) => {
      react.useImperativeHandle(ref, () => ({
        injectJavaScript: (script: string) => {
          device.scripts.push(script);
          device.run?.(script);
        },
      }));
      device.view = props;
      react.useEffect(() => void (device.mounted += 1), []);
      return react.createElement("div", { "data-testid": "web-view" });
    }),
  };
});

/** The one part of jsdom used here; the package ships no types of its own. */
interface PageOpener {
  JSDOM: new (
    html: string,
    options: {
      url?: string;
      runScripts: "dangerously";
      beforeParse: (page: Page) => void;
    },
  ) => { window: Page };
}
const { JSDOM } = await vi.importActual<PageOpener>("jsdom");

/** Opens the page the web view was given, both ways of its bridge joined to the app. */
function openPage(prepare: (page: Page) => void = () => undefined): Page {
  const { window } = new JSDOM(view().source.html, {
    ...(view().source.baseUrl === undefined
      ? undefined
      : { url: view().source.baseUrl }),
    runScripts: "dangerously",
    beforeParse: (page) => {
      Object.assign(page, {
        ReactNativeWebView: {
          postMessage: (data: string) =>
            act(() => view().onMessage({ nativeEvent: { data } })),
        },
      });
      prepare(page);
    },
  });
  device.run = (script) => void window.eval(script);
  device.opened = device.mounted;
  return window;
}

/** Moves the fake clock, and lets React and the promises it woke settle. */
async function pass(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(device, {
    view: null,
    run: null,
    scripts: [],
    mounted: 0,
    opened: 0,
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The app in front or behind, and the news of it. */
function appSwitch() {
  const listening = vi
    .spyOn(AppState, "addEventListener")
    .mockReturnValue({ remove: () => undefined } as ReturnType<
      typeof AppState.addEventListener
    >);
  const state = vi
    .spyOn(AppState, "currentState", "get")
    .mockReturnValue("active");
  return (next: "active" | "background"): void => {
    state.mockReturnValue(next);
    act(() => {
      for (const [, listener] of listening.mock.calls) listener(next);
    });
  };
}

/** A screen React hides and shows again: a sibling suspends, then is there. The stage stays mounted all along. */
function hideable(stage: React.ReactElement) {
  const waiting = new Promise<void>(() => undefined);
  const Sibling = ({ hidden }: { hidden: boolean }): null => {
    if (hidden) React.use(waiting);
    return null;
  };
  const screenOf = (hidden: boolean): React.ReactElement => (
    <React.Suspense fallback={null}>
      {stage}
      <Sibling hidden={hidden} />
    </React.Suspense>
  );
  const { rerender } = render(screenOf(false));
  const turnTo = async (hidden: boolean): Promise<void> => {
    await act(async () => rerender(screenOf(hidden)));
  };
  return { hide: () => turnTo(true), show: () => turnTo(false) };
}

describe("StageImage on a device", () => {
  it("is announced under its words and hidden from a reader without them", () => {
    render(
      <MediaStage>
        <StageImage
          src="https://a.test/a.png"
          fit="contain"
          alt="Two burgers"
        />
        <StageImage
          src="https://a.test/a.png"
          fit="contain"
          treatment="backdrop"
          alt="ignored"
          dataTestId="ground"
        />
      </MediaStage>,
    );
    expect(screen.getByTestId("stage-image")).toHaveAttribute(
      "aria-label",
      "Two burgers",
    );
    expect(screen.getByTestId("ground")).not.toHaveAttribute("aria-label");
  });

  it("is a stall after its time, once, and an empty source fails at once", async () => {
    const onFail = vi.fn();
    render(
      <StageImage
        src="https://a.test/slow.png"
        fit="contain"
        stallSeconds={3}
        onFail={onFail}
      />,
    );
    await pass(10_000);
    expect(onFail.mock.calls).toEqual([["stall"]]);
    const empty = vi.fn();
    render(<StageImage src="" fit="contain" onFail={empty} />);
    expect(empty.mock.calls).toEqual([["error"]]);
  });

  it("tells the size of the picture it drew, and null when the engine sends none", async () => {
    const loading: { onload?: (event: object) => void }[] = [];
    vi.stubGlobal(
      "Image",
      class {
        onload?: (event: object) => void;
        constructor() {
          loading.push(this);
        }
      },
    );
    const onLoad = vi.fn();
    for (const event of [{ source: { width: 720, height: 1280 } }, {}]) {
      const { unmount } = render(
        <StageImage src="https://a.test/v.jpg" fit="contain" onLoad={onLoad} />,
      );
      loading.at(-1)?.onload?.(event);
      await pass(1);
      unmount();
    }
    expect(onLoad.mock.calls).toEqual([
      [{ width: 720, height: 1280 }],
      [null],
    ]);
  });

  it("counts nothing while the app is in the background", async () => {
    const go = appSwitch();
    go("background");
    const onFail = vi.fn();
    render(
      <StageImage
        src="https://a.test/slow.png"
        fit="contain"
        stallSeconds={3}
        onFail={onFail}
      />,
    );
    await pass(10_000);
    expect(onFail).not.toHaveBeenCalled();
    go("active");
    await pass(3000);
    expect(onFail.mock.calls).toEqual([["stall"]]);
  });
});

/** jsdom plays nothing: the page's element gets its verbs, and a playhead a test moves. */
function openVideo(play: () => Promise<void> = () => Promise.resolve()) {
  const verbs = { play: vi.fn(play), pause: vi.fn(), load: vi.fn() };
  const opened = openPage(
    (window) => void Object.assign(window.HTMLMediaElement.prototype, verbs),
  );
  const element = opened.document.querySelector("video")!;
  // jsdom has no `error` on the element; an engine's is null until the source itself fails.
  Object.defineProperty(element, "error", { value: null, configurable: true });
  const move = (seconds: number): void => {
    Object.defineProperty(element, "currentTime", {
      value: seconds,
      configurable: true,
    });
    element.dispatchEvent(new opened.Event("timeupdate"));
  };
  return { page: opened, video: element, verbs, move };
}

describe("StageVideo on a device", () => {
  it("plays the source muted and looping with no press, and shows the look it was given", () => {
    const { rerender } = render(
      <StageVideo
        src="https://a.test/a.mp4?x=1&y=</script>"
        fit="cover"
        poster="https://a.test/p.png"
        stallSeconds={5}
      />,
    );
    expect(view().mediaPlaybackRequiresUserAction).toBe(false);
    const { video, verbs } = openVideo();
    expect([
      video.muted,
      video.loop,
      video.getAttribute("src"),
      video.getAttribute("poster"),
      video.style.objectFit,
    ]).toEqual([
      true,
      true,
      "https://a.test/a.mp4?x=1&y=</script>",
      "https://a.test/p.png",
      "cover",
    ]);
    rerender(
      <StageVideo
        src="https://a.test/a.mp4?x=1&y=</script>"
        fit="contain"
        stallSeconds={5}
      />,
    );
    expect([video.style.objectFit, video.hasAttribute("poster")]).toEqual([
      "contain",
      false,
    ]);
    expect(verbs.play).toHaveBeenCalledTimes(1);
  });

  it("counts a moving playhead as progress, then a still one as a stall that releases the video", async () => {
    const onFail = vi.fn();
    render(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="cover"
        stallSeconds={5}
        onFail={onFail}
      />,
    );
    const { video, move } = openVideo();
    for (const second of [1, 2, 3]) {
      await pass(4000);
      move(second);
    }
    expect(onFail).not.toHaveBeenCalled();
    await pass(4000);
    move(3);
    await pass(1000);
    expect(onFail.mock.calls).toEqual([["stall"]]);
    expect(video.hasAttribute("src")).toBe(false);
  });

  it("names a refused start, and is silent about a failed poster", async () => {
    const onFail = vi.fn();
    render(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="cover"
        stallSeconds={5}
        onFail={onFail}
      />,
    );
    const { page, video } = openVideo(() =>
      Promise.reject(
        Object.assign(new Error("no"), { name: "NotAllowedError" }),
      ),
    );
    video.dispatchEvent(new page.Event("error"));
    expect(onFail).not.toHaveBeenCalled();
    await pass(0);
    expect(onFail.mock.calls).toEqual([["play-rejected"]]);
  });

  it("goes nowhere else, and is an error when its page does not open", () => {
    const onFail = vi.fn();
    render(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="cover"
        stallSeconds={5}
        onFail={onFail}
      />,
    );
    expect(
      view().onShouldStartLoadWithRequest({
        url: "about:blank",
        isTopFrame: true,
      }),
    ).toBe(true);
    expect(
      view().onShouldStartLoadWithRequest({
        url: "https://evil.test/",
        isTopFrame: true,
      }),
    ).toBe(false);
    act(() => view().onError());
    expect(onFail.mock.calls).toEqual([["error"]]);
  });
});

describe("StageVideo on a device, over time", () => {
  it("counts a loop wrap as progress: a clip of one frame shows the same playhead for ever", async () => {
    const onFail = vi.fn();
    render(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="cover"
        stallSeconds={5}
        onFail={onFail}
      />,
    );
    const { page, video } = openVideo();
    for (let pass5 = 0; pass5 < 3; pass5 += 1) {
      await pass(4000);
      video.dispatchEvent(new page.Event("seeked"));
    }
    expect(onFail).not.toHaveBeenCalled();
  });

  it("starts the video again when the app is back in front, and counts a full window from there", async () => {
    const go = appSwitch();
    const onFail = vi.fn();
    render(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="cover"
        stallSeconds={5}
        onFail={onFail}
      />,
    );
    const { verbs } = openVideo();
    go("background");
    await pass(20_000);
    expect(verbs.play).toHaveBeenCalledTimes(1);
    go("active");
    expect(verbs.play).toHaveBeenCalledTimes(2);
    await pass(4000);
    expect(onFail).not.toHaveBeenCalled();
    await pass(1000);
    expect(onFail.mock.calls).toEqual([["stall"]]);
  });

  it("keeps a failed video in sight for its poster, and hides it without one", () => {
    render(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="cover"
        poster="https://a.test/p.png"
        dataTestId="with"
        stallSeconds={5}
      />,
    );
    act(() => view().onError());
    render(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="cover"
        dataTestId="without"
        stallSeconds={5}
      />,
    );
    expect(screen.getByTestId("without")).toHaveStyle({ opacity: "1" });
    act(() => view().onError());
    expect(screen.getByTestId("with")).toHaveStyle({ opacity: "1" });
    expect(screen.getByTestId("without")).toHaveStyle({ opacity: "0" });
  });

  it("wears the last look when it changed before the page was there", () => {
    const { rerender } = render(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="cover"
        poster="https://a.test/p.png"
        stallSeconds={5}
      />,
    );
    rerender(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="contain"
        poster="https://a.test/q.png"
        stallSeconds={5}
      />,
    );
    const { video } = openVideo();
    act(() => view().onLoad());
    expect([video.style.objectFit, video.getAttribute("poster")]).toEqual([
      "contain",
      "https://a.test/q.png",
    ]);
  });

  it("plays afresh on a screen hidden and shown again, and still hears a refused start", async () => {
    const onFail = vi.fn();
    const { hide, show } = hideable(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="cover"
        stallSeconds={5}
        onFail={onFail}
      />,
    );
    const first = openVideo();
    await hide();
    expect(first.video.hasAttribute("src")).toBe(false);
    await pass(20_000);
    await show();
    expect(device.mounted).toBe(2);
    openVideo(() =>
      Promise.reject(
        Object.assign(new Error("no"), { name: "NotAllowedError" }),
      ),
    );
    await pass(0);
    expect(onFail.mock.calls).toEqual([["play-rejected"]]);
  });
});

/** The fake timers' time. */
const clock = (): number => vi.getMockedSystemTime()?.getTime() ?? 0;

/** The API's player inside the page, driven by hand. */
function openPlayer() {
  const from = { time: 0, at: clock() };
  const state = {
    /** The playhead: from where a test put it, it moves with the clock while the player plays. */
    get time(): number {
      const since = this.state === 1 && !this.stopped ? (clock() - from.at) / 1000 : 0;
      return from.time + since;
    },
    set time(seconds: number) {
      Object.assign(from, { time: seconds, at: clock() });
    },
    state: -1,
    stopped: false,
    calls: [] as string[],
  };
  /** The playhead stays where it is, though the player says that it plays. */
  const stop = (): void => {
    const { time } = state;
    Object.assign(state, { time, stopped: true });
  };
  const setup: {
    videoId?: string;
    events?: Record<string, (event: unknown) => void>;
  } = {};
  const verb = (name: string) => (): void => void state.calls.push(name);
  const face = {
    getCurrentTime: () => state.time,
    getDuration: () => 60,
    getPlayerState: () => state.state,
    ...Object.fromEntries(
      ["mute", "playVideo", "unloadModule", "destroy", "seekTo"].map((name) => [
        name,
        verb(name),
      ]),
    ),
  };
  const opened = openPage((window) => {
    function Player(_id: string, given: typeof setup): typeof face {
      Object.assign(setup, given);
      return face;
    }
    Object.assign(window, { YT: { Player } });
  });
  (opened.onYouTubeIframeAPIReady as () => void)();
  const emit = (name: string, data = 0): void =>
    setup.events?.[name]?.({ target: face, data });
  return { player: state, setup, emit, stop, page: opened };
}

describe("StageEmbed on a device", () => {
  it("takes the shape of the video when it is told, in the same page", () => {
    const embed = (shape?: { width: number; height: number }) => (
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={60}
        shape={shape}
      />
    );
    const { rerender } = render(embed());
    const frame = screen.getByTestId("stage-embed");
    const { __reactLayoutHandler: tell } =
      frame.parentElement as unknown as {
        __reactLayoutHandler: (event: object) => void;
      };
    act(() => tell({ nativeEvent: { layout: { width: 1920, height: 1080 } } }));
    expect(frame).toHaveStyle({ width: "1920px", height: "1080px" });
    rerender(embed({ width: 720, height: 1280 }));
    expect(frame).toHaveStyle({ width: "607px", height: "1080px" });
    expect(device.mounted).toBe(1);
  });

  it("builds the player on the privacy origin, mutes and starts it, and shows it once its picture is clean", async () => {
    const onShown = vi.fn();
    render(
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={60}
        onShown={onShown}
      />,
    );
    expect(view().source.baseUrl).toBe("https://www.youtube-nocookie.com");
    const { player, setup, emit, page } = openPlayer();
    await pass(0);
    expect(setup.videoId).toBe("dQw4w9WgXcQ");
    emit("onReady");
    expect(player.calls).toEqual(
      expect.arrayContaining(["mute", "playVideo", "unloadModule"]),
    );
    player.state = 1;
    emit("onStateChange", 1);
    expect(onShown).not.toHaveBeenCalled();
    await pass(4600);
    expect(onShown.mock.calls).toEqual([[true]]);
    page.close();
  });

  it("gives the player its own reason, and destroys it", async () => {
    const onFail = vi.fn();
    render(
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={60}
        onFail={onFail}
      />,
    );
    const { player, emit, page } = openPlayer();
    await pass(0);
    emit("onError", 150);
    expect(onFail.mock.calls).toEqual([["embed-blocked"]]);
    expect(player.calls).toContain("destroy");
    expect(screen.queryAllByTestId("web-view")).toHaveLength(0);
    page.close();
  });

  it("is offline when the page does not open or never answers, and never loads an invalid id", async () => {
    const lost = vi.fn();
    render(
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={60}
        onFail={lost}
      />,
    );
    await act(async () => view().onError());
    expect(lost.mock.calls).toEqual([["offline"]]);
    const silent = vi.fn();
    render(
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={9}
        onFail={silent}
      />,
    );
    await pass(9000);
    expect(silent.mock.calls).toEqual([["offline"]]);
    const invalid = vi.fn();
    render(
      <StageEmbed
        provider="youtube"
        videoId="live_stream"
        fit="contain"
        stallSeconds={9}
        onFail={invalid}
      />,
    );
    expect(invalid.mock.calls).toEqual([["invalid"]]);
    expect(screen.queryAllByTestId("web-view")).toHaveLength(0);
  });

  it("is not a stall while the page says the playhead moves, and is one when it stops", async () => {
    const onFail = vi.fn();
    render(
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={5}
        onFail={onFail}
      />,
    );
    const { player, emit, stop, page } = openPlayer();
    await pass(0);
    emit("onReady");
    player.state = 1;
    emit("onStateChange", 1);
    for (let second = 1; second <= 15; second += 1) {
      player.time = second;
      await pass(1000);
    }
    expect(onFail).not.toHaveBeenCalled();
    stop();
    await pass(6000);
    expect(onFail.mock.calls).toEqual([["stall"]]);
    page.close();
  });

  it("is out of sight until its picture is clean", async () => {
    render(
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={60}
      />,
    );
    const { player, emit, page } = openPlayer();
    await pass(0);
    emit("onReady");
    player.state = 1;
    emit("onStateChange", 1);
    await pass(4000);
    expect(screen.getByTestId("stage-embed")).toHaveStyle({ opacity: "0" });
    await pass(600);
    expect(screen.getByTestId("stage-embed")).toHaveStyle({ opacity: "1" });
    page.close();
  });

  it("is offline at once when the script of the API does not load", async () => {
    const onFail = vi.fn();
    render(
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={60}
        onFail={onFail}
      />,
    );
    const page = openPage();
    page.document
      .querySelector("script[src]")
      ?.dispatchEvent(new page.Event("error"));
    await pass(0);
    expect(onFail.mock.calls).toEqual([["offline"]]);
    page.close();
  });

  it("ignores a word it does not know", async () => {
    const onFail = vi.fn();
    render(
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={60}
        onFail={onFail}
      />,
    );
    const { page } = openPlayer();
    await pass(0);
    for (const type of ["news", "toString", 7, null]) {
      expect(() =>
        view().onMessage({ nativeEvent: { data: JSON.stringify({ type }) } }),
      ).not.toThrow();
    }
    expect(onFail).not.toHaveBeenCalled();
    page.close();
  });

  it("plays again, and is never offline, on a screen React hid and showed again", async () => {
    const onFail = vi.fn();
    const onShown = vi.fn();
    const { hide, show } = hideable(
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={9}
        onFail={onFail}
        onShown={onShown}
      />,
    );
    const players: ReturnType<typeof openPlayer>[] = [];
    const play = async (): Promise<void> => {
      // A page says that the API is there ONCE: only one opened since the last says it again.
      if (device.mounted > device.opened) players.push(openPlayer());
      const player = players.at(-1);
      await pass(0);
      player?.emit("onReady");
      player?.emit("onStateChange", 1);
      for (let second = 1; second <= 10; second += 1) {
        if (player) Object.assign(player.player, { state: 1, time: second });
        await pass(1000);
      }
    };
    await play();
    await hide();
    await pass(20_000);
    await show();
    const shownAgain = screen.getByTestId("stage-embed").style.opacity;
    await play();
    expect(onFail).not.toHaveBeenCalled();
    expect(shownAgain).toBe("0");
    expect(onShown.mock.calls).toEqual([[true], [false], [true]]);
  });
});

/**
 * A screen that is there before anyone sees it, then shown: React draws it hidden and runs no effect
 * until then. `load` opens every web view as soon as it is drawn, hidden or not, as an engine does.
 */
function preDrawn(stage: React.ReactElement, open: () => void) {
  const opened = new Set<Element>();
  const load = async (): Promise<void> => {
    const drawn = screen.queryAllByTestId("web-view");
    for (const element of drawn.filter((each) => !opened.has(each))) {
      opened.add(element);
      open();
    }
    await pass(0);
  };
  const screenOf = (mode: "hidden" | "visible"): React.ReactElement => (
    <React.Activity mode={mode}>{stage}</React.Activity>
  );
  const { rerender } = render(screenOf("hidden"));
  const turnTo = async (mode: "hidden" | "visible"): Promise<void> => {
    await act(async () => rerender(screenOf(mode)));
  };
  return { load, hide: () => turnTo("hidden"), show: () => turnTo("visible") };
}

/** Lets the player run for ten seconds, its playhead moving. */
async function playOn(
  player: ReturnType<typeof openPlayer> | undefined,
): Promise<void> {
  player?.emit("onReady");
  player?.emit("onStateChange", 1);
  for (let second = 1; second <= 10; second += 1) {
    if (player) Object.assign(player.player, { state: 1, time: second });
    await pass(1000);
  }
}

describe("a stage on a screen that starts hidden", () => {
  it("StageEmbed plays once shown, and is never offline", async () => {
    const onFail = vi.fn();
    const onShown = vi.fn();
    const players: ReturnType<typeof openPlayer>[] = [];
    const { load, show } = preDrawn(
      <StageEmbed
        provider="youtube"
        videoId="dQw4w9WgXcQ"
        fit="contain"
        stallSeconds={9}
        onFail={onFail}
        onShown={onShown}
      />,
      () => void players.push(openPlayer()),
    );
    await load();
    await pass(20_000);
    // It opens no page that nobody hears, and one once shown.
    expect(players).toHaveLength(0);
    await show();
    await load();
    await playOn(players.at(-1));
    expect(players).toHaveLength(1);
    expect(onFail).not.toHaveBeenCalled();
    expect(onShown.mock.calls).toEqual([[true]]);
  });

  it("StageVideo hears a refused start once shown, once", async () => {
    const onFail = vi.fn();
    const { load, show } = preDrawn(
      <StageVideo
        src="https://a.test/a.mp4"
        fit="cover"
        stallSeconds={5}
        onFail={onFail}
      />,
      () =>
        void openVideo(() =>
          Promise.reject(
            Object.assign(new Error("no"), { name: "NotAllowedError" }),
          ),
        ),
    );
    await load();
    await pass(20_000);
    expect(onFail).not.toHaveBeenCalled();
    await show();
    await load();
    await pass(20_000);
    expect(onFail.mock.calls).toEqual([["play-rejected"]]);
  });

  it("is one page and one verdict after fast turns, a page lost while hidden and StrictMode", async () => {
    const onFail = vi.fn();
    const players: ReturnType<typeof openPlayer>[] = [];
    const { load, hide, show } = preDrawn(
      <React.StrictMode>
        <StageEmbed
          provider="youtube"
          videoId="dQw4w9WgXcQ"
          fit="contain"
          stallSeconds={9}
          onFail={onFail}
        />
      </React.StrictMode>,
      () => void players.push(openPlayer()),
    );
    await show();
    await hide();
    await show();
    await hide();
    await act(async () => view().onError());
    await show();
    expect(screen.getAllByTestId("web-view")).toHaveLength(1);
    await load();
    await playOn(players.at(-1));
    expect(onFail).not.toHaveBeenCalled();
    // The playhead stops: that is the one verdict, whatever is hidden and shown after it.
    players.at(-1)?.stop();
    await pass(10_000);
    await hide();
    await show();
    await pass(20_000);
    expect(onFail.mock.calls).toEqual([["stall"]]);
  });
});
