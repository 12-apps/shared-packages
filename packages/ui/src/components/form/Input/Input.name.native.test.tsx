import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Input } from './Input.native';

const attributesOf = (testId: string): string[] =>
  [...screen.getByTestId(testId).attributes]
    .filter(({ name }) => name !== 'data-testid')
    .map(({ name, value }) => `${name}=${value}`)
    .sort();

describe('Input name (native)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is accepted, draws the same field and logs nothing', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(
      <>
        <Input dataTestId="plain" label="E-mail" value="ana@exemplo.com" />
        <Input dataTestId="named" label="E-mail" value="ana@exemplo.com" name="email" />
      </>,
    );
    expect(attributesOf('named')).toEqual(attributesOf('plain'));
    expect(screen.getByTestId('named')).not.toHaveAttribute('name');
    expect(logged).not.toHaveBeenCalled();
    expect(warned).not.toHaveBeenCalled();
  });
});
