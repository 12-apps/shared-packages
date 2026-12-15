import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { VisuallyHidden } from './VisuallyHidden';

describe('VisuallyHidden (web)', () => {
  it('keeps its text in the document under the clip pattern', () => {
    render(<VisuallyHidden dataTestId="h" id="count-name">3 devices</VisuallyHidden>);
    const hidden = screen.getByTestId('h');
    expect(hidden).toHaveTextContent('3 devices');
    expect(hidden).toHaveAttribute('id', 'count-name');
    expect(hidden).toHaveStyle({ position: 'absolute', overflow: 'hidden', whiteSpace: 'nowrap' });
    expect(hidden).not.toHaveAttribute('aria-hidden');
  });

  it('never hides from assistive technology', () => {
    render(<VisuallyHidden dataTestId="h">read aloud</VisuallyHidden>);
    const style = getComputedStyle(screen.getByTestId('h'));
    expect(style.display).not.toBe('none');
    expect(style.visibility).not.toBe('hidden');
  });

  it('names a control through aria-describedby', () => {
    render(
      <>
        <button type="button" aria-describedby="why">Open</button>
        <VisuallyHidden id="why">opens the device</VisuallyHidden>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Open' })).toHaveAccessibleDescription('opens the device');
  });
});
