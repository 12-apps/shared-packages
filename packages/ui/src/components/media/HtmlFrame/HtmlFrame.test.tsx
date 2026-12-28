import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HtmlFrame } from './index';

const HTML = '<!doctype html><html><body><p>Hello</p></body></html>';

describe('HtmlFrame (web)', () => {
  it('hands the whole document to a frame named by its title, with every sandbox restriction on', () => {
    render(<HtmlFrame html={HTML} title="Preview: Welcome" height={640} />);
    const frame = screen.getByTitle('Preview: Welcome');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame).toHaveAttribute('srcdoc', HTML);
    // Present and empty: a token here would hand the document something back.
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame).not.toHaveAttribute('src');
  });

  it('is white with no border, as wide as its parent unless told', () => {
    render(<HtmlFrame html={HTML} title="Welcome" height={640} />);
    expect(screen.getByTestId('html-frame')).toHaveStyle({
      display: 'block', width: '100%', height: '40rem', borderTopWidth: '0px', backgroundColor: '#ffffff',
    });
  });

  // Pixels are out of jsdom's reach: under a dark page, a document that turns dark is drawn with no ground of
  // its own and white text, over the white box. A light frame makes the browser paint that document's ground.
  it('is a light frame on a dark page, so a document that turns dark keeps a ground under its text', () => {
    render(
      <div style={{ colorScheme: 'dark' }}>
        <HtmlFrame html={HTML} title="Welcome" height={640} />
      </div>,
    );
    expect(screen.getByTestId('html-frame').style.colorScheme).toBe('light');
  });

  it('takes design px or a percentage on both sides', () => {
    render(<HtmlFrame html={HTML} title="Welcome" width={320} height="50%" dataTestId="phone" />);
    expect(screen.getByTestId('phone')).toHaveStyle({ width: '20rem', height: '50%' });
  });

  it('writes px(N) as that very px on both sides, so it does not grow with the text size', () => {
    render(<HtmlFrame html={HTML} title="Welcome" width="px(390)" height="px(760.5)" />);
    expect(screen.getByTestId('html-frame')).toHaveStyle({ width: '390px', height: '760.5px' });
  });

  it('writes no max width of its own', () => {
    render(<HtmlFrame html={HTML} title="Welcome" width={320} height={640} />);
    expect(screen.getByTestId('html-frame').style.maxWidth).toBe('');
  });

  it.each([
    ['100%', '100%'],
    ['px(390)', '390px'],
    [320, '20rem'],
  ] as const)('writes the max width it is given: %s', (maxWidth, written) => {
    render(<HtmlFrame html={HTML} title="Welcome" width="px(800)" maxWidth={maxWidth} height={640} />);
    expect(screen.getByTestId('html-frame').style.maxWidth).toBe(written);
  });
});
