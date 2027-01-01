import { render } from "@testing-library/react";
import type { JSX, ReactNode } from "react";

import { UiProvider } from "@12-apps/ui/provider";
import { PortalHost } from "@12-apps/ui/utility/Portal";
import { StorageProvider, type UiStorage } from "@12-apps/ui/utility/Storage";

import { STORY_DISCOUNTS, STORY_GROUPS, StoryCurrencyField } from "../__stories__/fixtures";
import type { DiscountsPage, DiscountWireRecord } from "../api";
import { createWebDiscounts, type DiscountsWebConfig, type WebDiscounts } from "../index";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { DiscountsResult, DiscountsTransport } from "../transport";

/** The published surface on a device, over a server that answers from memory and logs what it was asked. */

export interface DeviceHost extends WebDiscounts {
  /** The search of every list read, in order; `""` for a read with none. */
  asked: string[];
  /** Every write, in order. */
  sent: { method: string; path: string; body: unknown }[];
  /** What the host's reporter was told. */
  reported: string[];
  /** Makes the next list reads fail with this, or answer again with `null`. */
  failWith: (message: string | null) => void;
  /** What the next write answers, or the answer it waits for. */
  answer: (result: DiscountsResult<unknown> | Promise<DiscountsResult<unknown>>) => void;
}

const LIST = "/api/admin/my-store/discounts";

function pageOf(rows: readonly DiscountWireRecord[], search: string): DiscountsPage {
  const words = (new URLSearchParams(search).get("q") ?? "").toLowerCase();
  const data = rows.filter((row) => row.name.toLowerCase().includes(words));
  return {
    data,
    pagination: { page: 1, pageSize: 20, total: data.length, pageCount: 1, hasNextPage: false, hasPreviousPage: false },
  };
}

export function device(
  config: Partial<DiscountsWebConfig> = {},
  rows: readonly DiscountWireRecord[] = STORY_DISCOUNTS,
  create: (config: DiscountsWebConfig) => WebDiscounts = createWebDiscounts,
): DeviceHost {
  const asked: string[] = [];
  const sent: DeviceHost["sent"] = [];
  const reported: string[] = [];
  const server: { failure: string | null; next: Parameters<DeviceHost["answer"]>[0] } = {
    failure: null,
    next: { ok: true, data: null },
  };
  const transport: DiscountsTransport = {
    get: async <T,>(url: string): Promise<T> => {
      const [route, search = ""] = url.split("?");
      if (route === `${LIST}/targets`) return { data: STORY_GROUPS } as T;
      asked.push(search);
      if (server.failure !== null) throw new Error(server.failure);
      return pageOf(rows, search) as T;
    },
    send: async <T,>(url: string, method: string, body?: unknown): Promise<DiscountsResult<T>> => {
      sent.push({ method, path: url.replace(LIST, ""), body });
      return (await server.next) as DiscountsResult<T>;
    },
  };
  const surface = create({
    apiBase: "/api/admin/my-store",
    copy: PT_BR_DISCOUNTS_WEB_COPY,
    locale: "pt-BR",
    currency: "BRL",
    currencyField: StoryCurrencyField,
    onError: (_error, context) => void reported.push(context),
    transport,
    ...config,
  });
  return {
    ...surface,
    asked,
    sent,
    reported,
    failWith: (message) => {
      server.failure = message;
    },
    answer: (result) => {
      server.next = result;
    },
  };
}

function memory(): UiStorage {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
}

/** `node` inside what an app puts at its root. No router: the point of the entry. */
function Root({ children }: { children: ReactNode }): JSX.Element {
  return (
    <UiProvider>
      <StorageProvider binding={memory()}>
        <PortalHost>{children}</PortalHost>
      </StorageProvider>
    </UiProvider>
  );
}

export const mount = (node: ReactNode) => render(<Root>{node}</Root>);
