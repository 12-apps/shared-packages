/**
 * CNPJ to company lookup: one pasted CNPJ yields razão social, nome fantasia,
 * the full address, a phone, an e-mail and the situação cadastral.
 *
 * Source: BrasilAPI's `/cnpj` endpoint, which fronts the Receita Federal's
 * public CNPJ dataset. Keyless and free, therefore best-effort: a failure
 * degrades to typing, never to an error.
 */

import { cnpjChars, formatBrPhone, isValidCnpj } from "@12-apps/forms-core";
import { withMemoryCache } from "@12-apps/shared-helpers/cache";

import { cleanText, fetchRecord, ProviderFailure, type LookupFetch } from "./fetch-json";

/**
 * A resolved company, normalized. Every field may be `null`.
 */
export interface CnpjCompany {
  /** The document that was resolved, bare characters. */
  taxId: string;
  /** Razão social — the legal name on fiscal documents. */
  legalName: string | null;
  /** Nome fantasia — the name people actually use, when the registry has one. */
  tradeName: string | null;
  /** Situação cadastral, constrained to the values the column accepts. */
  taxStatus: TaxStatus | null;
  street: string | null;
  /** Número — the one address part a CEP can never supply. */
  addressNumber: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  /** CEP as bare digits. */
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  /** The main CNAE as 7 digits, and its description. */
  cnae: string | null;
  cnaeDescription: string | null;
  /** Natureza jurídica, as the registry words it ("Sociedade Empresária Limitada"). */
  legalNature: string | null;
  /** Porte ("MICRO EMPRESA", "DEMAIS"), as the registry words it. */
  size: string | null;
  /**
   * Whether the company opted into the Simples Nacional, and into the MEI —
   * `null` when the registry does not say. The ONLY regime facts the registry
   * has: whether it is the regime regular or the Simples híbrido it cannot say.
   */
  simplesOption: boolean | null;
  meiOption: boolean | null;
  /** The município's IBGE code (7 digits). */
  municipalityIbge: string | null;
}

/** The situação cadastral values the registry's records carry. */
const TAX_STATUSES = ["ATIVA", "SUSPENSA", "INAPTA", "BAIXADA", "NULA"] as const;
type TaxStatus = (typeof TAX_STATUSES)[number];

/** BrasilAPI `GET /api/cnpj/v1/{cnpj}` (Receita Federal projection). */
interface BrasilApiCnpj {
  cnpj?: string;
  razao_social?: string;
  nome_fantasia?: string;
  descricao_situacao_cadastral?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cep?: string;
  municipio?: string;
  uf?: string;
  ddd_telefone_1?: string;
  email?: string;
  cnae_fiscal?: number | string;
  cnae_fiscal_descricao?: string;
  natureza_juridica?: string;
  porte?: string;
  descricao_porte?: string;
  opcao_pelo_simples?: boolean | null;
  opcao_pelo_mei?: boolean | null;
  codigo_municipio_ibge?: number | string;
}

/** The Correios' spelling of an address; a part it does not have is absent or `null`. */
interface AddressSpelling {
  street?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
}

/** What the host decides. */
interface CnpjLookupConfig {
  fetch: LookupFetch;
  /** Who is asking, as the provider's docs ask: a name and a contact URL. */
  userAgent: string;
  /** The address a CEP (8 bare digits) names, or `null`: not found, or the lookup failed. */
  respell: (postalCode: string) => Promise<AddressSpelling | null>;
}

interface CnpjLookup {
  /**
   * Look up a company by CNPJ. Accepts masked or bare, numeric or alphanumeric.
   *
   * @param raw - CNPJ as typed (`11.222.333/0001-81`).
   * @returns The company, or `null` when the CNPJ fails its check digits, the
   *   registry has no record of it, or the provider failed. A company and a "no
   *   record" (404) are cached for an hour; a failure is not.
   */
  lookupCnpj(raw: string): Promise<CnpjCompany | null>;
  /**
   * Only the razão social of a CNPJ: one registry request, with no CEP
   * re-spelling pass, so a caller that keeps nothing but the name waits at most
   * one lookup timeout. A miss is NOT cached, not even a "no record".
   *
   * @returns The razão social, or `null` for a failed check digit, a CNPJ the
   *   registry has no record of, an error or a timeout.
   */
  lookupCnpjLegalName(raw: string): Promise<string | null>;
}

/** A registry number as fixed-width digits, or null (the CNAE is 7, the IBGE code 7). */
function digitsOf(value: unknown, width: number): string | null {
  const digits = (typeof value === "number" ? String(value) : (cleanText(value) ?? "")).replace(/\D/g, "");
  return digits.length === 0 || digits.length > width ? null : digits.padStart(width, "0");
}

const flag = (value: unknown): boolean | null => (typeof value === "boolean" ? value : null);

/** Map the registry's free-text situação onto the constrained set, else null. */
function toTaxStatus(value: unknown): TaxStatus | null {
  const text = cleanText(value)?.toUpperCase();
  return TAX_STATUSES.find((status) => status === text) ?? null;
}

/** Uppercase UF, or null. Kept lenient — the CEP pass usually corrects it. */
function toState(value: unknown): string | null {
  return cleanText(value)?.toUpperCase() ?? null;
}

/**
 * The registry stores place names unaccented and in caps (`SAO PAULO`). When it
 * also gives us a CEP we re-resolve the address to borrow the Correios'
 * properly-cased, accented spelling — the same trick that makes ERP autofill
 * look hand-typed rather than scraped. The número/complemento still come from
 * the registry, since no CEP database has them.
 */
async function withCepSpelling(
  company: CnpjCompany,
  respell: CnpjLookupConfig["respell"],
): Promise<CnpjCompany> {
  if (!company.postalCode) return company;
  const address = await respell(company.postalCode);
  // Not found or a provider outage: the registry's own spelling stays.
  if (!address) return company;
  return {
    ...company,
    street: address.street ?? company.street,
    neighborhood: address.neighborhood ?? company.neighborhood,
    city: address.city ?? company.city,
    state: address.state ?? company.state,
  };
}

/**
 * The registry's own answer for a CNPJ, or `null` when it has no record (404).
 * It throws when the provider failed, so that no cache keeps the failure.
 */
async function fetchRegistry(
  { fetch: send, userAgent }: CnpjLookupConfig,
  chars: string,
): Promise<BrasilApiCnpj | null> {
  const body = await fetchRecord<BrasilApiCnpj>(send, `https://brasilapi.com.br/api/cnpj/v1/${chars}`, userAgent);
  if (body === null) return null;
  if (!body.cnpj) throw new ProviderFailure("The registry answered with no company");
  return body;
}

/** What a tax profile reads off the registry: the CNAE, the regime options and the IBGE code. */
function registryFacts(body: BrasilApiCnpj): Pick<CnpjCompany, "cnae" | "cnaeDescription" | "legalNature" | "size" | "simplesOption" | "meiOption" | "municipalityIbge"> {
  return {
    cnae: digitsOf(body.cnae_fiscal, 7),
    cnaeDescription: cleanText(body.cnae_fiscal_descricao),
    legalNature: cleanText(body.natureza_juridica),
    size: cleanText(body.descricao_porte) ?? cleanText(body.porte),
    simplesOption: flag(body.opcao_pelo_simples),
    meiOption: flag(body.opcao_pelo_mei),
    municipalityIbge: digitsOf(body.codigo_municipio_ibge, 7),
  };
}

async function resolveCnpj(config: CnpjLookupConfig, chars: string): Promise<CnpjCompany | null> {
  const body = await fetchRegistry(config, chars);
  if (!body) return null;
  const postalCode = cleanText(body.cep)?.replace(/\D/g, "") ?? null;
  return withCepSpelling({
    taxId: chars,
    legalName: cleanText(body.razao_social),
    tradeName: cleanText(body.nome_fantasia),
    taxStatus: toTaxStatus(body.descricao_situacao_cadastral),
    street: cleanText(body.logradouro),
    addressNumber: cleanText(body.numero),
    complement: cleanText(body.complemento),
    neighborhood: cleanText(body.bairro),
    city: cleanText(body.municipio),
    state: toState(body.uf),
    postalCode: postalCode && postalCode.length === 8 ? postalCode : null,
    phone: formatBrPhone(cleanText(body.ddd_telefone_1)),
    email: cleanText(body.email)?.toLowerCase() ?? null,
    ...registryFacts(body),
  }, config.respell);
}

/** A provider failure answers `null`; anything else (a `respell` that rejects) stays the caller's error. */
function nullOnProviderFailure(error: unknown): null {
  if (error instanceof ProviderFailure) return null;
  throw error;
}

/**
 * An hour. Shorter than the CEP TTL because situação cadastral is the one field
 * here that genuinely changes — a supplier going BAIXADA matters.
 */
const CNPJ_TTL_MS = 60 * 60 * 1_000;

/** A lookup over the host's ports, with its own caches: build it once per process. */
export function createCnpjLookup(config: CnpjLookupConfig): CnpjLookup {
  const cachedResolveCnpj = withMemoryCache<[string], string, CnpjCompany | null>({
    getKey: (chars) => chars,
    fetcher: (chars) => resolveCnpj(config, chars),
    ttlMs: CNPJ_TTL_MS,
    shouldCacheEmpty: true,
  });
  const cachedLegalName = withMemoryCache<[string], string, string>({
    getKey: (chars) => chars,
    // A miss is '', the one value `shouldCacheEmpty: false` leaves uncached.
    fetcher: async (chars) => cleanText((await fetchRegistry(config, chars))?.razao_social) ?? "",
    ttlMs: CNPJ_TTL_MS,
    shouldCacheEmpty: false,
  });
  return {
    async lookupCnpj(raw) {
      if (!isValidCnpj(raw)) return null;
      // A rejected fetch is not cached, so the next call asks again.
      return (await cachedResolveCnpj(cnpjChars(raw)).catch(nullOnProviderFailure)) ?? null;
    },
    async lookupCnpjLegalName(raw) {
      if (!isValidCnpj(raw)) return null;
      return (await cachedLegalName(cnpjChars(raw)).catch(nullOnProviderFailure)) || null;
    },
  };
}
