import { describe, expect, it } from "vitest";

import type { NfseDps } from "../../sidecar/nfse-types";
import type { SidecarErrorBody } from "../../sidecar/types";
import type { NfseIssuer, SigningMaterial } from "../port";
import type { SidecarFetch } from "../sidecar";
import { createSidecarNfseIssuer } from "../sidecar-nfse";
import { RECORDED_ANSWERS } from "./fixtures/recorded";

/**
 * The NFS-e half of the adapter against the fiscal service's OWN recorded
 * answers (`sidecar/tests/Support/record-answers.php <dir> nfse-`): the
 * request the service received, certificate left out, and what it answered
 * over recorded Sefin Nacional replies.
 */

interface Recording {
  readonly path: string;
  readonly request: Record<string, unknown>;
  readonly status: number;
  readonly body: unknown;
}

const RECORDINGS = RECORDED_ANSWERS as Readonly<Record<string, Recording>>;

const SIGNING: SigningMaterial = {
  certificate: { pfxBase64: "UEZYLUJZVEVT", password: "pfx-password-not-a-real-one" },
  csc: { id: "000001", token: "TESTCSC0123456789ABCDEF0123456789" },
};
const environment = "homologacao" as const;

function replaying(name: string): { nfse: NfseIssuer; sent: Array<{ url: string; body: Record<string, unknown> }> } {
  const recording = RECORDINGS[name];
  if (recording === undefined) throw new Error(`no recording ${name}`);
  const sent: Array<{ url: string; body: Record<string, unknown> }> = [];
  const fetch: SidecarFetch = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body ?? "{}") as Record<string, unknown> });
    return { status: recording.status, text: async () => JSON.stringify(recording.body) };
  };
  const nfse = createSidecarNfseIssuer({ baseUrl: "http://fiscal-sidecar:8080/", fetch, timeoutMs: 90_000 });
  return { nfse, sent };
}

/** The request as recorded, the certificate put back where the service read it; an NFS-e carries no CSC. */
function expectSentAsRecorded(name: string, sent: { url: string; body: Record<string, unknown> }) {
  const recording = RECORDINGS[name]!;
  expect(sent.url).toBe(`http://fiscal-sidecar:8080${recording.path}`);
  const { certificate, ...rest } = sent.body;
  expect(certificate).toEqual(SIGNING.certificate);
  expect(rest).not.toHaveProperty("csc");
  expect(rest).toEqual(recording.request);
}

const dps = () => RECORDINGS["nfse-issue-authorized"]!.request["dps"] as NfseDps;

describe("the sidecar issuer's NFS-e, against the service's recorded answers", () => {
  it("issues: sends the DPS with the A1, maps AUTHORIZED with the v1.02 key, the representative and the DANFSe", async () => {
    const replay = replaying("nfse-issue-authorized");
    const outcome = await replay.nfse.issue({ environment, signing: SIGNING, dps: dps() });
    expectSentAsRecorded("nfse-issue-authorized", replay.sent[0]!);
    expect(outcome).toEqual({ ok: true, answer: RECORDINGS["nfse-issue-authorized"]!.body });
    if (!outcome.ok) throw new Error("unreachable");
    expect(outcome.answer.accessKey).toMatch(/^[0-9]{9}[0-9A-Z]{14}[0-9]{22}[0-9A-Za-z]{4}[0-9]$/);
    expect(outcome.answer.representative).toEqual({ kind: "ATTORNEY", cnpj: null, cpf: "52998224725" });
    expect(outcome.answer.danfseHtml).toContain("DANFSe");
    expect(outcome.answer.authorizedXml).toContain("<NFSe");
  });

  it("maps Sefin's rejection with its code, and a DPS sent with no answer as RETRYABLE with an unknown outcome", async () => {
    const rejected = replaying("nfse-issue-rejected");
    const unanswered = replaying("nfse-issue-unanswered");
    const a = await rejected.nfse.issue({ environment, signing: SIGNING, dps: dps() });
    const b = await unanswered.nfse.issue({ environment, signing: SIGNING, dps: dps() });
    expect(a).toEqual({ ok: false, error: (RECORDINGS["nfse-issue-rejected"]!.body as SidecarErrorBody).error });
    expect(!a.ok && [a.error.class, a.error.code]).toEqual(["REJECTED", "E0312"]);
    expect(!b.ok && [b.error.class, b.error.outcomeUnknown]).toEqual(["RETRYABLE", true]);
  });

  it("looks up by key (CANCELLED, with the event) and by DPS id (NOT_FOUND)", async () => {
    const byKey = replaying("nfse-lookup-cancelled");
    const byDps = replaying("nfse-lookup-not-found");
    const cancelled = await byKey.nfse.lookup({ environment, signing: SIGNING, accessKey: RECORDINGS["nfse-lookup-cancelled"]!.request["accessKey"] as string });
    const missing = await byDps.nfse.lookup({ environment, signing: SIGNING, dpsId: RECORDINGS["nfse-lookup-not-found"]!.request["dpsId"] as string });
    expectSentAsRecorded("nfse-lookup-cancelled", byKey.sent[0]!);
    expectSentAsRecorded("nfse-lookup-not-found", byDps.sent[0]!);
    expect(cancelled.ok && cancelled.answer.status).toBe("CANCELLED");
    expect(cancelled.ok && cancelled.answer.status !== "NOT_FOUND" && cancelled.answer.cancellation?.eventXml).toContain("<evento");
    expect(missing.ok && missing.answer.status).toBe("NOT_FOUND");
  });

  it("cancels with the reason code and maps CANCELLED", async () => {
    const replay = replaying("nfse-cancel");
    const request = RECORDINGS["nfse-cancel"]!.request;
    const outcome = await replay.nfse.cancel({
      environment,
      signing: SIGNING,
      accessKey: request["accessKey"] as string,
      reasonCode: "ERROR",
      reason: request["reason"] as string,
    });
    expectSentAsRecorded("nfse-cancel", replay.sent[0]!);
    expect(outcome).toEqual({ ok: true, answer: RECORDINGS["nfse-cancel"]!.body });
  });
});
