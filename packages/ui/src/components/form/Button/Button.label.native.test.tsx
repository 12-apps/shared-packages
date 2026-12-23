import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button.native';
import { ChoiceRow } from '../../layout/ChoiceRow/ChoiceRow.native';

const button = () => screen.getByTestId('b');

describe('Button labelAlign (native)', () => {
  it('starts the icon and the label together, and every wrapped line', () => {
    render(<Button dataTestId="b" labelAlign="start" icon={<i />}>Cobrar</Button>);
    expect(button()).toHaveStyle({ justifyContent: 'flex-start' });
    expect(screen.getByText('Cobrar')).toHaveStyle({ textAlign: 'left' });
  });

  it('is centred by default', () => {
    render(<Button dataTestId="b">Cobrar</Button>);
    expect(button()).toHaveStyle({ justifyContent: 'center' });
    expect(screen.getByText('Cobrar')).toHaveStyle({ textAlign: 'center' });
  });

  it('holds while loading, and never reaches the element', () => {
    render(<Button dataTestId="b" labelAlign="start" loading>Cobrar</Button>);
    expect(button()).toHaveStyle({ justifyContent: 'flex-start' });
    expect(button().outerHTML.toLowerCase()).not.toContain('labelalign');
  });
});

describe('Button label lines (native)', () => {
  it('keeps one line outside a ChoiceRow', () => {
    render(<Button dataTestId="b">Cobrar agora no terminal</Button>);
    expect(screen.getByText('Cobrar agora no terminal')).toHaveStyle({ whiteSpace: 'nowrap', textOverflow: 'ellipsis' });
    expect(button()).toHaveStyle({ alignSelf: 'flex-start' });
  });

  it('wraps as a stacked option, loading too', () => {
    render(
      <ChoiceRow>
        <Button dataTestId="b" loading>Cobrar agora no terminal</Button>
      </ChoiceRow>,
    );
    expect(screen.getByText('Cobrar agora no terminal')).not.toHaveStyle({ whiteSpace: 'nowrap' });
    expect(screen.getByTestId('b-busy-label')).toHaveStyle({ flexShrink: '1', minWidth: '0px', opacity: '0' });
  });

  it('wraps a long label inside its width when asked, loading too', () => {
    render(
      <Button dataTestId="b" wrapLabel loading>
        Ligar notificações neste aparelho
      </Button>,
    );
    const label = screen.getByText('Ligar notificações neste aparelho');
    expect(label).not.toHaveStyle({ whiteSpace: 'nowrap' });
    expect(label).not.toHaveStyle({ textOverflow: 'ellipsis' });
    expect(screen.getByTestId('b-busy-label')).toHaveStyle({ flexShrink: '1', minWidth: '0px' });
    expect(button().outerHTML.toLowerCase()).not.toContain('wraplabel');
  });
});
