import { describe, expect, it } from "vitest";

import { DANFE_NFCE_PT_BR } from "../danfe/pt-BR";
import { draftOf } from "../documents/context";
import { createMemoryFiscalStore } from "../documents/memory";
import type { SaleForDocument } from "../sale/types";
import { createFiscalDocuments } from "../documents/service";
import { createSigningIdentities } from "../documents/signing";
import { sidecarError } from "../documents/__tests__/fixtures";
import { createApiFiscal, type FiscalRoute } from "../http";
import type { Issuer } from "../issuer/port";
import nfceSimples from "../../sidecar/tests/fixtures/documents/nfce-simples.json";
import { RECORDED_ANSWERS } from "../issuer/__tests__/fixtures/recorded";

/** The routes over the real service, the memory store and the fiscal service's recorded answers. */

const recorded = (name: string) => {
  const { status, body } = RECORDED_ANSWERS[name] as { status: number; body: { error?: unknown } };
  return status === 200 ? { ok: true, answer: body } : { ok: false, error: body.error };
};

const SALE = nfceSimples as unknown as SaleForDocument;
const cipher = { encrypt: (plain: string) => `enc:${plain.length}:${plain}`, decrypt: (text: string) => text.split(":").slice(2).join(":") };
const PFX = "B".repeat(120);
const PASSWORD = "pfx-password-not-a-real-one";

function api(cancelAnswer = "nfce-cancel", issueAnswer?: unknown) {
  const stored = new Map<string, string>();
  const storage = { put: async (key: string, body: string) => void stored.set(key, body), get: async (key: string) => stored.get(key) ?? null };
  const issuer = {
    issue: async () => issueAnswer ?? recorded("nfce-issue-authorized"),
    cancel: async () => recorded(cancelAnswer),
  } as unknown as Issuer;
  const documents = createFiscalDocuments({
    store: createMemoryFiscalStore(),
    issuer,
    signing: createSigningIdentities({ cipher }),
    cipher,
    readCertificate: async () => ({ expiresAt: "2027-03-01T00:00:00.000Z" }),
    storage,
    sales: { saleFor: async () => draftOf(SALE) },
    notify: { emit: async () => ({}) },
    now: () => new Date("2026-11-20T15:30:00.000Z"),
    utcOffset: () => "-03:00",
    reasons: { contingency: "SEFAZ indisponivel no momento", inutilization: "Numero nao utilizado na emissao", substitution: "Substituida por documento em contingencia" },
    staleAfterMs: 300_000,
    nfceOnlineToleranceMs: 15 * 60_000,
    newId: (() => {
      const ids = (function* () {
        for (let n = 1; ; n += 1) yield `doc-${n}`;
      })();
      return () => ids.next().value as string;
    })(),
  });
  const { routes } = createApiFiscal({ documents, storage, danfeLabels: DANFE_NFCE_PT_BR });
  const route = (method: string, path: string): FiscalRoute => routes.find((r) => r.method === method && r.path === path)!;
  const call = (method: string, path: string, request: { body?: unknown; params?: Record<string, string>; query?: Record<string, string> } = {}) =>
    route(method, path).handle({ actor: { ownerId: "owner-1" }, params: request.params ?? {}, query: request.query ?? {}, body: request.body });
  return { call };
}

const PROFILE = {
  cnpj: "11222333000181",
  stateRegistration: "123456789012",
  municipalRegistration: null,
  cnae: "5611201",
  legalName: "Emitente de Teste Ltda",
  tradeName: null,
  taxRegime: "SIMPLES",
  regime: "SIMPLES",
  regimeEffectiveFrom: "2026-01-01",
  restaurantRegime: true,
  address: SALE.issuer.address,
  environment: "homologacao",
  documentPolicy: "ISSUED_HERE",
  signingIdentity: "STORE_CERTIFICATE",
  cscId: "000001",
  cscToken: "TESTCSC0123456789ABCDEF0123456789",
  consentRecordedAt: null,
};

async function ready(cancelAnswer?: string, issueAnswer?: unknown) {
  const prepared = api(cancelAnswer, issueAnswer);
  await prepared.call("PUT", "/fiscal/profile", { body: PROFILE });
  await prepared.call("PUT", "/fiscal/profile/certificate", { body: { pfxBase64: PFX, password: PASSWORD } });
  await prepared.call("POST", "/fiscal/issuing-points", {
    body: { id: "register-1", model: "NFCE", onlineSeries: 1, contingencySeries: 2, firstOnlineNumber: 1201, firstContingencyNumber: 1 },
  });
  return prepared;
}

describe("the fiscal routes", () => {
  it("answer the profile without a single secret", async () => {
    const fiscal = await ready();
    const { status, body } = await fiscal.call("GET", "/fiscal/profile");
    expect(status).toBe(200);
    expect(body).toMatchObject({ data: { hasCertificate: true, hasCsc: true, certificateExpiresAt: "2027-03-01T00:00:00.000Z" } });
    const text = JSON.stringify(body);
    for (const secret of [PASSWORD, PFX, PROFILE.cscToken, "Ciphertext"]) expect(text).not.toContain(secret);
  });

  it("refuse an unknown key or a bad field with a code and the field's name, never its value", async () => {
    const fiscal = api();
    const unknown = await fiscal.call("PUT", "/fiscal/profile", { body: { ...PROFILE, plan: "pro" } });
    expect(unknown).toEqual({ status: 400, body: { error: "INVALID_INPUT", message: expect.stringContaining("unknown keys: plan") } });
    const certificate = await fiscal.call("PUT", "/fiscal/profile/certificate", { body: { pfxBase64: "short", password: PASSWORD } });
    expect(certificate.status).toBe(400);
    expect(JSON.stringify(certificate.body)).not.toContain(PASSWORD);
  });

  it("issue, read with its events, print the DANFE, and cancel", async () => {
    const fiscal = await ready();
    const issued = await fiscal.call("POST", "/fiscal/documents", { body: { subjectId: "order-1", issuingPointId: "register-1", model: "NFCE" } });
    expect(issued).toMatchObject({ status: 200, body: { data: { status: "AUTHORIZED", number: 1201 } } });
    const documentId = (issued.body as { data: { id: string } }).data.id;

    const read = await fiscal.call("GET", "/fiscal/documents/:documentId", { params: { documentId } });
    expect((read.body as { data: { events: Array<{ kind: string }> } }).data.events.map((e) => e.kind)).toEqual(["SUBMIT", "AUTHORIZE"]);

    const danfe = await fiscal.call("GET", "/fiscal/documents/:documentId/danfe", { params: { documentId }, query: { paper: "58" } });
    expect(danfe.status).toBe(200);
    expect((danfe.body as { data: Array<{ text: string }> }).data.every((line) => line.text.length <= 32)).toBe(true);
    expect((await fiscal.call("GET", "/fiscal/documents/:documentId/danfe", { params: { documentId }, query: { paper: "57" } })).status).toBe(400);

    const cancelled = await fiscal.call("POST", "/fiscal/documents/:documentId/cancel", { params: { documentId }, body: { reason: "Pedido cancelado pelo cliente" } });
    expect(cancelled).toMatchObject({ status: 200, body: { data: { status: "CANCELLED" } } });
    const again = await fiscal.call("POST", "/fiscal/documents/:documentId/cancel", { params: { documentId }, body: { reason: "Pedido cancelado pelo cliente" } });
    expect(again).toMatchObject({ status: 409, body: { error: "TRANSITION_REFUSED" } });
  });

  it("print only an AUTHORIZED or a CONTINGENCY document: a cancelled one is refused, 409", async () => {
    const fiscal = await ready();
    const issued = await fiscal.call("POST", "/fiscal/documents", { body: { subjectId: "order-1", issuingPointId: "register-1", model: "NFCE" } });
    const documentId = (issued.body as { data: { id: string } }).data.id;
    await fiscal.call("POST", "/fiscal/documents/:documentId/cancel", { params: { documentId }, body: { reason: "Pedido cancelado pelo cliente" } });
    const danfe = await fiscal.call("GET", "/fiscal/documents/:documentId/danfe", { params: { documentId } });
    expect(danfe).toMatchObject({ status: 409, body: { error: "NOT_PRINTABLE" } });
  });

  it("refuse to resend a document that is not a rejected contingency NFC-e, and to release one nobody holds", async () => {
    const fiscal = await ready();
    const issued = await fiscal.call("POST", "/fiscal/documents", { body: { subjectId: "order-1", issuingPointId: "register-1", model: "NFCE" } });
    const documentId = (issued.body as { data: { id: string } }).data.id;
    expect((await fiscal.call("POST", "/fiscal/documents/:documentId/resend", { params: { documentId } })).status).toBe(409);
    expect((await fiscal.call("POST", "/fiscal/documents/:documentId/release", { params: { documentId } })).status).toBe(409);
  });

  it("save the CSC's id and token together: a new id without its token is refused", async () => {
    const fiscal = await ready();
    const refused = await fiscal.call("PUT", "/fiscal/profile", { body: { ...PROFILE, cscId: "000002", cscToken: null } });
    expect(refused).toMatchObject({ status: 400, body: { error: "INVALID_INPUT" } });
    expect((await fiscal.call("PUT", "/fiscal/profile", { body: { ...PROFILE, cscToken: null } })).status).toBe(200);
    const cleared = await fiscal.call("PUT", "/fiscal/profile", { body: { ...PROFILE, cscId: null, cscToken: null } });
    expect(cleared).toMatchObject({ status: 200, body: { data: { hasCsc: false } } });
  });

  it("refuse a new CNPJ while a note is in flight, 409, with every number it waits for", async () => {
    const fiscal = await ready(undefined, { ok: false, error: sidecarError("RETRYABLE") });
    await fiscal.call("POST", "/fiscal/documents", { body: { subjectId: "order-1", issuingPointId: "register-1", model: "NFCE" } });
    const refused = await fiscal.call("PUT", "/fiscal/profile", { body: { ...PROFILE, cnpj: "11444777000161" } });
    expect(refused).toMatchObject({
      status: 409,
      body: { error: "ISSUER_CHANGE_PENDING", pending: [{ kind: "NOTE_IN_FLIGHT", model: "NFCE", series: 1, from: 1201, to: 1201 }] },
    });
    expect(await fiscal.call("GET", "/fiscal/profile")).toMatchObject({ body: { data: { cnpj: PROFILE.cnpj } } });
  });

  it("answer a late cancel as the issuer's failure, 422, with the document unchanged", async () => {
    const fiscal = await ready("nfce-cancel-late");
    const issued = await fiscal.call("POST", "/fiscal/documents", { body: { subjectId: "order-1", issuingPointId: "register-1", model: "NFCE" } });
    const documentId = (issued.body as { data: { id: string } }).data.id;
    const late = await fiscal.call("POST", "/fiscal/documents/:documentId/cancel", { params: { documentId }, body: { reason: "Pedido cancelado pelo cliente" } });
    expect(late).toMatchObject({ status: 422, body: { error: "ISSUER_FAILURE", failure: { class: "REJECTED", code: "501" }, data: { status: "AUTHORIZED" } } });
  });

  it("answer 404 for a document of another owner, and refuse an NF-e issued offline", async () => {
    const fiscal = await ready();
    expect((await fiscal.call("GET", "/fiscal/documents/:documentId", { params: { documentId: "nope" } })).status).toBe(404);
    const offline = await fiscal.call("POST", "/fiscal/documents", { body: { subjectId: "order-1", issuingPointId: "register-1", model: "NFE", offline: true } });
    expect(offline.status).toBe(400);
  });
});
