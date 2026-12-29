import type { ReactNode } from "react";

import { render } from "@testing-library/react";
import { vi } from "vitest";

import type { PasswordSignInResult } from "../../password-signin";
import { createEmailAuth, type EmailAuth } from "../../create-email-auth";
import { ScreensProvider } from "../context";
import { PT_BR } from "../pt-BR";

const done = async () => ({ ok: true as const, data: null });

/** A screen under what `createEmailAuthScreens` gives it, with every request answered here. */
export function onADevice(
  screen: ReactNode,
  { client, signIn }: { client?: Partial<EmailAuth>; signIn?: PasswordSignInResult } = {},
) {
  const signInWithPassword = vi.fn(async (): Promise<PasswordSignInResult> => signIn ?? { ok: true, url: "/" });
  const answers: EmailAuth = {
    ...createEmailAuth({ basePath: "https://api.example.com/api/auth/email" }),
    requestPasswordReset: vi.fn(done),
    resendVerification: vi.fn(done),
    resetPassword: vi.fn(done),
    ...client,
  };
  render(
    <ScreensProvider value={{ client: answers, copy: PT_BR, useSession: () => ({ signInWithPassword }) }}>
      {screen}
    </ScreensProvider>,
  );
  return { client: answers, signInWithPassword };
}
