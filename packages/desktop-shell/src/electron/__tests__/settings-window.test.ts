import { describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS_WINDOW_SIZE, settingsWindowSpec } from "../settings-window";

/** FUT-4632: the host sizes the settings window; 720 x 640 stays the default. */

const base = { settingsUrl: "app://settings" };

describe("settingsWindowSpec", () => {
  it("is 720 x 640 for a host that says nothing, as it always was", () => {
    expect(settingsWindowSpec("settings", base)).toEqual({
      key: "settings",
      url: "app://settings",
      width: 720,
      height: 640,
    });
    expect(DEFAULT_SETTINGS_WINDOW_SIZE).toEqual({ width: 720, height: 640 });
  });

  it("takes the host's width and height", () => {
    expect(settingsWindowSpec("settings", { ...base, settingsWindow: { width: 960, height: 800 } })).toMatchObject({
      width: 960,
      height: 800,
    });
  });

  it("keeps the default for a side the host left out", () => {
    expect(settingsWindowSpec("settings", { ...base, settingsWindow: { height: 900 } })).toMatchObject({
      width: 720,
      height: 900,
    });
  });

  it("falls back to the default for a side that is not a positive number", () => {
    for (const bad of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(settingsWindowSpec("settings", { ...base, settingsWindow: { width: bad, height: bad } })).toMatchObject({
        width: 720,
        height: 640,
      });
    }
  });

  it("still carries the preload, and only when given", () => {
    expect(settingsWindowSpec("settings", { ...base, settingsPreload: "/p.js" })).toHaveProperty("preload", "/p.js");
    expect(settingsWindowSpec("settings", base)).not.toHaveProperty("preload");
  });
});
