import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { UserAvatar, UserMenu } from './user-avatar.native';
import { AVATAR_SIZES } from '../components/data-display/Avatar/Avatar.metrics';
import { EN_US_USER_AVATAR_COPY } from '../en-US.utility';
import { UiProvider } from '../provider/UiProvider.native';
import { createUiTheme } from '../tokens/theme';

/**
 * Rendered through react-native-web: `aria-label` reaches the DOM and a
 * `Pressable` is a `<button>`. The web suite (`__tests__/user-avatar.test.tsx`)
 * holds the same contract for the web build.
 */
const COPY = { signOut: 'Sair', avatarAlt: 'Foto do usuário', unnamedUser: 'Sem nome' };

describe('UserAvatar (native)', () => {
  it('shows the initials of the first and last names, named by the name', () => {
    render(<UserAvatar name="Maria da Silva" />);
    const avatar = screen.getByLabelText('Maria da Silva');
    expect(avatar).toHaveTextContent('MS');
    expect(avatar.style.width).toBe(`${AVATAR_SIZES.md.box}px`);
  });

  it('shows two letters of a one-word name, and the size asked for', () => {
    render(<UserAvatar name="ana" size="lg" />);
    const avatar = screen.getByLabelText('ana');
    expect(avatar).toHaveTextContent('AN');
    expect(avatar.style.width).toBe(`${AVATAR_SIZES.lg.box}px`);
  });

  it('shows ? with no name, named by the host copy or the English default', () => {
    render(
      <>
        <UserAvatar />
        <UserAvatar name={null} copy={{ avatarAlt: COPY.avatarAlt }} />
      </>,
    );
    expect(screen.getByLabelText(EN_US_USER_AVATAR_COPY.avatarAlt)).toHaveTextContent('?');
    expect(screen.getByLabelText(COPY.avatarAlt)).toHaveTextContent('?');
  });

  it('is pressable when given onClick, and calls it once per press', () => {
    const onClick = vi.fn();
    render(<UserAvatar name="Maria" onClick={onClick} />);
    fireEvent.click(screen.getByLabelText('Maria'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('UserMenu (native)', () => {
  it('shows the user, the e-mail and the host sign-out action, which signs out', () => {
    const onSignOut = vi.fn();
    render(<UserMenu user={{ name: 'João Souza', email: 'joao@example.com' }} onSignOut={onSignOut} copy={COPY} />);
    expect(screen.getByText('João Souza')).toBeInTheDocument();
    expect(screen.getByText('joao@example.com')).toBeInTheDocument();
    expect(screen.getByLabelText('João Souza')).toHaveTextContent('JS');
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it('names an unnamed user from the copy, else in English, and leaves out a missing e-mail', async () => {
    const { rerender } = render(<UserMenu user={{ email: '' }} onSignOut={vi.fn()} copy={COPY} />);
    expect(screen.getByText(COPY.unnamedUser)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('@', { exact: false })).toBeNull());
    rerender(<UserMenu user={{}} onSignOut={vi.fn()} copy={{ signOut: 'Sair' }} />);
    expect(screen.getByText(EN_US_USER_AVATAR_COPY.unnamedUser)).toBeInTheDocument();
  });

  it('draws the same in the dark theme', () => {
    render(
      <UiProvider theme={createUiTheme({ mode: 'dark' })}>
        <UserMenu user={{ name: 'Ana' }} onSignOut={vi.fn()} copy={COPY} />
      </UiProvider>,
    );
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });
});
