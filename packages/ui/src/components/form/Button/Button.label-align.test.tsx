import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button';

const button = () => screen.getByTestId('b');

describe('Button labelAlign (web)', () => {
  it('starts the icon and the label together, and every wrapped line', () => {
    render(<Button dataTestId="b" labelAlign="start" icon={<i />}>Cobrar</Button>);
    expect(button()).toHaveStyle({ justifyContent: 'flex-start', textAlign: 'start' });
  });

  it('is centred by default, exactly the button it was', () => {
    const { rerender } = render(<Button dataTestId="b">Cobrar</Button>);
    const before = button().className;
    expect(button()).toHaveStyle({ justifyContent: 'center' });
    rerender(<Button dataTestId="b" labelAlign="center">Cobrar</Button>);
    expect(button().className).toBe(before);
  });

  it('holds while loading and next to a caller sx', () => {
    render(<Button dataTestId="b" labelAlign="start" loading sx={{ minHeight: 48 }}>Cobrar</Button>);
    expect(button()).toHaveStyle({ justifyContent: 'flex-start', textAlign: 'start', minHeight: '48px' });
  });

  it('never reaches the DOM', () => {
    render(<Button dataTestId="b" labelAlign="start">Cobrar</Button>);
    expect(button().outerHTML.toLowerCase()).not.toContain('labelalign');
  });
});

describe('Button wrapLabel (web)', () => {
  it('is exactly the button it was, since the web label already wraps, and never reaches the DOM', () => {
    const { rerender } = render(<Button dataTestId="b">Ligar notificações neste aparelho</Button>);
    const before = { className: button().className, html: button().outerHTML };
    rerender(<Button dataTestId="b" wrapLabel>Ligar notificações neste aparelho</Button>);
    expect(button().className).toBe(before.className);
    expect(button().outerHTML).toBe(before.html);
    expect(button()).not.toHaveStyle({ whiteSpace: 'nowrap' });
  });
});
