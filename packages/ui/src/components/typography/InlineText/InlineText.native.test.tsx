import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { describe, expect, it } from 'vitest';

import { InlineText } from './index.native';
import { useTextIconSize } from '../../../platform/text-size.native';
import { Link } from '../../navigation/Link/Link.native';
import { Text } from '../Text/index.native';

const styleOf = (id: string): CSSStyleDeclaration => window.getComputedStyle(screen.getByTestId(id));
const LOOK = ['color', 'fontSize', 'lineHeight', 'fontWeight', 'fontFamily'] as const;
const lookOf = (id: string): string[] => LOOK.map((part) => styleOf(id)[part]);
/** What the element writes itself: what is left out is the text around's, which React Native nests. */
const writtenOn = (id: string): string[] => LOOK.map((part) => screen.getByTestId(id).style[part]);

function IconSize(): React.JSX.Element {
  return <>{useTextIconSize().px}</>;
}

describe('InlineText (native)', () => {
  it('draws the text around it, under the weight it is given', () => {
    render(
      <Text color="danger" size="lg">
        No account? <InlineText weight="semibold" dataTestId="text">Sign up</InlineText>
      </Text>,
    );
    expect(writtenOn('text')).toEqual(['', '', '', '600', '']);
  });

  it('writes nothing it was not given, so the text around decides', () => {
    render(<Text weight="bold">Out <InlineText dataTestId="text">in</InlineText></Text>);
    expect(writtenOn('text')).toEqual(['', '', '', '', '']);
  });

  it('writes nothing of its own in a link that stands alone, so the whole link has one look', () => {
    render(
      <Link to="https://example.com" external>
        Back to <InlineText weight="semibold" dataTestId="text">sign in</InlineText> <Text dataTestId="own">now</Text>
      </Link>,
    );
    expect(writtenOn('text')).toEqual(['', '', '', '600', '']);
    // A `Text` there keeps its own look, as it did.
    expect(writtenOn('own')[0]).not.toBe('');
  });

  it('keeps its own look outside any text, never the bare default', () => {
    render(
      <>
        <View><InlineText weight="semibold" dataTestId="boxed">Sign up</InlineText></View>
        <Text weight="semibold" dataTestId="plain">Sign up</Text>
      </>,
    );
    expect(lookOf('boxed')).toEqual(lookOf('plain'));
  });

  it('keeps the size and colour it is given, with that size\'s own line height', () => {
    render(
      <>
        <Text size="xl" color="danger">Out <InlineText size="sm" color="success" dataTestId="text">in</InlineText></Text>
        <Text size="sm" color="success" dataTestId="plain">in</Text>
      </>,
    );
    const { color, fontSize } = styleOf('plain');
    expect(writtenOn('text')).toEqual([color, fontSize, '18.2px', '', '']);
  });

  it('tells an icon inside it the size it draws at', () => {
    render(
      <>
        <Text size={40} dataTestId="around"><IconSize /></Text>
        <Text size={40}>Out <InlineText dataTestId="taken"><IconSize /></InlineText></Text>
        <Text size={20} dataTestId="twenty"><IconSize /></Text>
        <Text size={40}>Out <InlineText size={20} dataTestId="given"><IconSize /></InlineText></Text>
      </>,
    );
    const words = (id: string): string | null => screen.getByTestId(id).textContent;
    expect(words('taken')).toBe(words('around'));
    expect(words('given')).toBe(words('twenty'));
  });
});
