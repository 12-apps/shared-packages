/**
 * "Excluir minha conta" and the grace-period screen, the web half of
 * `createApiAuth({ accountDeletion })`, built by `createWebAuth({ accountDeletion })`
 * from that web auth's own session (`signIn`, `signOut`).
 *
 * The page decides nothing: what blocks, what is lost and how to confirm is
 * the route's answer, checked again on the button. There is no dialog on top:
 * the password is the confirmation, the grace window is the undo, and what
 * cannot be undone after it is said apart, under the button.
 *
 * What goes and what stays (`facts`) is the host's to say: it is a promise
 * about the host's own data, so the package ships none.
 */
import { useCallback, useEffect, useRef, useState, type JSX, type ReactNode } from "react";

import { LoadingState } from "@12-apps/ui/data-display/LoadingState";
import { Button } from "@12-apps/ui/form/Button";
import { Input } from "@12-apps/ui/form/Input";
import { Box } from "@12-apps/ui/layout/Box";
import { BoxForm } from "@12-apps/ui/layout/BoxForm";
import { useCompact } from "@12-apps/ui/layout/useCompact";
import { Text } from "@12-apps/ui/typography/Text";

import { purgeDateWords } from "../../account-deletion/copy";
import type { DeletionReport } from "../../account-deletion/types";
import { Paragraph } from "../paragraph";
import type { AccountDeletionScreenCopy } from "./copy";
import { EN_US_ACCOUNT_DELETION_SCREEN } from "./copy.en-US";
import { PT_BR_ACCOUNT_DELETION_SCREEN } from "./copy.pt-BR";
import { leaveTo } from "./device";
import { ErrorLine, Facts, Notice } from "./pieces";

export { EN_US_ACCOUNT_DELETION_SCREEN, PT_BR_ACCOUNT_DELETION_SCREEN };
export type { AccountDeletionScreenCopy };

export interface WebAccountDeletionConfig {
  /** Where the host mounted the routes (`GET`, `POST`, `POST …/cancel`). */
  readonly mount: string;
  /** What deleting erases, and what the host keeps (anonymised, by law…): the host's own promises. */
  readonly facts: { readonly goes: readonly string[]; readonly stays: readonly string[] };
  /** The IANA zone the purge date is worded in (the same as the API config's). */
  readonly timeZone: string;
  readonly locale?: "pt-BR" | "en-US";
  /** The provider whose fresh sign-in stands in for a password (default "google"). */
  readonly freshProvider?: string;
  /** Where to go after scheduling (default `/`), and the page to come back to after re-signing in. */
  readonly afterSchedule?: string;
  readonly pagePath?: string;
  /** After a cancel the session was moved on, so the person signs in again (default `/login`). */
  readonly afterCancel?: string;
  readonly fetchImpl?: typeof fetch;
  readonly copy?: AccountDeletionScreenCopy;
  /**
   * Leave for another page (default `location.assign`). An app on a device has
   * no `location`: it passes its own, or the screens stay where they are.
   */
  readonly navigate?: (url: string) => void;
}

/** What the screens need of the web auth's session. */
export interface AccountDeletionSessionHooks {
  useSession: () => { signIn: (provider?: string, callbackUrl?: string) => Promise<void>; signOut: () => Promise<void> };
}

export { pendingDeletionOf } from "./pending";

const DAY_MS = 24 * 60 * 60 * 1000;

class Refusal extends Error {}

async function call<T>(fetchImpl: typeof fetch, url: string, body?: unknown): Promise<T> {
  const response = await fetchImpl(url, body === undefined ? { credentials: "same-origin" } : {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as { data?: T; error?: string };
  // A server refusal says its own sentence; a network failure never reaches here as one.
  if (!response.ok) throw new Refusal(payload.error ?? "");
  return payload.data as T;
}

const sentenceOf = (failure: unknown, fallback: string): string =>
  failure instanceof Refusal && failure.message ? failure.message : fallback;

/** The bordered surface both screens sit on (the prototype's card). */
const CARD = { bordered: true, borderColor: "divider", radius: "2x" } as const;

/** Room for the card, capped at the form's measure and centred. The cap is the card's whole width, borders included. */
function CardRoom({ children }: { children: ReactNode }): JSX.Element {
  return <Box width="100%" maxWidth="px(720)" mx="auto">{children}</Box>;
}

/** The card's own padding: tighter on a phone. */
const cardPadding = (compact: boolean): number => (compact ? 2 : 3);

export interface WebAccountDeletion {
  /** "Excluir minha conta": the whole screen, with its heading. */
  readonly DeleteAccountPage: (props: PageProps) => JSX.Element;
  /** "Sua conta será excluída em <data>": the only screen while pending. */
  readonly PendingDeletionScreen: (props: { purgeAt: string }) => JSX.Element;
}

interface PageProps {
  /** The link's words for one blocker kind ("Ver pedido"). */
  readonly blockerAction?: (kind: string) => string;
  /** The link's words for one forfeit kind ("Usar antes"): a vale cannot be refunded, credit can. */
  readonly forfeitAction?: (kind: string) => string;
}

/** A field or a button that can take the focus, on either renderer. */
interface Focusable {
  focus: () => void;
  select?: () => void;
}

/** What both screens read: the config, resolved once. */
interface Ctx {
  readonly config: WebAccountDeletionConfig;
  readonly hooks: AccountDeletionSessionHooks;
  readonly copy: AccountDeletionScreenCopy;
  readonly fetchImpl: typeof fetch;
  readonly navigate: (url: string) => void;
  readonly dateOf: (iso: string) => string;
}

type Loaded = DeletionReport | null | "failed";

/** The page's state and its one act: the report, the password, the refusal, and the submit. */
function useDeleteAccount(ctx: Ctx) {
  const { signOut } = ctx.hooks.useSession();
  const [report, setReport] = useState<Loaded>(null);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<Focusable | null>(null);
  const fieldRef = useCallback((input: Focusable | null): void => {
    field.current = input;
  }, []);
  const load = useCallback(() => {
    setReport(null);
    call<DeletionReport>(ctx.fetchImpl, ctx.config.mount).then(setReport, () => setReport("failed"));
  }, [ctx]);
  useEffect(load, [load]);
  // After a refusal the next act is typing again: focus (and select) the field; the message is announced on its own.
  useEffect(() => {
    if (!error) return;
    field.current?.focus();
    field.current?.select?.();
  }, [error]);
  const submit = async (shown: DeletionReport): Promise<void> => {
    if (pending || !isReady(shown, password)) return;
    setPending(true);
    setError(null);
    try {
      await call(ctx.fetchImpl, ctx.config.mount, shown.confirm === "google" ? {} : { password });
      await signOut().catch(() => undefined);
      ctx.navigate(ctx.config.afterSchedule ?? "/");
    } catch (failure) {
      setError(sentenceOf(failure, ctx.copy.failed));
      setPending(false);
    }
  };
  return { report, load, password, setPassword, pending, error, fieldRef, submit };
}

/** The button may go: nothing blocks, and the person is confirmed (password typed, or a fresh sign-in). */
function isReady(report: DeletionReport, password: string): boolean {
  if (!report.canSchedule) return false;
  return report.confirm === "google" ? report.freshSignIn : password.length > 0;
}

/** The page's one level-1 heading: a browser takes the level from `as`, a device from `aria-level`. */
function Heading({ children }: { children: ReactNode }): JSX.Element {
  return <Text as="h1" variant="heading" aria-level={1}>{children}</Text>;
}

function LoadFailed({ ctx, retry }: { ctx: Ctx; retry: () => void }): JSX.Element {
  return (
    <Box direction="column" gap={2} align="start">
      <Heading>{ctx.copy.title}</Heading>
      <Paragraph role="alert">{ctx.copy.loadFailed}</Paragraph>
      <Button variant="outline" color="primary" size="md" wrapLabel onClick={retry}>{ctx.copy.retry}</Button>
    </Box>
  );
}

interface ConfirmationProps {
  readonly ctx: Ctx;
  readonly report: DeletionReport;
  readonly password: string;
  readonly setPassword: (value: string) => void;
  readonly error: string | null;
  readonly fieldRef: (input: Focusable | null) => void;
}

/** How the person confirms: a fresh sign-in for an account with no password, else the password. */
function Confirmation({ ctx, report, password, setPassword, error, fieldRef }: ConfirmationProps): JSX.Element {
  const { signIn } = ctx.hooks.useSession();
  if (report.confirm === "google") {
    return (
      <Box direction="column" gap={1} align="start">
        <Paragraph size="sm">{report.freshSignIn ? ctx.copy.googleFresh : ctx.copy.googleLead}</Paragraph>
        {report.freshSignIn ? null : (
          <Button variant="outline" color="primary" size="md" wrapLabel onClick={() => void signIn(ctx.config.freshProvider ?? "google", ctx.config.pagePath)} dataTestId="delete-account-google">{ctx.copy.googleAction}</Button>
        )}
      </Box>
    );
  }
  return (
    <Box maxWidth="px(360)" width="100%">
      <Input label={ctx.copy.passwordLabel} type="password" fullWidth autoComplete="current-password" value={password} disabled={!report.canSchedule} error={error !== null} onChange={(event: { target: { value: string } }) => setPassword(event.target.value)} inputRef={fieldRef} aria-describedby={error ? "delete-account-error" : undefined} data-testid="delete-account-password" />
    </Box>
  );
}

interface NoticesProps {
  readonly ctx: Ctx;
  readonly report: DeletionReport;
  readonly blockerAction: (kind: string) => string;
  readonly forfeitAction: (kind: string) => string;
}

function Notices({ ctx, report, blockerAction, forfeitAction }: NoticesProps): JSX.Element {
  return (
    <>
      {report.state === "pending" ? <Paragraph role="status" color="secondary">{ctx.copy.alreadyPending}</Paragraph> : null}
      <Notice navigate={ctx.config.navigate} title={ctx.copy.settleFirst} testId="delete-account-blockers" rows={report.blockers.map((b) => ({ lead: "", text: b.label, href: b.href, action: blockerAction(b.kind) }))} />
      <Notice navigate={ctx.config.navigate} title={ctx.copy.forfeitTitle} testId="delete-account-forfeits" rows={report.forfeits.map((f) => ({ lead: f.amount, text: f.label, href: f.href, action: forfeitAction(f.kind) }))} />
    </>
  );
}

function When({ ctx, report }: { ctx: Ctx; report: DeletionReport }): JSX.Element {
  return (
    <Box direction="column" gap={0.5}>
      <Paragraph size="sm" color="secondary">{ctx.copy.when(ctx.dateOf(new Date(Date.now() + report.graceDays * DAY_MS).toISOString()))}</Paragraph>
      <Paragraph size="sm" color="secondary">{ctx.copy.irreversible(report.graceDays)}</Paragraph>
    </Box>
  );
}

function DeleteAccountPage({ ctx, actions }: { ctx: Ctx; actions: PageProps }): JSX.Element {
  const page = useDeleteAccount(ctx);
  const compact = useCompact(600);
  const { report } = page;
  if (report === null) return <Box direction="column" gap={2}><Heading>{ctx.copy.title}</Heading><LoadingState dataTestId="delete-account-loading" /></Box>;
  if (report === "failed") return <LoadFailed ctx={ctx} retry={page.load} />;
  return (
    <CardRoom>
      <BoxForm noValidate onSend={() => void page.submit(report)} dataTestId="delete-account-view" container="delete-account" direction="column" gap={2.5} p={cardPadding(compact)} {...CARD}>
        <Heading>{ctx.copy.title}</Heading>
        <Box columns={2} rowGap={1} columnGap={3} below={{ container: "delete-account", width: "px(640)", columns: 1 }}>
          <Facts items={ctx.config.facts.goes} mark="×" />
          <Facts items={ctx.config.facts.stays} mark="✓" />
        </Box>
        <Notices ctx={ctx} report={report} blockerAction={actions.blockerAction ?? (() => "")} forfeitAction={actions.forfeitAction ?? (() => "")} />
        <Confirmation ctx={ctx} report={report} password={page.password} setPassword={page.setPassword} error={page.error} fieldRef={page.fieldRef} />
        <ErrorLine message={page.error} id="delete-account-error" />
        <When ctx={ctx} report={report} />
        <Box direction="column" align="start">
          <Button type="submit" variant="solid" color="primary" size="md" wrapLabel loading={page.pending} disabled={!isReady(report, page.password) || page.pending} dataTestId="delete-account-submit">{ctx.copy.submit}</Button>
        </Box>
      </BoxForm>
    </CardRoom>
  );
}

function PendingDeletionScreen({ ctx, purgeAt }: { ctx: Ctx; purgeAt: string }): JSX.Element {
  const { signOut } = ctx.hooks.useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelButton = useRef<Focusable | null>(null);
  const cancelRef = useCallback((button: Focusable | null): void => {
    cancelButton.current = button;
  }, []);
  const compact = useCompact(600);
  const cancel = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await call(ctx.fetchImpl, `${ctx.config.mount}/cancel`, {});
      // The cancel moved the session on (no token from the window outlives it): sign in again.
      await signOut().catch(() => undefined);
      ctx.navigate(ctx.config.afterCancel ?? "/login");
    } catch (failure) {
      setError(sentenceOf(failure, ctx.copy.failed));
      setBusy(false);
    }
  };
  // After the re-render that enables the button again: focus on a disabled button does nothing.
  useEffect(() => {
    if (error && !busy) cancelButton.current?.focus();
  }, [error, busy]);
  return (
    <Box maxWidth="px(480)" my={4} {...(compact ? { mx: 2 } : { mx: "auto" as const, width: "100%" as const })}>
      <Box dataTestId="deletion-pending-view" direction="column" gap={2} p={cardPadding(compact)} {...CARD}>
        <Heading>{ctx.copy.pendingTitle(ctx.dateOf(purgeAt))}</Heading>
        <Paragraph color="secondary">{ctx.copy.pendingBody}</Paragraph>
        <ErrorLine message={error} />
        <Box direction="row" wrap gap={1}>
          <Box direction="column" shrink={1} minWidth={0} maxWidth="100%">
            <Button ref={cancelRef} variant="solid" color="primary" size="md" wrapLabel loading={busy} disabled={busy} onClick={() => void cancel()} dataTestId="deletion-pending-cancel">{ctx.copy.pendingCancel}</Button>
          </Box>
          <Box direction="column" shrink={1} minWidth={0} maxWidth="100%">
            <Button variant="outline" color="primary" size="md" wrapLabel disabled={busy} onClick={() => void signOut().then(() => ctx.navigate("/"))} dataTestId="deletion-pending-sign-out">{ctx.copy.pendingSignOut}</Button>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

export function createWebAccountDeletion(config: WebAccountDeletionConfig, hooks: AccountDeletionSessionHooks): WebAccountDeletion {
  const locale = config.locale ?? "pt-BR";
  const ctx: Ctx = {
    config,
    hooks,
    copy: config.copy ?? (locale === "en-US" ? EN_US_ACCOUNT_DELETION_SCREEN : PT_BR_ACCOUNT_DELETION_SCREEN),
    fetchImpl: config.fetchImpl ?? ((...args) => globalThis.fetch(...args)),
    navigate: config.navigate ?? leaveTo,
    dateOf: (iso: string): string => purgeDateWords(new Date(iso), locale, config.timeZone),
  };
  return {
    DeleteAccountPage: (actions: PageProps) => <DeleteAccountPage ctx={ctx} actions={actions} />,
    PendingDeletionScreen: (props: { purgeAt: string }) => <PendingDeletionScreen ctx={ctx} purgeAt={props.purgeAt} />,
  };
}
