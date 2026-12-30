import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';

describe('a Box with no theme provider around it (FUT-8028)', () => {
  it.each([undefined, 'primary', 'inverse', 'paper'] as const)('renders its words on bg %s', (bg) => {
    render(<Box bg={bg}><Text>words</Text></Box>);
    expect(screen.getByText('words')).toBeTruthy();
  });
});
