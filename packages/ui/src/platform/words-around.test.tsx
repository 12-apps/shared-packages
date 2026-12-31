import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { WordsAround } from './words-around';
import { Card } from '../components/layout/Card/Card';
import { Box } from '../components/layout/Box/Box';
import { Stack } from '../components/layout/Stack/Stack';
import { Heading } from '../components/typography/Heading/Heading';
import { InlineText } from '../components/typography/InlineText/InlineText';
import { Text } from '../components/typography/Text/Text';
import type { BoxProps } from '../components/layout/Box/Box.types';
import type { TextProps } from '../components/typography/Text/Text.types';
import { Portal } from '../components/utility/Portal/Portal';
import { TopLayer } from '../components/utility/TopLayer/TopLayer';

const theme = createTheme();
const draw = (ui: React.ReactElement) => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
const look = (id: string) => {
  const { color, textAlign, display, whiteSpace, overflowWrap } = getComputedStyle(screen.getByTestId(id));
  return { color, textAlign, display, whiteSpace, overflowWrap };
};
/** What a `Text` that states these props itself draws like, in the same place. */
const stated = (props: Partial<TextProps>) => {
  const { unmount } = draw(<Box><Text {...props} testID="stated">Ana</Text></Box>);
  const drawn = look('stated');
  unmount();
  return drawn;
};

const EACH: WordsAround[] = [
  { align: 'start' }, { align: 'center' }, { align: 'end' }, { color: 'primary' }, { color: 'danger' }, { color: 'secondary' },
  { color: 'success', ink: 'onTint' }, { noWrap: true }, { wrapAnywhere: true }, { wrapAnywhere: 'break-word' },
];

describe('text on a Box', () => {
  it.each(EACH)('%o draws a Text as one that states it', (text) => {
    draw(<Box text={text}><Text testID="t">Ana</Text></Box>);
    expect(look('t')).toEqual(stated(text));
    expect(look('t')).not.toEqual(stated({}));
  });

  it('is on a Stack too', () => {
    draw(<Stack text={{ color: 'danger' }}><Text testID="t">Ana</Text></Stack>);
    expect(look('t')).toEqual(stated({ color: 'danger' }));
  });

  it('gives way to what the Text states, key by key', () => {
    draw(<Box text={{ color: 'danger', align: 'end' }}><Text color="primary" testID="t">Ana</Text></Box>);
    expect(look('t')).toEqual(stated({ color: 'primary', align: 'end' }));
  });

  it('counts a prop of the Text set to undefined as not stated', () => {
    draw(<Box text={{ color: 'danger' }}><Text color={undefined} testID="t">Ana</Text></Box>);
    expect(look('t')).toEqual(stated({ color: 'danger' }));
  });

  it('takes the nearest container for each key, and the outer one for the rest', () => {
    draw(<Box text={{ color: 'danger', align: 'end', noWrap: true }}><Box text={{ color: 'primary', align: undefined }}><Text testID="t">Ana</Text></Box></Box>);
    expect(look('t')).toEqual(stated({ color: 'primary', align: 'end', noWrap: true }));
  });

  it('takes `noWrap={false}` for an answer: from a Text, and from a nearer container', () => {
    draw(<Box text={{ noWrap: true }}><Text noWrap={false} testID="own">Ana</Text><Box text={{ noWrap: false }}><Text testID="near">Ana</Text></Box></Box>);
    expect([look('own'), look('near')]).toEqual([stated({}), stated({})]);
  });

  it('leaves the lines of a Text that says where they break', () => {
    draw(<Box text={{ noWrap: true }}><Text lines={2} testID="lines">Ana</Text><Text preserveLines testID="kept">Ana</Text></Box>);
    expect(look('lines')).toEqual(stated({ lines: 2 }));
    expect(look('kept')).toEqual(stated({ preserveLines: true }));
  });

  it('gives a Heading its colour and side, and nothing else', () => {
    draw(<Box text={{ color: 'danger', align: 'center', noWrap: true, wrapAnywhere: true }}><Heading testID="t">Ana</Heading><Heading color="primary" testID="own">Ana</Heading></Box>);
    draw(<Heading color="danger" align="center" testID="heading">Ana</Heading>);
    expect(look('t')).toEqual(look('heading'));
    expect(look('own').color).toBe(stated({ color: 'primary' }).color);
  });
});

describe('a text inside a text', () => {
  it('keeps the colour of the container and stays in the line', () => {
    draw(<Box text={{ color: 'danger', align: 'end', noWrap: true }}><Text>De <Text testID="t">Ana</Text></Text></Box>);
    expect(look('t')).toMatchObject({ color: stated({ color: 'danger' }).color, display: stated({}).display });
    expect(screen.getByTestId('t')).not.toHaveStyle({ textAlign: 'end' });
  });

  it('does the same in a Heading', () => {
    draw(<Box text={{ color: 'danger', align: 'end', noWrap: true }}><Heading>De <Text testID="t">Ana</Text></Heading></Box>);
    expect(look('t')).toMatchObject({ color: stated({ color: 'danger' }).color, display: stated({}).display });
    expect(screen.getByTestId('t')).not.toHaveStyle({ textAlign: 'end' });
  });

  it('an InlineText takes the colour of the Text it stands in, or of the container when it stands in none', () => {
    draw(<Box text={{ color: 'danger' }}><Text color="primary">De <InlineText testID="inside">Ana</InlineText></Text><InlineText testID="alone">Ana</InlineText></Box>);
    expect(look('inside').color).toBe('inherit');
    expect(look('alone').color).toBe(stated({ color: 'danger' }).color);
  });

  it('an InlineText straight in a container takes no side and no breaks from it: it stays in the line', () => {
    draw(<Box text={{ color: 'danger', align: 'center', noWrap: true, wrapAnywhere: true }}>De <InlineText testID="t">Ana</InlineText></Box>);
    const taken = look('t');
    draw(<Box text={{ color: 'danger' }}>De <InlineText testID="plain">Ana</InlineText></Box>);
    expect(taken).toEqual(look('plain'));
  });

  it('an InlineText goes on taking the colour around it where the container names none', () => {
    draw(<Box text={{ align: 'end' }}><InlineText testID="t">Ana</InlineText></Box>);
    expect(look('t').color).toBe('inherit');
  });
});

describe('where the words of a container stop', () => {
  it.each([
    ['a Card', <Card key="c"><Text testID="t">Ana</Text></Card>],
    ['a Portal', <Portal key="p"><Text testID="t">Ana</Text></Portal>],
    ['a TopLayer', <TopLayer key="l" label="Ana" open onClose={() => undefined}><Text testID="t">Ana</Text></TopLayer>],
  ])('%s takes nothing from it', (_name, part) => {
    draw(<Box text={{ color: 'danger', align: 'end', noWrap: true, wrapAnywhere: true }}>{part}</Box>);
    expect(look('t')).toEqual(stated({}));
  });

  it('is said again on the card', () => {
    draw(<Box text={{ color: 'danger' }}><Card><Box text={{ color: 'danger' }}><Text testID="t">Ana</Text></Box></Card></Box>);
    expect(look('t').color).toBe(stated({ color: 'danger' }).color);
  });
});

/** How many components stand between the box and its child, read by the child itself. */
type Fiber = { return: Fiber | null; type: unknown };
class Depth extends React.Component<{ onDepth: (depth: number) => void }> {
  override componentDidMount(): void {
    let depth = 0;
    let at = (this as unknown as { _reactInternals: Fiber })._reactInternals.return;
    for (; at; at = at.return) depth += 1;
    this.props.onDepth(depth);
  }
  override render(): React.ReactNode { return null; }
}
const depthIn = (props: { text?: WordsAround }): number => {
  const found = { depth: 0 };
  draw(<Box {...props}><Depth onDepth={(depth) => { found.depth = depth; }} /></Box>).unmount();
  return found.depth;
};

describe('the tree', () => {
  it('has nothing more in a box that does not write `text`', () => {
    // The box's own theme provider, and the two of `text` only where it is written.
    expect(depthIn({ text: undefined }) - depthIn({})).toBe(2);
    expect(depthIn({ text: { color: 'danger' } })).toBe(depthIn({ text: undefined }));
  });

  it('keeps the state of the children while a written `text` goes on and off', () => {
    const Page = ({ on }: { on: boolean }) => (
      <ThemeProvider theme={theme}><Box text={on ? { color: 'danger' } : undefined}><input data-testid="field" /><Text testID="t">Ana</Text></Box></ThemeProvider>
    );
    const { rerender } = render(<Page on={false} />);
    const field = screen.getByTestId('field');
    expect(look('t')).toEqual(stated({}));
    rerender(<Page on />);
    expect(look('t').color).toBe(stated({ color: 'danger' }).color);
    expect(screen.getByTestId('field')).toBe(field);
    rerender(<Page on={false} />);
    expect(screen.getByTestId('field')).toBe(field);
  });

  it('keeps the words and the state while the box hides, shows again and is revealed', () => {
    const Page = (box: Pick<BoxProps, 'hidden' | 'revealKey'>) => (
      <ThemeProvider theme={theme}><Box text={{ color: 'danger' }} {...box}><input data-testid="field" /><Text testID="t">Ana</Text></Box></ThemeProvider>
    );
    const { rerender } = render(<Page revealKey={1} />);
    const field = screen.getByTestId('field');
    const shown = look('t');
    expect(shown).toEqual(stated({ color: 'danger' }));
    for (const box of [{ hidden: true, revealKey: 1 }, { hidden: false, revealKey: 1 }, { revealKey: 2 }]) {
      rerender(<Page {...box} />);
      expect(look('t')).toEqual(shown);
      expect(screen.getByTestId('field')).toBe(field);
    }
  });

  it('draws no Text again for a container that draws again with the same words', () => {
    const commits = { count: 0 };
    const Kept = React.memo(function Kept() {
      return <React.Profiler id="words" onRender={() => { commits.count += 1; }}><Text>Ana</Text></React.Profiler>;
    });
    const Page = ({ color }: { color: 'danger' | 'primary' }) => <ThemeProvider theme={theme}><Box text={{ color }}><Kept /></Box></ThemeProvider>;
    const { rerender } = render(<Page color="danger" />);
    rerender(<Page color="danger" />);
    expect(commits.count).toBe(1);
    rerender(<Page color="primary" />);
    expect(commits.count).toBe(2);
  });

  it('is in the server markup', () => {
    const html = (box: WordsAround | undefined, own: WordsAround) =>
      renderToString(<ThemeProvider theme={theme}><Box {...(box && { text: box })}><Text {...own}>Ana</Text></Box></ThemeProvider>);
    expect(html({ align: 'end', color: 'danger' }, {})).toBe(html(undefined, { align: 'end', color: 'danger' }));
    expect(html({ align: 'end' }, {})).not.toBe(html(undefined, {}));
  });

  it('leaves a Text of raw HTML with no child', () => {
    draw(<Box text={{ color: 'danger' }}><Text testID="t" dangerouslySetInnerHTML={{ __html: '<b>Ana</b>' }}>{undefined}</Text></Box>);
    expect(screen.getByTestId('t').innerHTML).toBe('<b>Ana</b>');
  });
});
