// @vitest-environment jsdom
/**
 * How many digits the CVV field takes, typed as a browser types them: the
 * keyboard here stops at the field's own `maxlength`, which a change event
 * fired by hand does not.
 *
 * A buyer, a browser or a password manager may fill the CVV before the number.
 * The brand is unknown then, so the field takes the longest CVV there is: a
 * limit of 3 would lose an Amex card's fourth digit (FUT-7302).
 */
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { useState, type JSX } from "react";

import { cleanup, render, screen, waitFor } from "./test-utils";

import { NewCardForm } from "../../../card/fields";
import { detectBrand, onlyDigits } from "../../../card/format";
import type { CardDetails, CardFieldErrors } from "../../../card/types";
import { PT_BR_CHECKOUT_COPY } from "../pt-BR";
import { CheckoutComponentsProvider, type CheckoutComponents, type CheckoutInputProps } from "../ui";

const VISA = "4111 1111 1111 1111";
const AMEX = "3782 822463 10005";
const TOO_LONG_FOR_VISA = PT_BR_CHECKOUT_COPY.card.fields.cvvDigits(3);

function CardHost(): JSX.Element {
  const [card, setCard] = useState<CardDetails>({ number: "", holder: "", expiry: "", cvv: "" });
  const [fieldErrors, setFieldErrors] = useState<CardFieldErrors>({});
  return (
    <NewCardForm
      card={card}
      fieldErrors={fieldErrors}
      brand={detectBrand(onlyDigits(card.number))}
      setCard={setCard}
      setFieldErrors={setFieldErrors}
    />
  );
}

/**
 * A host's `Input` that puts a top-level `maxLength` on the `<input>`, as
 * `@12-apps/ui`'s does. A double: this package may not import that one.
 */
function HostInput({ value, error, helperText, onChange, onBlur, maxLength, inputProps, ...rest }: CheckoutInputProps): JSX.Element {
  return (
    <label>
      <input
        maxLength={maxLength}
        {...inputProps}
        value={value}
        aria-invalid={error ? "true" : "false"}
        onChange={onChange}
        onBlur={onBlur}
        data-testid={rest["data-testid"]}
      />
      {helperText ? <small>{helperText}</small> : null}
    </label>
  );
}

const SLOTS: [string, Partial<CheckoutComponents>][] = [
  ["the package's own field", {}],
  ["a host's field", { Input: HostInput }],
];

const field = (testId: string): HTMLInputElement => screen.getByTestId<HTMLInputElement>(testId);
const cvv = (): string => field("card-cvv").value;

async function type(user: UserEvent, testId: string, text: string): Promise<void> {
  await user.click(field(testId));
  await user.keyboard(text);
}

afterEach(() => cleanup());

describe.each(SLOTS)("the CVV's limit, in %s", (_slot, components) => {
  const open = (): UserEvent => {
    render(
      <CheckoutComponentsProvider components={components}>
        <CardHost />
      </CheckoutComponentsProvider>,
    );
    return userEvent.setup();
  };

  it("takes four digits while no number is in, and keeps them for the Amex that follows", async () => {
    const user = open();
    await type(user, "card-cvv", "12345");
    expect(cvv()).toBe("1234");
    await type(user, "card-number", AMEX);
    await waitFor(() => expect(field("card-number").value).toBe(AMEX));
    expect(cvv()).toBe("1234");
    await waitFor(() => expect(field("card-cvv").getAttribute("aria-invalid")).not.toBe("true"));
  });

  it("takes three once a Visa number is in", async () => {
    const user = open();
    await type(user, "card-number", VISA);
    await type(user, "card-cvv", "1234");
    expect(cvv()).toBe("123");
  });

  it("takes four once an Amex number is in", async () => {
    const user = open();
    await type(user, "card-number", AMEX);
    await type(user, "card-cvv", "12345");
    expect(cvv()).toBe("1234");
  });

  it("says a four-digit CVV is wrong for the Visa that follows, and lets it be corrected", async () => {
    const user = open();
    await type(user, "card-cvv", "1234");
    await type(user, "card-number", VISA);
    await waitFor(() => expect(screen.getByText(TOO_LONG_FOR_VISA)).toBeTruthy());
    expect(cvv()).toBe("1234");
    expect(field("card-cvv").getAttribute("aria-invalid")).toBe("true");

    await type(user, "card-cvv", "{End}{Backspace}");
    expect(cvv()).toBe("123");
    await waitFor(() => expect(screen.queryByText(TOO_LONG_FOR_VISA)).toBeNull());
  });
});
