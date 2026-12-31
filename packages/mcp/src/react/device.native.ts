/** The device's side of `device.ts`. */

import { Linking } from "react-native";

/** An app has no page to load anew: only its host knows how to read the connections again. */
export const defaultRetest: (() => void) | undefined = undefined;

/** A device has no numbered list: the screen writes the numbers. */
export const LIST_WRITES_NUMBERS: boolean = false;

/** Hand an address to the system, which picks the app that opens it. One that no app opens is left alone. */
export const openAddress = (url: string): void => {
  Linking.openURL(url).catch(() => undefined);
};
