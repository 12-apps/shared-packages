import type { WindowSpec } from "./windows";

/** The settings window's size when the host says nothing: what it always was. */
export const DEFAULT_SETTINGS_WINDOW_SIZE = Object.freeze({ width: 720, height: 640 });

/**
 * What the settings window is opened with.
 *
 * Pure, so the size rule is asserted without a display: a size the host gives
 * wins, a missing or unusable side (not a positive finite number) falls back
 * to that side of the default, and nothing else about the window changes.
 */
export function settingsWindowSpec(
  key: string,
  options: {
    settingsUrl: string;
    settingsPreload?: string;
    settingsWindow?: { width?: number; height?: number };
  },
): WindowSpec {
  const usable = (value: number | undefined, fallback: number): number =>
    value !== undefined && Number.isFinite(value) && value > 0 ? Math.round(value) : fallback;
  return {
    key,
    url: options.settingsUrl,
    width: usable(options.settingsWindow?.width, DEFAULT_SETTINGS_WINDOW_SIZE.width),
    height: usable(options.settingsWindow?.height, DEFAULT_SETTINGS_WINDOW_SIZE.height),
    ...(options.settingsPreload === undefined ? {} : { preload: options.settingsPreload }),
  };
}
