import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UploadProgress, useUploadTimeLeft, type UploadProgressCopy, type UploadProgressValue } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { hexToRgb } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
  };
});

const COPY: UploadProgressCopy = {
  preparing: 'Adjusting the photo',
  sending: 'Sending photo',
  saving: 'Photo sent, saving…',
  step: (n, of) => `${n} of ${of}`,
  secondsLeft: (n) => `About ${n} s left`,
  totalSecondsLeft: (n) => `About ${n} s left in all`,
  percent: (n) => `${n}%`,
};
const PREPARING: UploadProgressValue = { stage: 'preparing', fraction: 0.3, secondsLeft: 2.2, step: 1, totalSecondsLeft: 6.4 };
const SENDING: UploadProgressValue = { stage: 'sending', fraction: 0.62, secondsLeft: 4.1, step: 2, totalSecondsLeft: 4.1 };
const SAVING: UploadProgressValue = { stage: 'saving', fraction: null, secondsLeft: null, step: 3, totalSecondsLeft: null };

const text = (part: string) => screen.queryByTestId(`upload-progress-${part}`)?.textContent ?? null;
const bar = () => screen.getByRole('progressbar', { name: 'Sending photo' });

describe('UploadProgress (native): what each stage says', () => {
  it('draws nothing while idle but keeps the empty live region', () => {
    render(<UploadProgress progress={null} copy={COPY} />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
    expect(screen.getByTestId('upload-progress')).toHaveAttribute('data-stage', 'idle');
  });

  it('preparing: the word, its step and the total time', () => {
    render(<UploadProgress progress={PREPARING} copy={COPY} />);
    expect([text('stage'), text('figure'), text('time')]).toEqual(['Adjusting the photo', '1 of 3', 'About 7 s left in all']);
    expect(screen.getByTestId('upload-progress')).toHaveAttribute('data-stage', 'preparing');
  });

  it('sending: the percentage, the time and a bar named by the stage', () => {
    render(<UploadProgress progress={SENDING} copy={COPY} />);
    expect([text('stage'), text('figure'), text('time')]).toEqual(['Sending photo', '62%', 'About 5 s left']);
    expect(bar()).toHaveAttribute('aria-valuenow', '62');
    expect(screen.getByTestId('upload-progress-bar')).toContainElement(bar());
  });

  it.each([1.4, -0.2])('keeps a fraction of %s inside the bar', (fraction) => {
    render(<UploadProgress progress={{ ...SENDING, fraction }} copy={COPY} />);
    expect(bar()).toHaveAttribute('aria-valuenow', fraction > 1 ? '100' : '0');
  });

  it.each([
    ['saving', SAVING, 'Photo sent, saving…'],
    ['an unknown fraction', { ...SENDING, fraction: null, secondsLeft: null }, 'Sending photo'],
  ])('%s: a spinner a screen reader skips, no bar and no number', (_name, progress, word) => {
    render(<UploadProgress progress={progress} copy={COPY} />);
    expect(text('stage')).toBe(word);
    expect(screen.getByTestId('upload-progress-spinner')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
    expect([text('figure'), text('time')]).toEqual([null, null]);
  });

  it('compact: the bar alone, the word still in the live region but not drawn', () => {
    render(<UploadProgress progress={SENDING} copy={COPY} size="compact" />);
    expect(bar()).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Sending photo');
    expect(screen.getByRole('status')).toHaveStyle({ position: 'absolute', width: '1px' });
    expect([text('figure'), text('time')]).toEqual([null, null]);
    expect(screen.getByTestId('upload-progress')).toHaveAttribute('data-size', 'compact');
  });

  it('takes the test id and the style of its caller', () => {
    render(<UploadProgress progress={SENDING} copy={COPY} dataTestId="photo" style={{ marginTop: 7 }} />);
    expect(screen.getByTestId('photo')).toHaveStyle({ marginTop: '7px' });
    expect(screen.getByTestId('photo-stage')).toHaveTextContent('Sending photo');
  });

  it('writes in the theme inks, in the dark too', () => {
    const theme = createUiTheme({ mode: 'dark' });
    render(
      <UiProvider theme={theme}>
        <UploadProgress progress={SENDING} copy={COPY} />
      </UiProvider>,
    );
    const ink = (color: string) => (color.startsWith('#') ? hexToRgb(color) : color);
    expect(screen.getByTestId('upload-progress-stage')).toHaveStyle({ color: ink(theme.palette.text.primary) });
    expect(screen.getByTestId('upload-progress-time')).toHaveStyle({ color: ink(theme.palette.text.secondary) });
  });
});

describe('UploadProgress (native): what is announced', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is one polite node from idle on, holding the stage word and never a percent', () => {
    const { rerender } = render(<UploadProgress progress={null} copy={COPY} />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    for (const progress of [PREPARING, SENDING, { ...SENDING, fraction: 0.9 }, SAVING]) {
      rerender(<UploadProgress progress={progress} copy={COPY} />);
      expect(screen.getByRole('status')).toBe(status);
      expect(status.textContent).toBe(COPY[progress.stage]);
    }
  });

  it('speaks each stage once on iOS, which has no live region', () => {
    const speak = vi.fn();
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: speak });
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const { rerender } = render(<UploadProgress progress={null} copy={COPY} />);
    expect(speak).not.toHaveBeenCalled();
    rerender(<UploadProgress progress={SENDING} copy={COPY} />);
    rerender(<UploadProgress progress={{ ...SENDING, fraction: 0.9 }} copy={COPY} />);
    rerender(<UploadProgress progress={SAVING} copy={COPY} />);
    expect(speak.mock.calls.map(([word]) => word)).toEqual(['Sending photo', 'Photo sent, saving…']);
  });
});

describe('useUploadTimeLeft from the native entry', () => {
  function Seconds({ progress }: { progress: UploadProgressValue }) {
    return <>{useUploadTimeLeft(progress)?.seconds}</>;
  }

  it('rounds up and never jumps up by more than one second in a stage', () => {
    const { container, rerender } = render(<Seconds progress={{ ...SENDING, secondsLeft: 4 }} />);
    expect(container).toHaveTextContent('4');
    rerender(<Seconds progress={{ ...SENDING, secondsLeft: 11 }} />);
    expect(container).toHaveTextContent('5');
  });
});
