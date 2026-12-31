/** `text.wrapAnywhere` on the web box itself, so words that are no `Text` break too. */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Box } from './Box';
import { Table } from '../../data-display/Table/Table';
import { ToastSlotContent } from '../../feedback/ToastLayer/ToastLayer';
import { Card } from '../Card/Card';
import { Paragraph } from '../../typography/Paragraph/Paragraph';
import { Text } from '../../typography/Text/Text';
import { Portal } from '../../utility/Portal/Portal';
import { TopLayer } from '../../utility/TopLayer/TopLayer';

const breakOf = (id: string): string => getComputedStyle(screen.getByTestId(id)).overflowWrap;

describe('Box text.wrapAnywhere (web)', () => {
  const WORDS = [
    ['Text', (props: { wrapAnywhere?: boolean; testID: string }) => <Text {...props}>loja</Text>],
    ['Paragraph', (props: { wrapAnywhere?: boolean; testID: string }) => <Paragraph {...props}>loja</Paragraph>],
  ] as const;

  // First in the file: React says it once for each prop, in the whole run.
  it.each(WORDS)('a %s that says no hands the element no prop it does not know', (_name, words) => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<Box text={{ wrapAnywhere: true }}>{words({ wrapAnywhere: false, testID: 'words' })}</Box>);
    expect(said).not.toHaveBeenCalled();
    said.mockRestore();
  });

  it.each([
    [true, 'anywhere'],
    ['break-word', 'break-word'],
    [false, 'normal'],
    [undefined, ''],
  ] as const)('%s', (wrapAnywhere, written) => {
    render(<Box text={{ wrapAnywhere }} dataTestId="box">loja.example</Box>);
    expect(breakOf('box')).toBe(written);
  });

  it('writes nothing for a box with no text, or with other words', () => {
    render(<Box dataTestId="none"><Box text={{ align: 'end' }} dataTestId="other" /></Box>);
    expect([breakOf('none'), breakOf('other')]).toEqual(['', '']);
  });

  it('gives way to the caller\'s own sx', () => {
    render(<Box text={{ wrapAnywhere: true }} sx={{ overflowWrap: 'normal' }} dataTestId="box" />);
    expect(breakOf('box')).toBe('normal');
  });

  it.each(WORDS)('is stopped by a %s that says no, straight in the box and in a Card on it', (_name, words) => {
    render(
      <Box text={{ wrapAnywhere: true }}>
        {words({ wrapAnywhere: false, testID: 'straight' })}
        <Card>{words({ wrapAnywhere: false, testID: 'in-card' })}</Card>
      </Box>,
    );
    expect([breakOf('straight'), breakOf('in-card')]).toEqual(['normal', 'normal']);
  });

  it('is stopped by a Text in a Text, and by one in a part that is in a part', () => {
    render(
      <Box text={{ wrapAnywhere: true }}>
        <Text>A <Text wrapAnywhere={false} testID="in-text">loja</Text></Text>
        <Card><Card><Text wrapAnywhere={false} testID="in-part">loja</Text></Card></Card>
      </Box>,
    );
    expect([breakOf('in-text'), breakOf('in-part')]).toEqual(['normal', 'normal']);
  });

  it('is stopped by a Text in a box between them that says other words', () => {
    render(
      <Box text={{ wrapAnywhere: true }}>
        <Box text={{ align: 'end' }}><Text wrapAnywhere={false} testID="between">loja</Text></Box>
      </Box>,
    );
    expect(breakOf('between')).toBe('normal');
  });

  it.each(WORDS)('a %s that says no writes nothing where no box breaks the words', (_name, words) => {
    render(
      <>
        {words({ wrapAnywhere: false, testID: 'alone' })}
        <Box text={{ align: 'end' }}>{words({ wrapAnywhere: false, testID: 'other' })}</Box>
        <Box text={{ wrapAnywhere: false }}><Card>{words({ wrapAnywhere: false, testID: 'whole' })}</Card></Box>
      </>,
    );
    expect([breakOf('alone'), breakOf('other'), breakOf('whole')]).toEqual(['', '', '']);
  });

  it('a Text that says no writes nothing in a box that stopped the breaks further out', () => {
    render(
      <Box text={{ wrapAnywhere: true }}>
        <Box text={{ wrapAnywhere: false }}><Text wrapAnywhere={false} testID="stopped">loja</Text></Box>
      </Box>,
    );
    expect(breakOf('stopped')).toBe('');
  });

  it.each([
    ['Portal', (words: React.ReactNode) => <Portal>{words}</Portal>],
    ['TopLayer', (words: React.ReactNode) => <TopLayer open label="Loja" onClose={() => undefined}>{words}</TopLayer>],
    ['toast slot', (words: React.ReactNode) => <ToastSlotContent into={document.body}>{words}</ToastSlotContent>],
  ] as const)('a Text that says no writes nothing in a %s, drawn outside the box', (_name, outside) => {
    render(<Box text={{ wrapAnywhere: true }}>{outside(<Text wrapAnywhere={false} testID="outside">loja</Text>)}</Box>);
    expect(breakOf('outside')).toBe('');
  });

  it.each(WORDS)('a %s that says no keeps the break-word of the fixed table cell it stands in', (_name, words) => {
    render(
      <Table
        columns={[{ key: 'name', label: 'Nome', render: () => words({ wrapAnywhere: false, testID: 'cell' }) }, { key: 'b', label: 'B' }]}
        data={[{ id: '1', name: 'loja', b: 'x' }]}
        fixedColumns={{ left: 1 }}
        emptyText="Nada"
      />,
    );
    // jsdom hands no `overflow-wrap` down: the cell writes it, and the words write nothing over it.
    const cell = screen.getByTestId('cell').closest('td');
    expect([cell?.style.overflowWrap, breakOf('cell')]).toEqual(['break-word', '']);
  });
});
