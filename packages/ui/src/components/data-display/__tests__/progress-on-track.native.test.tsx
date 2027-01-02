import { cleanup, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';

import { progressOnTrackCases } from './progress-on-track.cases';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Box } from '../../layout/Box/Box.native';
import { Progress } from '../Progress/index.native';
import { progressPalette } from '../Progress/Progress.metrics';

afterEach(cleanup);

/** The colour a ring is drawn in. */
const strokeIn = (id: string): string | undefined => {
  const ring = screen.queryByTestId(id)?.querySelector('circle');
  return ring ? ring.style.stroke || (ring.getAttribute('stroke') ?? undefined) : undefined;
};

progressOnTrackCases('native', progressPalette, (theme, around, props) => {
  render(<UiProvider theme={theme}><Box {...around} testID="around"><Progress {...props} testID="p" /></Box></UiProvider>);
  const groundOf = (part: Element): string => getComputedStyle(part).backgroundColor;
  const lies = { around: groundOf(screen.getByTestId('around')) };
  try {
    if (props.variant === 'circular') return { ...lies, fills: [strokeIn('p-circular') ?? ''], track: strokeIn('p-track') };
    const bar = screen.getByTestId('p-linear');
    return { ...lies, fills: [groundOf(bar.firstElementChild as Element)], track: groundOf(bar) };
  } finally {
    cleanup();
  }
});
