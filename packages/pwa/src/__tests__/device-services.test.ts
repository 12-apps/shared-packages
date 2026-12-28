// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import pkg from "../../package.json" with { type: "json" };
import * as web from "../index";
import * as device from "../index.native";
import * as webGesture from "../pull-gesture";
import * as deviceGesture from "../pull-gesture.native";

/**
 * The services as a device reads them, in an environment with no `window` and
 * no `document`: a browser global read on any of these paths throws here.
 */
describe("the root entry on a device", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("exports every name the web root does", () => {
    expect(Object.keys(device).sort()).toEqual(Object.keys(web).sort());
    expect(Object.keys(deviceGesture).sort()).toEqual(Object.keys(webGesture).sort());
  });

  it("runs with no browser globals", () => {
    expect(typeof window).toBe("undefined");
    expect(typeof document).toBe("undefined");
  });

  it("is an installed, handheld app with nothing to add to a home screen", () => {
    expect(device.isStandalone()).toBe(true);
    expect(device.isHandheld()).toBe(true);
    expect(device.isIosInstallable()).toBe(false);
  });

  it("says the user has no reload of their own", () => {
    expect(device.needsPullToRefresh()).toBe(true);
    expect(device.isInstalledHandheld()).toBe(true);
  });

  it("claims, arms and releases a pull by the same arithmetic as the web", () => {
    const pull = (create: typeof device.createPullTracker): unknown[] => {
      const tracker = create();
      tracker.begin({ x: 0, y: 0 });
      return [
        tracker.move({ x: 0, y: 5 }),
        tracker.move({ x: 0, y: 60 }),
        tracker.move({ x: 0, y: 200 }),
        tracker.release(),
      ];
    };
    const onDevice = pull(device.createPullTracker);
    expect(onDevice).toEqual(pull(web.createPullTracker));
    expect(onDevice.at(-1)).toBe(true);
  });

  it("has no document to be at the top of, and no element to hold a pull back", () => {
    expect(device.documentAtTop()).toBe(false);
    expect(device.pullBlockedBy(null, null)).toBe(false);
    expect(device.PULL_REFRESH_OPT_OUT_ATTR).toBe(web.PULL_REFRESH_OPT_OUT_ATTR);
  });

  it("never touches a service worker, even where one is exposed", () => {
    const register = vi.fn();
    const getRegistration = vi.fn();
    vi.stubGlobal("navigator", { serviceWorker: { register, getRegistration } });
    device.registerServiceWorker({ path: "/sw.js" });
    device.postToServiceWorker({ type: "icon" });
    expect(register).not.toHaveBeenCalled();
    expect(getRegistration).not.toHaveBeenCalled();
  });
});

describe("reloadApp on a device", () => {
  it("waits for the host's reload", async () => {
    const finish = vi.fn();
    const reload = vi.fn(() => new Promise<void>((resolve) => finish.mockImplementation(resolve)));
    const settled = vi.fn();
    const running = device.reloadApp({ reload }).then(settled);
    await Promise.resolve();
    expect(reload).toHaveBeenCalledOnce();
    expect(settled).not.toHaveBeenCalled();
    finish();
    await running;
    expect(settled).toHaveBeenCalledOnce();
  });

  it("hands a failed reload back to the caller", async () => {
    await expect(
      device.reloadApp({ reload: () => Promise.reject(new Error("no update service")) }),
    ).rejects.toThrow("no update service");
    await expect(
      device.reloadApp({
        reload: () => {
          throw new Error("refused");
        },
      }),
    ).rejects.toThrow("refused");
  });
});

describe("the react-native export condition", () => {
  it.each([
    [".", "./src/index.native.ts"],
    ["./platform", "./src/platform.native.ts"],
    ["./reload", "./src/reload.native.ts"],
    ["./pull-gesture", "./src/pull-gesture.native.ts"],
  ] as const)("sends %s to its device build, before the default", (entry, file) => {
    const target = pkg.exports[entry];
    expect(Object.keys(target)).toEqual(["react-native", "default"]);
    expect(target["react-native"]).toBe(file);
  });
});
