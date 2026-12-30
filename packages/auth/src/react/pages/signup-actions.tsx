import type { JSX, ReactNode } from "react";

import { Box } from "@12-apps/ui/layout/Box";

import { useSignupPin } from "./signup-pin";

/**
 * The sign-up page's action block: the consent, the submit and the other ways
 * in, kept together and in view. How each renderer keeps it there is
 * `./signup-pin`; `./card` is the page's static shell.
 */

/** The sign-up page's action block — the test hook for "is it together, and is it pinned". */
export const SIGNUP_ACTIONS_TEST_ID = "signup-actions";

/**
 * The consent, the submit and the other ways in, as ONE block that stays in
 * view.
 *
 * ## Why they are together
 *
 * The consent gate enables BOTH ways of signing up, and it used to sit at the
 * top of the card while the submit sat at the bottom, under a name, an e-mail
 * and a password. On a phone that is a screen apart: somebody who filled the
 * form reached a greyed-out "Criar conta" with the checkbox that would enable it
 * scrolled away. Moving the gate down to the submit alone would only move the
 * problem, since the provider buttons it ALSO enables sat at the top — so they
 * come down too, under the submit, and the gate sits directly beside both
 * controls it governs.
 *
 * ## Why it is pinned
 *
 * A provider button is one tap where the form is four fields and a keyboard, and
 * at the top of the card it was the first thing anybody saw. Under the form it
 * would fall below the fold of a short window. So the block is sticky at the
 * bottom: while the form is taller than the window the block rides its lower
 * edge, and once the form fits it sits in its own place. No breakpoint decides
 * it — the window's height does, the only thing that actually matters, and a
 * desktop that fits the card sees nothing move. Only a block that would cover
 * more than half the window stays in place instead (`MAX_PINNED_SHARE`):
 * there, pinning it would hide the very fields it sits under. That is decided
 * by the window alone, never by the block's own content changing height under a
 * tap (`useRoomToPin`).
 *
 * Pinned, it paints the card's own paper so the fields scroll UNDER it rather
 * than through it, and the theme's divider marks its top edge to say the page
 * continues behind. The rule is only drawn while pinned: in place, an edge
 * above the gate would cut the form in two.
 *
 * With the keyboard up, the pinned block stays at the bottom of the layout
 * viewport — behind the keyboard in every browser that overlays it, which is
 * the default in both Safari and Chrome — so it does not cover the field being
 * typed into.
 */
export function SignupActions({ children }: { children: ReactNode }): JSX.Element {
  const { attach, place, pinned } = useSignupPin();
  return (
    <Box
      ref={attach}
      dataTestId={SIGNUP_ACTIONS_TEST_ID}
      data-pinned={pinned ? "true" : "false"}
      direction="column"
      gap={1.5}
      {...place}
      bg="paper"
      pt={2}
      pb={1.5}
      // The theme's rule, drawn only while pinned. Always a border, so
      // pinning never moves the layout by its width.
      bordered="top"
      borderColor={pinned ? "divider" : "transparent"}
    >
      {children}
    </Box>
  );
}
