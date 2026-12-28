import { afterEach, describe, expect, it, vi } from "vitest";

import { createCnpjLookup } from "../index";
import { cleanText, fetchJson } from "../fetch-json";

const CNPJ = "11222333000181";
const USER_AGENT = "example/1.0 (+https://example.test)";
type Config = Parameters<typeof createCnpjLookup>[0];

const RECORD = {
  cnpj: CNPJ,
  razao_social: " OPEN KNOWLEDGE BRASIL ",
  nome_fantasia: "REDE",
  descricao_situacao_cadastral: "baixada",
  logradouro: "AVENIDA PAULISTA",
  numero: "37",
  complemento: "",
  bairro: "BELA VISTA",
  cep: "01311-902",
  municipio: "SAO PAULO",
  uf: "sp",
  ddd_telefone_1: "1123456789",
  email: "Contato@Exemplo.ORG",
  cnae_fiscal: "56.11-2/01",
  porte: "DEMAIS",
  codigo_municipio_ibge: 1,
};

/** A lookup whose registry answers `body`, and the ports it was given. */
function answering(body: unknown, { ok = true, spelling = null as Awaited<ReturnType<Config["respell"]>> } = {}) {
  const send = vi.fn<Config["fetch"]>(async () => ({ ok, status: ok ? 200 : 404, json: async () => body }));
  const respell = vi.fn<Config["respell"]>(async () => spelling);
  return { send, respell, ...createCnpjLookup({ fetch: send, userAgent: USER_AGENT, respell }) };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("the registry request", () => {
  it("asks BrasilAPI for the bare document, under the host's name", async () => {
    const { send, lookupCnpj } = answering(RECORD);

    await lookupCnpj("11.222.333/0001-81");

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toBe(`https://brasilapi.com.br/api/cnpj/v1/${CNPJ}`);
    expect(send.mock.calls[0]?.[1].headers).toEqual({ Accept: "application/json", "User-Agent": USER_AGENT });
  });

  it("gives up at 4 s and not before", async () => {
    vi.useFakeTimers();
    const send = vi.fn<Config["fetch"]>(
      (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    const { lookupCnpj } = createCnpjLookup({ fetch: send, userAgent: USER_AGENT, respell: async () => null });

    const answer = lookupCnpj(CNPJ);
    await vi.advanceTimersByTimeAsync(3_999);
    expect(send.mock.calls[0]?.[1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(send.mock.calls[0]?.[1].signal.aborted).toBe(true);
    expect(await answer).toBeNull();
  });

  it("leaves no timer behind once the provider answers", async () => {
    vi.useFakeTimers();

    await answering(RECORD).lookupCnpjLegalName(CNPJ);

    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ["a 404", RECORD, false],
    ["a body with no document", { razao_social: "X" }, true],
    ["an empty body", null, true],
  ])("answers null on %s", async (_name, body, ok) => {
    const { lookupCnpj, respell } = answering(body, { ok });

    expect(await lookupCnpj(CNPJ)).toBeNull();
    expect(respell).not.toHaveBeenCalled();
  });
});

describe("the company", () => {
  it("maps the registry's record", async () => {
    expect(await answering(RECORD).lookupCnpj(CNPJ)).toEqual({
      taxId: CNPJ,
      legalName: "OPEN KNOWLEDGE BRASIL",
      tradeName: "REDE",
      taxStatus: "BAIXADA",
      street: "AVENIDA PAULISTA",
      addressNumber: "37",
      complement: null,
      neighborhood: "BELA VISTA",
      city: "SAO PAULO",
      state: "SP",
      postalCode: "01311902",
      phone: "(11) 2345-6789",
      email: "contato@exemplo.org",
      cnae: "5611201",
      cnaeDescription: null,
      legalNature: null,
      size: "DEMAIS",
      simplesOption: null,
      meiOption: null,
      municipalityIbge: "0000001",
    });
  });

  it.each([
    ["an 8-digit number is no CNAE", { cnae_fiscal: 12345678 }, { cnae: null }],
    ["a CNAE with no digit", { cnae_fiscal: "-" }, { cnae: null }],
    ["the described size wins", { descricao_porte: "MICRO EMPRESA" }, { size: "MICRO EMPRESA" }],
    ["a non-boolean option", { opcao_pelo_simples: "S", opcao_pelo_mei: true }, { simplesOption: null, meiOption: true }],
    ["a short CEP", { cep: "123" }, { postalCode: null }],
    ["no CEP, e-mail or state", { cep: undefined, email: " ", uf: "" }, { postalCode: null, email: null, state: null }],
  ])("reads %s", async (_name, change, expected) => {
    expect(await answering({ ...RECORD, ...change }).lookupCnpj(CNPJ)).toMatchObject(expected);
  });
});

describe("fetchJson", () => {
  it.each<[string, Config["fetch"]]>([
    ["the network fails", async () => Promise.reject(new Error("offline"))],
    ["the body is not JSON", async () => ({ ok: true, json: async () => Promise.reject(new SyntaxError("bad")) })],
  ])("answers null when %s", async (_name, send) => {
    expect(await fetchJson(send, "https://brasilapi.com.br/api/cnpj/v1/1", USER_AGENT)).toBeNull();
  });
});

describe("re-spelling the address", () => {
  it("takes the parts the CEP has, and keeps the registry's for the rest", async () => {
    const { lookupCnpj, respell } = answering(RECORD, { spelling: { city: "São Paulo", street: null } });

    expect(await lookupCnpj(CNPJ)).toMatchObject({
      city: "São Paulo",
      street: "AVENIDA PAULISTA",
      neighborhood: "BELA VISTA",
      state: "SP",
      addressNumber: "37",
    });
    expect(respell).toHaveBeenCalledWith("01311902");
  });

  it("takes the CEP's state over the registry's", async () => {
    const { lookupCnpj } = answering(RECORD, { spelling: { state: "RJ" } });

    expect((await lookupCnpj(CNPJ))?.state).toBe("RJ");
  });

  it("is not asked for a record with no CEP", async () => {
    const { lookupCnpj, respell } = answering({ ...RECORD, cep: "" });

    await lookupCnpj(CNPJ);

    expect(respell).not.toHaveBeenCalled();
  });
});

describe("the caches", () => {
  it("keeps a company, and a miss, for an hour", async () => {
    vi.useFakeTimers();
    for (const ok of [true, false]) {
      const { send, lookupCnpj } = answering(RECORD, { ok });

      await lookupCnpj(CNPJ);
      await vi.advanceTimersByTimeAsync(60 * 60 * 1_000 - 1);
      await lookupCnpj(CNPJ);
      expect(send).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(2);
      await lookupCnpj(CNPJ);
      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    }
  });

  it("keeps a legal name, and asks again after a miss", async () => {
    const found = answering(RECORD);
    expect(await found.lookupCnpjLegalName(CNPJ)).toBe("OPEN KNOWLEDGE BRASIL");
    await found.lookupCnpjLegalName(CNPJ);
    expect(found.send).toHaveBeenCalledTimes(1);
    expect(found.respell).not.toHaveBeenCalled();

    const missed = answering({ cnpj: CNPJ });
    expect(await missed.lookupCnpjLegalName(CNPJ)).toBeNull();
    await missed.lookupCnpjLegalName(CNPJ);
    expect(missed.send).toHaveBeenCalledTimes(2);
  });

  it("makes no request for a document that fails its check digits", async () => {
    const { send, lookupCnpj, lookupCnpjLegalName } = answering(RECORD);

    expect(await lookupCnpj("11222333000182")).toBeNull();
    expect(await lookupCnpjLegalName("123")).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });
});

describe("cleanText", () => {
  it.each([[" a ", "a"], ["  ", null], [5, null]])("reads %o as %o", (value, text) => {
    expect(cleanText(value)).toBe(text);
  });
});
