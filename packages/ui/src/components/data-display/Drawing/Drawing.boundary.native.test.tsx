import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Drawing } from './Drawing.native';

/**
 * On a device some attributes are read only while drawing, past `SvgXml`'s own
 * catch; react-native-svg's web build reads none of them, so it is stood in for.
 */
vi.mock('react-native-svg', () => ({
  SvgXml: ({ xml }: { xml: string }) => {
    if (xml.includes('broken')) throw new Error('transform: expected a function');
    return <svg />;
  },
}));

afterEach(() => vi.restoreAllMocks());

describe('Drawing (native) when drawing throws', () => {
  it('keeps the screen up with an empty box, and draws the next text', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const screenWith = (svg: string) => (
      <div>
        <Drawing svg={svg} width={32} height={32} />
        <p>still here</p>
      </div>
    );
    const { rerender } = render(screenWith('<svg transform="broken("></svg>'));
    expect(screen.getByText('still here')).toBeInTheDocument();
    expect(screen.getByTestId('drawing').querySelectorAll('svg')).toHaveLength(0);
    rerender(screenWith('<svg></svg>'));
    expect(screen.getByTestId('drawing').querySelectorAll('svg')).toHaveLength(1);
  });
});
