import { focusTarget, type FocusTarget } from './focus-by-test-id.core';

/** The page react-native-web draws on, typed by hand: native code is checked with no DOM. A device has none. */
interface Page {
  querySelector: (selector: string) => FocusTarget | null;
}

/**
 * As on the web, under react-native-web, which writes `testID` to the page.
 * On a device nothing is found by a test id, so it moves nothing and answers
 * `false`: a screen that runs there focuses its own ref.
 */
export function focusByTestId(id: string): boolean {
  const { document: page } = globalThis as { document?: Page };
  const target = page?.querySelector(`[data-testid="${id.replace(/["\\]/gu, '\\$&')}"]`);
  if (!target) return false;
  focusTarget(target);
  return true;
}
