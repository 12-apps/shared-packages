import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { QRCode } from './QRCode.native';
import { qrMatrix } from './QRCode.matrix';

/** Rendered through react-native-web and react-native-svg's web build: the same path as the web's. */
describe('QRCode (native)', () => {
  it('is an image named by its title, at the asked size, drawing the shared path', () => {
    render(<QRCode value="https://x.y" size={44} title="Código para pagar" dataTestId="pay-qr" />);
    const box = screen.getByRole('img', { name: 'Código para pagar' });
    expect(box).toHaveAttribute('data-testid', 'pay-qr');
    expect(box).toHaveStyle({ width: '44px', height: '44px' });
    const drawn = box.querySelector('path');
    expect(drawn?.getAttribute('d')).toBe(qrMatrix('https://x.y').path);
    expect(box.querySelector('svg')).toHaveAttribute('viewBox', '0 0 21 21');
  });

  it('defaults to 128 px and the qr-code test id', () => {
    render(<QRCode value="a" quietZone={4} />);
    const box = screen.getByTestId('qr-code');
    expect(box).toHaveStyle({ width: '128px' });
    expect(box.querySelector('svg')).toHaveAttribute('viewBox', '0 0 29 29');
  });

  it('draws px(N) at the same dp as the plain number, box and drawing alike', () => {
    render(<><QRCode value="a" size="px(200)" dataTestId="px" /><QRCode value="a" size={200} dataTestId="plain" /></>);
    for (const id of ['px', 'plain']) {
      const box = screen.getByTestId(id);
      expect(box).toHaveStyle({ width: '200px', height: '200px' });
      expect(box.querySelector('svg')).toHaveAttribute('width', '200');
      expect(box.querySelector('svg')).toHaveAttribute('height', '200');
    }
  });
});
