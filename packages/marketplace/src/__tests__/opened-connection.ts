import { readOutboundConnection } from "../core/integration";
import type { EngineContext } from "../core/ports";
import { TENANT } from "./harness";
import { createMemoryDb } from "./memory-db";

export const APP = { clientId: "app", clientSecret: "secret", webhookSecret: null };
const seal = (plaintext: string) => `sealed:${Buffer.from(plaintext).toString("base64")}`;
const open = (sealed: string) => Buffer.from(sealed.slice("sealed:".length), "base64").toString();

/** A VERIFIED connection of `authMode` holding `blob`, opened as every outbound call opens it. */
export async function openedConnection(authMode: string, blob: string, provider: string) {
  const memory = createMemoryDb();
  memory.tables.marketplaceIntegration.rows.push({
    id: "integration-1",
    clientId: TENANT,
    provider,
    environment: "PRODUCTION",
    enabled: true,
    authMode,
    externalMerchantId: "shop-1",
    status: "VERIFIED",
    credentials: seal(blob),
    archivedAt: null,
  });
  const told = { published: [] as string[], logged: [] as string[] };
  const down = { now: false };
  const ctx = {
    ports: {
      db: async () => {
        if (down.now) throw new Error("db down");
        return memory.db;
      },
      secrets: { seal, open },
      appCredentials: async () => APP,
      publishChanged: (clientId: string) => told.published.push(clientId),
      logger: { error: (message: string) => told.logged.push(message) },
    },
    tokens: new Map(),
  } as unknown as EngineContext;
  const connection = (await readOutboundConnection(ctx, TENANT, provider))!;
  const row = () => memory.tables.marketplaceIntegration.rows[0]!;
  return {
    /** What an adapter does when the marketplace refuses the store. */
    refuse: async () => connection.connectionRefused?.(),
    told,
    status: () => row().status,
    setRow: (data: Record<string, unknown>) => Object.assign(row(), data),
    breakDb: () => {
      down.now = true;
    },
  };
}
