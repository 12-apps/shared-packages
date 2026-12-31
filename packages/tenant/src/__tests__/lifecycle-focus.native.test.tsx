/**
 * What the lifecycle screens ask of a page, where there is none (FUT-7314).
 * A device has no `document`, no focus to lose and no address: the focus hooks
 * stay still, and the read-only toast takes the path the host answers.
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createClosingScreens } from '../lifecycle/react/index.native';
import { useFocusOnChange, useFocusWhen } from '../lifecycle/react/focus';
import type { FocusPlace } from '../lifecycle/react/focus-place';
import { answered, closingConfig, hostState } from './lifecycle-react-fixtures';

const WORDS = { seeClosing: '«h.seeClosing»' };
const refused = () => answered(403, 'read only now', { code: 'WARD_READ_ONLY' });

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
});

describe('the focus with no page', () => {
  it('moves nothing on a change of state, and does not fail', () => {
    const focus = vi.fn();
    const place: FocusPlace = { attach: () => undefined, node: () => ({ focus }) };
    function Screen({ state }: { state: string }) {
      useFocusOnChange(state, place.node);
      useFocusWhen(state === 'after', place);
      return null;
    }
    const { rerender } = render(<Screen state="before" />);
    vi.stubGlobal('document', undefined);
    expect(() => rerender(<Screen state="after" />)).not.toThrow();
    expect(focus).not.toHaveBeenCalled();
  });
});

describe('the read-only refusal with no address', () => {
  it('has no way out when the host answers no path', () => {
    vi.stubGlobal('location', undefined);
    const toast = vi.fn();
    createClosingScreens(closingConfig(hostState(), toast)).interceptReadOnly(refused(), WORDS);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls[0]?.[1]).toMatchObject({ actions: undefined });
  });

  it("goes to the close page of the tenant in the host's own path", () => {
    vi.stubGlobal('location', undefined);
    const toast = vi.fn();
    const navigate = vi.fn();
    const config = { ...closingConfig(hostState(), toast, navigate), currentPath: () => '/console/north/wards' };
    createClosingScreens(config).interceptReadOnly(refused(), WORDS);
    toast.mock.calls[0]?.[1].actions[0].onClick();
    expect(navigate).toHaveBeenCalledWith('/console/north/settings/wind-down');
  });
});
