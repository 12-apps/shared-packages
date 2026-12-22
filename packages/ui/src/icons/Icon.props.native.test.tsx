import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import LockOpenOutlined from './glyphs/LockOpenOutlined';
import { Icon, type IconGlyphProps, type IconProps } from './Icon.native';
import type { IconName } from './Icon.types';

/**
 * `Icon`'s types as a host reads them. `check-types` compiles this file, so a
 * line that stops compiling, or an unused `@ts-expect-error`, fails there; the
 * renders below only keep each line used.
 */
type NameFromComponentProps = React.ComponentProps<typeof Icon>['name'];
type NameFromParameters = Parameters<typeof Icon>[0]['name'];

const FromComponentProps = ({ icon }: { icon: NameFromComponentProps }) => <Icon name={icon} />;
const FromParameters = ({ icon }: { icon: NameFromParameters }) => <Icon name={icon} />;

/** A host may extend the props, which only an object type with known members allows. */
interface HostIconProps extends IconProps {
  hint: string;
}
const HostIcon = ({ hint, ...icon }: HostIconProps) => <Icon {...icon} label={hint} />;

/** A host that takes either form hands it on without choosing. */
const EitherIcon = (props: IconProps | IconGlyphProps) => <Icon {...props} />;

describe('Icon props (native)', () => {
  it('gives back a plain icon name from both ways of reading it', () => {
    const fromComponentProps: IconName = 'Close' as NameFromComponentProps;
    const fromParameters: IconName = 'Home' as NameFromParameters;
    render(
      <>
        <FromComponentProps icon={fromComponentProps} />
        <FromParameters icon={fromParameters} />
      </>,
    );
    expect(screen.getByTestId('icon-Close')).toBeInTheDocument();
    expect(screen.getByTestId('icon-Home')).toBeInTheDocument();
  });

  it('takes a glyph alone, extended props, and either form handed on', () => {
    render(
      <>
        <Icon glyph={LockOpenOutlined} testID="glyph" />
        <HostIcon name="Close" hint="Fechar" testID="extended" />
        <EitherIcon name="Home" testID="either-name" />
        <EitherIcon glyph={LockOpenOutlined} testID="either-glyph" />
      </>,
    );
    for (const id of ['glyph', 'extended', 'either-name', 'either-glyph']) {
      expect(screen.getByTestId(id).querySelector('path')).not.toBeNull();
    }
  });

  it('refuses both sources and none', () => {
    // @ts-expect-error -- a second source would be ignored in silence
    const both = <Icon name="Close" glyph={LockOpenOutlined} />;
    // @ts-expect-error -- nothing to draw
    const neither = <Icon size="sm" />;
    expect([both, neither]).toHaveLength(2);
  });
});
