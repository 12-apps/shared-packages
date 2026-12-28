import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { focusByTestId } from './focus-by-test-id.native';
import * as utils from './index.native';

/** Native half: react-native-web writes `testID` to the page; a device has no page to look in. */
describe('focusByTestId (native)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is one of the utils', () => expect(utils.focusByTestId).toBe(focusByTestId));

  it('focuses a pressable by its testID under react-native-web', async () => {
    render(<Pressable testID="go" role="button" />);
    expect(focusByTestId('go')).toBe(true);
    await waitFor(() => expect(screen.getByTestId('go')).toHaveFocus());
  });

  it('lands on a View that is no control, and answers false for an id nothing draws', async () => {
    render(<View testID="card" />);
    expect(focusByTestId('card')).toBe(true);
    await waitFor(() => expect(screen.getByTestId('card')).toHaveFocus());
    expect(focusByTestId('gone')).toBe(false);
    await waitFor(() => expect(screen.getByTestId('card')).toHaveFocus());
  });

  it('answers false on a device, where nothing is found by a test id', () => {
    vi.stubGlobal('document', undefined);
    expect(focusByTestId('go')).toBe(false);
  });
});
