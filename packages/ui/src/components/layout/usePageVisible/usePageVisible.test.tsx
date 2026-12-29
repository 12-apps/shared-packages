import { act, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { usePageVisible } from './usePageVisible';

const stand = (state: DocumentVisibilityState): void => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
};
const change = (state: DocumentVisibilityState): void => {
  stand(state);
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
};
const pageShow = (persisted: boolean): void => {
  act(() => void window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted })));
};

function Probe(): React.JSX.Element {
  return <p>{usePageVisible() ? 'seen' : 'unseen'}</p>;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('usePageVisible (web)', () => {
  it('follows the page off the screen and back', () => {
    const { result } = renderHook(() => usePageVisible());
    expect(result.current).toBe(true);
    change('hidden');
    expect(result.current).toBe(false);
    change('visible');
    expect(result.current).toBe(true);
  });

  it('is false from the first render of a page opened behind another', () => {
    stand('hidden');
    const seen: boolean[] = [];
    renderHook(() => seen.push(usePageVisible()));
    expect(seen[0]).toBe(false);
  });

  it('reads again when the back-forward cache brings the page back, and only then', () => {
    stand('hidden');
    const { result } = renderHook(() => usePageVisible());
    stand('visible');
    pageShow(false);
    expect(result.current).toBe(false);
    pageShow(true);
    expect(result.current).toBe(true);
  });

  it('stops listening once it is gone', () => {
    const offDocument = vi.spyOn(document, 'removeEventListener');
    const offWindow = vi.spyOn(window, 'removeEventListener');
    renderHook(() => usePageVisible()).unmount();
    expect(offDocument).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    expect(offWindow).toHaveBeenCalledWith('pageshow', expect.any(Function));
  });

  it('renders on a server, with no document, as on screen', () => {
    vi.stubGlobal('document', undefined);
    expect(renderToString(<Probe />)).toBe('<p>seen</p>');
  });
});
