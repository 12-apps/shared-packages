import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { webViews } from '../../__tests__/fake-web-view';
import { MediaSlot } from '../index';

/** THE SLOT ON A DEVICE (FUT-9438): the same source, over the native build of `@12-apps/ui/media/MediaStage`. */
beforeEach(() => {
  vi.useFakeTimers();
  webViews.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
});

const pass = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
const latest = () => webViews[0];

describe('MediaSlot on React Native', () => {
  it('draws no HTML media element: the video is a page of the web view, over a blurred poster', () => {
    const { container } = render(<MediaSlot kind="video" src="https://a.test/a.mp4" poster="https://a.test/p.png" fit="contain-on-blur" stallSeconds={5} />);
    expect(container.querySelectorAll('video, iframe')).toHaveLength(0);
    expect(latest()?.html).toContain('https://a.test/a.mp4');
    expect(screen.getByTestId('media-slot-video')).toBeTruthy();
    expect(screen.getAllByTestId('stage-image')).toHaveLength(1);
  });

  it('tells the host once, of the failure that came first', () => {
    const onFail = vi.fn();
    render(<MediaSlot kind="video" src="https://a.test/a.mp4" fit="cover" stallSeconds={5} onFail={onFail} />);
    act(() => {
      latest()?.say({ type: 'refused', name: 'NotAllowedError' });
      latest()?.say({ type: 'error' });
    });
    pass(20_000);
    expect(onFail.mock.calls).toEqual([['play-rejected']]);
  });

  it('shows an image, and a stall when it never loads', () => {
    const onFail = vi.fn();
    render(<MediaSlot kind="image" src="https://a.test/a.png" poster="https://a.test/p.png" fit="cover" stallSeconds={5} alt="Two burgers" onFail={onFail} />);
    expect(screen.getByTestId('media-slot-image').getAttribute('aria-label')).toBe('Two burgers');
    pass(5000);
    expect(onFail.mock.calls).toEqual([['stall']]);
  });

  it('plays a YouTube video in the web view, over its own thumbnail', () => {
    render(<MediaSlot kind="youtube" videoId="dQw4w9WgXcQ" fit="contain-on-blur" stallSeconds={5} />);
    expect(latest()?.html).toContain('https://www.youtube.com/iframe_api');
    expect(screen.getByTestId('media-slot-poster')).toBeTruthy();
    expect(screen.getByTestId('media-slot-youtube')).toBeTruthy();
  });
});
