import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { cardMaxWidth, SocialLoginButton, SocialLoginContainer } from './social-login-button.native';
import { SOCIAL_BUTTON_MIN_HEIGHT, SOCIAL_CARD_MAX_WIDTH, SOCIAL_DIVIDER_RULE } from './social-login-button.metrics';
import { GoogleIcon } from './social-login-logos.native';
import { Button } from '../components/form/Button/Button.native';
import { EN_US_SOCIAL_LOGIN_COPY } from '../en-US.form';
import { EN_US_UI_LABELS } from '../en-US.labels';
import { UiProvider } from '../provider/UiProvider.native';
import { getContrastRatio } from '../tokens/color';
import { SOCIAL_BRAND } from '../tokens/ink.core';
import { createUiTheme } from '../tokens/theme';

/**
 * Rendered through react-native-web: `testID` is `data-testid`, a `Pressable`
 * button is a `<button>`, a plain style lands inline, and `react-native-svg`
 * draws `<svg>`/`<path>`. The web suite (`__tests__/social-login-button.test.tsx`)
 * holds the same contract for the web build.
 */
const theme = createUiTheme();
const PT = { google: 'Continuar com o Google', facebook: 'Continuar com o Facebook', apple: 'Continuar com a Apple' };

const fills = (root: HTMLElement): string[] =>
  Array.from(root.querySelectorAll('path')).map((shape) => shape.getAttribute('fill') ?? '');

describe('SocialLoginButton (native)', () => {
  it('says the host label, defaults to English, and signs in once per press', () => {
    const onClick = vi.fn();
    render(
      <>
        <SocialLoginButton provider="google" copy={PT} onClick={onClick} dataTestId="g" />
        <SocialLoginButton provider="apple" />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: PT.google }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('g')).toHaveTextContent(PT.google);
    expect(screen.getByRole('button', { name: EN_US_SOCIAL_LOGIN_COPY.apple })).toBeInTheDocument();
  });

  it.each([
    ['google', SOCIAL_BRAND.google.background, SOCIAL_BRAND.google.text],
    ['facebook', SOCIAL_BRAND.facebook.background, SOCIAL_BRAND.facebook.text],
    ['apple', SOCIAL_BRAND.apple.background, SOCIAL_BRAND.apple.text],
  ] as const)('wears the %s brand: its fill, its ink, a 48 floor and the whole width', (provider, fill, ink) => {
    render(<SocialLoginButton provider={provider} dataTestId="b" />);
    const button = screen.getByTestId('b');
    expect(button).toHaveStyle({ backgroundColor: fill, minHeight: `${SOCIAL_BUTTON_MIN_HEIGHT}px` });
    expect(getComputedStyle(button).alignSelf).toBe('stretch');
    expect(getComputedStyle(button).justifyContent).toBe('flex-start');
    expect(screen.getByText(EN_US_SOCIAL_LOGIN_COPY[provider])).toHaveStyle({ color: ink });
  });

  it.each(['google', 'facebook', 'apple'] as const)(
    "reads %s's label at AA (4.5:1) on its fill, at rest and pressed",
    (provider) => {
      render(<SocialLoginButton provider={provider} dataTestId="b" />);
      const fill = getComputedStyle(screen.getByTestId('b')).backgroundColor;
      const ink = getComputedStyle(screen.getByText(EN_US_SOCIAL_LOGIN_COPY[provider])).color;
      expect(getContrastRatio(ink, fill)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(SOCIAL_BRAND[provider].text, SOCIAL_BRAND[provider].hover)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('wraps a long label rather than cutting off the provider name', () => {
    render(<SocialLoginButton provider="facebook" copy={PT} />);
    const label = getComputedStyle(screen.getByText(PT.facebook));
    expect(label.whiteSpace).not.toBe('nowrap');
    expect(label.textOverflow).not.toBe('ellipsis');
    expect(label.flexShrink).toBe('1');
  });

  it("sets the label in the lg Button's own type, centred as the Button's is", () => {
    // The default native theme leaves the family to the system; name one so it can be compared.
    const typed = { ...theme, typography: { ...theme.typography, fontFamily: 'Inter' } };
    render(
      <UiProvider theme={typed}>
        <SocialLoginButton provider="facebook" copy={PT} />
        <Button size="lg">Entrar</Button>
      </UiProvider>,
    );
    // The inline style, not getComputedStyle: under jsdom the computed type is
    // react-native-web's class default for every label, whatever its size.
    const social = screen.getByText(PT.facebook).style;
    const own = screen.getByText('Entrar').style;
    expect(social.textAlign).toBe('center');
    for (const key of ['fontFamily', 'fontSize', 'lineHeight', 'fontWeight', 'textAlign'] as const) {
      expect(own[key], key).not.toBe('');
      expect(social[key], key).toBe(own[key]);
    }
  });

  it('draws Google outlined in its border, and its G in four colours', () => {
    render(<SocialLoginButton provider="google" dataTestId="g" />);
    expect(screen.getByTestId('g')).toHaveStyle({ borderTopColor: SOCIAL_BRAND.google.border });
    expect(fills(screen.getByTestId('g'))).toEqual(Object.values(SOCIAL_BRAND.googleLogo));
  });

  it("draws Facebook's and Apple's logos in their label's ink", () => {
    render(
      <>
        <SocialLoginButton provider="facebook" dataTestId="f" />
        <SocialLoginButton provider="apple" dataTestId="a" />
      </>,
    );
    expect(fills(screen.getByTestId('f'))).toEqual([SOCIAL_BRAND.facebook.text]);
    expect(fills(screen.getByTestId('a'))).toEqual([SOCIAL_BRAND.apple.text]);
  });

  it('takes the pressed shade while pressed', async () => {
    render(<SocialLoginButton provider="facebook" dataTestId="f" />);
    fireEvent.mouseDown(screen.getByTestId('f'));
    await waitFor(() => expect(screen.getByTestId('f')).toHaveStyle({ backgroundColor: SOCIAL_BRAND.facebook.hover }));
  });

  it.each([{ disabled: true }, { loading: true }])('wears the disabled paint, logo and ink included, when %o', (state) => {
    const onClick = vi.fn();
    render(<SocialLoginButton provider="google" copy={PT} onClick={onClick} dataTestId="g" {...state} />);
    const button = screen.getByTestId('g');
    expect(button).not.toHaveStyle({ backgroundColor: SOCIAL_BRAND.google.background });
    expect(new Set(fills(button))).toEqual(new Set([theme.palette.action.disabled]));
    expect(screen.getByText(PT.google)).toHaveStyle({ color: theme.palette.action.disabled });
    expect(button).toHaveAttribute('aria-label', PT.google);
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('hands its ref to the pressable', () => {
    const ref = React.createRef<View>();
    render(<SocialLoginButton ref={ref} provider="google" dataTestId="b" />);
    expect(ref.current).toBe(screen.getByTestId('b'));
  });

  it('shows the logo alone, centred, still named by the label', () => {
    render(<SocialLoginButton provider="apple" copy={PT} iconOnly fullWidth={false} dataTestId="a" />);
    const button = screen.getByRole('button', { name: PT.apple });
    expect(button).not.toHaveTextContent(PT.apple);
    expect(getComputedStyle(button).justifyContent).toBe('center');
    expect(getComputedStyle(button).alignSelf).toBe('flex-start');
  });

  it('gives a standalone Google logo its four colours, or one when asked', () => {
    render(
      <>
        <GoogleIcon testID="brand" />
        <GoogleIcon testID="flat" color="#000000" />
      </>,
    );
    expect(fills(screen.getByTestId('brand'))).toEqual(Object.values(SOCIAL_BRAND.googleLogo));
    expect(new Set(fills(screen.getByTestId('flat')))).toEqual(new Set(['#000000']));
  });
});

describe('SocialLoginContainer (native)', () => {
  it('titles the card in English by default, holds the buttons, and has no divider unless asked', async () => {
    render(
      <SocialLoginContainer>
        <SocialLoginButton provider="google" />
      </SocialLoginContainer>,
    );
    expect(screen.getByRole('heading', { name: EN_US_UI_LABELS.socialLogin.title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: EN_US_SOCIAL_LOGIN_COPY.google })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(EN_US_UI_LABELS.socialLogin.divider)).toBeNull());
  });

  it("says the host's title, subtitle and divider word, between two rules", () => {
    render(
      <SocialLoginContainer title="Entrar" subtitle="Use sua conta" showDivider dividerText="ou">
        <SocialLoginButton provider="apple" copy={PT} />
      </SocialLoginContainer>,
    );
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.getByText('Use sua conta')).toBeInTheDocument();
    const word = screen.getByText('ou');
    const row = word.parentElement as HTMLElement;
    const rules = Array.from(row.children).filter((child) => child !== word) as HTMLElement[];
    expect(rules).toHaveLength(2);
    for (const rule of rules) {
      expect(rule).toHaveStyle({ height: `${SOCIAL_DIVIDER_RULE}px`, backgroundColor: theme.palette.divider });
    }
  });

  it('drops the heading when the title is empty', async () => {
    render(
      <SocialLoginContainer title="">
        <SocialLoginButton provider="apple" />
      </SocialLoginContainer>,
    );
    expect(screen.getByRole('button', { name: EN_US_SOCIAL_LOGIN_COPY.apple })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('heading')).toBeNull());
  });

  it('caps the card at 400 by default, or at the width asked for', () => {
    expect(cardMaxWidth(undefined)).toBe(SOCIAL_CARD_MAX_WIDTH);
    expect(cardMaxWidth(0.5)).toBe('50%');
    expect(cardMaxWidth(1)).toBe('100%');
    expect(cardMaxWidth(0)).toBe(0);
    expect(cardMaxWidth(480)).toBe(480);
    expect(cardMaxWidth('80%')).toBe('80%');
    expect(cardMaxWidth('480px')).toBe(480);
    expect(cardMaxWidth('30rem')).toBe(SOCIAL_CARD_MAX_WIDTH);
  });

  it('puts the cap and the host style on the card', () => {
    const cardOf = (container: HTMLElement): HTMLElement => container.firstElementChild as HTMLElement;
    const { container, rerender } = render(
      <SocialLoginContainer>
        <SocialLoginButton provider="google" />
      </SocialLoginContainer>,
    );
    expect(cardOf(container)).toContainElement(screen.getByRole('button'));
    expect(cardOf(container)).toHaveStyle({ maxWidth: `${SOCIAL_CARD_MAX_WIDTH}px`, width: '100%' });
    rerender(
      <SocialLoginContainer maxWidth={480} style={{ marginTop: 9 }}>
        <SocialLoginButton provider="google" />
      </SocialLoginContainer>,
    );
    expect(cardOf(container)).toHaveStyle({ maxWidth: '480px', marginTop: '9px' });
  });

  it('draws in the dark theme, the divider in its rule colour', () => {
    const dark = createUiTheme({ mode: 'dark' });
    render(
      <UiProvider theme={dark}>
        <SocialLoginContainer showDivider>
          <SocialLoginButton provider="google" />
        </SocialLoginContainer>
      </UiProvider>,
    );
    const word = screen.getByText(EN_US_UI_LABELS.socialLogin.divider);
    const rule = (word.parentElement as HTMLElement).firstElementChild as HTMLElement;
    expect(rule).toHaveStyle({ backgroundColor: dark.palette.divider });
  });
});
