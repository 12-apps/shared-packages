/**
 * Contingency blocks (FUT-4717), against both of the package's stores: a
 * block is drawn from the ONE counter the server's own contingency draws
 * from, a note a holder signed offline becomes the subject's CONTINGENCY
 * document (and is transmitted from its own XML, never rebuilt), and the
 * known rest of a block is voided once — an unknown range never is.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { Issuer } from "../../../issuer/port";
import type { InutilizeCall, TransmitCall } from "../../../issuer/port";
import { computeAccessKey, draftOf } from "../../context";
import { FiscalDocumentError } from "../../errors";
import { createMemoryFiscalStore } from "../../memory";
import type { ContingencyBlockSource, ContingencyBlockStore, FiscalStore, SaleDraft } from "../../ports";
import { createFiscalDocuments } from "../../service";
import { createSigningIdentities } from "../../signing";
import { createPrismaFiscalStore } from "../../sql-store";
import { AUTHORIZED, INUTILIZED, SALE, sidecarError } from "../../__tests__/fixtures";
import { migratedDatabase, prismaOver, warmDatabase } from "./pglite";

beforeAll(warmDatabase, 60_000);

const FIXTURE = join(import.meta.dirname, "../../../issuer/__tests__/fixtures/sidecar/nfce-sign-contingency.json");
const SIGNED = (JSON.parse(readFileSync(FIXTURE, "utf8")) as { body: { signedXml: string; accessKey: string } }).body;

/** The fiscal service's own signed contingency NFC-e, moved to another series, number and cNF (the key recomputed). */
function stationNote(number: number, options: { series?: number; keyCode?: string; mutate?: (xml: string) => string } = {}) {
  const series = options.series ?? 2;
  const keyCode = options.keyCode ?? "48213907";
  const key = computeAccessKey({
    sale: { issuer: SALE.issuer, issuedAt: "2026-11-20T12:30:00-03:00", series, number, keyCode },
    model: "NFCE",
    seriesKind: "CONTINGENCY",
  });
  const xml = SIGNED.signedXml.split(SIGNED.accessKey)
    .join(key)
    .replace("<serie>1</serie>", `<serie>${series}</serie>`)
    .replace("<nNF>1201</nNF>", `<nNF>${number}</nNF>`)
    .replace("<cNF>48213907</cNF>", `<cNF>${keyCode}</cNF>`)
    .replace(/<cDV>\d<\/cDV>/, `<cDV>${key.slice(43)}</cDV>`);
  return { key, xml: options.mutate === undefined ? xml : options.mutate(xml) };
}

const cipher = { encrypt: (plain: string) => `enc:${plain}`, decrypt: (text: string) => text.slice(4) };

function fakeIssuer() {
  const transmitted: TransmitCall[] = [];
  const inutilized: InutilizeCall[] = [];
  const signed: unknown[] = [];
  const script = { transmit: "authorize" as "authorize" | "reject", inutilize: "ok" as "ok" | "fail" };
  const issuer = {
    issue: async () => ({ ok: false, error: sidecarError("CONTINGENCY") }),
    signContingency: async (call: unknown) => {
      signed.push(call);
      return { ok: false, error: sidecarError("AUTH") };
    },
    transmit: async (call: TransmitCall) => {
      transmitted.push(call);
      const key = /Id="NFe(\d{44})"/.exec(call.signedXml)?.[1] ?? "";
      if (script.transmit === "reject") return { ok: false, error: sidecarError("REJECTED", { code: "225" }) };
      return { ok: true, answer: { ...AUTHORIZED, accessKey: key, signedXml: call.signedXml, authorizedXml: `<nfeProc>${call.signedXml}</nfeProc>` } };
    },
    inutilize: async (call: InutilizeCall) => {
      inutilized.push(call);
      return script.inutilize === "ok" ? { ok: true, answer: INUTILIZED } : { ok: false, error: sidecarError("RETRYABLE") };
    },
    cancel: async () => ({ ok: false, error: sidecarError("INTERNAL") }),
    cancelBySubstitution: async () => ({ ok: false, error: sidecarError("INTERNAL") }),
    lookup: async () => ({ ok: false, error: sidecarError("INTERNAL") }),
    health: async () => ({ status: "ok" as const, libraries: {}, nfeSchemas: "", sefazTlsVerify: true }),
  } as unknown as Issuer;
  return { issuer, transmitted, inutilized, signed, script };
}

let open: PGlite[] = [];
afterEach(async () => {
  await Promise.all(open.map((db) => db.close()));
  open = [];
});

const STORES: Array<[string, () => Promise<FiscalStore & ContingencyBlockStore>]> = [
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

async function setup(makeStore: () => Promise<FiscalStore & ContingencyBlockStore>) {
  const store = await makeStore();
  const fake = fakeIssuer();
  const objects = new Map<string, string>();
  const saleFor: string[] = [];
  const clock = { at: Date.parse("2026-11-20T15:30:00.000Z") };
  let id = 0;
  const service = createFiscalDocuments({
    store,
    issuer: fake.issuer,
    signing: createSigningIdentities({ cipher }),
    cipher,
    readCertificate: async () => ({ expiresAt: "2027-03-01T00:00:00.000Z" }),
    storage: { put: async (key, body) => void objects.set(key, body), get: async (key) => objects.get(key) ?? null },
    sales: {
      saleFor: async ({ subjectId }) => {
        saleFor.push(subjectId);
        return draftOf(SALE);
      },
    },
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
  await service.saveProfile("owner-1", {
    cnpj: SALE.issuer.cnpj, stateRegistration: SALE.issuer.stateRegistration, municipalRegistration: null, cnae: null,
    legalName: SALE.issuer.legalName, tradeName: null, taxRegime: "SIMPLES", regime: "SIMPLES", regimeEffectiveFrom: "2026-01-01",
    restaurantRegime: true, address: SALE.issuer.address, environment: "homologacao", documentPolicy: "ISSUED_HERE",
    signingIdentity: "STORE_CERTIFICATE", cscId: "000001", cscToken: "TESTCSC0123456789ABCDEF0123456789", consentRecordedAt: null,
  });
  await service.uploadCertificate("owner-1", { pfxBase64: "A".repeat(120), password: "pfx-password" });
  await service.createIssuingPoint("owner-1", {
    id: "register-1", model: "NFCE", onlineSeries: 1, contingencySeries: 2, firstOnlineNumber: 1201, firstContingencyNumber: 1,
  });
  const later = (ms: number) => void (clock.at += ms);
  // The service is the package's ContingencyBlockSource.
  const source: ContingencyBlockSource = service;
  void source;
  return { service, store, objects, saleFor, later, ...fake };
}

const refusedAs = async (promise: Promise<unknown>, code: string) => {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(FiscalDocumentError);
  expect((error as FiscalDocumentError).code).toBe(code);
};

describe.each(STORES)("contingency blocks on the %s store", (_name, makeStore) => {
  it("draws a block from the point's contingency counter, the one the server's own contingency draws from", async () => {
    const { service } = await setup(makeStore);
    const first = await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a" });
    expect(first).toMatchObject({ series: 2, from: 1, to: 50, holder: "station-a", fate: "OPEN", usedUpTo: null, issuingPointId: "register-1" });
    const offline = await service.issueOffline({ ownerId: "owner-1", subjectId: "order-server", issuingPointId: "register-1" });
    expect(offline).toMatchObject({ seriesKind: "CONTINGENCY", series: 2, number: 51 });
    const second = await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-b", size: 10 });
    expect(second).toMatchObject({ from: 52, to: 61 });
    expect((await service.listBlocks({ ownerId: "owner-1", holder: "station-a" })).map((b) => b.id)).toEqual([first.id]);
  });

  it("refuses a block size out of range and a point with no contingency series", async () => {
    const { service } = await setup(makeStore);
    await refusedAs(service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a", size: 0 }), "INVALID_INPUT");
    await refusedAs(service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: " " }), "INVALID_INPUT");
    await service.createIssuingPoint("owner-1", {
      id: "web", model: "NFCE", onlineSeries: 7, contingencySeries: null, firstOnlineNumber: 1, firstContingencyNumber: 1,
    });
    await refusedAs(service.reserveBlock({ ownerId: "owner-1", issuingPointId: "web", holder: "station-a" }), "INVALID_INPUT");
  });

  it("records a station-signed note as the subject's CONTINGENCY document, read from its XML, due now; a replay records nothing", async () => {
    const { service, store, objects } = await setup(makeStore);
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a" });
    const note = stationNote(3);
    const document = await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: note.xml, holder: "station-a" });
    expect(document).toMatchObject({
      status: "CONTINGENCY", seriesKind: "CONTINGENCY", series: 2, number: 3, keyCode: "48213907", accessKey: note.key,
      issuedAt: "2026-11-20T12:30:00-03:00", contingency: { since: "2026-11-20T12:10:00-03:00", reason: "SEFAZ unreachable from the store" },
      nextAttemptAt: "2026-11-20T15:30:00.000Z", numberVoid: null, issuingPointId: "register-1",
    });
    expect(document.totals.totalCents).toBe(Math.round(Number(/<vNF>([\d.]+)<\/vNF>/.exec(note.xml)?.[1]) * 100));
    expect(objects.get(document.xmlKey ?? "")).toBe(note.xml);
    const again = await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: note.xml, holder: "station-a" });
    expect(again.id).toBe(document.id);
    expect((await store.listEvents(document.id)).map((e) => e.kind)).toEqual(["SIGN_OFFLINE"]);
    expect(await service.listBySubject("owner-1", "order-1", "NFCE")).toHaveLength(1);
  });

  it("refuses a note outside the holder's block, of another holder, or recorded for another subject", async () => {
    const { service } = await setup(makeStore);
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a", size: 10 });
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-b", size: 10 });
    const record = (number: number, holder: string, subjectId = `order-${number}`) =>
      service.recordSigned({ ownerId: "owner-1", subjectId, signedXml: stationNote(number).xml, holder });
    await refusedAs(record(12, "station-a"), "CONTINGENCY_XML_REFUSED");
    await refusedAs(record(40, "station-a"), "CONTINGENCY_XML_REFUSED");
    await record(2, "station-a");
    await refusedAs(record(2, "station-a", "order-other"), "CONTINGENCY_XML_REFUSED");
    // The same number under another cNF: another key for a number already recorded.
    await refusedAs(
      service.recordSigned({ ownerId: "owner-1", subjectId: "order-x", signedXml: stationNote(2, { keyCode: "11112222" }).xml, holder: "station-a" }),
      "CONTINGENCY_XML_REFUSED",
    );
  });

  it("refuses a note of another CNPJ, an online or model 55 note, and a key whose check digit or fields are wrong", async () => {
    const { service } = await setup(makeStore);
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a" });
    const refused = (mutate: (xml: string) => string) =>
      refusedAs(service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: stationNote(3, { mutate }).xml, holder: "station-a" }), "CONTINGENCY_XML_REFUSED");
    await refused((xml) => xml.replace("<tpEmis>9</tpEmis>", "<tpEmis>1</tpEmis>"));
    await refused((xml) => xml.replace("<mod>65</mod>", "<mod>55</mod>"));
    await refused((xml) => xml.replace(/<cDV>(\d)<\/cDV>/, (_, d: string) => `<cDV>${(Number(d) + 1) % 10}</cDV>`));
    await refused((xml) => xml.replace("<nNF>3</nNF>", "<nNF>4</nNF>"));
    await refused((xml) => xml.replace("<tpAmb>2</tpAmb>", "<tpAmb>1</tpAmb>"));
    await refused((xml) => xml.replace(/<Signature[\s\S]*<\/Signature>/, ""));
    const other = stationNote(3);
    await refusedAs(
      service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: other.xml.split(SALE.issuer.cnpj).join("99888777000166"), holder: "station-a" }),
      "CONTINGENCY_XML_REFUSED",
    );
    expect(await service.listBySubject("owner-1", "order-1", "NFCE")).toEqual([]);
  });

  describe("a sale handed in as a function (FUT-7112)", () => {
    /** A sale the host computes only when asked, counting the calls. */
    function lazySale(description = "Built on demand") {
      const calls: number[] = [];
      const draft = draftOf(SALE);
      const built: SaleDraft = { ...draft, lines: draft.lines.map((line, index) => (index === 0 ? { ...line, description } : line)) };
      const sale = async () => {
        calls.push(calls.length + 1);
        return built;
      };
      return { sale, calls, built };
    }

    it("never builds the sale of a refused note", async () => {
      const { service, saleFor } = await setup(makeStore);
      await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a", size: 10 });
      const { sale, calls } = lazySale();
      const record = (signedXml: string, holder = "station-a") => service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml, holder, sale });
      // Outside the holder's block, another holder's block, another CNPJ, a broken XML.
      await refusedAs(record(stationNote(12).xml), "CONTINGENCY_XML_REFUSED");
      await refusedAs(record(stationNote(3).xml, "station-b"), "CONTINGENCY_XML_REFUSED");
      await refusedAs(record(stationNote(3).xml.split(SALE.issuer.cnpj).join("99888777000166")), "CONTINGENCY_XML_REFUSED");
      await refusedAs(record(stationNote(3, { mutate: (xml) => xml.replace("<mod>65</mod>", "<mod>55</mod>") }).xml), "CONTINGENCY_XML_REFUSED");
      // A note recorded for another subject already.
      await service.recordSigned({ ownerId: "owner-1", subjectId: "order-2", signedXml: stationNote(2).xml, holder: "station-a" });
      await refusedAs(record(stationNote(2).xml), "CONTINGENCY_XML_REFUSED");
      expect(calls).toEqual([]);
      expect(saleFor).toEqual(["order-2"]);
    });

    it("never builds the sale of a number recorded under another key, refused as the insert refuses it", async () => {
      const { service } = await setup(makeStore);
      await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a" });
      await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: stationNote(3).xml, holder: "station-a", sale: draftOf(SALE) });
      const { sale, calls } = lazySale();
      const error = await service
        .recordSigned({ ownerId: "owner-1", subjectId: "order-2", signedXml: stationNote(3, { keyCode: "11112222" }).xml, holder: "station-a", sale })
        .then(() => null, (e: unknown) => e);
      expect(error).toBeInstanceOf(FiscalDocumentError);
      expect((error as FiscalDocumentError).code).toBe("CONTINGENCY_XML_REFUSED");
      expect((error as FiscalDocumentError).message).toBe("[fiscal/documents] CONTINGENCY_XML_REFUSED: number 3 of series 2 is recorded under another key.");
      expect(calls).toEqual([]);
      expect(await service.listBySubject("owner-1", "order-2", "NFCE")).toEqual([]);
    });

    it("never builds the sale of a replayed note", async () => {
      const { service, saleFor } = await setup(makeStore);
      await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a" });
      const note = stationNote(3);
      const first = await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: note.xml, holder: "station-a", sale: draftOf(SALE) });
      const { sale, calls } = lazySale();
      const again = await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: note.xml, holder: "station-a", sale });
      expect(again.id).toBe(first.id);
      expect(calls).toEqual([]);
      expect(saleFor).toEqual([]);
    });

    it("builds the sale of an accepted note exactly once and records it, never asking the SaleSource", async () => {
      const { service, saleFor } = await setup(makeStore);
      await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a" });
      const { sale, calls } = lazySale("Built on demand");
      const recorded = await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: stationNote(3).xml, holder: "station-a", sale });
      expect(calls).toEqual([1]);
      expect(saleFor).toEqual([]);
      expect(recorded).toMatchObject({ status: "CONTINGENCY", number: 3 });
      const stored = await service.getDocument("owner-1", recorded.id);
      expect(stored.sale.lines[0]?.description).toBe("Built on demand");
    });

    it("still takes the sale as a value", async () => {
      const { service, saleFor } = await setup(makeStore);
      await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a" });
      const { built } = lazySale("Handed in as a value");
      const recorded = await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: stationNote(3).xml, holder: "station-a", sale: built });
      expect(saleFor).toEqual([]);
      expect((await service.getDocument("owner-1", recorded.id)).sale.lines[0]?.description).toBe("Handed in as a value");
    });
  });

  it("transmits a station note from its own XML, authorised under the same key, never re-signed (S2)", async () => {
    const { service, transmitted, signed } = await setup(makeStore);
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a" });
    const note = stationNote(1);
    const recorded = await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: note.xml, holder: "station-a" });
    const report = await service.transmitContingency(10);
    expect(report.advanced).toEqual([{ documentId: recorded.id, status: "AUTHORIZED" }]);
    expect(transmitted.map((call) => call.signedXml)).toEqual([note.xml]);
    expect(signed).toEqual([]);
    expect(await service.getDocument("owner-1", recorded.id)).toMatchObject({ status: "AUTHORIZED", accessKey: note.key });
  });

  it("keeps a rejected station note live with its number, for the store to correct and resend", async () => {
    const { service, script } = await setup(makeStore);
    script.transmit = "reject";
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a" });
    const recorded = await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: stationNote(1).xml, holder: "station-a" });
    await service.transmitContingency(10);
    expect(await service.getDocument("owner-1", recorded.id)).toMatchObject({ status: "REJECTED", numberVoid: null, statusCode: "225" });
    // Still the sale's live note: issuing again answers it, nothing new is numbered.
    expect((await service.issue({ ownerId: "owner-1", subjectId: "order-1", issuingPointId: "register-1", model: "NFCE" })).id).toBe(recorded.id);
  });

  it("never counts a given-up station note as a gap, nor voids its number (FUT-9466)", async () => {
    const { service, script, inutilized, later } = await setup(makeStore);
    script.transmit = "reject";
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a", size: 10 });
    const first = await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: stationNote(1).xml, holder: "station-a" });
    await service.recordSigned({ ownerId: "owner-1", subjectId: "order-2", signedXml: stationNote(2).xml, holder: "station-a" });
    await service.transmitContingency(10);
    const abandoned = await service.giveUpContingency({ ownerId: "owner-1", documentId: first.id });
    expect(abandoned).toMatchObject({ status: "ABANDONED", numberVoid: null });
    later(60_000);
    const before = new Date(Date.parse("2026-11-20T15:31:00.000Z")).toISOString();
    expect(await service.listKnownGaps({ before })).toEqual([]);
    expect((await service.voidKnownGaps({ before })).failures).toEqual([]);
    await service.sweep(10);
    expect(inutilized).toEqual([]);
    expect(await service.getDocument("owner-1", first.id)).toMatchObject({ status: "ABANDONED", numberVoid: null });
  });

  it("voids the known gaps once: below the highest handed in, and the rest of a block its holder closed", async () => {
    const { service, inutilized, later } = await setup(makeStore);
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a", size: 10 });
    for (const number of [1, 2, 4]) {
      await service.recordSigned({ ownerId: "owner-1", subjectId: `order-${number}`, signedXml: stationNote(number).xml, holder: "station-a" });
    }
    later(60_000);
    const before = new Date(Date.parse("2026-11-20T15:31:00.000Z")).toISOString();
    expect((await service.listKnownGaps({ before })).map(({ from, to }) => [from, to])).toEqual([[3, 3]]);
    expect(await service.listUnknownRanges({})).toEqual([]);
    const closed = await service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from: 1, sequenceUsed: 6 });
    expect(closed).toMatchObject({ fate: "CLOSED", usedUpTo: 6 });
    expect((await service.listKnownGaps({ before })).map(({ from, to }) => [from, to])).toEqual([[3, 3], [7, 10]]);
    expect((await service.listUnknownRanges({ ownerId: "owner-1" })).map(({ from, to }) => [from, to])).toEqual([[5, 6]]);

    const report = await service.voidKnownGaps({ before });
    expect(report.failures).toEqual([]);
    expect(inutilized.map(({ series, from, to, year, cnpj, model }) => ({ series, from, to, year, cnpj, model }))).toEqual([
      { series: 2, from: 3, to: 3, year: 2026, cnpj: SALE.issuer.cnpj, model: "NFCE" },
      { series: 2, from: 7, to: 10, year: 2026, cnpj: SALE.issuer.cnpj, model: "NFCE" },
    ]);
    await service.voidKnownGaps({ before });
    expect(inutilized).toHaveLength(2);

    // The signed-but-late numbers arrive: nothing is left, the block is settled and read no more.
    for (const number of [5, 6]) {
      await service.recordSigned({ ownerId: "owner-1", subjectId: `order-${number}`, signedXml: stationNote(number).xml, holder: "station-a" });
    }
    await service.voidKnownGaps({ before });
    expect((await service.listBlocks({ ownerId: "owner-1" }))[0]?.settledAt).not.toBeNull();
    expect(inutilized).toHaveLength(2);
  });

  it("never voids what a lost install may have signed, and leaves a block reserved after `before` alone", async () => {
    const { service, inutilized, script } = await setup(makeStore);
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "install-1", size: 10 });
    await service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: stationNote(1).xml, holder: "install-1" });
    await service.recordSigned({ ownerId: "owner-1", subjectId: "order-3", signedXml: stationNote(3).xml, holder: "install-1" });
    expect(await service.abandonBlocks({ ownerId: "owner-1", holder: "install-1" })).toHaveLength(1);
    expect((await service.listUnknownRanges({})).map(({ from, to }) => [from, to])).toEqual([[4, 10]]);
    script.inutilize = "fail";
    const failed = await service.voidKnownGaps({ before: "2026-11-21T00:00:00.000Z" });
    expect(failed.failures.map(({ from, to }) => [from, to])).toEqual([[2, 2]]);
    script.inutilize = "ok";
    await service.voidKnownGaps({ before: "2026-11-21T00:00:00.000Z" });
    expect(inutilized.map(({ from, to }) => [from, to])).toEqual([[2, 2], [2, 2]]);
    expect(await service.voidKnownGaps({ before: "2026-11-20T00:00:00.000Z" })).toEqual({ voided: [], failures: [] });
    // The lost install's own late upload is still its note.
    await service.recordSigned({ ownerId: "owner-1", subjectId: "order-5", signedXml: stationNote(5).xml, holder: "install-1" });
    expect((await service.listUnknownRanges({})).map(({ from, to }) => [from, to])).toEqual([[6, 10]]);
  });

  it("refuses a late note on a number voided at SEFAZ already: record 2, void, then record 1 is refused and records nothing", async () => {
    const { service, inutilized, objects } = await setup(makeStore);
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a", size: 10 });
    await service.recordSigned({ ownerId: "owner-1", subjectId: "order-2", signedXml: stationNote(2).xml, holder: "station-a" });
    await service.voidKnownGaps({ before: "2026-11-21T00:00:00.000Z" });
    expect(inutilized.map(({ from, to }) => [from, to])).toEqual([[1, 1]]);
    const late = stationNote(1);
    await refusedAs(service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: late.xml, holder: "station-a" }), "CONTINGENCY_XML_REFUSED");
    expect(await service.listBySubject("owner-1", "order-1", "NFCE")).toEqual([]);
    expect([...objects.keys()].some((key) => key.includes(late.key))).toBe(false);
    expect((await service.listBlocks({ ownerId: "owner-1" }))[0]?.documented).toEqual([2]);
  });

  it("refuses a note whose total or buyer is not the booked sale's, and records nothing", async () => {
    const { service } = await setup(makeStore);
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a" });
    const refused = (mutate: (xml: string) => string) =>
      refusedAs(service.recordSigned({ ownerId: "owner-1", subjectId: "order-1", signedXml: stationNote(3, { mutate }).xml, holder: "station-a" }), "CONTINGENCY_XML_REFUSED");
    await refused((xml) => xml.replace("<vNF>50.90</vNF>", "<vNF>49.90</vNF>"));
    await refused((xml) => xml.replace("</emit>", "</emit><dest><CPF>12345678909</CPF></dest>"));
    expect(await service.listBySubject("owner-1", "order-1", "NFCE")).toEqual([]);
  });

  it("reads every page of blocks: a gap behind more never-settling blocks than one page holds is still voided and flagged", async () => {
    const { service, store, inutilized } = await setup(makeStore);
    const pages: Array<{ after?: unknown }> = [];
    const list = store.listContingencyBlocks.bind(store);
    // A store that answers at most 2 blocks a page, as a full page of 1000 would.
    (store as { listContingencyBlocks: ContingencyBlockStore["listContingencyBlocks"] }).listContingencyBlocks = (input) => {
      pages.push({ after: input.after });
      return list({ ...input, limit: Math.min(input.limit, 2) });
    };
    for (let block = 0; block < 5; block += 1) {
      await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a", size: 2 });
    }
    // Blocks 1-8 stay OPEN with nothing handed in (never settled); the fifth block's 9 is a known gap.
    await service.recordSigned({ ownerId: "owner-1", subjectId: "order-10", signedXml: stationNote(10).xml, holder: "station-a" });
    const before = "2026-11-21T00:00:00.000Z";
    expect((await service.listKnownGaps({ before })).map(({ from, to }) => [from, to])).toEqual([[9, 9]]);
    pages.length = 0;
    const report = await service.voidKnownGaps({ before });
    expect(report.voided.map(({ from, to }) => [from, to])).toEqual([[9, 9]]);
    expect(inutilized.map(({ from, to }) => [from, to])).toEqual([[9, 9]]);
    expect(pages.length).toBeGreaterThanOrEqual(3);
    expect(pages.filter((page) => page.after !== undefined).length).toBeGreaterThanOrEqual(2);
    await service.abandonBlocks({ ownerId: "owner-1", holder: "station-a" });
    expect((await service.listUnknownRanges({})).map(({ from, to }) => [from, to])).toEqual([[1, 2], [3, 4], [5, 6], [7, 8]]);
    expect(await service.listBlocks({ ownerId: "owner-1" })).toHaveLength(5);
  });

  it("refuses to close a block the holder does not hold, or with a count outside it", async () => {
    const { service } = await setup(makeStore);
    await service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a", size: 10 });
    await refusedAs(service.closeBlock({ ownerId: "owner-1", holder: "station-b", series: 2, from: 1, sequenceUsed: 3 }), "NOT_FOUND");
    await refusedAs(service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from: 1, sequenceUsed: 11 }), "INVALID_INPUT");
    await service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from: 1, sequenceUsed: 0 });
    // Closing again with the same count answers the block; another count is refused.
    await service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from: 1, sequenceUsed: 0 });
    await refusedAs(service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from: 1, sequenceUsed: 4 }), "TRANSITION_REFUSED");
  });
});

describe.each(STORES)("a block its holder gave up, on the %s store", (_name, makeStore) => {
  type Setup = Awaited<ReturnType<typeof setup>>;
  const reserve = ({ service }: Setup, holder: string) =>
    service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder, size: 10 });
  const record = ({ service }: Setup, holder: string, ...numbers: number[]) =>
    Promise.all(numbers.map((n) => service.recordSigned({ ownerId: "owner-1", subjectId: `order-${n}`, signedXml: stationNote(n).xml, holder })));
  const release = ({ service }: Setup, blockId: string, sequenceUsed: number, nothingToCome?: boolean) =>
    service.releaseBlock({ ownerId: "owner-1", holder: "station-a", blockId, sequenceUsed, ...(nothingToCome === undefined ? {} : { nothingToCome }) });
  const stored = async ({ service }: Setup, id: string) => (await service.listBlocks({ ownerId: "owner-1" })).find((block) => block.id === id);
  const ranges = (gaps: ReadonlyArray<{ from: number; to: number }>) => gaps.map(({ from, to }) => [from, to]);

  it("closes at the number used, answers a repeat with the same block, and takes `from - 1` as none used", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    const first = await release(shop, block.id, 4);
    expect(first).toMatchObject({ id: block.id, fate: "CLOSED", usedUpTo: 4, closedAt: "2026-11-20T15:30:00.000Z" });
    shop.later(60_000);
    expect(await release(shop, block.id, 4)).toMatchObject({ fate: "CLOSED", usedUpTo: 4, closedAt: first.closedAt });
    const unused = await reserve(shop, "station-a");
    expect(await release(shop, unused.id, unused.from - 1)).toMatchObject({ fate: "CLOSED", usedUpTo: unused.from - 1 });
  });

  it("refuses a number outside the block, another holder or owner, and an unknown block, changing nothing", async () => {
    const shop = await setup(makeStore);
    await reserve(shop, "station-b");
    const block = await reserve(shop, "station-a");
    for (const used of [block.from - 2, block.to + 1, 12.5, Number.NaN]) await refusedAs(release(shop, block.id, used), "INVALID_INPUT");
    const input = { ownerId: "owner-1", holder: "station-a", blockId: block.id, sequenceUsed: block.from };
    await refusedAs(shop.service.releaseBlock({ ...input, holder: "station-b" }), "NOT_FOUND");
    await refusedAs(shop.service.releaseBlock({ ...input, ownerId: "owner-2" }), "NOT_FOUND");
    await refusedAs(shop.service.releaseBlock({ ...input, blockId: "no-such-block" }), "NOT_FOUND");
    expect(await stored(shop, block.id)).toMatchObject({ fate: "OPEN", usedUpTo: null });
  });

  it("keeps what was signed and not handed in as still to come, until the holder says nothing is", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    await record(shop, "station-a", 1, 2);
    await release(shop, block.id, 4);
    expect(ranges(await shop.service.listUnknownRanges({ ownerId: "owner-1" }))).toEqual([[3, 4]]);
    // A lower number alone takes nothing back: 4 may still be on paper.
    await refusedAs(release(shop, block.id, 3), "TRANSITION_REFUSED");
    expect(await stored(shop, block.id)).toMatchObject({ usedUpTo: 4 });
    // The last numbers were spent on notes no document will come for: the block closes at the highest recorded.
    expect(await release(shop, block.id, 4, true)).toMatchObject({ fate: "CLOSED", usedUpTo: 2 });
    expect(await shop.service.listUnknownRanges({ ownerId: "owner-1" })).toEqual([]);
    expect(await release(shop, block.id, 4, true)).toMatchObject({ usedUpTo: 2 });
  });

  it("counts a number recorded above the one the holder says it used", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    await record(shop, "station-a", 1, 2, 3);
    expect(await release(shop, block.id, 1)).toMatchObject({ fate: "CLOSED", usedUpTo: 3 });
  });

  it("raises an earlier close the holder signed past, and refuses once a number in between was voided", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    const close = (from: number) => shop.service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from, sequenceUsed: from });
    await close(block.from);
    expect(await release(shop, block.id, 3)).toMatchObject({ fate: "CLOSED", usedUpTo: 3 });
    expect(ranges(await shop.service.listUnknownRanges({ ownerId: "owner-1" }))).toEqual([[1, 3]]);
    const voided = await reserve(shop, "station-a");
    await close(voided.from);
    await shop.service.voidKnownGaps({ before: "2026-11-21T00:00:00.000Z" });
    await refusedAs(release(shop, voided.id, voided.from + 2), "TRANSITION_REFUSED");
    expect(await stored(shop, voided.id)).toMatchObject({ usedUpTo: voided.from });
  });

  it("CONFLICT when the numbers were voided after the release read the block", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    await release(shop, block.id, 1);
    const close = shop.store.closeContingencyBlock.bind(shop.store);
    (shop.store as { closeContingencyBlock: typeof close }).closeContingencyBlock = async (input) => {
      await shop.service.voidKnownGaps({ ownerId: "owner-1", blockId: block.id });
      return close(input);
    };
    await refusedAs(release(shop, block.id, 3), "CONFLICT");
    expect(await stored(shop, block.id)).toMatchObject({ usedUpTo: 1 });
  });

  it("refuses to release an abandoned block", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    await shop.service.abandonBlocks({ ownerId: "owner-1", holder: "station-a" });
    await refusedAs(release(shop, block.id, 0, true), "TRANSITION_REFUSED");
    expect(await stored(shop, block.id)).toMatchObject({ fate: "ABANDONED", usedUpTo: null });
  });

  it("answers the block when the same release won the write, and CONFLICT when another did", async () => {
    const shop = await setup(makeStore);
    const close = shop.store.closeContingencyBlock.bind(shop.store);
    const racing = (usedUpTo: number) => {
      (shop.store as { closeContingencyBlock: typeof close }).closeContingencyBlock = async (input) => {
        await close({ ...input, usedUpTo });
        return close(input);
      };
    };
    const same = await reserve(shop, "station-a");
    racing(4);
    expect(await release(shop, same.id, 4)).toMatchObject({ fate: "CLOSED", usedUpTo: 4 });
    const other = await reserve(shop, "station-a");
    racing(other.from + 1);
    await refusedAs(release(shop, other.id, other.from + 3), "CONFLICT");
  });

  it("voids the known gaps of that block now, none of the owner's other blocks', and settles it", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    const other = await reserve(shop, "station-b");
    await record(shop, "station-a", 1, 3);
    await record(shop, "station-b", other.from + 1);
    await release(shop, block.id, 3);
    const report = await shop.service.voidKnownGaps({ ownerId: "owner-1", blockId: block.id });
    expect(report.failures).toEqual([]);
    expect(ranges(report.voided)).toEqual([[2, 2], [4, 10]]);
    expect(ranges(shop.inutilized)).toEqual([[2, 2], [4, 10]]);
    expect((await stored(shop, block.id))?.settledAt).not.toBeNull();
    expect(await stored(shop, other.id)).toMatchObject({ fate: "OPEN", voided: [], settledAt: null });
    expect(await shop.service.voidKnownGaps({ ownerId: "owner-1", blockId: block.id })).toEqual({ voided: [], failures: [] });
    expect(shop.inutilized).toHaveLength(2);
  });

  it("voids nothing still to come, and reports what SEFAZ did not void so that the same call tries it again", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    await release(shop, block.id, 2);
    shop.script.inutilize = "fail";
    const now = () => shop.service.voidKnownGaps({ ownerId: "owner-1", blockId: block.id });
    expect(ranges((await now()).failures)).toEqual([[3, 10]]);
    shop.script.inutilize = "ok";
    expect(ranges((await now()).voided)).toEqual([[3, 10]]);
    expect(await stored(shop, block.id)).toMatchObject({ voided: [{ from: 3, to: 10 }], settledAt: null });
    expect(ranges(await shop.service.listUnknownRanges({ ownerId: "owner-1" }))).toEqual([[1, 2]]);
  });

  it("voids now only a CLOSED block of that owner, and never every block for want of a filter", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    await record(shop, "station-a", 2);
    const now = (input: unknown) => shop.service.voidKnownGaps(input as { ownerId: string; blockId: string });
    await refusedAs(now({ ownerId: "owner-1", blockId: block.id }), "TRANSITION_REFUSED");
    await refusedAs(now({ ownerId: "owner-2", blockId: block.id }), "NOT_FOUND");
    await refusedAs(now({ ownerId: "owner-1", blockId: undefined }), "INVALID_INPUT");
    await refusedAs(now({ blockId: block.id }), "INVALID_INPUT");
    await refusedAs(now({}), "INVALID_INPUT");
    await shop.service.abandonBlocks({ ownerId: "owner-1", holder: "station-a" });
    await refusedAs(now({ ownerId: "owner-1", blockId: block.id }), "TRANSITION_REFUSED");
    expect(shop.inutilized).toEqual([]);
  });

  it("stamps when the holder gave the block up, once, on a block closed before as well, even settled", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    expect(await stored(shop, block.id)).toMatchObject({ releasedAt: null, lostConfirmedBy: null, lostConfirmedAt: null });
    const close = (from: number, sequenceUsed: number) => shop.service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from, sequenceUsed });
    await close(1, 1);
    expect(await stored(shop, block.id)).toMatchObject({ fate: "CLOSED", releasedAt: null });
    shop.later(60_000);
    const releasedAt = "2026-11-20T15:31:00.000Z";
    const kept = { usedUpTo: 1, closedAt: "2026-11-20T15:30:00.000Z", releasedAt };
    expect(await release(shop, block.id, 1)).toMatchObject(kept);
    expect(await stored(shop, block.id)).toMatchObject(kept);
    shop.later(60_000);
    // A repeat, and a correction of the number, keep the first moment.
    expect(await release(shop, block.id, 1)).toMatchObject(kept);
    expect(await release(shop, block.id, 3)).toMatchObject({ usedUpTo: 3, releasedAt });
    expect(await stored(shop, block.id)).toMatchObject({ usedUpTo: 3, releasedAt });

    const settled = await reserve(shop, "station-a");
    await close(settled.from, settled.from - 1);
    await shop.service.voidKnownGaps({ before: "2026-11-21T00:00:00.000Z" });
    const before = await stored(shop, settled.id);
    expect(before?.settledAt).not.toBeNull();
    await release(shop, settled.id, settled.from - 1);
    expect(await stored(shop, settled.id)).toEqual({ ...before, releasedAt: "2026-11-20T15:32:00.000Z" });
  });

  it("releases a block closed below the highest number recorded since, without moving the number its holder said", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    await shop.service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from: 1, sequenceUsed: 1 });
    await record(shop, "station-a", 1, 2);
    expect(await release(shop, block.id, 2)).toMatchObject({ fate: "CLOSED", releasedAt: "2026-11-20T15:30:00.000Z" });
    expect(ranges((await shop.service.voidKnownGaps({ ownerId: "owner-1", blockId: block.id })).voided)).toEqual([[3, 10]]);
  });

  it("does not void at once a block only closed: its holder may still sign on it", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    await shop.service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from: 1, sequenceUsed: 1 });
    const now = () => shop.service.voidKnownGaps({ ownerId: "owner-1", blockId: block.id });
    await refusedAs(now(), "TRANSITION_REFUSED");
    expect(shop.inutilized).toEqual([]);
    await release(shop, block.id, 1);
    expect(ranges((await now()).voided)).toEqual([[2, 10]]);
  });

  it("keeps the higher number when two releases overlap: the one that read first is a conflict", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    await release(shop, block.id, 1);
    const close = shop.store.closeContingencyBlock.bind(shop.store);
    let overtaken = false;
    (shop.store as { closeContingencyBlock: typeof close }).closeContingencyBlock = async (input) => {
      if (!overtaken) {
        overtaken = true;
        await release(shop, block.id, 5);
      }
      return close(input);
    };
    await refusedAs(release(shop, block.id, 3), "CONFLICT");
    expect(await stored(shop, block.id)).toMatchObject({ usedUpTo: 5 });
  });

  it("lists the released blocks with numbers still to void, whenever reserved, until they are voided", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    const closed = await reserve(shop, "station-b");
    await shop.service.closeBlock({ ownerId: "owner-1", holder: "station-b", series: 2, from: closed.from, sequenceUsed: closed.from });
    const owed = (ownerId?: string) => shop.service.listKnownGaps({ released: true, ...(ownerId === undefined ? {} : { ownerId }) });
    expect(await owed()).toEqual([]);
    await release(shop, block.id, 2);
    expect(await owed()).toMatchObject([{ blockId: block.id, ownerId: "owner-1", from: 3, to: 10 }]);
    expect(await owed("owner-1")).toHaveLength(1);
    expect(await owed("owner-2")).toEqual([]);
    // The monthly question is answered as before: every unsettled block, released or not.
    expect((await shop.service.listKnownGaps({ before: "2026-11-21T00:00:00.000Z" })).map((gap) => gap.blockId)).toEqual([block.id, closed.id]);
    await shop.service.voidKnownGaps({ ownerId: "owner-1", blockId: block.id });
    expect(await owed()).toEqual([]);
  });

  it("voids no number the holder turned out to have used after the pass read the block", async () => {
    const shop = await setup(makeStore);
    const block = await reserve(shop, "station-a");
    await shop.service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from: 1, sequenceUsed: 1 });
    const list = shop.store.listContingencyBlocks.bind(shop.store);
    let raised = false;
    (shop.store as { listContingencyBlocks: typeof list }).listContingencyBlocks = async (input) => {
      const page = await list(input);
      if (!raised) {
        raised = true;
        await release(shop, block.id, 3);
      }
      return page;
    };
    const before = "2026-11-21T00:00:00.000Z";
    expect(await shop.service.voidKnownGaps({ before })).toEqual({ voided: [], failures: [] });
    expect(shop.inutilized).toEqual([]);
    expect(await stored(shop, block.id)).toMatchObject({ usedUpTo: 3, settledAt: null });
    expect(ranges((await shop.service.voidKnownGaps({ before })).voided)).toEqual([[4, 10]]);
  });
});

describe.each(STORES)("a block whose computer is gone, on the %s store", (_name, makeStore) => {
  const PERSON = "person-1";
  async function abandoned() {
    const shop = await setup(makeStore);
    const block = await shop.service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a", size: 10 });
    const record = (n: number) => shop.service.recordSigned({ ownerId: "owner-1", subjectId: `order-${n}`, signedXml: stationNote(n).xml, holder: "station-a" });
    await record(2);
    const confirm = (confirmedBy: unknown = PERSON, blockId = block.id, ownerId = "owner-1") =>
      shop.service.confirmBlockLost({ ownerId, blockId, confirmedBy: confirmedBy as string });
    const stored = async () => (await shop.service.listBlocks({ ownerId: "owner-1" }))[0];
    const unknown = async () => (await shop.service.listUnknownRanges({ ownerId: "owner-1" })).map(({ from, to }) => [from, to]);
    return { ...shop, block, record, confirm, stored, unknown };
  }
  const abandon = ({ service }: Awaited<ReturnType<typeof abandoned>>) => service.abandonBlocks({ ownerId: "owner-1", holder: "station-a" });

  it("records who confirmed it and when, once, voids nothing and keeps the unknown numbers flagged", async () => {
    const shop = await abandoned();
    await abandon(shop);
    shop.later(60_000);
    const first = { fate: "ABANDONED", lostConfirmedBy: PERSON, lostConfirmedAt: "2026-11-20T15:31:00.000Z", usedUpTo: null, settledAt: null };
    expect(await shop.confirm()).toMatchObject({ id: shop.block.id, ...first });
    expect(await shop.stored()).toMatchObject(first);
    shop.later(60_000);
    expect(await shop.confirm("person-2")).toMatchObject(first);
    expect(await shop.stored()).toMatchObject(first);
    expect(shop.inutilized).toEqual([]);
    expect(await shop.unknown()).toEqual([[3, 10]]);
    // The monthly pass still voids only what is known unused, never what may be on paper.
    await shop.service.voidKnownGaps({ before: "2026-11-21T00:00:00.000Z" });
    expect(shop.inutilized.map(({ from, to }) => [from, to])).toEqual([[1, 1]]);
    expect(await shop.unknown()).toEqual([[3, 10]]);
  });

  it("is refused with no person, for a block of another owner, for an OPEN one, and for one with nothing unknown, changing nothing", async () => {
    const shop = await abandoned();
    await refusedAs(shop.confirm(), "TRANSITION_REFUSED");
    await shop.service.releaseBlock({ ownerId: "owner-1", holder: "station-a", blockId: shop.block.id, sequenceUsed: 2 });
    await refusedAs(shop.confirm(), "TRANSITION_REFUSED");
    const next = await shop.service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "station-a", size: 10 });
    await abandon(shop);
    for (const nobody of [undefined, null, "", "  ", 7, "p".repeat(201)]) await refusedAs(shop.confirm(nobody ?? null, next.id), "INVALID_INPUT");
    await refusedAs(shop.confirm(PERSON, next.id, "owner-2"), "NOT_FOUND");
    await refusedAs(shop.confirm(PERSON, "no-such-block"), "NOT_FOUND");
    for (const block of await shop.service.listBlocks({ ownerId: "owner-1" })) expect(block).toMatchObject({ lostConfirmedBy: null, lostConfirmedAt: null });
  });

  it("keeps the first person when two confirm at once", async () => {
    const shop = await abandoned();
    await abandon(shop);
    const write = shop.store.confirmContingencyBlockLost?.bind(shop.store);
    let overtaken = false;
    (shop.store as { confirmContingencyBlockLost: typeof write }).confirmContingencyBlockLost = async (input) => {
      if (!overtaken) {
        overtaken = true;
        // person-2 reads and writes between person-1's read and its write.
        await shop.confirm("person-2");
        shop.later(60_000);
      }
      return write?.(input) ?? false;
    };
    const first = { lostConfirmedBy: "person-2", lostConfirmedAt: "2026-11-20T15:30:00.000Z" };
    expect(await shop.confirm("person-1")).toMatchObject(first);
    expect(await shop.stored()).toMatchObject(first);
  });

  it("still takes a note when the computer comes back, and sends it", async () => {
    const shop = await abandoned();
    await abandon(shop);
    await shop.confirm();
    expect(await shop.record(5)).toMatchObject({ status: "CONTINGENCY", number: 5 });
    await shop.service.transmitContingency(10);
    expect(await shop.service.listBySubject("owner-1", "order-5", "NFCE")).toMatchObject([{ status: "AUTHORIZED", number: 5 }]);
    expect(await shop.unknown()).toEqual([[6, 10]]);
  });

  /** Closed by itself with numbers 3 to 5 signed and not handed in, then the computer is gone. */
  async function closedAndLost() {
    const shop = await abandoned();
    await shop.service.closeBlock({ ownerId: "owner-1", holder: "station-a", series: 2, from: shop.block.from, sequenceUsed: 5 });
    const release = (sequenceUsed: number, nothingToCome = false) =>
      shop.service.releaseBlock({ ownerId: "owner-1", holder: "station-a", blockId: shop.block.id, sequenceUsed, nothingToCome });
    return { ...shop, release };
  }
  const BY = { lostConfirmedBy: PERSON, lostConfirmedAt: "2026-11-20T15:30:00.000Z" };

  it("a CLOSED block: records the person, voids only what is known unused and keeps the rest flagged", async () => {
    const shop = await closedAndLost();
    expect(await abandon(shop)).toEqual([]);
    expect(await shop.confirm()).toMatchObject({ fate: "CLOSED", usedUpTo: 5, releasedAt: null, ...BY });
    shop.later(60_000);
    expect(await shop.confirm("person-2")).toMatchObject(BY);
    await shop.service.voidKnownGaps({ before: "2026-11-21T00:00:00.000Z" });
    expect(shop.inutilized.map(({ from, to }) => [from, to])).toEqual([[1, 1], [6, 10]]);
    expect(await shop.unknown()).toEqual([[3, 5]]);
    expect(await shop.stored()).toMatchObject({ settledAt: null, ...BY });
  });

  it("a CLOSED block with nothing unknown is refused, but a confirmed one whose notes all came still answers", async () => {
    const shop = await closedAndLost();
    await shop.confirm();
    for (const n of [3, 4, 5]) expect(await shop.record(n)).toMatchObject({ status: "CONTINGENCY", number: n });
    expect(await shop.unknown()).toEqual([]);
    expect(await shop.confirm("person-2")).toMatchObject(BY);
    const done = await closedAndLost();
    for (const n of [3, 4, 5]) await done.record(n);
    await refusedAs(done.confirm(), "TRANSITION_REFUSED");
    expect(await done.stored()).toMatchObject({ lostConfirmedBy: null, lostConfirmedAt: null });
  });

  it("a confirmation after a release: accepted while notes are still to come, refused when none is", async () => {
    const shop = await closedAndLost();
    await shop.release(5);
    expect(await shop.confirm()).toMatchObject({ releasedAt: "2026-11-20T15:30:00.000Z", ...BY });
    // The same release, repeated, is still answered.
    expect(await shop.release(5)).toMatchObject({ usedUpTo: 5, ...BY });
    const done = await closedAndLost();
    await done.release(5, true);
    await refusedAs(done.confirm(), "TRANSITION_REFUSED");
    expect(await done.stored()).toMatchObject({ usedUpTo: 2, lostConfirmedBy: null });
  });

  it("a release after a confirmation never makes an unknown number voidable", async () => {
    const shop = await closedAndLost();
    await shop.confirm();
    await refusedAs(shop.release(5, true), "TRANSITION_REFUSED");
    await refusedAs(shop.release(4), "TRANSITION_REFUSED");
    expect(await shop.stored()).toMatchObject({ usedUpTo: 5, releasedAt: null });
    // The holder may still say it used more: those numbers must not be voided either.
    expect(await shop.release(7)).toMatchObject({ usedUpTo: 7, ...BY });
    await shop.service.voidKnownGaps({ ownerId: "owner-1", blockId: shop.block.id });
    expect(shop.inutilized.map(({ from, to }) => [from, to])).toEqual([[1, 1], [8, 10]]);
    expect(await shop.unknown()).toEqual([[3, 7]]);
  });

  it("nothingToCome after a confirmation is taken once every note came", async () => {
    const shop = await closedAndLost();
    await shop.confirm();
    for (const n of [3, 4, 5]) await shop.record(n);
    expect(await shop.release(5, true)).toMatchObject({ usedUpTo: 5, releasedAt: "2026-11-20T15:30:00.000Z", ...BY });
  });

  it("a confirmation and a release that lowers the block, one overtaking the other: CONFLICT, and only the first stands", async () => {
    const shop = await closedAndLost();
    const close = shop.store.closeContingencyBlock.bind(shop.store);
    (shop.store as { closeContingencyBlock: typeof close }).closeContingencyBlock = async (input) => {
      await shop.confirm();
      return close(input);
    };
    await refusedAs(shop.release(5, true), "CONFLICT");
    expect(await shop.stored()).toMatchObject({ usedUpTo: 5, releasedAt: null, ...BY });
    const other = await closedAndLost();
    const write = other.store.confirmContingencyBlockLost?.bind(other.store);
    (other.store as { confirmContingencyBlockLost: typeof write }).confirmContingencyBlockLost = async (input) => {
      await other.release(5, true);
      return write?.(input) ?? false;
    };
    await refusedAs(other.confirm(), "CONFLICT");
    expect(await other.stored()).toMatchObject({ usedUpTo: 2, lostConfirmedBy: null });
  });

  it("the store never moves a settled block to another number, only marks it released", async () => {
    const shop = await closedAndLost();
    const at = "2026-11-20T15:30:00.000Z";
    await shop.store.settleContingencyBlock({ id: shop.block.id, at });
    const move = (usedUpTo: number) =>
      shop.store.closeContingencyBlock({ id: shop.block.id, fate: "CLOSED", usedUpTo, at, replaces: 5, released: true });
    expect([await move(6), await move(4), await move(5)]).toEqual([false, false, true]);
    expect(await shop.stored()).toMatchObject({ usedUpTo: 5, releasedAt: at });
  });

  it("answers NOT_SUPPORTED over a store that cannot record it", async () => {
    const shop = await abandoned();
    await abandon(shop);
    delete (shop.store as { confirmContingencyBlockLost?: unknown }).confirmContingencyBlockLost;
    await refusedAs(shop.confirm(), "NOT_SUPPORTED");
  });
});

describe("a store without blocks", () => {
  it("answers NOT_SUPPORTED from the block methods and nothing else changes", async () => {
    const full = createMemoryFiscalStore();
    const { reserveContingencyBlock: _r, ...withoutBlocks } = full;
    void _r;
    const service = createFiscalDocuments({
      store: withoutBlocks as FiscalStore,
      issuer: fakeIssuer().issuer,
      signing: createSigningIdentities({ cipher }),
      cipher,
      readCertificate: async () => ({ expiresAt: "2027-03-01T00:00:00.000Z" }),
      storage: { put: async () => undefined, get: async () => null },
      sales: { saleFor: async () => draftOf(SALE) },
      notify: { emit: async () => undefined },
      now: () => new Date("2026-11-20T15:30:00.000Z"),
      utcOffset: () => "-03:00",
      reasons: { contingency: "x".repeat(20), inutilization: "y".repeat(20), substitution: "z".repeat(20) },
      staleAfterMs: 1000,
      nfceOnlineToleranceMs: 1000,
      newId: () => "id",
    });
    await refusedAs(service.reserveBlock({ ownerId: "owner-1", issuingPointId: "register-1", holder: "a" }), "NOT_SUPPORTED");
  });
});
