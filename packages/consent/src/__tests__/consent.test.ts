import { describe, expect, it, vi } from "vitest";

import {
  type ConsentReads,
  type ConsentTx,
  grantMarketingConsent,
  isMarketingConsentActive,
  listAccountConsents,
  marketingConsentAsk,
  revokeMarketingConsent,
} from "../consent";

const NOW = new Date("2026-12-01T12:00:00.000Z");
const act = { userId: "u1", clientId: "c1", now: NOW };

/** A transaction whose one statement returns `rows`, and the audit it is handed. */
function writes(rows: { id: string }[]) {
  const values: unknown[][] = [];
  const tx: ConsentTx = {
    $queryRaw: async <T,>(_query: TemplateStringsArray, ...bound: unknown[]) => {
      values.push(bound);
      return rows as T;
    },
  };
  const audit = vi.fn(async () => undefined);
  const opened: ConsentTx[] = [];
  const transaction = async <T,>(work: (own: ConsentTx) => Promise<T>) => {
    opened.push(tx);
    return work(tx);
  };
  return { tx, opened, values, audit, ports: { transaction, audit, wording: { grant: "yes-v1", revoke: "no-v1" } } };
}

describe("granting and revoking", () => {
  it("audits a grant on the consent's own transaction, with the grant wording", async () => {
    const { ports, tx, opened, audit, values } = writes([{ id: "m1" }]);
    expect(await grantMarketingConsent(ports, { ...act, source: "CHECKOUT", userAgent: "x".repeat(600) })).toBe(true);
    expect(opened).toHaveLength(1);
    expect(values[0]?.slice(1)).toEqual(["u1", "c1", NOW, "CHECKOUT", "yes-v1", NOW]);
    expect(audit.mock.calls).toEqual([
      [tx, { userId: "u1", clientId: "c1", action: "GRANT", source: "CHECKOUT", wordingVersion: "yes-v1", userAgent: "x".repeat(512), createdAt: NOW }],
    ]);
  });

  it("audits a revoke with the revoke wording, and no user agent as null", async () => {
    const { ports, tx, audit, values } = writes([{ id: "m1" }]);
    expect(await revokeMarketingConsent(ports, { ...act, source: "LIST_UNSUBSCRIBE" })).toBe(true);
    expect(values).toEqual([[NOW, "LIST_UNSUBSCRIBE", NOW, "u1", "c1"]]);
    expect(audit.mock.calls).toEqual([
      [tx, { userId: "u1", clientId: "c1", action: "REVOKE", source: "LIST_UNSUBSCRIBE", wordingVersion: "no-v1", userAgent: null, createdAt: NOW }],
    ]);
  });

  it("writes no audit row when nothing changed, either way", async () => {
    const { ports, audit } = writes([]);
    expect(await grantMarketingConsent(ports, { ...act, source: "ACCOUNT" })).toBe(false);
    expect(await revokeMarketingConsent(ports, { ...act, source: "ACCOUNT" })).toBe(false);
    expect(audit).not.toHaveBeenCalled();
  });

  it("lets a failed audit fail the work, so the host's transaction undoes the consent", async () => {
    const { ports } = writes([{ id: "m1" }]);
    ports.audit.mockRejectedValue(new Error("audit down"));
    await expect(grantMarketingConsent(ports, { ...act, source: "ACCOUNT" })).rejects.toThrow("audit down");
    await expect(revokeMarketingConsent(ports, { ...act, source: "ACCOUNT" })).rejects.toThrow("audit down");
  });
});

type ListRow = Awaited<ReturnType<ConsentReads["marketingConsent"]["findMany"]>>[number];

function readPorts({ active = false, gate = true, rows = [] as ListRow[] } = {}) {
  const findFirst = vi.fn(async () => (active ? { id: "m1" } : null));
  const findMany = vi.fn(async () => rows);
  return { findFirst, findMany, ports: { reads: async () => ({ marketingConsent: { findFirst, findMany } }), gateOn: vi.fn(async () => gate) } };
}

describe("reading", () => {
  it("looks for the active e-mail consent of this buyer at this store", async () => {
    const { ports, findFirst } = readPorts({ active: true });
    expect(await isMarketingConsentActive(ports, "u1", "c1")).toBe(true);
    expect(findFirst).toHaveBeenCalledWith({ where: { userId: "u1", clientId: "c1", channel: "EMAIL", revokedAt: null }, select: { id: true } });
    expect(await isMarketingConsentActive(readPorts().ports, "u1", "c1")).toBe(false);
  });

  it("asks a visitor and a buyer without consent, never one with it nor at a store with the gate off", async () => {
    const off = readPorts({ gate: false });
    expect(await marketingConsentAsk(off.ports, "c1", null)).toBe(false);
    expect(await marketingConsentAsk(off.ports, "c1", "u1")).toBe(false);
    const visitor = readPorts();
    expect(await marketingConsentAsk(visitor.ports, "c1", null)).toBe(true);
    expect(off.findFirst).not.toHaveBeenCalled();
    expect(visitor.findFirst).not.toHaveBeenCalled();
    expect(await marketingConsentAsk(readPorts().ports, "c1", "u1")).toBe(true);
    expect(await marketingConsentAsk(readPorts({ active: true }).ports, "c1", "u1")).toBe(false);
  });

  it("lists every store but a revoked one that no longer asks", async () => {
    const row = (slug: string, revokedAt: Date | null, asks: boolean): ListRow => ({
      revokedAt,
      client: { slug, name: slug.toUpperCase(), marketingConsentEnabled: asks },
    });
    const { ports, findMany } = readPorts({ rows: [row("a", null, true), row("b", null, false), row("c", NOW, true), row("d", NOW, false)] });
    expect(await listAccountConsents(ports, "u1")).toEqual([
      { tenantSlug: "a", storeName: "A", granted: true },
      { tenantSlug: "b", storeName: "B", granted: true },
      { tenantSlug: "c", storeName: "C", granted: false },
    ]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "u1", channel: "EMAIL" }, orderBy: { updatedAt: "desc" } }));
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: { revokedAt: true, client: { select: { slug: true, name: true, marketingConsentEnabled: true } } },
    }));
  });
});
