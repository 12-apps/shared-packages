'use client';

import { Button } from '@12-apps/ui/form/Button';
import { ChoiceRow as OptionRow } from '@12-apps/ui/layout/ChoiceRow';
import { Children, type JSX, type ReactNode } from 'react';

/**
 * How the terminal charge's buttons look and sit, in one place, for a web and
 * a React Native host alike: `@12-apps/ui` draws them from the host's theme,
 * and nothing here types a colour of its own.
 *
 * - **Rank** (draft ADR 0184 of the origin host): the primary is solid, the
 *   secondary has the primary as ink and border, the tertiary is the primary's
 *   ink alone, its label at the start. Labels keep the host's case.
 * - **One question, one line** (draft ADR 0190): see {@link ChoiceRow}.
 */

export type ActionRank = 'primary' | 'secondary' | 'tertiary';

const VARIANT = { primary: 'solid', secondary: 'outline', tertiary: 'text' } as const satisfies Record<ActionRank, string>;

/** The touch size of every button of the charge, in design px. */
export const TAP_HEIGHT = 48;

/** The widest a row of two options gets, in design px; a lone option stops at half of it. */
const ROW_MAX_WIDTH = 900;

/** What a press hands over that both renderers have. */
export interface ActionPress {
  preventDefault(): void;
}

interface ActionButtonProps {
  readonly rank: ActionRank;
  readonly onClick: (press: ActionPress) => void;
  /** `submit` for the button Enter presses in a web form. It still acts through `onClick`. */
  readonly type?: 'button' | 'submit';
  readonly disabled?: boolean;
  /** Fills the column it stands in; a {@link ChoiceRow} does it by itself. */
  readonly fullWidth?: boolean;
  readonly dataTestId: string;
  /** Hears the button mount and unmount, to give it the focus. */
  readonly buttonRef?: (button: { focus(): void } | null) => void;
  readonly children: ReactNode;
}

/** A button of the charge's, at its rank. */
export function ActionButton({ rank, buttonRef, type = 'button', ...rest }: ActionButtonProps): JSX.Element {
  return (
    <Button
      ref={buttonRef}
      type={type}
      variant={VARIANT[rank]}
      color="primary"
      size="sm"
      minTapHeight={TAP_HEIGHT}
      labelAlign={rank === 'tertiary' ? 'start' : 'center'}
      {...rest}
    />
  );
}

interface ChoiceRowProps {
  readonly children: ReactNode;
  /** Names the group for assistive technology (the question), when the row is one. */
  readonly label?: string;
  readonly dataTestId?: string;
}

/**
 * The options of one question: two sit side by side as equal columns when both
 * labels fit the space given, and otherwise stack whole; three or more always
 * stack; one is as wide as a column of two. `data-choices` says how many.
 */
export function ChoiceRow({ children, label, dataTestId }: ChoiceRowProps): JSX.Element {
  return (
    <OptionRow label={label} maxWidth={ROW_MAX_WIDTH} dataTestId={dataTestId} data-choices={Children.toArray(children).length}>
      {children}
    </OptionRow>
  );
}
