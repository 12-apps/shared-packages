import type {
  SonnerBaseProps,
  SonnerContextBase,
  SonnerRaised,
  SonnerType,
  SonnerVariant,
} from './Sonner.base';

export type { SonnerType, SonnerVariant };

export interface SonnerProps extends SonnerBaseProps {
  id?: string;
}

export interface SonnerToasterProps {
  position?:
    | 'top-left'
    | 'top-right'
    | 'bottom-left'
    | 'bottom-right'
    | 'top-center'
    | 'bottom-center';
  hotkey?: string[];
  richColors?: boolean;
  expand?: boolean;
  visibleToasts?: number;
  closeButton?: boolean;
  toastOptions?: Partial<SonnerProps>;
  className?: string;
  style?: React.CSSProperties;
  offset?: string | number;
  dir?: 'rtl' | 'ltr' | 'auto';
}

export type SonnerContextType = SonnerContextBase<Partial<SonnerProps>>;

// Shared with SonnerToast.tsx, which renders one of these.
export interface SonnerItem extends Omit<SonnerProps, keyof SonnerRaised>, SonnerRaised {
  visible: boolean;
}
