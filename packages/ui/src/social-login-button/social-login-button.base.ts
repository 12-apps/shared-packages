import type * as React from 'react';

import type { SocialLoginCopy } from '../copy/form';

/**
 * The platform-neutral contract of `SocialLoginButton` and
 * `SocialLoginContainer`: no MUI, no react-native. The web build
 * (`social-login-button.tsx`) and the native one
 * (`social-login-button.native.tsx`) both read it.
 */

export type SocialProvider = 'google' | 'facebook' | 'apple';

/** The provider's two Button looks: Google's outlined white, Facebook's and Apple's filled. */
export const SOCIAL_PROVIDER_LOOK: Record<
  SocialProvider,
  { variant: 'solid' | 'outline'; color: 'primary' | 'neutral' }
> = {
  google: { variant: 'outline', color: 'neutral' },
  facebook: { variant: 'solid', color: 'primary' },
  apple: { variant: 'solid', color: 'neutral' },
};

export interface SocialLoginButtonBaseProps {
  provider: SocialProvider;
  onClick?: () => void;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  /**
   * The three provider labels (FUT-1263). `SOCIAL_LOGIN_COPY` ships both
   * languages, so a host passes `SOCIAL_LOGIN_COPY["pt-BR"]` rather than
   * authoring a word.
   *
   * These used to be English string literals inside `providerConfig`, reachable
   * by nothing: a pt-BR storefront rendered "Continue with Google" on an
   * otherwise Portuguese sign-in screen and had no way to change it.
   *
   * OPTIONAL, unlike every other `copy` in this package, and defaulted to the
   * en-US pack. That is a deliberate exception so this ships as a MINOR: making
   * it required would break every existing caller on a routine update. The cost
   * is the one this package's convention exists to avoid — a host that says
   * nothing still renders English — so a consumer wanting Portuguese must pass
   * the pack, and FUT-1263 is not closed until it does.
   */
  copy?: SocialLoginCopy;
  /**
   * Per-provider test hook. Without one all three buttons render the same
   * `data-testid`, leaving their visible text as the only selector — which is
   * exactly the text a host is now expected to translate.
   */
  dataTestId?: string;
  /**
   * The provider's logo alone, centred (FUT-2393).
   *
   * For a row of providers in a narrow block, where "Continuar com o Google"
   * wraps to two lines at 320px and two providers cannot share a line. The
   * label is not dropped: it stays the button's accessible name, so a screen
   * reader still announces the provider, and its `title`, so a pointer
   * hovering the logo reads it too.
   */
  iconOnly?: boolean;
}

export interface SocialLoginContainerBaseProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  showDivider?: boolean;
  dividerText?: string;
  /**
   * How wide the card is allowed to get. Defaults to the 400 it has always
   * intended, so nothing that does not ask for a width moves.
   *
   * Worth passing for a card holding a FORM rather than a row of provider
   * buttons: 400 was chosen for the latter, and an e-mail + password pair reads
   * cramped in it.
   */
  maxWidth?: number | string;
}
