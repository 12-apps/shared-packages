import CircularProgress from '@mui/material/CircularProgress/index.js';
import type * as React from 'react';

import { ButtonProgressContent } from './Button.progress';
import type { ButtonContentProps } from './Button.types';
import { rem } from '../../../tokens/relative';

/**
 * The label while the button loads (FUT-3646): still in the DOM and in the
 * accessibility tree, only transparent. The spinner used to REPLACE it, which
 * left the button with no accessible name — a screen reader on it heard just
 * "button, dimmed" — and let it shrink to the spinner's width mid-press.
 *
 * `opacity`, never `visibility: hidden` or `display: none`: those two take the
 * text out of the accessibility tree, which is the bug again.
 */
export const LOADING_LABEL_STYLE: React.CSSProperties = { opacity: 0 };

/** The spinner, centred over the label it stands in for. */
const LOADING_SPINNER_STYLE: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

/**
 * What the button holds: its progress while one runs, else its children, or,
 * while loading, the children made transparent under a spinner.
 */
export function ButtonContent({ progress, loading, theme, testId, labelStyle, children }: ButtonContentProps): React.ReactElement {
  if (progress) return <ButtonProgressContent progress={progress} labelStyle={labelStyle} theme={theme} testId={testId} />;
  if (!loading) return <>{children}</>;
  return (
    <>
      <span style={{ ...labelStyle, ...LOADING_LABEL_STYLE }} data-testid={testId('busy-label')}>
        {children}
      </span>
      <span style={LOADING_SPINNER_STYLE}>
        <CircularProgress size={rem(theme, 16)} color="inherit" data-testid={testId('loading')} />
      </span>
    </>
  );
}
