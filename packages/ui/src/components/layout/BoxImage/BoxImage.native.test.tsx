import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Image } from 'react-native';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { BoxImage } from './index.native';

describe('BoxImage (native)', () => {
  it('is an image named by its alt, sized by the box props', () => {
    render(<BoxImage src="/pizza.png" alt="A pizza" loading="lazy" width={80} height={60} dataTestId="i" />);
    const image = screen.getByTestId('i');
    expect(image).toHaveAttribute('role', 'img');
    expect(image).toHaveAttribute('aria-label', 'A pizza');
    expect(image).toHaveStyle({ width: '80px', height: '60px' });
    expect(image.outerHTML).toContain('/pizza.png');
    expect(image.outerHTML).not.toContain('loading');
  });

  it('hides a decorative one, and says nothing of one with no alt', () => {
    render(
      <>
        <BoxImage src="/dots.png" alt="" testID="dots" />
        <BoxImage src="/dots.png" testID="none" />
      </>,
    );
    expect(screen.getByTestId('dots')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryAllByRole('img', { name: /./u })).toHaveLength(0);
    expect(screen.getByTestId('none')).not.toHaveAttribute('aria-label');
  });

  it('draws nothing with no src', () => {
    render(<BoxImage alt="A pizza" testID="empty" />);
    expect(screen.getByTestId('empty').outerHTML).not.toContain('url(');
  });

  it('types the shapes a shared screen writes', () => {
    const nodes = [
      <BoxImage
        ref={(el) => {
          expectTypeOf(el).toEqualTypeOf<React.ComponentRef<typeof Image> | null>();
        }}
        src="/a.png"
        alt=""
        onError={(event) => void event.nativeEvent}
      />,
      // @ts-expect-error the picture is `src`
      <BoxImage source={{ uri: '/a.png' }} />,
      // @ts-expect-error `sx` is the web's
      <BoxImage sx={{ p: 1 }} />,
      // @ts-expect-error a device picks no candidate by width
      <BoxImage srcSet="/a.png 2x" />,
    ];
    expect(nodes).toHaveLength(4);
  });
});
