/**
 * The review's contract probes (FUT-2237, round 1), kept as the package's own
 * suite and run against BOTH stores: the memory reference and the package's
 * Prisma store on a real Postgres (PGlite, the package's migration). Each case
 * is an invariant of the numbering contract; the review found each broken.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { PGlite } from "@electric-sql/pglite";

import { DANFE_NFCE_PT_BR } from "../../../danfe/pt-BR";
import { renderDanfeNfce } from "../../../danfe/render";
import type { Issuer, IssuerOutcome } from "../../../issuer/port";
import { computeAccessKey, draftOf } from "../../context";
import { createMemoryFiscalStore } from "../../memory";
import type { SaleForDocument } from "../../../sale/types";
import type { FiscalStore } from "../../ports";
import { createFiscalDocuments } from "../../service";
import { createSigningIdentities } from "../../signing";
import { createPrismaFiscalStore } from "../../sql-store";
import type { FiscalDocument } from "../../types";
import { SALE } from "../../__tests__/fixtures";
import { migratedDatabase, prismaOver, warmDatabase } from "./pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The migration is paid here, under the hook's own timeout, never inside the first case's. */
beforeAll(warmDatabase, 60_000);

const K1 = "35261111222333000181650010000012011482139076";
const K2 = "35261111222333000181650020000000019482139071";
const RECORDED = join(import.meta.dirname, "../../../issuer/__tests__/fixtures/sidecar");
const recorded = (name: string) => JSON.parse(readFileSync(join(RECORDED, `${name}.json`), "utf8")) as { body: Record<string, string> };

const err = (cls: string, o: Record<string, unknown> = {}) => ({
  ok: false,
  error: { class: cls, code: null, message: "x", details: [], accessKey: null, signedXml: null, sefazReply: null, outcomeUnknown: false, ...o },
});
const authorized = (key: string) => ({
  ok: true,
  answer: {
    status: "AUTHORIZED", accessKey: key, protocol: "135260000000001", authorizedAt: "2026-11-20T12:30:05-03:00",
    signedXml: "<NFe/>", authorizedXml: "<nfeProc/>", statusCode: "100", statusReason: "ok", sefazReply: "<s/>",
  },
});
const signed = (key: string) => ({ ok: true, answer: { status: "SIGNED", accessKey: key, signedXml: "<NFe/>" } });
const cancelled = (key: string) => ({
  ok: true,
  answer: { status: "CANCELLED", accessKey: key, protocol: "1", registeredAt: "x", eventXml: null, statusCode: "135", statusReason: "", sefazReply: "" },
});

type Fn = (call: never) => Promise<unknown>;
const METHODS = ["issue", "signContingency", "transmit", "cancel", "cancelBySubstitution", "lookup", "inutilize"] as const;

function stubIssuer(impl: Partial<Record<(typeof METHODS)[number], Fn>>) {
  const calls: Array<{ method: string; call: Record<string, unknown> }> = [];
  const wrap = (method: (typeof METHODS)[number]) => async (call: never) => {
    calls.push({ method, call });
    const fn = impl[method];
    if (fn === undefined) throw new Error(`unexpected ${method}`);
    return fn(call) as Promise<IssuerOutcome<never>>;
  };
  const issuer = { ...Object.fromEntries(METHODS.map((m) => [m, wrap(m)])), health: async () => ({}) } as unknown as Issuer;
  return { issuer, calls };
}

const cipher = { encrypt: (p: string) => `enc:${p}`, decrypt: (c: string) => c.slice(4) };
const ISSUE = { ownerId: "o", subjectId: "sale-1", issuingPointId: "reg", model: "NFCE" } as const;
const live = (docs: readonly FiscalDocument[]) => docs.filter((d) => !["REJECTED", "REPLACED"].includes(d.status) || (d.status === "REJECTED" && d.seriesKind === "CONTINGENCY"));

/** What SEFAZ answers the second send of a note, the answer that lands while the counter goes offline (FUT-5258). */
const LATE_ANSWERS = ["REJECTED", "AUTHORIZED"] as const;
const keyed = (document: SaleForDocument, seriesKind: "ONLINE" | "CONTINGENCY") => computeAccessKey({ sale: document, model: "NFCE", seriesKind });

/**
 * The issuer of `takeOffline`'s cases: the first send of each number goes
 * unanswered (the note stays SUBMITTED) and the next one gets `late`; any
 * document is signed offline.
 */
function unansweredOnce(late: (typeof LATE_ANSWERS)[number] = "REJECTED"): Partial<Record<(typeof METHODS)[number], Fn>> {
  const sent = new Set<number>();
  return {
    issue: async ({ document }: { document: SaleForDocument }) => {
      const first = !sent.has(document.number);
      sent.add(document.number);
      if (first) return err("RETRYABLE", { outcomeUnknown: true });
      return late === "REJECTED" ? err("REJECTED", { code: "539" }) : authorized(keyed(document, "ONLINE"));
    },
    signContingency: async ({ document }: { document: SaleForDocument }) => signed(keyed(document, "CONTINGENCY")),
  };
}

let open: PGlite[] = [];
afterEach(async () => {
  await Promise.all(open.map((db) => db.close()));
  open = [];
});

const STORES: ReadonlyArray<readonly [string, () => Promise<FiscalStore>]> = [
  ["memory", async () => createMemoryFiscalStore()],
  [
    "prisma on Postgres",
    async () => {
      const db = await migratedDatabase();
      open.push(db);
      return createPrismaFiscalStore({ prisma: prismaOver(db) });
    },
  ],
];

describe.each(STORES)("the numbering contract (%s store)", (_name, makeStore) => {
  async function setup(
    impl: Partial<Record<(typeof METHODS)[number], Fn>>,
    wrapStore?: (store: FiscalStore) => FiscalStore,
    nfceOnlineToleranceMs = 5 * 60_000,
  ) {
    const base = await makeStore();
    const store = wrapStore === undefined ? base : wrapStore(base);
    const { issuer, calls } = stubIssuer(impl);
    const blobs = new Map<string, string>();
    const notified: Array<{ type: string }> = [];
    let clock = Date.parse("2026-11-20T15:30:00.000Z");
    let ids = 0;
    const service = createFiscalDocuments({
      store,
      issuer,
      signing: createSigningIdentities({ cipher }),
      cipher,
      readCertificate: async () => ({ expiresAt: "2027-03-01T00:00:00.000Z" }),
      storage: { put: async (k, b) => void blobs.set(k, b), get: async (k) => blobs.get(k) ?? null },
      sales: { saleFor: async () => draftOf(SALE) },
      notify: { emit: async (event) => void notified.push(event) },
      now: () => new Date(clock),
      utcOffset: () => "-03:00",
      reasons: {
        contingency: "SEFAZ indisponivel no momento",
        inutilization: "Numero nao utilizado na emissao",
        substitution: "Substituida por documento em contingencia",
      },
      staleAfterMs: 5 * 60_000,
      nfceOnlineToleranceMs,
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
    const later = (ms: number) => void (clock += ms);
    const docs = () => base.listBySubject("o", "sale-1", "NFCE");
    return { service, store: base, calls, later, notified, docs };
  }

  it("C1 a number found AUTHORIZED after its sale moved offline is cancelled by substitution, naming its twin", async () => {
    const { service, calls, later, docs } = await setup({
      issue: async () => err("CONTINGENCY", { outcomeUnknown: true, accessKey: K1 }),
      signContingency: async () => signed(K2),
      lookup: async () => ({ ok: true, answer: { status: "AUTHORIZED", accessKey: K1, protocol: "135260000000009", statusCode: "100", statusReason: "", sefazReply: "" } }),
      cancelBySubstitution: async () => cancelled(K1),
    });
    await service.issue(ISSUE);
    later(6 * 60_000);
    await service.sweep(10); // the lookup: found authorised, a cancel owed, its protocol kept
    expect((await docs())[0]).toMatchObject({ numberVoid: "CANCEL", protocol: "135260000000009" });
    later(6 * 60_000);
    await service.sweep(10);
    const sent = calls.filter((c) => c.method === "cancelBySubstitution");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.call).toMatchObject({ accessKey: (await docs())[0]!.accessKey, protocol: "135260000000009", substituteAccessKey: K2 });
    expect((await docs())[0]!.numberVoid).toBe("CANCELLED");
  });

  it("C2 an unknown outcome stays unknown: a later CONTINGENCY answer does not void the first send blindly", async () => {
    let n = 0;
    const { service, later, docs } = await setup({
      issue: async () => (n++ === 0 ? err("RETRYABLE", { outcomeUnknown: true }) : err("CONTINGENCY", { accessKey: K1 })),
      signContingency: async () => signed(K2),
    });
    await service.issue(ISSUE);
    later(4 * 60_000);
    await service.sweep(10); // nothing due yet
    later(7 * 60_000);
    await service.sweep(10);
    const original = (await docs())[0]!;
    expect(original.status).toBe("REPLACED");
    expect(original.numberVoid).toBe("LOOKUP_FIRST");
  });

  it("C3 the same sale issued twice at once yields ONE document", async () => {
    const { service, docs } = await setup({
      issue: async (call: { document: { number: number } }) => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return authorized(`3526111122233300018165001${String(call.document.number).padStart(9, "0")}1482139076`);
      },
    });
    const [a, b] = await Promise.all([service.issue(ISSUE), service.issue(ISSUE)]);
    expect(live(await docs())).toHaveLength(1);
    expect(a.id).toBe(b.id);
  });

  it("C4 a crash after the sale moved offline never yields two live or two authorised documents", async () => {
    let crashed = false;
    const { service, later, docs } = await setup(
      {
        issue: async () => err("CONTINGENCY", { accessKey: K1 }),
        signContingency: async () => signed(K2),
        transmit: async () => authorized(K2),
      },
      (s) => ({
        ...s,
        saveTransition: async (prev, t) => {
          if (t.event.kind === "SIGN_OFFLINE" && !crashed) {
            crashed = true;
            throw new Error("process died");
          }
          return s.saveTransition(prev, t);
        },
      }),
    );
    await service.issue(ISSUE).catch(() => undefined);
    expect(live(await docs())).toHaveLength(1); // the online one was replaced with the insert
    later(6 * 60_000);
    await service.sweep(10); // signs the pending contingency document, never re-sends the online one
    later(6 * 60_000);
    await service.transmitContingency(10);
    const after = await docs();
    expect(after.filter((d) => d.status === "AUTHORIZED")).toHaveLength(1);
    expect(live(after)).toHaveLength(1);
  });

  it("C5 a contingency NFC-e rejected after transmission is kept for the store, never inutilized, and resent under its number", async () => {
    let transmits = 0;
    const { service, calls, later, docs } = await setup({
      issue: async () => err("CONTINGENCY", { accessKey: K1 }),
      signContingency: async () => signed(K2),
      transmit: async () => (transmits++ === 0 ? err("REJECTED", { code: "225" }) : authorized(K2)),
      inutilize: async () => ({ ok: true, answer: { status: "INUTILIZED", protocol: "1", registeredAt: "x", inutilizationXml: null, statusCode: "102", statusReason: "", sefazReply: "" } }),
    });
    await service.issue(ISSUE);
    later(6 * 60_000);
    await service.transmitContingency(10);
    for (let i = 0; i < 3; i += 1) {
      later(30 * 60_000);
      await service.sweep(10);
    }
    const offline = (await docs()).find((d) => d.seriesKind === "CONTINGENCY")!;
    expect(offline).toMatchObject({ status: "REJECTED", statusCode: "225", numberVoid: null });
    expect(calls.filter((c) => c.method === "inutilize" && c.call["series"] === 2)).toHaveLength(0);

    const resent = await service.resendContingency({ ownerId: "o", documentId: offline.id });
    expect(resent).toMatchObject({ status: "CONTINGENCY", series: 2, number: offline.number, keyCode: offline.keyCode });
    later(6 * 60_000);
    await service.transmitContingency(10);
    expect((await docs()).find((d) => d.id === offline.id)!.status).toBe("AUTHORIZED");
  });

  it("C6 a settlement SEFAZ refuses goes to a person at once, and never starves the rest of the queue", async () => {
    let crash = true;
    const { service, store, calls, later, notified } = await setup(
      {
        issue: async (call: { document: { number: number } }) => (call.document.number === 1201 ? err("REJECTED", { code: "539" }) : authorized(K2)),
        inutilize: async () => err("REJECTED", { code: "241" }),
        signContingency: async () => signed(K2),
      },
      (s) => ({
        ...s,
        saveTransition: async (prev, t) => {
          if (t.event.kind === "SUBMIT" && prev.subjectId === "sale-2" && crash) {
            crash = false;
            throw new Error("process died");
          }
          return s.saveTransition(prev, t);
        },
      }),
    );
    await service.issue(ISSUE); // 1201 rejected: its number is owed an inutilization SEFAZ will refuse (241)
    await service.issue({ ...ISSUE, subjectId: "sale-2" }).catch(() => undefined); // 1202 left PENDING by a crash
    expect((await store.listBySubject("o", "sale-2", "NFCE"))[0]!.status).toBe("PENDING");
    for (let i = 0; i < 5; i += 1) {
      later(6 * 60_000);
      await service.sweep(1); // a batch of one stands in for a queue full of refused rows
    }
    // Each refused number is tried ONCE (1201, and the crashed sale's replaced 1202), then handed to a person.
    expect(calls.filter((c) => c.method === "inutilize").map((c) => c.call["from"])).toEqual([1201, 1202]);
    const first = (await store.listBySubject("o", "sale-1", "NFCE"))[0]!;
    expect(first).toMatchObject({ attention: true, nextAttemptAt: null, statusCode: "241" });
    expect(notified.map((n) => n.type)).toContain("fiscal.document-needs-attention");
    // The crashed sale was reached, past the online tolerance, so it went offline rather than late online.
    expect(live(await store.listBySubject("o", "sale-2", "NFCE")).map((d) => d.status)).toEqual(["CONTINGENCY"]);
  });

  it("C6b a failing step backs off and moves to the end of the queue, and a person can release it", async () => {
    let fails = true;
    const { service, store, calls, later } = await setup(
      {
        issue: async (call: { document: { number: number } }) =>
          call.document.number === 1201 && fails ? err("RETRYABLE") : authorized(`3526111122233300018165001${String(call.document.number).padStart(9, "0")}1482139076`),
      },
      undefined,
      60 * 60_000,
    );
    await service.issue(ISSUE); // 1201: RETRYABLE, one failure
    await service.issue({ ...ISSUE, subjectId: "sale-2" }); // 1202: authorised at once
    const before = calls.length;
    later(6 * 60_000);
    expect((await service.sweep(10)).advanced).toEqual([]); // backed off to 10 minutes
    later(5 * 60_000);
    fails = false;
    await service.sweep(10);
    expect(calls.length).toBe(before + 1);
    expect((await store.listBySubject("o", "sale-1", "NFCE"))[0]!.status).toBe("AUTHORIZED");
  });

  it("C6c a document handed to a person waits until released, then is tried again", async () => {
    const { service, store, later } = await setup({
      issue: async () => err("CONTINGENCY", { accessKey: K1 }),
      signContingency: async () => err("AUTH", { code: "281" }),
    });
    await service.issue(ISSUE);
    const offline = (await store.listBySubject("o", "sale-1", "NFCE")).find((d) => d.seriesKind === "CONTINGENCY")!;
    expect(offline).toMatchObject({ status: "PENDING", attention: true, nextAttemptAt: null });
    later(60 * 60_000);
    expect((await service.sweep(10)).advanced).toEqual([]);
    const released = await service.release({ ownerId: "o", documentId: offline.id });
    expect(released).toMatchObject({ attention: false, failures: 0 });
    expect(released.nextAttemptAt).not.toBeNull();
  });

  it("B7 a stale online NFC-e is never re-sent past the tolerance: it goes offline", async () => {
    const { service, calls, later, docs } = await setup({
      issue: async () => err("RETRYABLE", { outcomeUnknown: true }),
      signContingency: async () => signed(K2),
    });
    await service.issue(ISSUE);
    later(20 * 60_000);
    await service.sweep(10);
    expect(calls.filter((c) => c.method === "issue")).toHaveLength(1);
    const [online, offline] = await docs();
    expect(online).toMatchObject({ status: "REPLACED", numberVoid: "LOOKUP_FIRST" });
    expect(offline).toMatchObject({ status: "CONTINGENCY", seriesKind: "CONTINGENCY" });
  });

  it("warns once when an NFC-e is 20 hours into contingency", async () => {
    const { service, later, notified } = await setup({
      issue: async () => err("CONTINGENCY", { accessKey: K1 }),
      signContingency: async () => signed(K2),
      transmit: async () => err("RETRYABLE"),
    });
    await service.issue(ISSUE);
    later(19 * 3_600_000);
    await service.transmitContingency(10);
    expect(notified.filter((n) => n.type === "fiscal.contingency-deadline")).toHaveLength(0);
    later(2 * 3_600_000);
    await service.transmitContingency(10);
    later(3_600_000);
    await service.transmitContingency(10);
    expect(notified.filter((n) => n.type === "fiscal.contingency-deadline")).toHaveLength(1);
  });

  describe("takeOffline (FUT-5258): only the document that was read, and never a new online number", () => {
    /** Past the first back-off (10 min), and well inside the online tolerance these cases set. */
    const NEXT_ATTEMPT_MS = 11 * 60_000;
    const TOLERANCE_MS = 60 * 60_000;
    type Service = Awaited<ReturnType<typeof setup>>["service"];

    /** The numbers the two series hand out next, read by using them on two other sales. */
    async function nextNumbers(service: Service) {
      const online = await service.issue({ ...ISSUE, subjectId: "sale-2" });
      const offline = await service.issueOffline({ ownerId: "o", subjectId: "sale-3", issuingPointId: "reg" });
      return { online: online.number, contingency: offline.number };
    }

    /** Runs `before` just before the store replaces the note, after it was read: at the first replace, or at the first `times`. */
    function atTheReplace(before: () => Promise<unknown>, times = 1) {
      let ran = 0;
      return (s: FiscalStore): FiscalStore => ({
        ...s,
        createDocument: async (request, build, replace) => {
          if (replace !== undefined && ran < times) {
            ran += 1;
            await before();
          }
          return s.createDocument(request, build, replace);
        },
      });
    }

    /** A call that lost the race: answered with the document as it now is, never refused. */
    function expectLost(outcome: PromiseSettledResult<FiscalDocument>, now: FiscalDocument) {
      expect(outcome).toEqual({ status: "fulfilled", value: now });
    }

    /** The owner stops issuing here, once the note is already waiting. */
    async function stopIssuingHere(store: FiscalStore) {
      const profile = await store.getProfile("o");
      await store.saveProfile({ ...profile!, documentPolicy: "ISSUED_ELSEWHERE" });
    }

    it("T1 rejected between the caller's read and the call: the note is answered REJECTED, alone, and no number is drawn", async () => {
      const { service, calls, later, docs } = await setup(unansweredOnce(), undefined, TOLERANCE_MS);
      const read = await service.issue(ISSUE);
      expect(read).toMatchObject({ status: "SUBMITTED", protocol: null, number: 1201 });
      later(NEXT_ATTEMPT_MS);
      await service.sweep(10); // SEFAZ's rejection lands here
      const sent = calls.length;

      const answered = await service.takeOffline({ ownerId: "o", documentId: read.id });

      const after = await docs();
      expect(after.map((d) => [d.seriesKind, d.number, d.status])).toEqual([["ONLINE", 1201, "REJECTED"]]);
      expect(answered).toEqual(after[0]);
      expect(calls).toHaveLength(sent);
      expect(await nextNumbers(service)).toEqual({ online: 1202, contingency: 1 });
    });

    it.each(LATE_ANSWERS)("T2 %s after the call read the note, before it is replaced: the answer stands, with no contingency note", async (late) => {
      const race: { land: () => Promise<unknown> } = { land: async () => undefined };
      const { service, calls, later, docs } = await setup(unansweredOnce(late), atTheReplace(() => race.land()), TOLERANCE_MS);
      const read = await service.issue(ISSUE);
      let landed = 0;
      race.land = async () => {
        landed += 1;
        later(NEXT_ATTEMPT_MS);
        await service.sweep(10);
      };

      const [outcome] = await Promise.allSettled([service.takeOffline({ ownerId: "o", documentId: read.id })]);

      expect(landed).toBe(1); // the answer did land inside the call
      const after = await docs();
      expect(after.map((d) => [d.seriesKind, d.number, d.status])).toEqual([["ONLINE", 1201, late]]);
      expectLost(outcome!, after[0]!);
      expect(calls.filter((c) => c.method === "signContingency")).toHaveLength(0);
      expect(await nextNumbers(service)).toEqual({ online: 1202, contingency: 1 });
    });

    it("T3 still SUBMITTED: replaced by one contingency note, its number looked up before it is voided", async () => {
      const { service, calls, docs } = await setup(unansweredOnce(), undefined, TOLERANCE_MS);
      const read = await service.issue(ISSUE);

      const offline = await service.takeOffline({ ownerId: "o", documentId: read.id });

      expect(offline).toMatchObject({ status: "CONTINGENCY", seriesKind: "CONTINGENCY", series: 2, number: 1, subjectId: "sale-1" });
      const after = await docs();
      expect(after).toHaveLength(2);
      expect(after.find((d) => d.id === read.id)).toMatchObject({ status: "REPLACED", replacedById: offline.id, numberVoid: "LOOKUP_FIRST" });
      expect(calls.map((c) => c.method)).toEqual(["issue", "signContingency"]);
      expect(await nextNumbers(service)).toEqual({ online: 1202, contingency: 2 });
    });

    it("T4 still PENDING, numbered and never sent: replaced by one contingency note, and not sent", async () => {
      const { service, calls, docs } = await setup(
        unansweredOnce(),
        (s) => ({
          ...s,
          saveTransition: async (previous, t) => {
            if (t.event.kind === "SUBMIT" && previous.subjectId === "sale-1") throw new Error("process died");
            return s.saveTransition(previous, t);
          },
        }),
        TOLERANCE_MS,
      );
      await service.issue(ISSUE).catch(() => undefined);
      const read = (await docs())[0]!;
      expect(read).toMatchObject({ status: "PENDING", seriesKind: "ONLINE" });

      const offline = await service.takeOffline({ ownerId: "o", documentId: read.id });

      expect(offline).toMatchObject({ status: "CONTINGENCY", seriesKind: "CONTINGENCY", number: 1 });
      const after = await docs();
      expect(after).toHaveLength(2);
      expect(after.find((d) => d.id === read.id)).toMatchObject({ status: "REPLACED", replacedById: offline.id });
      expect(calls.map((c) => c.method)).toEqual(["signContingency"]);
    });

    it("T5 authorised: answered as it is, with no call to the issuer", async () => {
      const { service, calls, later, docs } = await setup(unansweredOnce("AUTHORIZED"), undefined, TOLERANCE_MS);
      const read = await service.issue(ISSUE);
      later(NEXT_ATTEMPT_MS);
      await service.sweep(10);
      const before = await docs();
      expect(before.map((d) => d.status)).toEqual(["AUTHORIZED"]);
      const sent = calls.length;

      expect(await service.takeOffline({ ownerId: "o", documentId: read.id })).toEqual(before[0]);
      expect(await docs()).toEqual(before);
      expect(calls).toHaveLength(sent);
    });

    it("T6 SUBMITTED with a protocol, so SEFAZ's already: answered as it is, never beside its own authorisation", async () => {
      const { service, calls, docs } = await setup(
        {
          ...unansweredOnce(),
          lookup: async ({ accessKey }: { accessKey: string }) => ({
            ok: true,
            answer: { status: "AUTHORIZED", accessKey, protocol: "135260000000042", statusCode: "100", statusReason: "", sefazReply: "" },
          }),
        },
        undefined,
        TOLERANCE_MS,
      );
      const read = await service.issue(ISSUE);
      await service.lookup({ ownerId: "o", documentId: read.id });
      const before = await docs();
      expect(before).toMatchObject([{ status: "SUBMITTED", protocol: "135260000000042" }]);

      expect(await service.takeOffline({ ownerId: "o", documentId: read.id })).toEqual(before[0]);
      expect(await docs()).toEqual(before);
      expect(calls.filter((c) => c.method === "signContingency")).toHaveLength(0);
    });

    it("T7 already replaced: the replaced document is answered as it is, and its contingency note stays the only one", async () => {
      const { service, calls, docs } = await setup({ ...unansweredOnce(), issue: async () => err("CONTINGENCY") }, undefined, TOLERANCE_MS);
      await service.issue(ISSUE); // SEFAZ is down: offline at once, by today's own path
      const before = await docs();
      const online = before.find((d) => d.seriesKind === "ONLINE")!;
      const offline = before.find((d) => d.seriesKind === "CONTINGENCY")!;
      expect([online.status, offline.status]).toEqual(["REPLACED", "CONTINGENCY"]);
      const sent = calls.length;

      expect(await service.takeOffline({ ownerId: "o", documentId: online.id })).toEqual(online);
      expect(await service.takeOffline({ ownerId: "o", documentId: offline.id })).toEqual(offline);
      expect(await docs()).toEqual(before);
      expect(calls).toHaveLength(sent);
    });

    it("T8 a contingency note PENDING its signature is not a note waiting online: answered as it is, never replaced by a second one", async () => {
      const { service, docs } = await setup(
        { issue: async () => err("CONTINGENCY"), signContingency: async () => err("AUTH", { code: "281" }) },
        undefined,
        TOLERANCE_MS,
      );
      await service.issue(ISSUE);
      const before = await docs();
      const offline = before.find((d) => d.seriesKind === "CONTINGENCY")!;
      expect(offline).toMatchObject({ status: "PENDING", protocol: null });

      expect(await service.takeOffline({ ownerId: "o", documentId: offline.id })).toEqual(offline);
      expect(await docs()).toEqual(before);
    });

    it("T9 two calls at once: one contingency note, signed once, one number of its series", async () => {
      const { service, calls, docs } = await setup(unansweredOnce(), undefined, TOLERANCE_MS);
      const read = await service.issue(ISSUE);
      const target = { ownerId: "o", documentId: read.id };

      const outcomes = await Promise.allSettled([service.takeOffline(target), service.takeOffline(target)]);

      const after = await docs();
      expect(after.map((d) => [d.seriesKind, d.status]).sort()).toEqual([["CONTINGENCY", "CONTINGENCY"], ["ONLINE", "REPLACED"]]);
      const offline = after.find((d) => d.seriesKind === "CONTINGENCY")!;
      const winners = outcomes.filter((o) => o.status === "fulfilled" && o.value.id === offline.id);
      expect(winners).toHaveLength(1);
      expectLost(outcomes.find((o) => !winners.includes(o))!, after.find((d) => d.id === read.id)!);
      expect(calls.filter((c) => c.method === "signContingency")).toHaveLength(1);
      expect(await nextNumbers(service)).toEqual({ online: 1202, contingency: 2 });
    });

    it("T10 a second call that finishes while the first is about to replace the note: the first finds it moved, and one contingency note stands", async () => {
      const race: { land: () => Promise<unknown> } = { land: async () => undefined };
      const { service, calls, docs } = await setup(unansweredOnce(), atTheReplace(() => race.land()), TOLERANCE_MS);
      const read = await service.issue(ISSUE);
      const target = { ownerId: "o", documentId: read.id };
      const overtook: FiscalDocument[] = [];
      race.land = async () => overtook.push(await service.takeOffline(target));

      const [first] = await Promise.allSettled([service.takeOffline(target)]);

      expect(overtook).toMatchObject([{ status: "CONTINGENCY", number: 1 }]);
      const after = await docs();
      expect(after).toHaveLength(2);
      expectLost(first!, after.find((d) => d.id === read.id)!);
      expect(calls.filter((c) => c.method === "signContingency")).toHaveLength(1);
      expect(await nextNumbers(service)).toEqual({ online: 1202, contingency: 2 });
    });

    it("T11 a point with no contingency series: the note is answered as it is, still waiting for the sweep", async () => {
      const { service, store, calls } = await setup({ issue: async () => err("RETRYABLE", { outcomeUnknown: true }) }, undefined, TOLERANCE_MS);
      await service.createIssuingPoint("o", { id: "reg-2", model: "NFCE", onlineSeries: 3, contingencySeries: null, firstOnlineNumber: 1, firstContingencyNumber: 1 });
      const read = await service.issue({ ...ISSUE, issuingPointId: "reg-2" });
      const before = await store.listBySubject("o", "sale-1", "NFCE");
      expect(before).toMatchObject([{ status: "SUBMITTED", series: 3, protocol: null }]);

      expect(await service.takeOffline({ ownerId: "o", documentId: read.id })).toEqual(before[0]);
      expect(await store.listBySubject("o", "sale-1", "NFCE")).toEqual(before);
      expect(calls.map((c) => c.method)).toEqual(["issue"]);
    });

    it("T12 another owner's document id, or an unknown one, is not found, and the note is left waiting", async () => {
      const { service, calls, docs } = await setup(unansweredOnce(), undefined, TOLERANCE_MS);
      const read = await service.issue(ISSUE);
      const before = await docs();
      const notFound = { code: "NOT_FOUND", message: expect.stringContaining("has no document") };

      await expect(service.takeOffline({ ownerId: "another", documentId: read.id })).rejects.toMatchObject(notFound);
      await expect(service.takeOffline({ ownerId: "o", documentId: "no-such-document" })).rejects.toMatchObject(notFound);
      expect(await docs()).toEqual(before);
      expect(calls.map((c) => c.method)).toEqual(["issue"]);
    });

    it("T13 only the replace's own conflict is a lost race: another failure there is thrown, and nothing moved", async () => {
      const { service, calls, docs } = await setup(
        unansweredOnce(),
        atTheReplace(async () => {
          throw new Error("the database is gone");
        }),
        TOLERANCE_MS,
      );
      const read = await service.issue(ISSUE);
      const before = await docs();

      await expect(service.takeOffline({ ownerId: "o", documentId: read.id })).rejects.toThrow("the database is gone");
      expect(await docs()).toEqual(before);
      expect(calls.map((c) => c.method)).toEqual(["issue"]);
    });

    it("T14 a conflict while the contingency note is signed is not a lost race: it is thrown, never answered as the replaced note", async () => {
      const { service, docs } = await setup(
        unansweredOnce(),
        (s) => ({ ...s, saveTransition: async (previous, t) => (t.event.kind === "SIGN_OFFLINE" ? false : s.saveTransition(previous, t)) }),
        TOLERANCE_MS,
      );
      const read = await service.issue(ISSUE);

      await expect(service.takeOffline({ ownerId: "o", documentId: read.id })).rejects.toMatchObject({ code: "CONFLICT" });
      expect((await docs()).map((d) => [d.seriesKind, d.status]).sort()).toEqual([["CONTINGENCY", "PENDING"], ["ONLINE", "REPLACED"]]);
    });

    it("T15 an owner that no longer issues here: a waiting note is refused with NOT_ISSUABLE and left waiting", async () => {
      const { service, store, calls, docs } = await setup(unansweredOnce(), undefined, TOLERANCE_MS);
      const read = await service.issue(ISSUE);
      await stopIssuingHere(store);
      const before = await docs();

      await expect(service.takeOffline({ ownerId: "o", documentId: read.id })).rejects.toMatchObject({ code: "NOT_ISSUABLE" });
      expect(await docs()).toEqual(before);
      expect(calls.map((c) => c.method)).toEqual(["issue"]);
    });

    it("T16 an owner that no longer issues here: a note that would not move is answered all the same", async () => {
      const { service, store, later, docs } = await setup(unansweredOnce(), undefined, TOLERANCE_MS);
      await service.createIssuingPoint("o", { id: "reg-2", model: "NFCE", onlineSeries: 3, contingencySeries: null, firstOnlineNumber: 1, firstContingencyNumber: 1 });
      const read = await service.issue(ISSUE);
      later(NEXT_ATTEMPT_MS);
      await service.sweep(10);
      const noSeries = await service.issue({ ...ISSUE, subjectId: "sale-2", issuingPointId: "reg-2" });
      await stopIssuingHere(store);
      const [rejected] = await docs();
      expect(rejected).toMatchObject({ status: "REJECTED" });
      expect(noSeries).toMatchObject({ status: "SUBMITTED" });

      expect(await service.takeOffline({ ownerId: "o", documentId: read.id })).toEqual(rejected);
      expect(await service.takeOffline({ ownerId: "o", documentId: noSeries.id })).toEqual(noSeries);
    });

    it("T17 a note numbered by a process whose clock is ahead of this one still goes offline", async () => {
      const { service, later, docs } = await setup(unansweredOnce(), undefined, TOLERANCE_MS);
      const read = await service.issue(ISSUE);
      later(-60_000);

      const offline = await service.takeOffline({ ownerId: "o", documentId: read.id });

      expect(offline).toMatchObject({ status: "CONTINGENCY", seriesKind: "CONTINGENCY", number: 1 });
      expect((await docs()).find((d) => d.id === read.id)).toMatchObject({ status: "REPLACED", replacedById: offline.id });
    });

    it("T18 a contingency series with no number left is not a lost race either: SERIES_EXHAUSTED is thrown at the first try, and the note is left waiting", async () => {
      let tries = 0;
      const counted = atTheReplace(async () => void (tries += 1), Infinity);
      const { service, calls, docs } = await setup(unansweredOnce(), counted, TOLERANCE_MS);
      const last = 999_999_999;
      await service.createIssuingPoint("o", { id: "reg-2", model: "NFCE", onlineSeries: 3, contingencySeries: 4, firstOnlineNumber: 1, firstContingencyNumber: last });
      expect(await service.issueOffline({ ownerId: "o", subjectId: "sale-2", issuingPointId: "reg-2" })).toMatchObject({ number: last });
      const read = await service.issue({ ...ISSUE, issuingPointId: "reg-2" });
      const before = await docs();
      expect(before).toMatchObject([{ status: "SUBMITTED", series: 3 }]);
      const made = calls.length;

      await expect(service.takeOffline({ ownerId: "o", documentId: read.id })).rejects.toMatchObject({ code: "SERIES_EXHAUSTED" });
      expect(tries).toBe(1);
      expect(await docs()).toEqual(before);
      expect(calls).toHaveLength(made);
    });

    it("T19 a PENDING note sent during the call still waits: it goes offline all the same, as a note that was sent", async () => {
      const race: { land: () => Promise<unknown> } = { land: async () => undefined };
      const sending: { started: () => void; answer: ((outcome: unknown) => void) | null } = { started: () => undefined, answer: null };
      let dies = true;
      const { service, calls, later, docs } = await setup(
        {
          ...unansweredOnce(),
          // The first send hangs until the test answers it; a later sale's does not.
          issue: async () =>
            sending.answer !== null
              ? err("RETRYABLE", { outcomeUnknown: true })
              : new Promise((resolve) => {
                  sending.answer = resolve;
                  sending.started();
                }),
        },
        (s) =>
          atTheReplace(() => race.land())({
            ...s,
            saveTransition: async (previous, t) => {
              if (dies && t.event.kind === "SUBMIT") throw new Error("process died");
              return s.saveTransition(previous, t);
            },
          }),
        TOLERANCE_MS,
      );
      await service.issue(ISSUE).catch(() => undefined);
      dies = false;
      const read = (await docs())[0]!;
      expect(read).toMatchObject({ status: "PENDING", seriesKind: "ONLINE" });
      const landed: Array<string | undefined> = [];
      let sweeping: Promise<unknown> = Promise.resolve();
      race.land = async () => {
        later(NEXT_ATTEMPT_MS);
        const started = new Promise<void>((resolve) => void (sending.started = resolve));
        sweeping = service.sweep(1);
        await started;
        landed.push((await docs())[0]?.status);
      };

      const offline = await service.takeOffline({ ownerId: "o", documentId: read.id });
      sending.answer?.(err("RETRYABLE", { outcomeUnknown: true }));
      await sweeping;

      expect(landed).toEqual(["SUBMITTED"]);
      expect(offline).toMatchObject({ status: "CONTINGENCY", seriesKind: "CONTINGENCY", number: 1 });
      const after = await docs();
      expect(after).toHaveLength(2);
      expect(after.find((d) => d.id === read.id)).toMatchObject({ status: "REPLACED", replacedById: offline.id, numberVoid: "LOOKUP_FIRST" });
      expect(calls.filter((c) => c.method === "signContingency")).toHaveLength(1);
      expect(await nextNumbers(service)).toEqual({ online: 1202, contingency: 2 });
    });

    /** A note whose sends get `answers` in turn (the last one repeats), the sweep sending it just before each of the first `times` replaces. */
    async function resentAtTheReplace(answers: ReadonlyArray<ReturnType<typeof err>>, times: number) {
      const race: { land: () => Promise<unknown> } = { land: async () => undefined };
      let sends = 0;
      const made = await setup(
        { ...unansweredOnce(), issue: async () => answers[Math.min((sends += 1), answers.length) - 1]! },
        atTheReplace(() => race.land(), times),
        24 * 60 * 60_000,
      );
      const read = await made.service.issue(ISSUE);
      const landed: Array<string | undefined> = [];
      race.land = async () => {
        made.later(3 * 60 * 60_000); // past every back-off, inside the tolerance
        await made.service.sweep(1);
        landed.push((await made.docs())[0]?.status);
      };
      return { ...made, read, landed };
    }
    const UNANSWERED = err("RETRYABLE", { outcomeUnknown: true });

    it("T20 a SUBMITTED note sent again during the call, and unanswered again, still waits: it goes offline all the same", async () => {
      const { service, calls, docs, read, landed } = await resentAtTheReplace([UNANSWERED], 1);

      const offline = await service.takeOffline({ ownerId: "o", documentId: read.id });

      expect(landed).toEqual(["SUBMITTED"]);
      expect(offline).toMatchObject({ status: "CONTINGENCY", seriesKind: "CONTINGENCY", number: 1 });
      const after = await docs();
      expect(after).toHaveLength(2);
      expect(after.find((d) => d.id === read.id)).toMatchObject({ status: "REPLACED", replacedById: offline.id, numberVoid: "LOOKUP_FIRST" });
      expect(calls.map((c) => c.method)).toEqual(["issue", "issue", "signContingency"]);
      expect(await nextNumbers(service)).toEqual({ online: 1202, contingency: 2 });
    });

    it("T21 a note that moves before every try, and still waits: CONFLICT after three, with no number drawn", async () => {
      const { service, calls, docs, read, landed } = await resentAtTheReplace([UNANSWERED], Infinity);

      await expect(service.takeOffline({ ownerId: "o", documentId: read.id })).rejects.toMatchObject({ code: "CONFLICT" });

      expect(landed).toEqual(["SUBMITTED", "SUBMITTED", "SUBMITTED"]);
      expect((await docs()).map((d) => [d.seriesKind, d.number, d.status])).toEqual([["ONLINE", 1201, "SUBMITTED"]]);
      expect(calls.filter((c) => c.method === "signContingency")).toHaveLength(0);
      expect(await nextNumbers(service)).toEqual({ online: 1202, contingency: 1 });
    });

    it("T22 a note answered before the last try: the answer stands, and is not a conflict", async () => {
      const { service, calls, docs, read, landed } = await resentAtTheReplace([UNANSWERED, UNANSWERED, UNANSWERED, err("REJECTED", { code: "539" })], Infinity);

      const [outcome] = await Promise.allSettled([service.takeOffline({ ownerId: "o", documentId: read.id })]);

      expect(landed).toEqual(["SUBMITTED", "SUBMITTED", "REJECTED"]);
      const after = await docs();
      expect(after).toHaveLength(1);
      expectLost(outcome!, after[0]!);
      expect(calls.filter((c) => c.method === "signContingency")).toHaveLength(0);
    });
  });
});

describe("the DANFE probes", () => {
  const authorizedXml = recorded("nfce-issue-authorized").body["authorizedXml"]!;
  const contingencyXml = recorded("nfce-sign-contingency").body["signedXml"]!;

  it("D1 every line fits the roll, 58 and 80 mm, even with a long xPag", () => {
    const longPag = authorizedXml.replace(/<tPag>(\d+)<\/tPag>/, "<tPag>99</tPag><xPag>Pagamento por carteira digital de terceiros</xPag>");
    for (const [paperWidth, cols] of [[58, 32], [80, 48]] as const) {
      const over = renderDanfeNfce({ xml: longPag, paperWidth, labels: DANFE_NFCE_PT_BR }).filter((l) => l.text.length > cols);
      expect(over.map((l) => l.text)).toEqual([]);
    }
  });

  it("D2 a contingency NFC-e reprinted after its authorisation prints its protocol, not 'Pendente de autorização'", () => {
    const proc = `<nfeProc versao="4.00">${contingencyXml}<protNFe versao="4.00"><infProt><tpAmb>2</tpAmb><chNFe>${K2}</chNFe><dhRecbto>2026-11-20T13:00:00-03:00</dhRecbto><nProt>135260000000077</nProt><cStat>100</cStat></infProt></protNFe></nfeProc>`;
    const text = renderDanfeNfce({ xml: proc, paperWidth: 80, labels: DANFE_NFCE_PT_BR }).map((l) => l.text).join("\n");
    expect(text).not.toContain("Pendente de autorização");
    expect(text).not.toContain("Via consumidor");
    expect(text).toContain("135260000000077");
  });

  it("D3 a contingency NFC-e not yet authorised prints ONE copy, the consumer's", () => {
    const text = renderDanfeNfce({ xml: contingencyXml, paperWidth: 58, labels: DANFE_NFCE_PT_BR }).map((l) => l.text).join("\n");
    expect(text.match(/Via consumidor/g)).toHaveLength(1);
    expect(text).toContain("Pendente de autorização");
  });
});
