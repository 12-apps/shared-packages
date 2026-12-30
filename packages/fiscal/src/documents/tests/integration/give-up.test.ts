/**
 * Giving up a rejected contingency NFC-e (FUT-9466): the store decides a
 * correction is not worth it, so the document is closed as ABANDONED — final,
 * no longer the subject's live note, its number never voided (the buyer holds
 * its DANFE). Run against both stores: on Postgres the CHECKs and the live
 * index are the migration's.
 */
import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { Issuer } from "../../../issuer/port";
import { draftOf } from "../../context";
import { FiscalDocumentError } from "../../errors";
import { DOCUMENT_TRANSITIONS, FINAL_STATUSES, canTransition, transition } from "../../machine";
import { createMemoryFiscalStore } from "../../memory";
import type { FiscalStore } from "../../ports";
import { createFiscalDocuments } from "../../service";
import { createSigningIdentities } from "../../signing";
import { createPrismaFiscalStore } from "../../sql-store";
import { FISCAL_DOCUMENT_STATUSES, type FiscalDocument, isLive } from "../../types";
import { SALE, aDocument } from "../../__tests__/fixtures";
import { migratedDatabase, prismaOver, warmDatabase } from "./pglite";

/** The migration is paid here, under the hook's own timeout, never inside the first case's. */
beforeAll(warmDatabase, 60_000);

const K2 = "35261111222333000181650020000000019482139071";
const K3 = "35261111222333000181650020000000029482139071";

const err = (cls: string, o: Record<string, unknown> = {}) => ({
  ok: false,
  error: { class: cls, code: null, message: "x", details: [], accessKey: null, signedXml: null, sefazReply: null, outcomeUnknown: false, ...o },
});
const signed = (key: string) => ({ ok: true, answer: { status: "SIGNED", accessKey: key, signedXml: "<NFe/>" } });

const METHODS = ["issue", "signContingency", "transmit", "cancel", "cancelBySubstitution", "lookup", "inutilize"] as const;
type Impl = Partial<Record<(typeof METHODS)[number], (call: never) => Promise<unknown>>>;

let open: PGlite[] = [];
afterEach(async () => {
  await Promise.all(open.map((db) => db.close()));
  open = [];
});

const STORES: ReadonlyArray<readonly [string, () => Promise<{ store: FiscalStore; db: PGlite | null }>]> = [
  ["memory", async () => ({ store: createMemoryFiscalStore(), db: null })],
  [
    "prisma on Postgres",
    async () => {
      const db = await migratedDatabase();
      open.push(db);
      return { store: createPrismaFiscalStore({ prisma: prismaOver(db) }), db };
    },
  ],
];

async function refusedAs(promise: Promise<unknown>, code: string): Promise<void> {
  const error = await promise.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(FiscalDocumentError);
  expect((error as FiscalDocumentError).code).toBe(code);
}

describe.each(STORES)("giving up a rejected contingency NFC-e (%s store)", (_name, makeStore) => {
  async function setup(impl: Impl) {
    const { store, db } = await makeStore();
    const calls: string[] = [];
    const issuer = {
      health: async () => ({}),
      ...Object.fromEntries(
        METHODS.map((m) => [
          m,
          async (call: never) => {
            calls.push(m);
            const fn = impl[m];
            if (fn === undefined) throw new Error(`unexpected ${m}`);
            return fn(call);
          },
        ]),
      ),
    } as unknown as Issuer;
    const blobs = new Map<string, string>();
    const storage = { put: async (k: string, b: string) => void blobs.set(k, b), get: async (k: string) => blobs.get(k) ?? null };
    let clock = Date.parse("2026-11-20T15:30:00.000Z");
    let ids = 0;
    const cipher = { encrypt: (p: string) => `enc:${p}`, decrypt: (c: string) => c.slice(4) };
    const service = createFiscalDocuments({
      store,
      issuer,
      signing: createSigningIdentities({ cipher }),
      cipher,
      readCertificate: async () => ({ expiresAt: "2027-03-01T00:00:00.000Z" }),
      storage,
      sales: { saleFor: async () => draftOf(SALE) },
      notify: { emit: async () => undefined },
      now: () => new Date(clock),
      utcOffset: () => "-03:00",
      reasons: {
        contingency: "SEFAZ indisponivel no momento",
        inutilization: "Numero nao utilizado na emissao",
        substitution: "Substituida por documento em contingencia",
      },
      staleAfterMs: 5 * 60_000,
      nfceOnlineToleranceMs: 5 * 60_000,
      newId: () => `doc-${(ids += 1)}`,
    });
    await service.saveProfile("o", {
      cnpj: "11222333000181", stateRegistration: "123456789012", municipalRegistration: null, cnae: null, legalName: "Emitente Ltda",
      tradeName: null, taxRegime: "SIMPLES", regime: "SIMPLES", regimeEffectiveFrom: "2026-01-01", restaurantRegime: true,
      address: SALE.issuer.address, environment: "homologacao", documentPolicy: "ISSUED_HERE", signingIdentity: "STORE_CERTIFICATE",
      cscId: "000001", cscToken: "TESTCSC0123456789ABCDEF", consentRecordedAt: null,
    });
    await service.uploadCertificate("o", { pfxBase64: "A".repeat(120), password: "pw" });
    await service.createIssuingPoint("o", { id: "reg", model: "NFCE", onlineSeries: 1, contingencySeries: 2, firstOnlineNumber: 1201, firstContingencyNumber: 1 });
    return { service, store, db, calls, later: (ms: number) => void (clock += ms) };
  }
  const ISSUE = { ownerId: "o", subjectId: "sale-1", issuingPointId: "reg", model: "NFCE" } as const;

  /** Online times out to contingency, the contingency note is signed, and SEFAZ rejects it on transmission. */
  async function rejectedOffline(impl: Impl = {}) {
    const ctx = await setup({
      issue: async () => err("CONTINGENCY"),
      signContingency: async () => signed(K2),
      transmit: async () => err("REJECTED", { code: "225" }),
      ...impl,
    });
    await ctx.service.issue(ISSUE);
    ctx.later(6 * 60_000);
    await ctx.service.transmitContingency(10);
    const all = await ctx.store.listBySubject("o", "sale-1", "NFCE");
    const rejected = all.find((d) => d.seriesKind === "CONTINGENCY")!;
    const replaced = all.find((d) => d.seriesKind === "ONLINE")!;
    expect(rejected).toMatchObject({ status: "REJECTED", numberVoid: null });
    expect(replaced.status).toBe("REPLACED");
    return { ...ctx, rejected, replaced };
  }

  const giveUpsOf = async (service: Awaited<ReturnType<typeof setup>>["service"], document: FiscalDocument) =>
    (await service.listEvents("o", document.id)).filter((event) => event.kind === "GIVE_UP");

  it("closes the rejected contingency note as ABANDONED, final and no longer live, its number never owed a void", async () => {
    const { service, rejected } = await rejectedOffline();
    const abandoned = await service.giveUpContingency({ ownerId: "o", documentId: rejected.id });
    expect(abandoned).toMatchObject({
      id: rejected.id,
      status: "ABANDONED",
      seriesKind: "CONTINGENCY",
      series: rejected.series,
      number: rejected.number,
      numberVoid: null,
      nextAttemptAt: null,
    });
    expect(FINAL_STATUSES).toContain("ABANDONED");
    expect(isLive(abandoned)).toBe(false);
    expect(await service.getDocument("o", rejected.id)).toMatchObject({ status: "ABANDONED", numberVoid: null });
    const events = await giveUpsOf(service, rejected);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: "GIVE_UP", fromStatus: "REJECTED", toStatus: "ABANDONED", answer: null });
  });

  it("answers a second give-up with the document unchanged, and writes no second event", async () => {
    const { service, rejected } = await rejectedOffline();
    const first = await service.giveUpContingency({ ownerId: "o", documentId: rejected.id });
    const eventsBefore = await service.listEvents("o", rejected.id);
    const second = await service.giveUpContingency({ ownerId: "o", documentId: rejected.id });
    expect(second).toEqual(first);
    expect(await service.listEvents("o", rejected.id)).toEqual(eventsBefore);
    expect(await giveUpsOf(service, rejected)).toHaveLength(1);
  });

  it("answers two give-ups racing on the same note with the one ABANDONED document and one event", async () => {
    const { service, rejected } = await rejectedOffline();
    const both = await Promise.all([
      service.giveUpContingency({ ownerId: "o", documentId: rejected.id }),
      service.giveUpContingency({ ownerId: "o", documentId: rejected.id }),
    ]);
    expect(both.map((d) => d.status)).toEqual(["ABANDONED", "ABANDONED"]);
    expect(both[1]).toEqual(both[0]);
    expect(await giveUpsOf(service, rejected)).toHaveLength(1);
  });

  it("refuses an online REJECTED document, a replaced one and a contingency note not rejected, changing nothing", async () => {
    const online = await setup({ issue: async () => err("REJECTED", { code: "539" }) });
    await online.service.issue(ISSUE);
    const [rejectedOnline] = await online.store.listBySubject("o", "sale-1", "NFCE");
    expect(rejectedOnline).toMatchObject({ status: "REJECTED", seriesKind: "ONLINE" });
    await refusedAs(online.service.giveUpContingency({ ownerId: "o", documentId: rejectedOnline!.id }), "TRANSITION_REFUSED");
    // Refused by the act itself, before the state machine is asked.
    await expect(online.service.giveUpContingency({ ownerId: "o", documentId: rejectedOnline!.id })).rejects.toThrow(/is not a rejected contingency NFC-e/);
    expect(await online.service.getDocument("o", rejectedOnline!.id)).toEqual(rejectedOnline);
    expect(await giveUpsOf(online.service, rejectedOnline!)).toEqual([]);

    const { service, replaced } = await rejectedOffline();
    await refusedAs(service.giveUpContingency({ ownerId: "o", documentId: replaced.id }), "TRANSITION_REFUSED");
    expect(await service.getDocument("o", replaced.id)).toEqual(replaced);

    const signedOnly = await setup({ issue: async () => err("CONTINGENCY"), signContingency: async () => signed(K2) });
    await signedOnly.service.issue(ISSUE);
    signedOnly.later(6 * 60_000);
    await signedOnly.service.sweep(10);
    const contingency = (await signedOnly.store.listBySubject("o", "sale-1", "NFCE")).find((d) => d.seriesKind === "CONTINGENCY")!;
    expect(contingency.status).toBe("CONTINGENCY");
    await refusedAs(signedOnly.service.giveUpContingency({ ownerId: "o", documentId: contingency.id }), "TRANSITION_REFUSED");
    expect(await signedOnly.service.getDocument("o", contingency.id)).toEqual(contingency);
  });

  it("refuses every act on an ABANDONED document: no resend, cancel, release, lookup step or void", async () => {
    const { service, rejected } = await rejectedOffline();
    const abandoned = await service.giveUpContingency({ ownerId: "o", documentId: rejected.id });
    await refusedAs(service.resendContingency({ ownerId: "o", documentId: rejected.id }), "TRANSITION_REFUSED");
    await refusedAs(service.release({ ownerId: "o", documentId: rejected.id }), "TRANSITION_REFUSED");
    const AT = "2026-11-20T15:40:00.000Z";
    for (const kind of ["SUBMIT", "RELEASE", "WARN", "REPLACE", "INUTILIZE", "CANCEL", "LOOKUP", "DEFER", "RESIGN", "GIVE_UP"] as const) {
      const input = { kind } as unknown as Parameters<typeof transition>[1];
      expect(() => transition(abandoned, input, AT), kind).toThrow(FiscalDocumentError);
    }
    expect(await service.getDocument("o", rejected.id)).toEqual(abandoned);
  });

  it("leaves the given-up note alone in the sweep and the transmission: its number stays unvoided and nothing is sent", async () => {
    const { service, rejected, calls, later } = await rejectedOffline();
    await service.giveUpContingency({ ownerId: "o", documentId: rejected.id });
    const sent = calls.length;
    later(60 * 60_000);
    await service.sweep(10);
    await service.transmitContingency(10);
    expect(calls.slice(sent).filter((m) => m === "inutilize" || m === "transmit" || m === "cancel")).toEqual([]);
    expect(await service.getDocument("o", rejected.id)).toMatchObject({ status: "ABANDONED", numberVoid: null });
  });

  it("lets the subject be issued again: a new live document is numbered beside the given-up one", async () => {
    // The new sale goes offline again: its contingency note is signed under the next number's key.
    const keys = [K2, K3];
    const { service, store, rejected } = await rejectedOffline({ signContingency: async () => signed(keys.shift()!) });
    await service.giveUpContingency({ ownerId: "o", documentId: rejected.id });
    const fresh = await service.issue(ISSUE);
    expect(fresh.id).not.toBe(rejected.id);
    expect(isLive(fresh)).toBe(true);
    const all = await store.listBySubject("o", "sale-1", "NFCE");
    expect(all.filter(isLive).map((d) => d.id)).toEqual([fresh.id]);
    expect(all.find((d) => d.id === rejected.id)!.status).toBe("ABANDONED");
  });

  it.runIf(_name !== "memory")("on Postgres, still accepts an event row of every kind the previous release writes, LINK_PAYMENT among them", async () => {
    const { db: maybeDb, service, rejected } = await rejectedOffline();
    const db = maybeDb!;
    await service.giveUpContingency({ ownerId: "o", documentId: rejected.id });
    await db.exec(`INSERT INTO "fiscal_document_events" ("id", "document_id", "kind", "from_status", "to_status", "at")
      VALUES ('ev-link', '${rejected.id}', 'LINK_PAYMENT', 'AUTHORIZED', 'AUTHORIZED', now())`);
    const { rows } = await db.query<{ kind: string }>(`SELECT "kind" FROM "fiscal_document_events" WHERE "document_id" = $1 ORDER BY "seq"`, [rejected.id]);
    expect(rows.map(({ kind }) => kind)).toContain("GIVE_UP");
    expect(rows.map(({ kind }) => kind)).toContain("LINK_PAYMENT");
    await expect(
      db.exec(`INSERT INTO "fiscal_document_events" ("id", "document_id", "kind", "from_status", "to_status", "at")
        VALUES ('ev-bad', '${rejected.id}', 'NOT_A_KIND', 'REJECTED', 'ABANDONED', now())`),
    ).rejects.toThrow(/fiscal_document_events_kind_check/);
  });
});

describe("the GIVE_UP step of the state machine", () => {
  const AT = "2026-11-20T15:40:00.000Z";

  it("lists ABANDONED among the document statuses and the final ones, never among the statuses any act leaves (ANY)", () => {
    expect(FISCAL_DOCUMENT_STATUSES).toContain("ABANDONED");
    expect(FINAL_STATUSES).toContain("ABANDONED");
    expect(DOCUMENT_TRANSITIONS.DEFER).not.toContain("ABANDONED");
    expect(DOCUMENT_TRANSITIONS.RELEASE).not.toContain("ABANDONED");
  });

  it("moves a rejected contingency NFC-e to ABANDONED, numberVoid null, with no answer and no attempt counted", () => {
    const rejected = aDocument({ seriesKind: "CONTINGENCY", series: 2, status: "REJECTED", numberVoid: null, attempts: 2 });
    const { document, event } = transition(rejected, { kind: "GIVE_UP" }, AT);
    expect(document).toMatchObject({ status: "ABANDONED", numberVoid: null, attempts: 2, updatedAt: AT });
    expect(event).toMatchObject({ kind: "GIVE_UP", fromStatus: "REJECTED", toStatus: "ABANDONED", answer: null, errorClass: null, code: null });
  });

  it("refuses an online rejection, whose number is owed an inutilization, and every status but REJECTED", () => {
    const online = aDocument({ status: "REJECTED", numberVoid: "INUTILIZE" });
    expect(() => transition(online, { kind: "GIVE_UP" }, AT)).toThrow(FiscalDocumentError);
    for (const status of FISCAL_DOCUMENT_STATUSES.filter((s) => s !== "REJECTED")) {
      expect(canTransition(status, "GIVE_UP"), status).toBe(false);
    }
    expect(DOCUMENT_TRANSITIONS.GIVE_UP).toEqual(["REJECTED"]);
    for (const kind of Object.keys(DOCUMENT_TRANSITIONS) as Array<keyof typeof DOCUMENT_TRANSITIONS>) {
      expect(canTransition("ABANDONED", kind), kind).toBe(false);
    }
  });
});
