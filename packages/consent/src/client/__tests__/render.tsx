import type { JSX, ReactNode } from "react";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, type RenderResult } from "@testing-library/react";
import { vi } from "vitest";

import type { ConsentTransport } from "../transport";

type Answer = (path: string, init?: { method: "PUT" | "POST"; body: unknown }) => Promise<unknown>;

/** A host's request, recorded, answering what the test says. */
export function transportOf(answer: Answer = async () => null) {
  const request = vi.fn(answer);
  return { request, transport: { request: request as ConsentTransport["request"], basePath: "/base" } };
}

/** A refusal as a host's request rejects with it. */
export const refused = (status?: number): Error => Object.assign(new Error("refused"), status === undefined ? {} : { status });

/** A promise the test settles by hand; awaiting `resolve` or `reject` lets the screen take the answer. */
export function held<T>() {
  const settle = {} as { resolve: (value: T) => void; reject: (error: unknown) => void };
  const promise = new Promise<T>((resolve, reject) => {
    Object.assign(settle, { resolve, reject });
  });
  return {
    promise,
    resolve: async (value: T) => {
      await act(async () => settle.resolve(value));
    },
    reject: async (error: unknown) => {
      await act(async () => settle.reject(error));
    },
  };
}

export function withClient(ui: ReactNode): RenderResult {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(ui, { wrapper: ({ children }: { children: ReactNode }): JSX.Element => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
}
