import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Alert } from './Alert.native';

/** `dense` (FUT-9321), native half. */

const draw = (props: { dense?: boolean }) => {
  const { unmount } = render(<Alert variant="warning" animate={false} description="Datas" {...props} />);
  const box = getComputedStyle(screen.getByTestId('alert'));
  const icon = getComputedStyle(screen.getByTestId('alert-icon'));
  const read = { box: [box.paddingTop, box.paddingRight, box.paddingBottom, box.paddingLeft], icon: [icon.paddingTop, icon.paddingBottom] };
  const classes = screen.getByTestId('alert').className;
  unmount();
  return { ...read, classes };
};

describe('Alert dense (native)', () => {
  it('takes 12 above and below, the sides left alone, and no room round the glyph', () => {
    const { box, icon } = draw({ dense: true });
    expect(box).toEqual(['12px', '16px', '12px', '16px']);
    expect(icon).toEqual(['0px', '0px']);
  });

  it('changes nothing when absent or false', () => {
    const absent = draw({});
    expect(absent.box).toEqual(['14px', '16px', '14px', '16px']);
    expect(draw({ dense: false })).toEqual(absent);
  });
});
