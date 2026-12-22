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

  it('takes design px or a percentage on both sides', () => {
    render(<HtmlFrame html={HTML} title="Welcome" width={320} height="50%" dataTestId="phone" />);
    expect(screen.getByTestId('phone')).toHaveStyle({ width: '20rem', height: '50%' });
  });
});
