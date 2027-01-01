import type { ButtonProps as MuiButtonProps } from '@mui/material/Button/index.js';
import type { OverridableComponent, OverrideProps } from '@mui/material/OverridableComponent/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import type * as React from 'react';

import type { ButtonBaseProps, ButtonBelow, ButtonProgress } from './Button.base';
import type { BoxPx } from '../../layout/Box/box-px';

export type { ButtonBaseProps, ButtonBelow, ButtonProgress, ButtonVariant, ButtonWeight, SoftGroundName } from './Button.base';

/** What a `ground` changes in the button told it. */
interface ButtonOnGround {
  /** The button's styles, held on the ground. */
  styles: (own: CSSObject, over: CSSObject) => CSSObject;
  /** Draws nothing: it warns, in development, of a ground nobody could measure. */
  notice: React.ReactElement;
}

/** What `softGround` (`@12-apps/ui/button-extras`) returns: pass it to `ground` as it is. */
export type ButtonGround = (theme: Theme, variant: string, color: string) => ButtonOnGround | undefined;

/** What a button draws inside itself, and what it is drawn from. */
export interface ButtonContentProps {
  /** The bar's label is an element here, where `noWrap` has cut it. */
  progress: { fraction: number | null; label: React.ReactNode } | undefined;
  variant: string;
  labelAlign: 'start' | 'center' | undefined;
  loading: boolean;
  theme: Theme;
  testId: (suffix: string) => string | undefined;
  /** Over the span a loading or a filling button holds its label in. */
  labelStyle?: React.CSSProperties;
  children: React.ReactNode;
}

/** The shape props the inline padding depends on. */
export interface ButtonPaddingShape {
  tapSize?: number | BoxPx;
  /** The `paddingX` prop. */
  sides?: number | BoxPx;
  dense?: boolean;
  equalPart?: boolean;
  below?: ButtonBelow;
  inline?: boolean;
  iconOnly?: boolean;
}

/** `oneLine` (`@12-apps/ui/button-extras`): pass it to `noWrap` as it is. */
export interface ButtonOneLine {
  Content: (props: ButtonContentProps) => React.ReactElement;
  styles: (size: string, shape: ButtonPaddingShape) => (theme: Theme) => CSSObject;
}

/**
 * Everything this Button adds, WITHOUT the element it renders as.
 *
 * `component` is deliberately omitted here and reintroduced by the type map
 * below: MUI models "render as something else" with a generic, and taking
 * `component?: React.ElementType` as a plain prop is exactly what threw the
 * target's own props away (12-70).
 */
export interface ButtonOwnProps
  extends ButtonBaseProps<ButtonGround, ButtonOneLine>,
    Omit<MuiButtonProps, 'variant' | 'color' | 'size' | 'component' | keyof ButtonBaseProps> {
  /**
   * Turns the button into the bar of something it waits for. Present, the
   * button fills behind `progress.label`, is `aria-busy` and `aria-disabled`
   * (still focusable — the label is the reason), and a press does nothing:
   * not `onClick`, not a form submit. It is never `disabled`, whatever
   * `disabled` or `loading` say.
   */
  progress?: ButtonProgress;

  /**
   * Click handler
   */
  onClick?: React.MouseEventHandler<HTMLElement>;

  /**
   * Focus handler
   */
  onFocus?: React.FocusEventHandler<HTMLElement>;

  /**
   * Blur handler
   */
  onBlur?: React.FocusEventHandler<HTMLElement>;
}

/**
 * What `Button` renders as, and what that brings with it.
 *
 * This is the shape MUI's `OverridableComponent` reads. Handing `component` a
 * router `Link` now also hands the call site that Link's OWN props — `to`,
 * `replace`, `state` — typed, which is the whole point of 12-70. Before this,
 * `component` was `React.ElementType` and `to` typechecked nowhere, so a host
 * that wanted a navigation painted as a button had to reach for a type
 * assertion or throw the `href` away.
 */
export interface ButtonTypeMap<
  AdditionalProps = object,
  RootComponent extends React.ElementType = 'button',
> {
  props: AdditionalProps & ButtonOwnProps;
  defaultComponent: RootComponent;
}

/**
 * The props of a Button rendered as `RootComponent` — `button` by default.
 *
 * Generic WITH defaults, so every existing `ButtonProps` (no arguments) keeps
 * meaning exactly what it meant before this change: the button-rendered case.
 */
export type ButtonProps<
  RootComponent extends React.ElementType = 'button',
  AdditionalProps = object,
> = OverrideProps<ButtonTypeMap<AdditionalProps, RootComponent>, RootComponent> & {
  component?: React.ElementType;
};

export type ButtonComponent = OverridableComponent<ButtonTypeMap>;
