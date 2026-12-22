import type { ReactNode } from 'react';

import type { SonnerBaseProps, SonnerContextBase, SonnerRaised } from './Sonner.base';

export type { SonnerType, SonnerVariant } from './Sonner.base';

export type SonnerProps = SonnerBaseProps;

export type SonnerContextType = SonnerContextBase<Partial<SonnerProps>>;

/** A raised toast, as the provider keeps it. */
export type SonnerItem = Omit<SonnerProps, keyof SonnerRaised> & SonnerRaised;

export interface SonnerProviderProps {
  children?: ReactNode;
  /** The close button's accessible name, for every toast this provider raises. REQUIRED. */
  dismissLabel: string;
  /** The "+N more" line. Defaults to the labels pack's `sonner.hiddenCount`. */
  hiddenCountLabel?: (hiddenCount: number) => string;
}
