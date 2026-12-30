import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';

import type { WordsAround } from './words-around';
import { AsyncStateContainer } from '../components/data-display/AsyncStateContainer/AsyncStateContainer.native';
import { Box } from '../components/layout/Box/Box.native';
import { Card } from '../components/layout/Card/Card.native';
import { Stack } from '../components/layout/Stack/Stack.native';
import { Heading } from '../components/typography/Heading/Heading.native';
import { InlineText } from '../components/typography/InlineText/InlineText.native';
import { Text } from '../components/typography/Text/Text.native';
import type { BoxProps } from '../components/layout/Box/Box.types.native';
import type { TextProps } from '../components/typography/Text/Text.types.native';
import { Portal } from '../components/utility/Portal/Portal.native';
import { TopLayer } from '../components/utility/TopLayer/TopLayer.native';
import { UiProvider } from '../provider/UiProvider.native';

const draw = (ui: React.ReactElement) => render(<UiProvider>{ui}</UiProvider>);
/** All a text is drawn with: its classes and what is written on the element. */
const look = (id: string) => {
  const at = screen.getByTestId(id);
  return { classes: at.className, style: at.getAttribute('style') };
};
/** What a `Text` that states these props itself draws like, in the same place. */
const stated = (props: Partial<TextProps>, outer: Partial<BoxProps> = {}) => {
  const { unmount } = draw(<Box {...outer}><Text {...props} testID="stated">Ana</Text></Box>);
  const drawn = look('stated');
  unmount();
  return drawn;
};

afterEach(cleanup);

const EACH: WordsAround[] = [
  { align: 'center' }, { align: 'end' }, { color: 'primary' }, { color: 'danger' }, { color: 'secondary' }, { color: 'success', ink: 'onTint' }, { noWrap: true },
];

describe('text on a native Box', () => {
  it.each(EACH)('%o draws a Text as one that states it', (text) => {
    draw(<Box text={text}><Text testID="t">Ana</Text></Box>);
    expect(look('t')).toEqual(stated(text));
    expect(look('t')).not.toEqual(stated({}));
  });

  // React Native breaks a word wider than its line by itself.
  it.each([true, 'break-word'] as const)('wrapAnywhere %s changes nothing, as on a Text', (wrapAnywhere) => {
    draw(<Box text={{ wrapAnywhere }}><Text testID="t">Ana</Text></Box>);
    expect(look('t')).toEqual(stated({}));
    expect(stated({ wrapAnywhere })).toEqual(stated({}));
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

  it.each([
    ['alone', {}], ['in a row', { direction: 'row' }], ['in a grid', { columns: 2 }], ['in a divided list', { divided: true }],
  ] as const)('a box that opens no view of its own says it too, %s', (_name, outer) => {
    const inside = { flow: 'none', text: { color: 'danger' } } as const;
    draw(<Box {...outer}><Box {...inside}><Text testID="t">Ana</Text></Box><Text testID="beside">Ana</Text></Box>);
    expect(look('t')).toEqual(stated({ color: 'danger' }, outer));
    expect(look('beside')).toEqual(stated({}, outer));
  });

  it('a grid keeps the words of each box it opens, one inside another, and so does a box that is shut off', () => {
    draw(<Box columns={2}><Box flow="none" text={{ color: 'danger' }}><Box flow="none" text={{ align: 'center' }}><Text testID="t">Ana</Text></Box></Box></Box>);
    expect(look('t')).toEqual(stated({ color: 'danger', align: 'center' }, { columns: 2 }));
    cleanup();
    draw(<Box flow="none" inert><Box flow="none" text={{ color: 'danger' }}><Text testID="t">Ana</Text></Box></Box>);
    expect(look('t')).toEqual(stated({ color: 'danger' }));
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
    draw(<Box text={{ color: 'danger', align: 'center', noWrap: true }}><Heading testID="t">Ana</Heading><Heading color="primary" testID="own">Ana</Heading></Box>);
    draw(<><Heading color="danger" align="center" testID="heading">Ana</Heading><Heading color="primary" align="center" testID="other">Ana</Heading></>);
    expect(look('t')).toEqual(look('heading'));
    expect(look('own')).toEqual(look('other'));
  });

  it('is in the server markup', () => {
    const html = (box: WordsAround | undefined, own: WordsAround) =>
      renderToString(<UiProvider><Box {...(box && { text: box })}><Text {...own}>Ana</Text></Box></UiProvider>);
    expect(html({ align: 'end', color: 'danger' }, {})).toBe(html(undefined, { align: 'end', color: 'danger' }));
    expect(html({ align: 'end' }, {})).not.toBe(html(undefined, {}));
  });
});

describe('a native text inside a text', () => {
  it('keeps the colour of the container in a Heading as well', () => {
    draw(<Box text={{ color: 'danger' }}><Heading>De <Text testID="t">Ana</Text></Heading></Box>);
    const inside = look('t');
    cleanup();
    draw(<Box><Heading>De <Text color="danger" testID="t">Ana</Text></Heading></Box>);
    expect(inside).toEqual(look('t'));
    cleanup();
    draw(<Box text={{ align: 'end', noWrap: true }}><Heading>De <Text testID="t">Ana</Text></Heading></Box>);
    const placed = look('t');
    cleanup();
    draw(<Box><Heading>De <Text testID="t">Ana</Text></Heading></Box>);
    expect(placed).toEqual(look('t'));
  });

  it('keeps the colour of the container, and not its side or its one line', () => {
    draw(<Box text={{ color: 'danger', align: 'end', noWrap: true }}><Text>De <Text testID="t">Ana</Text></Text></Box>);
    const inside = look('t');
    cleanup();
    draw(<Box><Text>De <Text color="danger" testID="t">Ana</Text></Text></Box>);
    expect(inside).toEqual(look('t'));
  });

  it('an InlineText straight in a container takes no side and no breaks from it: it stays in the line', () => {
    draw(<Box text={{ color: 'danger', align: 'center', noWrap: true, wrapAnywhere: true }}><InlineText testID="t">Ana</InlineText></Box>);
    const taken = look('t');
    cleanup();
    draw(<Box text={{ color: 'danger' }}><InlineText testID="t">Ana</InlineText></Box>);
    expect(taken).toEqual(look('t'));
  });

  it('an InlineText takes the colour of the Text it stands in, or of the container when it stands in none', () => {
    const line = (text?: WordsAround) => (
      <Box {...(text && { text })}><Text color="primary">De <InlineText testID="inside">Ana</InlineText></Text><InlineText testID="alone">Ana</InlineText></Box>
    );
    draw(line({ color: 'danger' }));
    const [inside, alone] = [look('inside'), look('alone')];
    cleanup();
    draw(line());
    expect(inside).toEqual(look('inside'));
    expect(alone).not.toEqual(look('alone'));
    cleanup();
    expect(alone).toEqual(stated({ color: 'danger' }));
  });
});

describe('where the words of a native container stop', () => {
  it.each([
    ['a Card', <Card key="c"><Text testID="t">Ana</Text></Card>],
    ['a Portal', <Portal key="p"><Text testID="t">Ana</Text></Portal>],
    ['a TopLayer', <TopLayer key="l" label="Ana" open onClose={() => undefined}><Text testID="t">Ana</Text></TopLayer>],
  ])('%s takes nothing from it', (_name, part) => {
    draw(<Box text={{ color: 'danger', align: 'end', noWrap: true }}>{part}</Box>);
    expect(look('t')).toEqual(stated({}));
  });

  it('a bare string that a part draws keeps the look of the part, and a Text beside it takes the words', () => {
    const held = (text?: WordsAround) => {
      cleanup();
      draw(<Box {...(text && { text })}><AsyncStateContainer emptyTitle="Nada" dataTestId="held">Ana <Text testID="t">Bia</Text></AsyncStateContainer></Box>);
      return { string: screen.getByTestId('held').firstElementChild?.outerHTML, text: look('t') };
    };
    const [plain, worded] = [held(), held({ color: 'danger' })];
    expect(worded.string).toContain('Ana');
    expect(worded.string).toBe(plain.string);
    expect(worded.text).not.toEqual(plain.text);
  });

  it('is said again on the card', () => {
    draw(<Box text={{ color: 'danger' }}><Card><Box text={{ color: 'danger' }}><Text testID="t">Ana</Text></Box></Card></Box>);
    expect(look('t')).toEqual(stated({ color: 'danger' }));
  });
});

/** How many components stand between the box and its child, read by the child itself. */
type Fiber = { return: Fiber | null };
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

describe('the native tree', () => {
  it('has nothing more in a box that does not write `text`', () => {
    expect(depthIn({ text: undefined }) - depthIn({})).toBe(2);
    expect(depthIn({ text: { color: 'danger' } })).toBe(depthIn({ text: undefined }));
  });

  it('keeps the state of the children while a written `text` goes on and off', () => {
    const Page = ({ on }: { on: boolean }) => (
      <UiProvider><Box text={on ? { color: 'danger' } : undefined}><input data-testid="field" /><Text testID="t">Ana</Text></Box></UiProvider>
    );
    const { rerender } = render(<Page on={false} />);
    const field = screen.getByTestId('field');
    const off = look('t');
    rerender(<Page on />);
    expect(look('t')).not.toEqual(off);
    expect(screen.getByTestId('field')).toBe(field);
    rerender(<Page on={false} />);
    expect(look('t')).toEqual(off);
    expect(screen.getByTestId('field')).toBe(field);
  });

  it('keeps the words and the state while the box hides, shows again and is revealed', () => {
    const Page = (box: Pick<BoxProps, 'hidden' | 'revealKey'>) => (
      <UiProvider><Box text={{ color: 'danger' }} {...box}><input data-testid="field" /><Text testID="t">Ana</Text></Box></UiProvider>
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
});
