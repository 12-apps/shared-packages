/**
 * A store that changes its CNPJ (FUT-5084), against both of the package's
 * stores: refused while anything of the old CNPJ is still owed, naming what;
 * once allowed, every series counts for the new CNPJ, the old one's sequence is
 * kept for a change back, and nothing of the old one's secrets is left to sign
 * with. The race against a document numbered at the same moment needs two
 * connections: `tests/integration/issuer-change-postgres.test.ts`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { Issuer } from "../../../issuer/port";
import type { SaleForDocument } from "../../../sale";
import { computeAccessKey, draftOf } from "../../context";
import { FiscalDocumentError } from "../../errors";
import { createMemoryFiscalStore } from "../../memory";
import type { ContingencyBlockStore, FiscalStore, IssuerCounterStore } from "../../ports";
import type { EmitterProfileInput } from "../../profile-input";
import { createFiscalDocuments } from "../../service";
import { createSigningIdentities } from "../../signing";
import { createPrismaFiscalStore } from "../../sql-store";
import { AUTHORIZED, CANCELLED, INUTILIZED, SALE, sidecarError } from "../../__tests__/fixtures";
import { migratedDatabase, prismaOver, warmDatabase } from "./pglite";

beforeAll(warmDatabase, 60_000);

type Store = FiscalStore & ContingencyBlockStore & IssuerCounterStore;

const OLD = SALE.issuer.cnpj;
const NEW = "11444777000161";
const OWNER = "owner-1";
const POINT = "register-1";
const KEY_CODE = "48213907";
const REASON = "Pedido cancelado pelo cliente";

const PROFILE: EmitterProfileInput = {
  cnpj: OLD, stateRegistration: SALE.issuer.stateRegistration, municipalRegistration: null, cnae: null,
  legalName: SALE.issuer.legalName, tradeName: null, taxRegime: "SIMPLES", regime: "SIMPLES", regimeEffectiveFrom: "2026-01-01",
  restaurantRegime: true, address: SALE.issuer.address, environment: "homologacao", documentPolicy: "ISSUED_HERE",
  signingIdentity: "STORE_CERTIFICATE", cscId: "000001", cscToken: "TESTCSC0123456789ABCDEF0123456789", consentRecordedAt: null,
};
/** What a store's form sends when the CSC was not typed again: its id, no token. */
const CHANGED: EmitterProfileInput = { ...PROFILE, cnpj: NEW, cscToken: null };
const NEW_CSC = { cscId: "000009", cscToken: "TESTCSCNEW23456789ABCDEF01234567" };

const FIXTURE = join(import.meta.dirname, "../../../issuer/__tests__/fixtures/sidecar/nfce-sign-contingency.json");
const SIGNED = (JSON.parse(readFileSync(FIXTURE, "utf8")) as { body: { signedXml: string; accessKey: string } }).body;

/** The service's own signed contingency NFC-e of the OLD CNPJ, moved to series 2 and another number. */
function oldStationNote(number: number): string {
  const key = computeAccessKey({
    sale: { issuer: SALE.issuer, issuedAt: "2026-11-20T12:30:00-03:00", series: 2, number, keyCode: KEY_CODE },
    model: "NFCE",
    seriesKind: "CONTINGENCY",
  });
  return SIGNED.signedXml.split(SIGNED.accessKey)
    .join(key)
    .replace("<serie>1</serie>", "<serie>2</serie>")
    .replace("<nNF>1201</nNF>", `<nNF>${number}</nNF>`)
    .replace(/<cDV>\d<\/cDV>/, `<cDV>${key.slice(43)}</cDV>`);
}

const cipher = { encrypt: (plain: string) => `enc:${plain}`, decrypt: (text: string) => text.slice(4) };

interface SignedCall {
  readonly document: SaleForDocument;
}

function fakeIssuer() {
  const calls: string[] = [];
  const script = { issue: "ok" as "ok" | "silent" | "reject", transmit: "ok" as "ok" | "reject", inutilize: "ok" as "ok" | "fail" };
  /** Runs once, while the next offline note is at the signer. */
  const duringSign: { run: (() => Promise<unknown>) | null } = { run: null };
  const issuer = {
    issue: async (call: SignedCall) => {
      calls.push("issue");
      if (script.issue === "silent") return { ok: false, error: sidecarError("RETRYABLE") };
      if (script.issue === "reject") return { ok: false, error: sidecarError("REJECTED") };
      return { ok: true, answer: { ...AUTHORIZED, accessKey: computeAccessKey({ sale: call.document, model: "NFCE", seriesKind: "ONLINE" }) } };
    },
    signContingency: async (call: SignedCall) => {
      calls.push("sign");
      const { run } = duringSign;
      duringSign.run = null;
      await run?.();
      const accessKey = computeAccessKey({ sale: call.document, model: "NFCE", seriesKind: "CONTINGENCY" });
      return { ok: true, answer: { status: "SIGNED", accessKey, signedXml: `<NFe><infNFe Id="NFe${accessKey}"/></NFe>` } };
    },
    transmit: async (call: { signedXml: string }) => {
      calls.push("transmit");
      if (script.transmit === "reject") return { ok: false, error: sidecarError("REJECTED", { code: "225" }) };
      const accessKey = /Id="NFe(\d{44})"/.exec(call.signedXml)?.[1] ?? "";
      return { ok: true, answer: { ...AUTHORIZED, accessKey, signedXml: call.signedXml, authorizedXml: `<nfeProc>${call.signedXml}</nfeProc>` } };
    },
    inutilize: async () => {
      calls.push("inutilize");
      return script.inutilize === "ok" ? { ok: true, answer: INUTILIZED } : { ok: false, error: sidecarError("RETRYABLE") };
    },
    cancel: async () => {
      calls.push("cancel");
      return { ok: true, answer: CANCELLED };
    },
    cancelBySubstitution: async () => ({ ok: false, error: sidecarError("INTERNAL") }),
    lookup: async () => ({ ok: false, error: sidecarError("INTERNAL") }),
    linkPayment: async () => {
      calls.push("linkPayment");
      return { ok: false, error: sidecarError("INTERNAL") };
    },
    health: async () => ({ status: "ok" as const, libraries: {}, nfeSchemas: "", sefazTlsVerify: true }),
  } as unknown as Issuer;
  return { issuer, calls, script, duringSign };
}

let open: PGlite[] = [];
afterEach(async () => {
  await Promise.all(open.map((db) => db.close()));
  open = [];
});

const STORES: Array<[string, () => Promise<Store>]> = [
  ["memory", async () => createMemoryFiscalStore()],
  [
    "prisma (PGlite)",
    async () => {
      const db = await migratedDatabase();
      open.push(db);
      return createPrismaFiscalStore({ prisma: prismaOver(db) });
    },
  ],
];

async function setup(makeStore: () => Promise<Store>) {
  const store = await makeStore();
  const fake = fakeIssuer();
  const objects = new Map<string, string>();
  const clock = { at: Date.parse("2026-11-20T15:30:00.000Z") };
  /** Runs once, while the next certificate upload is being read. */
  const duringUpload: { run: (() => Promise<unknown>) | null } = { run: null };
  let id = 0;
  const service = createFiscalDocuments({
    store,
    issuer: fake.issuer,
    signing: createSigningIdentities({ cipher }),
    cipher,
    readCertificate: async () => {
      const { run } = duringUpload;
      duringUpload.run = null;
      await run?.();
      return { expiresAt: "2027-03-01T00:00:00.000Z" };
    },
    storage: { put: async (key, body) => void objects.set(key, body), get: async (key) => objects.get(key) ?? null },
    sales: { saleFor: async () => draftOf(SALE) },
    notify: { emit: async () => undefined },
    now: () => new Date(clock.at),
    utcOffset: () => "-03:00",
    reasons: {
      contingency: "SEFAZ indisponivel no momento da venda",
      inutilization: "Numero nao utilizado por falha na emissao",
      substitution: "Substituida por documento emitido em contingencia",
    },
    staleAfterMs: 5 * 60_000,
    nfceOnlineToleranceMs: 15 * 60_000,
    newId: () => `id-${(id += 1)}`,
  });
  const upload = (pfx = "A") => service.uploadCertificate(OWNER, { pfxBase64: pfx.repeat(120), password: "pfx-password" });
  await service.saveProfile(OWNER, PROFILE);
  await upload();
  await service.createIssuingPoint(OWNER, {
    id: POINT, model: "NFCE", onlineSeries: 1, contingencySeries: 2, firstOnlineNumber: 1201, firstContingencyNumber: 1,
  });
  const issue = (subjectId: string) => service.issue({ ownerId: OWNER, subjectId, issuingPointId: POINT, model: "NFCE" });
  const issueOffline = (subjectId: string) => service.issueOffline({ ownerId: OWNER, subjectId, issuingPointId: POINT });
  const reserve = (holder: string, size = 10) => service.reserveBlock({ ownerId: OWNER, issuingPointId: POINT, holder, size });
  const close = (holder: string, from: number, sequenceUsed: number) => service.closeBlock({ ownerId: OWNER, holder, series: 2, from, sequenceUsed });
  const later = (ms: number) => void (clock.at += ms);
  const voidGaps = () => service.voidKnownGaps({ before: new Date(clock.at + 1).toISOString(), ownerId: OWNER });
  /** The change, and everything the new CNPJ needs to sign. */
  const change = async () => {
    await service.saveProfile(OWNER, { ...CHANGED, ...NEW_CSC });
    await upload("B");
  };
  return { service, store, objects, duringUpload, upload, issue, issueOffline, reserve, close, later, voidGaps, change, ...fake };
}

type Shop = Awaited<ReturnType<typeof setup>>;

async function refusal(promise: Promise<unknown>, code: string): Promise<FiscalDocumentError> {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(FiscalDocumentError);
  expect((error as FiscalDocumentError).code).toBe(code);
  return error as FiscalDocumentError;
}

/** The change is refused, naming exactly these, and the stored profile and counters are untouched. */
async function refusedFor(shop: Shop, pending: ReadonlyArray<Record<string, unknown>>) {
  const stored = async () => ({ profile: await shop.store.getProfile(OWNER), counters: await shop.service.nextNumbers(OWNER) });
  const before = await stored();
  const error = await refusal(shop.service.saveProfile(OWNER, CHANGED), "ISSUER_CHANGE_PENDING");
  expect(error.pending).toHaveLength(pending.length);
  expect(error.pending).toMatchObject(pending);
  expect(await stored()).toEqual(before);
}

const changes = async (shop: Shop) => expect((await shop.service.saveProfile(OWNER, CHANGED)).cnpj).toBe(NEW);

const ONLINE = { environment: "homologacao", model: "NFCE", series: 1, issuingPointId: POINT };
const OFFLINE = { environment: "homologacao", model: "NFCE", series: 2, issuingPointId: POINT };

describe.each(STORES)("a change of CNPJ on the %s store", (_name, makeStore) => {
  it("issues online and offline under the new CNPJ from 1, and keeps which CNPJ issued each note", async () => {
    const shop = await setup(makeStore);
    const old = await shop.issue("order-1");
    expect(old).toMatchObject({ status: "AUTHORIZED", issuerCnpj: OLD, number: 1201 });
    await shop.change();
    expect(await shop.issue("order-2")).toMatchObject({ status: "AUTHORIZED", issuerCnpj: NEW, series: 1, number: 1 });
    expect(await shop.issueOffline("order-3")).toMatchObject({ status: "CONTINGENCY", issuerCnpj: NEW, series: 2, number: 1 });
    expect((await shop.service.getDocument(OWNER, old.id)).issuerCnpj).toBe(OLD);
  });

  it("continues each CNPJ's own sequence on a change back and forth, using no number twice", async () => {
    const shop = await setup(makeStore);
    await shop.issue("order-1");
    await shop.change();
    await shop.issue("order-2");
    await shop.issue("order-3");
    await shop.service.saveProfile(OWNER, PROFILE);
    await shop.upload();
    expect(await shop.issue("order-4")).toMatchObject({ issuerCnpj: OLD, number: 1202 });
    await shop.change();
    expect(await shop.issue("order-5")).toMatchObject({ issuerCnpj: NEW, number: 3 });
  });

  it("drops the old CNPJ's certificate and CSC, and signs nothing until the new ones arrive", async () => {
    const shop = await setup(makeStore);
    const changed = await shop.service.saveProfile(OWNER, CHANGED);
    expect(changed).toMatchObject({
      cnpj: NEW, certificateCiphertext: null, certificatePasswordCiphertext: null, certificateExpiresAt: null, cscId: null, cscCiphertext: null,
    });
    expect(await shop.service.getProfile(OWNER)).toEqual(changed);
    expect(await shop.store.listExpiringCertificates("2099-01-01T00:00:00.000Z")).toEqual([]);
    await refusal(shop.issue("order-1"), "NOT_ISSUABLE");
    expect(shop.calls).toEqual([]);
    expect((await shop.service.nextNumbers(OWNER)).every((counter) => counter.nextNumber === 1)).toBe(true);
  });

  it("keeps a CSC sent with the change, and still refuses a new id with no token", async () => {
    const shop = await setup(makeStore);
    await refusal(shop.service.saveProfile(OWNER, { ...CHANGED, cscId: "000009" }), "INVALID_INPUT");
    const changed = await shop.service.saveProfile(OWNER, { ...CHANGED, ...NEW_CSC });
    expect(changed).toMatchObject({ cscId: "000009", cscCiphertext: `enc:${NEW_CSC.cscToken}`, certificateCiphertext: null });
  });

  it("saves the same CNPJ as before, with a note in flight and a block open: certificate, CSC and counters kept", async () => {
    const shop = await setup(makeStore);
    shop.script.issue = "silent";
    await shop.issue("order-1");
    await shop.reserve("station-a");
    const counters = await shop.service.nextNumbers(OWNER);
    const saved = await shop.service.saveProfile(OWNER, { ...PROFILE, cscToken: null, tradeName: "Outro nome" });
    expect(saved).toMatchObject({ cnpj: OLD, tradeName: "Outro nome", cscId: "000001", cscCiphertext: `enc:${PROFILE.cscToken}` });
    expect(saved.certificateCiphertext).not.toBeNull();
    expect(await shop.service.nextNumbers(OWNER)).toEqual(counters);
  });
});

describe.each(STORES)("what refuses a change of CNPJ on the %s store", (_name, makeStore) => {
  it("notes in flight, consecutive numbers as one range; once settled the change goes through", async () => {
    const shop = await setup(makeStore);
    shop.script.issue = "silent";
    await shop.issue("order-1");
    await shop.issue("order-2");
    await refusedFor(shop, [{ kind: "NOTE_IN_FLIGHT", ...ONLINE, from: 1201, to: 1202 }]);
    shop.script.issue = "ok";
    shop.later(10 * 60_000);
    await shop.service.sweep(10);
    expect((await shop.service.listBySubject(OWNER, "order-1", "NFCE")).map((d) => d.status)).toEqual(["AUTHORIZED"]);
    await changes(shop);
  });

  it("a note signed offline and not sent", async () => {
    const shop = await setup(makeStore);
    const signed = await shop.issueOffline("order-1");
    expect(signed.status).toBe("CONTINGENCY");
    await refusedFor(shop, [{ kind: "OFFLINE_NOTE_NOT_SENT", ...OFFLINE, from: 1, to: 1 }]);
    shop.later(60 * 60_000);
    await shop.service.transmitContingency(10);
    expect((await shop.service.listBySubject(OWNER, "order-1", "NFCE")).map((d) => d.status)).toEqual(["AUTHORIZED"]);
    await changes(shop);
  });

  it("a rejected offline note does not hold the change", async () => {
    const shop = await setup(makeStore);
    const signed = await shop.issueOffline("order-1");
    shop.script.transmit = "reject";
    shop.later(60 * 60_000);
    await shop.service.transmitContingency(10);
    expect((await shop.service.getDocument(OWNER, signed.id)).status).toBe("REJECTED");
    const rejected = await shop.service.getDocument(OWNER, signed.id);
    expect(rejected.status).toBe("REJECTED");
    await changes(shop);
    expect(await shop.service.listBySubject(OWNER, "order-1", "NFCE")).toMatchObject([
      { id: signed.id, status: "REJECTED", seriesKind: "CONTINGENCY", series: 2, number: 1, issuerCnpj: OLD, numberVoid: null },
    ]);
    // The old CNPJ's certificate is gone: the note can no longer be signed again.
    await refusal(shop.service.resendContingency({ ownerId: OWNER, documentId: signed.id }), "ISSUER_CHANGED");
    expect(await shop.service.getDocument(OWNER, signed.id)).toEqual(rejected);
  });

  it("a rejected offline note signed again holds the change until SEFAZ takes it", async () => {
    const shop = await setup(makeStore);
    const signed = await shop.issueOffline("order-1");
    shop.script.transmit = "reject";
    shop.later(60 * 60_000);
    await shop.service.transmitContingency(10);
    expect((await shop.service.resendContingency({ ownerId: OWNER, documentId: signed.id })).status).toBe("CONTINGENCY");
    await refusedFor(shop, [{ kind: "OFFLINE_NOTE_NOT_SENT", ...OFFLINE, from: 1, to: 1 }]);
    shop.script.transmit = "ok";
    shop.later(60 * 60_000);
    await shop.service.transmitContingency(10);
    expect((await shop.service.getDocument(OWNER, signed.id)).status).toBe("AUTHORIZED");
    await changes(shop);
  });

  it("a change of CNPJ while a rejected offline note is being signed again: the resend is refused and writes nothing", async () => {
    const shop = await setup(makeStore);
    const signed = await shop.issueOffline("order-1");
    shop.script.transmit = "reject";
    shop.later(60 * 60_000);
    await shop.service.transmitContingency(10);
    const rejected = await shop.service.getDocument(OWNER, signed.id);
    expect(rejected.status).toBe("REJECTED");
    shop.duringSign.run = () => changes(shop);
    await refusal(shop.service.resendContingency({ ownerId: OWNER, documentId: signed.id }), "ISSUER_CHANGED");
    expect(shop.duringSign.run).toBeNull();
    expect((await shop.store.getProfile(OWNER))?.cnpj).toBe(NEW);
    expect(await shop.service.getDocument(OWNER, signed.id)).toEqual(rejected);
    expect((await shop.service.listEvents(OWNER, signed.id)).map((event) => event.kind)).not.toContain("RESIGN");
  });

  it("a rejected note's number still to be voided", async () => {
    const shop = await setup(makeStore);
    shop.script.issue = "reject";
    shop.script.inutilize = "fail";
    await shop.issue("order-1");
    await refusedFor(shop, [{ kind: "NUMBER_TO_VOID", ...ONLINE, from: 1201, to: 1201 }]);
    shop.script.inutilize = "ok";
    shop.later(24 * 60 * 60_000);
    await shop.service.sweep(10);
    await changes(shop);
  });

  it("a block still open on a register, then its unused numbers, until they are voided", async () => {
    const shop = await setup(makeStore);
    const block = await shop.reserve("station-a");
    const held = { ...OFFLINE, blockId: block.id, holder: "station-a", from: 1, to: 10 };
    await refusedFor(shop, [{ kind: "BLOCK_OPEN", ...held }]);
    await shop.close("station-a", 1, 0);
    await refusedFor(shop, [{ kind: "NUMBER_TO_VOID", ...held }]);
    await shop.voidGaps();
    await changes(shop);
  });

  it("numbers a closed block's register signed and has not handed in", async () => {
    const shop = await setup(makeStore);
    const block = await shop.reserve("station-a");
    await shop.close("station-a", 1, 3);
    await refusedFor(shop, [
      { kind: "OFFLINE_NOTE_NOT_SENT", ...OFFLINE, blockId: block.id, from: 1, to: 3 },
      { kind: "NUMBER_TO_VOID", ...OFFLINE, blockId: block.id, from: 4, to: 10 },
    ]);
  });

  it("a block given up and voided at once frees the change; its repeat never reaches the new CNPJ's block of the same numbers", async () => {
    const shop = await setup(makeStore);
    const block = await shop.reserve("station-a");
    const release = () => shop.service.releaseBlock({ ownerId: OWNER, holder: "station-a", blockId: block.id, sequenceUsed: 0, nothingToCome: true });
    await release();
    await refusedFor(shop, [{ kind: "NUMBER_TO_VOID", ...OFFLINE, from: 1, to: 10, blockId: block.id }]);
    await shop.service.voidKnownGaps({ ownerId: OWNER, blockId: block.id });
    await shop.change();
    const next = await shop.reserve("station-a");
    expect(next).toMatchObject({ issuerCnpj: NEW, from: 1, to: 10 });
    expect(await release()).toMatchObject({ id: block.id, issuerCnpj: OLD, fate: "CLOSED" });
    expect((await shop.service.listBlocks({ ownerId: OWNER, fates: ["OPEN"] })).map((b) => b.id)).toEqual([next.id]);
  });

  it("the unknown numbers of a block whose register is gone", async () => {
    const shop = await setup(makeStore);
    const block = await shop.reserve("station-a");
    await shop.service.abandonBlocks({ ownerId: OWNER, holder: "station-a" });
    await shop.voidGaps();
    await refusedFor(shop, [{ kind: "UNKNOWN_NUMBERS", ...OFFLINE, blockId: block.id, holder: "station-a", from: 1, to: 10 }]);
  });

  it("a computer that is gone, until a person confirms it: then only what is known unused is still waited for", async () => {
    const shop = await setup(makeStore);
    const block = await shop.reserve("station-a");
    const record = (n: number) => shop.service.recordSigned({ ownerId: OWNER, subjectId: `order-${n}`, signedXml: oldStationNote(n), holder: "station-a" });
    await record(2);
    await shop.service.abandonBlocks({ ownerId: OWNER, holder: "station-a" });
    const sent = { kind: "OFFLINE_NOTE_NOT_SENT", ...OFFLINE, from: 2, to: 2 };
    const gap = (from: number, to: number) => ({ kind: "NUMBER_TO_VOID", ...OFFLINE, blockId: block.id, from, to });
    await refusedFor(shop, [sent, { kind: "UNKNOWN_NUMBERS", ...OFFLINE, blockId: block.id, from: 3, to: 10 }, gap(1, 1)]);
    await shop.service.confirmBlockLost({ ownerId: OWNER, blockId: block.id, confirmedBy: "person-1" });
    await refusedFor(shop, [sent, gap(1, 1)]);
    // The computer comes back before the change: its note is taken, and the change waits for it again.
    await record(5);
    await refusedFor(shop, [sent, { ...sent, from: 5, to: 5 }, gap(1, 1), gap(3, 4)]);
    await shop.service.transmitContingency(10);
    await shop.voidGaps();
    await changes(shop);
  });

  it("a computer gone after its block closed: a person's confirmation frees the change, and a note before it is waited for", async () => {
    const shop = await setup(makeStore);
    const block = await shop.reserve("station-a");
    await shop.close("station-a", 1, 3);
    expect(await shop.service.abandonBlocks({ ownerId: OWNER, holder: "station-a" })).toEqual([]);
    await shop.voidGaps();
    await refusedFor(shop, [{ kind: "OFFLINE_NOTE_NOT_SENT", ...OFFLINE, blockId: block.id, from: 1, to: 3 }]);
    await shop.service.confirmBlockLost({ ownerId: OWNER, blockId: block.id, confirmedBy: "person-1" });
    const record = (n: number) => shop.service.recordSigned({ ownerId: OWNER, subjectId: `order-${n}`, signedXml: oldStationNote(n), holder: "station-a" });
    await record(1);
    await refusedFor(shop, [{ kind: "OFFLINE_NOTE_NOT_SENT", ...OFFLINE, blockId: null, from: 1, to: 1 }]);
    await shop.service.transmitContingency(10);
    await changes(shop);
    // After the change: refused, nothing written, and the numbers stay flagged.
    await refusal(record(2), "CONTINGENCY_XML_REFUSED");
    expect(await shop.service.listBySubject(OWNER, "order-2", "NFCE")).toEqual([]);
    expect(await shop.service.listUnknownRanges({ ownerId: OWNER })).toMatchObject([{ blockId: block.id, issuerCnpj: OLD, from: 2, to: 3 }]);
  });

  it("everything at once, each by its kind; another owner's notes never count", async () => {
    const shop = await setup(makeStore);
    shop.script.issue = "silent";
    await shop.issue("order-1");
    await shop.issueOffline("order-2");
    await shop.reserve("station-a");
    const error = await refusal(shop.service.saveProfile(OWNER, CHANGED), "ISSUER_CHANGE_PENDING");
    expect(error.pending?.map((item) => item.kind)).toEqual(["NOTE_IN_FLIGHT", "OFFLINE_NOTE_NOT_SENT", "BLOCK_OPEN"]);
    await shop.service.saveProfile("owner-2", PROFILE);
    expect((await shop.service.saveProfile("owner-2", CHANGED)).cnpj).toBe(NEW);
  });

  it("a series another store already holds under the new CNPJ, changing nothing", async () => {
    const shop = await setup(makeStore);
    await shop.service.saveProfile("owner-2", { ...PROFILE, cnpj: NEW });
    const theirs = (id: string, onlineSeries: number) =>
      shop.service.createIssuingPoint("owner-2", { id, model: "NFCE", onlineSeries, contingencySeries: null, firstOnlineNumber: 40, firstContingencyNumber: 1 });
    await theirs("register-9", 2);
    const stored = async () => ({ profile: await shop.store.getProfile(OWNER), theirs: await shop.service.nextNumbers("owner-2") });
    const before = await stored();
    await refusal(shop.service.saveProfile(OWNER, { ...CHANGED, ...NEW_CSC }), "SERIES_TAKEN");
    expect(await stored()).toEqual(before);
    // Series 1 was free under the new CNPJ: a refused change must not have taken it.
    await theirs("register-10", 1);
    expect(await shop.issue("order-1")).toMatchObject({ issuerCnpj: OLD, number: 1201 });
  });
});

describe.each(STORES)("the old CNPJ after a change on the %s store", (_name, makeStore) => {
  it("refuses a late note a register signed for the old CNPJ, and writes nothing", async () => {
    const shop = await setup(makeStore);
    await shop.reserve("station-a");
    await shop.close("station-a", 1, 0);
    await shop.voidGaps();
    await shop.change();
    // The new CNPJ has a block of the same series, numbers and holder: only the CNPJ tells them apart.
    await shop.reserve("station-a");
    const written = async () => ({
      counters: await shop.service.nextNumbers(OWNER),
      blocks: await shop.service.listBlocks({ ownerId: OWNER }),
      objects: [...shop.objects.keys()],
      notes: await shop.service.listBySubject(OWNER, "order-late", "NFCE"),
    });
    const before = await written();
    expect(before.notes).toEqual([]);
    const late = shop.service.recordSigned({ ownerId: OWNER, subjectId: "order-late", signedXml: oldStationNote(3), holder: "station-a" });
    expect((await refusal(late, "CONTINGENCY_XML_REFUSED")).message).toContain("issuer is not the owner's CNPJ");
    expect(await written()).toEqual(before);
  });

  it("a lost computer that comes back after the change: its note is refused, writes nothing, and the sale is issued under the new CNPJ", async () => {
    const shop = await setup(makeStore);
    const block = await shop.reserve("station-a");
    await shop.service.abandonBlocks({ ownerId: OWNER, holder: "station-a" });
    await shop.service.confirmBlockLost({ ownerId: OWNER, blockId: block.id, confirmedBy: "person-1" });
    await shop.change();
    const late = () => shop.service.recordSigned({ ownerId: OWNER, subjectId: "order-late", signedXml: oldStationNote(3), holder: "station-a" });
    expect((await refusal(late(), "CONTINGENCY_XML_REFUSED")).message).toContain("issuer is not the owner's CNPJ");
    expect(await shop.service.listBySubject(OWNER, "order-late", "NFCE")).toEqual([]);
    expect(await shop.issue("order-late")).toMatchObject({ status: "AUTHORIZED", issuerCnpj: NEW, number: 1 });
    // Handed in again, it is refused again, and the sale keeps its one note.
    await refusal(late(), "CONTINGENCY_XML_REFUSED");
    expect(await shop.service.listBySubject(OWNER, "order-late", "NFCE")).toHaveLength(1);
    expect(await shop.service.listUnknownRanges({ ownerId: OWNER })).toMatchObject([{ blockId: block.id, issuerCnpj: OLD, from: 1, to: 10 }]);
  });

  it("refuses, in the store itself, a number, a block, a signed note or a point made for the old CNPJ", async () => {
    const shop = await setup(makeStore);
    const old = await shop.issue("order-1");
    await shop.change();
    const counters = await shop.service.nextNumbers(OWNER);
    const request = { ownerId: OWNER, issuerCnpj: OLD, issuingPointId: POINT, environment: "homologacao", model: "NFCE", seriesKind: "ONLINE", series: 1 } as const;
    const late = { ...old, id: "late", subjectId: "order-late", number: 9000, accessKey: null };
    await refusal(shop.store.createDocument(request, (number) => ({ ...late, number })), "ISSUER_CHANGED");
    const block = { request: { ...request, seriesKind: "CONTINGENCY", series: 2 } as const, size: 5, id: "late", holder: "station-a", at: old.createdAt };
    await refusal(shop.store.reserveContingencyBlock(block), "ISSUER_CHANGED");
    const event = { documentId: "late", kind: "SIGN_OFFLINE", fromStatus: "PENDING", toStatus: "CONTINGENCY", at: old.createdAt, errorClass: null, code: null, answer: {} } as const;
    await refusal(shop.store.recordSignedDocument(late, event), "ISSUER_CHANGED");
    const point = { id: "register-2", ownerId: OWNER, model: "NFCE", onlineSeries: 8, contingencySeries: null, createdAt: old.createdAt } as const;
    await refusal(shop.store.createIssuingPoint(point, OLD, { online: 1, contingency: 1 }), "ISSUER_CHANGED");
    expect(await shop.service.listIssuingPoints(OWNER)).toHaveLength(1);
    expect(await shop.service.listBySubject(OWNER, "order-late", "NFCE")).toEqual([]);
    expect(await shop.service.nextNumbers(OWNER)).toEqual(counters);
  });

  it("never signs an old note's cancel or payment link with the new CNPJ's certificate", async () => {
    const shop = await setup(makeStore);
    const old = await shop.issue("order-1");
    await shop.change();
    const calls = shop.calls.length;
    await refusal(shop.service.cancel({ ownerId: OWNER, documentId: old.id, reason: REASON }), "ISSUER_CHANGED");
    const payments = [{ transactionId: "late-pix", meansCode: "17" as const, pspCnpjBase: "12345678", receiverCnpj: PROFILE.cnpj }];
    await refusal(shop.service.linkPayment({ ownerId: OWNER, documentId: old.id, payments }), "ISSUER_CHANGED");
    expect(shop.calls).toHaveLength(calls);
    expect((await shop.service.getDocument(OWNER, old.id)).status).toBe("AUTHORIZED");
    // Back under the old CNPJ, with its certificate, the same cancel goes out.
    await shop.service.saveProfile(OWNER, PROFILE);
    await shop.upload();
    const cancelled = await shop.service.cancel({ ownerId: OWNER, documentId: old.id, reason: REASON });
    expect(cancelled.document.status).toBe("CANCELLED");
  });

  it("does not let a slow certificate upload write the old CNPJ back", async () => {
    const shop = await setup(makeStore);
    shop.duringUpload.run = () => shop.service.saveProfile(OWNER, CHANGED);
    await refusal(shop.upload("C"), "CONFLICT");
    expect(await shop.service.getProfile(OWNER)).toMatchObject({ cnpj: NEW, certificateCiphertext: null });
  });
});

describe.each(STORES)("the first number of a CNPJ on the %s store", (_name, makeStore) => {
  const setFirst = (shop: Shop, numbers: { online?: number; contingency?: number }, issuingPointId = POINT) =>
    shop.service.setFirstNumbers({ ownerId: OWNER, issuingPointId, ...numbers });
  const current = async (shop: Shop) =>
    (await shop.service.nextNumbers(OWNER))
      .filter((counter) => counter.environment === "homologacao")
      .map(({ series, nextNumber, started }) => ({ series, nextNumber, started }));

  it("answers the current CNPJ's next numbers only, and whether each series has started", async () => {
    const shop = await setup(makeStore);
    await shop.issue("order-1");
    expect(await current(shop)).toEqual([{ series: 1, nextNumber: 1202, started: true }, { series: 2, nextNumber: 1, started: false }]);
    await shop.change();
    expect(await current(shop)).toEqual([{ series: 1, nextNumber: 1, started: false }, { series: 2, nextNumber: 1, started: false }]);
    // Two series in two environments, none of the old CNPJ's.
    expect(await shop.service.nextNumbers(OWNER)).toHaveLength(4);
  });

  it("sets where the new CNPJ starts, until its first note", async () => {
    const shop = await setup(makeStore);
    await shop.change();
    await setFirst(shop, { online: 500, contingency: 30 });
    expect(await shop.issue("order-1")).toMatchObject({ issuerCnpj: NEW, number: 500 });
    expect(await shop.issueOffline("order-2")).toMatchObject({ issuerCnpj: NEW, number: 30 });
    await refusal(setFirst(shop, { online: 1 }), "TRANSITION_REFUSED");
    expect(await current(shop)).toEqual([{ series: 1, nextNumber: 501, started: true }, { series: 2, nextNumber: 31, started: true }]);
  });

  it("refuses, in the store itself, a first number for a CNPJ the store has left, and moves no counter", async () => {
    const shop = await setup(makeStore);
    await shop.change();
    const late = { ownerId: OWNER, issuerCnpj: OLD, issuingPointId: POINT, environment: "homologacao", numbers: [{ series: 2, first: 700 }] } as const;
    await refusal(shop.store.setFirstNumbers(late), "ISSUER_CHANGED");
    expect((await current(shop)).map(({ nextNumber }) => nextNumber)).toEqual([1, 1]);
    // Back under the old CNPJ, its series stand where they stood.
    await shop.service.saveProfile(OWNER, PROFILE);
    expect((await current(shop)).map(({ nextNumber }) => nextNumber)).toEqual([1201, 1]);
  });

  it("changes neither series when one of them has started, a block counting as a start", async () => {
    const shop = await setup(makeStore);
    await shop.change();
    await shop.reserve("station-a");
    await refusal(setFirst(shop, { online: 500, contingency: 1 }), "TRANSITION_REFUSED");
    expect(await current(shop)).toEqual([{ series: 1, nextNumber: 1, started: false }, { series: 2, nextNumber: 11, started: true }]);
  });

  it("refuses a number out of range, an unknown point, and a contingency number where there is no such series", async () => {
    const shop = await setup(makeStore);
    await refusal(setFirst(shop, { online: 0 }), "INVALID_INPUT");
    await refusal(setFirst(shop, { online: 1_000_000_000 }), "INVALID_INPUT");
    await refusal(setFirst(shop, { online: 5 }, "nowhere"), "NOT_FOUND");
    await shop.service.createIssuingPoint(OWNER, { id: "web", model: "NFCE", onlineSeries: 7, contingencySeries: null, firstOnlineNumber: 1, firstContingencyNumber: 1 });
    await refusal(setFirst(shop, { contingency: 5 }, "web"), "INVALID_INPUT");
  });
});

describe.each(STORES)("a store that opted for the regular IBS/CBS regime on the %s store", (_name, makeStore) => {
  const DAY = 24 * 60 * 60_000;
  /** Saved two days after the offline note of 2026-11-20, so the day the service runs is never the note's. */
  const opt = (shop: Shop, regimeEffectiveFrom: string) =>
    shop.service.saveProfile(OWNER, { ...PROFILE, regime: "SIMPLES_IBS_CBS_REGULAR", regimeEffectiveFrom });
  const CASES = [["2026-11-20", "REGULAR"], ["2026-11-21", undefined]] as const;

  it.each(CASES)("signs a rejected offline note again by the note's own day: since %s, ibsCbsRegime %s", async (since, expected) => {
    const shop = await setup(makeStore);
    const signed = await shop.issueOffline("order-1");
    shop.script.transmit = "reject";
    shop.later(2 * DAY);
    await shop.service.transmitContingency(10);
    await opt(shop, since);
    const resent = await shop.service.resendContingency({ ownerId: OWNER, documentId: signed.id });
    expect(signed.sale.issuer).not.toHaveProperty("ibsCbsRegime");
    expect(resent).toMatchObject({ status: "CONTINGENCY", issuedAt: signed.issuedAt });
    expect(resent.sale.issuer.ibsCbsRegime).toBe(expected);
  });

  it.each(CASES)("records a station's offline note by the note's own day: since %s, ibsCbsRegime %s", async (since, expected) => {
    const shop = await setup(makeStore);
    await shop.reserve("station-a");
    shop.later(2 * DAY);
    await opt(shop, since);
    const recorded = await shop.service.recordSigned({ ownerId: OWNER, subjectId: "order-1", signedXml: oldStationNote(3), holder: "station-a" });
    expect(recorded).toMatchObject({ status: "CONTINGENCY", number: 3, issuedAt: "2026-11-20T12:30:00-03:00" });
    expect(recorded.sale.issuer.ibsCbsRegime).toBe(expected);
  });
});
