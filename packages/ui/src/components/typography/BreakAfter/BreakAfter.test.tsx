import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BreakAfter } from './index';

const drawn = (text: string, after: string): string => render(<BreakAfter text={text} after={after} />).container.innerHTML;

describe('BreakAfter (web)', () => {
  it('may break after each mark, with no element round it', () => {
    expect(drawn('webhook.charge.refunded', '.')).toBe('webhook.<wbr>charge.<wbr>refunded');
  });

  it.each([
    ['no mark', 'charge', '.', 'charge'],
    ['the mark at the end', 'charge.', '.', 'charge.'],
    ['the mark twice', 'a..b', '.', 'a.<wbr>.<wbr>b'],
    ['a longer mark', 'Order::Paid', '::', 'Order::<wbr>Paid'],
    ['an empty mark', 'a.b', '', 'a.b'],
    ['no text', '', '.', ''],
  ])('%s', (_case, text, after, html) => {
    expect(drawn(text, after)).toBe(html);
  });
});
