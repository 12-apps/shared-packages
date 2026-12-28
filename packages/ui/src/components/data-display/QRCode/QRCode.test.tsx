import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import jsQR from 'jsqr';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { QRCode } from './QRCode';
import { QR_DARK, QR_LIGHT, qrMatrix, utf8Bytes } from './QRCode.matrix';

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <QRCode value="a" size="px(200)" />
      {/* @ts-expect-error not a number */}
      <QRCode value="a" size="px(wide)" />
      {/* @ts-expect-error the side is a length, never a share of the parent */}
      <QRCode value="a" size="50%" />
    </>
  );
}

/** The path's dark modules back as a grid: what a scanner would see, before any renderer. */
function gridOf(side: number, d: string): boolean[][] {
  const grid = Array.from({ length: side }, () => Array.from({ length: side }, () => false));
  for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    const row = grid[Number(y)];
    for (let col = Number(x); col < Number(x) + Number(w); col += 1) if (row) row[col] = true;
  }
  return grid;
}

/** Rasterises the grid at `scale` px per module inside a 4-module white margin and reads it back with jsQR. */
function decode(value: string, level?: 'L' | 'M' | 'Q' | 'H'): string | undefined {
  const code = qrMatrix(value, level);
  const { side } = code;
  const grid = gridOf(side, code.path);
  const scale = 4;
  const margin = 4;
  const px = (side + margin * 2) * scale;
  const data = new Uint8ClampedArray(px * px * 4).fill(255);
  for (let y = 0; y < px; y += 1) {
    for (let x = 0; x < px; x += 1) {
      const row = Math.floor(y / scale) - margin;
      const col = Math.floor(x / scale) - margin;
      if (grid[row]?.[col]) data.fill(0, (y * px + x) * 4, (y * px + x) * 4 + 3);
    }
  }
  return jsQR(data, px, px)?.data;
}

describe('qrMatrix', () => {
  it('draws a code a scanner reads back, URL and accented text alike', () => {
    expect(decode('https://exemplo.com.br/pagar/abc?x=1')).toBe('https://exemplo.com.br/pagar/abc?x=1');
    expect(decode('Pagamento de R$ 10,00 — ção € 🍕', 'H')).toBe('Pagamento de R$ 10,00 — ção € 🍕');
  });

  it('is square, the smallest version that fits, and grows by the quiet zone on each side', () => {
    expect(qrMatrix('a').side).toBe(21);
    expect(qrMatrix('a', 'M', 4).side).toBe(29);
    expect(qrMatrix('a', 'M', 4).path.startsWith('M4 4')).toBe(true);
    expect(qrMatrix('a'.repeat(200)).side).toBeGreaterThan(21);
  });

  it('merges each row run into one rect', () => {
    // The finder pattern's first row is seven dark modules in one run.
    expect(qrMatrix('a').path.startsWith('M0 0h7v1h-7z')).toBe(true);
  });

  it('hands the encoder the UTF-8 bytes', () => {
    expect(utf8Bytes('a')).toBe('a');
    expect([...utf8Bytes('ç')].map((c) => c.charCodeAt(0))).toEqual([0xc3, 0xa7]);
    expect([...utf8Bytes('€')].map((c) => c.charCodeAt(0))).toEqual([0xe2, 0x82, 0xac]);
    expect([...utf8Bytes('🍕')].map((c) => c.charCodeAt(0))).toEqual([0xf0, 0x9f, 0x8d, 0x95]);
  });
});

describe('QRCode (web)', () => {
  it('is an image named by its title, at the asked size, black on white whatever the theme', () => {
    render(<QRCode value="https://x.y" size={64} title="Código para pagar" dataTestId="pay-qr" />);
    const svg = screen.getByRole('img', { name: 'Código para pagar' });
    expect(svg).toHaveAttribute('data-testid', 'pay-qr');
    expect(svg.style.width).toBe('4rem');
    expect(svg).toHaveAttribute('viewBox', '0 0 21 21');
    expect(svg.querySelector('rect')).toHaveAttribute('fill', QR_LIGHT);
    expect(svg.querySelector('path')).toHaveAttribute('fill', QR_DARK);
    expect(svg.querySelector('path')?.getAttribute('d')).toBe(qrMatrix('https://x.y').path);
  });

  it('defaults to 128 px and the qr-code test id', () => {
    render(<QRCode value="a" />);
    expect(screen.getByTestId('qr-code').style.height).toBe('8rem');
  });

  it('writes px(N) as that very px under any type scale, while a plain number follows it', () => {
    render(
      <ThemeProvider theme={createTheme({ typography: { fontSize: 28 } })}>
        <QRCode value="a" size="px(200)" dataTestId="px" />
        <QRCode value="a" size={200} dataTestId="design" />
      </ThemeProvider>,
    );
    const { width, height, flexShrink } = screen.getByTestId('px').style;
    expect([width, height, flexShrink]).toEqual(['200px', '200px', '0']);
    expect(screen.getByTestId('design').style.width).toBe('25rem');
  });
});
