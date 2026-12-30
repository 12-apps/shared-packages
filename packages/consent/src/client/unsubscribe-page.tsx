import { useState, type ComponentType, type JSX, type ReactNode } from "react";

import { Box } from "@12-apps/ui/layout/Box";
import { Text } from "@12-apps/ui/typography/Text";
import { useQuery } from "@tanstack/react-query";

import type { ConsentTransport } from "./transport";

/**
 * `@12-apps/consent/unsubscribe-page`: where a marketing mail's link lands,
 * with no sign-in. The page only ASKS; the revoke happens on the tap, as a POST
 * of the link's token: mail scanners open every link in a mail, and a page that
 * revoked on load would turn a scan into an unsubscribe. The token can only
 * revoke. The GET names the store the mail came from, so the question says
 * whose news stop.
 */

export type { ConsentTransport } from "./transport";

export interface UnsubscribeCopy {
  title: string;
  /** The store is null while unknown. */
  question: (storeName: string | null) => string;
  confirm: string;
  done: (storeName: string | null) => string;
  /** No token, or one that is not genuine. */
  bad: string;
  badLink: string;
  failed: string;
  home: string;
}

type Step = "ask" | "busy" | "done" | "bad" | "failed";

function useTokenStore({ request, basePath }: ConsentTransport, token: string): string | null {
  const read = useQuery({
    queryKey: ["storefront", "marketing-unsubscribe", token],
    enabled: token !== "",
    queryFn: () => request<{ valid: boolean; storeName: string | null }>(`${basePath}/marketing-unsubscribe?token=${encodeURIComponent(token)}`),
  });
  return read.data?.storeName ?? null;
}

/**
 * The host's button that asks for the revoke, and its link that leaves the
 * page. Both draw what they are given, `testId` as the `data-testid`, and stand
 * at the start of a column at their own width.
 */
export type ConfirmSlot = ComponentType<{ disabled: boolean; onConfirm: () => void; testId: string; children: ReactNode }>;
export type ExitSlot = ComponentType<{ to: string; testId: string; children: ReactNode }>;

export interface UnsubscribePageProps {
  /** The link's `token`, "" when the address has none. */
  token: string;
  copy: UnsubscribeCopy;
  transport: ConsentTransport;
  Confirm: ConfirmSlot;
  Exit: ExitSlot;
  /** `news`: the account's switches, where a dead link's reader can still stop the news. `home`: after a done one. */
  links: { news: string; home: string };
}

export function UnsubscribePage({ token, copy, transport, Confirm, Exit, links }: UnsubscribePageProps): JSX.Element {
  const store = useTokenStore(transport, token);
  const [step, setStep] = useState<Step>(token === "" ? "bad" : "ask");
  const confirm = async (): Promise<void> => {
    setStep("busy");
    try {
      await transport.request(`${transport.basePath}/marketing-unsubscribe`, { method: "POST", body: { token } });
      setStep("done");
    } catch (error) {
      setStep((error as { status?: number }).status === 400 ? "bad" : "failed");
    }
  };
  const asking = step === "ask" || step === "busy" || step === "failed";
  const message: Record<Step, string> = { ask: copy.question(store), busy: copy.question(store), done: copy.done(store), bad: copy.bad, failed: copy.failed };
  return (
    // Full width up to 512px whatever the step: a short message never centres a narrower column.
    <Box component="main" direction="column" gap={2} width="100%" maxWidth={512} mx="auto" px={2} py={6} data-testid="unsubscribe-page">
      <Text variant="heading" size="md" as="h1">{copy.title}</Text>
      <Text variant="body" role={step === "done" || step === "bad" ? "status" : undefined} data-testid={`unsubscribe-${step}`}>
        {message[step]}
      </Text>
      {asking ? (
        <Confirm disabled={step === "busy"} onConfirm={() => void confirm()} testId="unsubscribe-confirm">{copy.confirm}</Confirm>
      ) : (
        <Exit to={step === "bad" ? links.news : links.home} testId="unsubscribe-exit">{step === "bad" ? copy.badLink : copy.home}</Exit>
      )}
    </Box>
  );
}
