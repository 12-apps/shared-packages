import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';
import { Card } from '../../../layout/Card/Card.native';
import { StatusMark } from '../../StatusMark/StatusMark.native';
import { Alert } from '../Alert.native';

afterEach(cleanup);

const VARIANTS = ['info', 'success', 'warning', 'danger'] as const;

/** Every colour written in the part, in order. */
const colours = (): string[] =>
  [screen.getByTestId('part'), ...screen.getByTestId('part').querySelectorAll<HTMLElement | SVGElement>('*')].map((node) =>
    [getComputedStyle(node).color, getComputedStyle(node).backgroundColor, node.getAttribute('stroke'), node.getAttribute('fill')].join(' | '),
  );

/** What the page draws in an opaque ground of its own is what it draws there inside a filled surface too (FUT-8028). */
describe.each(['light', 'dark'] as const)('a part with its own opaque ground in a clickable gradient Card, %s (native)', (mode) => {
  const theme = createUiTheme({ mode });
  const look = (part: React.ReactElement, inCard: boolean): string[] => {
    cleanup();
    render(<UiProvider theme={theme}>{inCard ? <Card variant="gradient" interactive>{part}</Card> : part}</UiProvider>);
    return colours();
  };

  it.each(VARIANTS)('the icon and the words of a %s Alert', (variant) => {
    const part = <Alert variant={variant} title="título" testID="part">texto</Alert>;
    expect(look(part, true)).toEqual(look(part, false));
  });

  it.each(['success', 'warning', 'error', 'info'] as const)('the glyph of a %s StatusMark', (tone) => {
    const part = <StatusMark tone={tone} glyph="1" testID="part" />;
    expect(look(part, true)).toEqual(look(part, false));
  });
});
