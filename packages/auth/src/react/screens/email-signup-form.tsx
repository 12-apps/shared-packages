import { useContext, useState, type JSX, type ReactNode } from "react";

import { Alert } from "@12-apps/ui/data-display/Alert";
import { Button } from "@12-apps/ui/form/Button";
import { Box } from "@12-apps/ui/layout/Box";
import { BoxForm } from "@12-apps/ui/layout/BoxForm";
import { Spacer } from "@12-apps/ui/layout/Spacer";
import { Link } from "@12-apps/ui/navigation/Link";

import { CardFitContext } from "./card-fit.base";
import { useScreens } from "./context";
import type { EmailAuthScreenReason } from "./copy";
import { INBOX_BUTTON_DROP } from "./inbox-drop";
import { inboxLink } from "./inbox-link";
import { inboxLogo } from "./inbox-logos";
import type { EmailAuth } from "../create-email-auth";
import { FailureBanner } from "./shared";
import { useRefusal } from "./use-refusal";
import { EmailInput, NameInput, SignupDetails } from "./signup-fields";
import { usePhone, type PhoneState, type SignupPhoneField } from "./signup-phone";

export type { SignupPhoneField } from "./signup-phone";

/**
 * Create an account with an e-mail and a password.
 *
 * ## The success screen has two shapes, and the difference is the platform's
 *
 * With verification REQUIRED the answer is "check your e-mail" and the person
 * cannot sign in yet. With it switched off the account works immediately, so
 * the form signs them straight in rather than making them retype what they just
 * chose. The server reports which happened (`status`), and the screen renders
 * that rather than guessing — a screen that assumed one would show the wrong
 * message on every deployment configured the other way.
 *
 * ## Consent still runs
 *
 * `onBeforeSubmit` is where the caller records it. Signing up with a password
 * is a sign-up like any other, and consent is a property of the person rather
 * than of the method they picked — so whatever gates the social buttons gates
 * this form too.
 */

export interface SignupState {
  name: string;
  email: string;
  password: string;
  phone: PhoneState;
  /** The password broke the rule its hint states, so the field and hint say so in red. */
  passwordFailed: boolean;
  leavePassword: () => void;
  pending: boolean;
  reason: EmailAuthScreenReason | null;
  violations: readonly string[] | null;
  violationCodes: readonly string[] | null;
  sent: boolean;
  /** The webmail the server read off the domain's MX, by key, when it knew one. */
  inboxHost: string | null;
  setName: (value: string) => void;
  setEmail: (value: string) => void;
  setPassword: (value: string) => void;
  dismiss: () => void;
  submit: () => Promise<void>;
}

export interface SignupConfig {
  callbackUrl: string;
  onBeforeSubmit: () => Promise<void>;
  onSignedIn: () => void;
  disabled?: boolean;
  /**
   * Where the submit button goes, and what sits beside it.
   *
   * Handed the button and returns what renders in its place, inside the form.
   * The sign-up PAGE uses this to put the consent that enables the button
   * directly above it, and the other ways in directly below it (see
   * `SignupActions` in `pages/signup-actions.tsx`). Omitted, the button renders
   * on its own, as it always has.
   */
  renderActions?: (submit: ReactNode, step: SignupStep) => ReactNode;
  /** Ask for a phone too. See {@link SignupPhoneField}. */
  phone?: SignupPhoneField;
  /**
   * Ask for the e-mail alone first, and the rest once it has something in it
   * (FUT-3806).
   *
   * The e-mail moves to the top, and nome, the phone, the password and the
   * submit stay unmounted until the field has a value — typed, pasted or filled
   * by the browser, since all three are a change of its value. There is no
   * "next" button: the first character is the step. Emptying the field steps
   * back, and whatever was typed in the other fields is still there when they
   * come back, because their values live in this form, not in the inputs.
   */
  emailFirst?: boolean;
}

/**
 * Where an `emailFirst` form is. `email` is its first step, only the e-mail on
 * screen; `details` the rest of it. A form that is not `emailFirst` is always
 * at `details`.
 */
export type SignupStep = "email" | "details";

/**
 * The first three of the four rules the sign-up hint states: at least 8
 * characters, a letter and a number. The fourth, not a common password, stays
 * with the server.
 *
 * A mirror of `checkPasswordPolicy`'s defaults (`../../password.ts`), which the
 * browser cannot import (it hashes with `node:crypto`). The server stays the
 * judge: this only decides when the hint turns red before a submit, and the
 * common-password rule is caught by the server's refusal instead.
 */
function meetsPasswordHint(password: string): boolean {
  return password.length >= 8 && /\p{L}/u.test(password) && /\d/u.test(password);
}

/** A typed password the hint's rule refuses. An empty field has broken nothing yet. */
function breaksHint(password: string): boolean {
  return password !== "" && !meetsPasswordHint(password);
}

/**
 * Whether the password has FAILED — refused by the server as weak, or left
 * with a value that breaks the stated rule. Before either the hint stays in
 * the secondary ink: a rule nobody has broken yet is not an error.
 *
 * Judged late and cleared early. Leaving the field is what judges it, never a
 * keystroke — so passing through it empty judges nothing. Once the password
 * keeps the rule again (or is cleared), the failure is spent, and a later slip
 * waits for the next time the field is left.
 */
function usePasswordFailure(
  password: string,
  setPassword: (value: string) => void,
): {
  failed: boolean;
  change: (value: string) => void;
  leave: () => void;
  refuse: (password: string) => void;
} {
  const [left, setLeft] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  return {
    failed: password === refused || (left && breaksHint(password)),
    change: (value) => {
      setPassword(value);
      if (!breaksHint(value)) setLeft(false);
    },
    leave: () => setLeft(breaksHint(password)),
    refuse: setRefused,
  };
}

/**
 * What the form sends. The destination rides the confirmation link, so the
 * person comes back to where they started rather than to a sign-in screen
 * (FUT-3474); the phone goes only when the host asked for one.
 */
function signUpRequest(
  config: SignupConfig,
  account: { email: string; password: string; name: string },
  phone: string,
): Parameters<EmailAuth["signUp"]>[0] {
  return {
    email: account.email,
    password: account.password,
    name: account.name || undefined,
    callbackUrl: config.callbackUrl,
    ...(config.phone && phone ? { phone } : {}),
  };
}

function useSignup(config: SignupConfig): SignupState {
  const { client } = useScreens();
  const { signInWithPassword } = useScreens().useSession();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const refusal = useRefusal();
  const [sent, setSent] = useState(false);
  const [inboxHost, setInboxHost] = useState<string | null>(null);
  const passwordCheck = usePasswordFailure(password, setPassword);
  const phone = usePhone(config.phone);

  /** Register, then take whichever of the two paths the server reports. */
  async function register(): Promise<void> {
    const result = await client.signUp(signUpRequest(config, { email, password, name }, phone.value));
    if (!result.ok) {
      refusal.refuse(result);
      if (result.reason === "weak-password") passwordCheck.refuse(password);
      return;
    }
    if (result.data.status === "verification-sent") {
      // A body from the wire: only a string is kept, and `inboxLink` ignores a
      // key it does not know.
      setInboxHost(typeof result.data.inbox === "string" ? result.data.inbox : null);
      setSent(true);
      return;
    }
    // Verification is off, so the credentials work right now. Signing in here
    // rather than sending them to the login screen saves retyping a password
    // chosen ten seconds ago; a failure falls through to this form's banner.
    const signedIn = await signInWithPassword({
      email,
      password,
      callbackUrl: config.callbackUrl,
    });
    if (signedIn.ok) config.onSignedIn();
    else refusal.refuseWith(signedIn.reason);
  }

  async function submit(): Promise<void> {
    if (pending || config.disabled || phone.blocking !== null) return;
    setPending(true);
    refusal.clear();
    try {
      try {
        await config.onBeforeSubmit();
      } catch {
        refusal.refuseWith("unknown");
        return;
      }
      await register();
    } finally {
      setPending(false);
    }
  }

  return {
    name,
    email,
    password,
    phone,
    passwordFailed: passwordCheck.failed,
    leavePassword: passwordCheck.leave,
    pending,
    reason: refusal.reason,
    violations: refusal.violations,
    violationCodes: refusal.violationCodes,
    sent,
    inboxHost,
    setName,
    setEmail,
    setPassword: passwordCheck.change,
    dismiss: refusal.clear,
    submit,
  };
}

/**
 * The form's one submit. Its own component because the page may place it
 * (`renderActions`) somewhere other than straight under the fields.
 */
function SubmitButton({ form, gateClosed }: { form: SignupState; gateClosed: boolean }): JSX.Element {
  const { copy } = useScreens();
  return (
    <Button
      type="submit"
      variant="solid"
      color="primary"
      fullWidth
      wrapLabel
      loading={form.pending}
      disabled={
        gateClosed ||
        form.pending ||
        form.email.length === 0 ||
        form.password.length === 0 ||
        form.phone.blocking !== null
      }
      dataTestId="signup-submit"
    >
      {copy.signUp.submit}
    </Button>
  );
}

/**
 * White, not the brand's solid: the provider's own colours carry the button,
 * and a multicolour mark on red is unreadable. An outlined button paints no
 * ground of its own, so the ground lies behind it, exactly its size. An Alert
 * also draws its button's border see-through, too faint to tell the button from
 * the panel, so the edge is drawn over it here, in the secondary ink: it still
 * reads when a press darkens the white. No touch and no screen reader meets it.
 */
function OnWhite({ children }: { children: ReactNode }): JSX.Element {
  const place = { position: "absolute", top: INBOX_BUTTON_DROP, right: 0, bottom: 0, left: 0, radius: "field" } as const;
  return (
    <Box position="relative">
      <Box {...place} bg="paper" />
      <Box position="relative">{children}</Box>
      <Box {...place} inert opacity={1} bordered borderColor="text-secondary" />
    </Box>
  );
}

/**
 * "Check your e-mail", and — when the address names its webmail — a button
 * that opens it on the message (`inbox-link.ts`). In a new tab, so this page
 * is still here for a person who comes back to read it again.
 */
function VerificationSent({ email, host }: { email: string; host: string | null }): JSX.Element {
  const { copy, inboxSender } = useScreens();
  const inbox = copy.signUp.openInbox ? inboxLink(email, inboxSender, host) : null;
  // The button sits INSIDE the alert, under its sentence: it is the way to do
  // what the alert asks, so the two read as one card rather than a message and
  // an unrelated call to action below it.
  return (
    <Alert
      variant="success"
      title={copy.signUp.sentTitle}
      description={copy.signUp.sentDescription(email)}
      data-testid="signup-verification-sent"
    >
      {inbox && copy.signUp.openInbox ? (
        <OnWhite>
          <Link
            to={inbox.href}
            external
            appearance="button"
            variant="outline"
            color="neutral"
            icon={inboxLogo(inbox.provider)}
            iconPosition="left"
            fullWidth
            wrapLabel
            dataTestId="signup-open-inbox"
            data-provider={inbox.provider}
          >
            {copy.signUp.openInbox(inbox.provider)}
          </Link>
        </OnWhite>
      ) : null}
    </Alert>
  );
}

export function EmailSignupForm(props: SignupConfig): JSX.Element {
  const { copy } = useScreens();
  const form = useSignup(props);
  // What a card hands its form where the fields scroll above the actions: a device. Nothing on the web.
  const { body, fields } = useContext(CardFitContext);

  if (form.sent) return <VerificationSent email={form.email} host={form.inboxHost} />;

  const submit = <SubmitButton form={form} gateClosed={props.disabled === true} />;
  const step: SignupStep = props.emailFirst && form.email === "" ? "email" : "details";

  return (
    <BoxForm onSend={() => void form.submit()} dataTestId="email-signup-form">
      <FailureBanner
        title={copy.signUp.failureTitle}
        reason={form.reason}
        violations={form.violations}
        violationCodes={form.violationCodes}
        onDismiss={form.dismiss}
      />
      <Box {...body}>
        <Box {...fields}>
          {props.emailFirst ? null : <NameInput form={form} />}
          <EmailInput form={form} last={step === "email"} />
          {step === "details" ? <SignupDetails form={form} config={props} /> : null}
        </Box>
      </Box>
      {props.renderActions ? (
        props.renderActions(submit, step)
      ) : (
        step === "details" && (
          <>
            <Spacer size="md" />
            {submit}
          </>
        )
      )}
    </BoxForm>
  );
}
