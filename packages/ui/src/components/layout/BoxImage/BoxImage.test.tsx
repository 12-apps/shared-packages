import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import { BoxImage } from './index';

describe('BoxImage (web)', () => {
  it('is named by its alt, hidden from a screen reader with an empty one, and reports a failed load', () => {
    const onError = vi.fn();
    const ref = React.createRef<HTMLImageElement>();
    render(
      <>
        <BoxImage ref={ref} src="/pizza.png" alt="A pizza" onError={onError} />
        <BoxImage src="/dots.png" alt="" dataTestId="dots" />
      </>,
    );
    expect(ref.current).toBe(screen.getByRole('img', { name: 'A pizza' }));
    expect(screen.getByTestId('dots')).toHaveAttribute('alt', '');
    expect(screen.getAllByRole('img')).toHaveLength(1);
    fireEvent.error(screen.getByRole('img'));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('types the shapes the screens write', () => {
    const nodes = [
      <BoxImage
        ref={(el) => {
          expectTypeOf(el).toEqualTypeOf<HTMLImageElement | null>();
        }}
        src="/a.png"
        alt=""
        loading="lazy"
        onError={(event) => {
          event.currentTarget.src = '/b.png';
        }}
        sx={{ objectFit: 'cover' }}
      />,
      // @ts-expect-error an image holds no children
      <BoxImage>x</BoxImage>,
      // @ts-expect-error the element is the component's own
      <BoxImage component="div" />,
    ];
    expect(nodes).toHaveLength(3);
  });
});
