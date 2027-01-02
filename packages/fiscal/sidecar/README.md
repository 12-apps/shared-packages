# The fiscal service (`sidecar/`)

A thin, stateless HTTP door in front of
[`nfephp-org/sped-nfe`](https://github.com/nfephp-org/sped-nfe), a PHP library
that builds, signs and transmits NF-e (model 55) and NFC-e (model 65), and in
front of [`marcelabeh/emissor-nfse-nacional`](https://github.com/MarcelaBeh/emissor-nfse-nacional)
for the NFS-e of the Sistema Nacional NFS-e (`/nfse/...`, [below](#nfs-e-the-sistema-nacional)). It ships
inside `@12-apps/fiscal` with its own `Dockerfile`, so a host builds the image
from the version it pins:

```bash
docker build -t fiscal-sidecar node_modules/@12-apps/fiscal/sidecar
```

The TypeScript side of the contract is in the same package:
`@12-apps/fiscal/sale` (the document, `SaleForDocument`),
`@12-apps/fiscal/sidecar` (each endpoint's request and answer, the error
classes) and `@12-apps/fiscal/sidecar/schema/sale-for-document.schema.json`
(the JSON schema this service validates every document against).

## Endpoints

JSON in, JSON out. `<model>` is `nfe` or `nfce`. Every call that talks to
SEFAZ carries `environment` (`homologacao` | `producao`) and `certificate`
(`{ pfxBase64, password }`, the A1).

| endpoint | does | answers |
|---|---|---|
| `POST /<model>/issue` | `{ environment, certificate, csc, document }`: builds, signs and transmits. `csc` (`{ id, token }`) is required for `nfce` and must be `null` for `nfe`. | `AUTHORIZED` or `DENIED` (a denial of use: the number is spent): `accessKey`, `protocol`, `authorizedAt`, `signedXml`, `authorizedXml` (the `nfeProc`), `statusCode`, `statusReason`, `sefazReply` |
| `POST /nfce/sign-contingency` | the same, plus `contingency: { since, reason }`; builds and signs with `tpEmis = 9`, sends nothing | `SIGNED`: `accessKey`, `signedXml` |
| `POST /<model>/transmit` | `{ environment, certificate, signedXml }` | as `/issue` |
| `POST /<model>/cancel` | `{ environment, certificate, accessKey, protocol, reason }` | `CANCELLED`: the event's `protocol`, `registeredAt`, `eventXml` (each `null` when a retried cancel is settled by a lookup that does not carry them) |
| `POST /nfce/cancel-substitution` | the cancel's body plus `substituteAccessKey`: the NFC-e "cancelamento por substituição" (event 110112), for an online NFC-e found authorised after its sale was issued again in contingency | as `/cancel` |
| `POST /<model>/link-payment` | `{ environment, certificate, accessKey, protocol, sequence, payments: [one { transactionId, meansCode, pspCnpjBase, receiverCnpj }] }`: the event 110300 "Vinculação Pagamento" (NT 2026.006) at `nSeqEvento` = `sequence` | `REGISTERED`: `protocol`, `registeredAt`, `eventXml`, `transaction` (the `gPgto` SEFAZ holds at that sequence). On 573 the key is looked up and the event already there is answered, which may carry another transaction; a 573 the lookup does not show is `RETRYABLE` |
| `POST /<model>/lookup` | `{ environment, certificate, accessKey }` | `AUTHORIZED`, `CANCELLED`, `DENIED` or `NOT_FOUND`, with the authorisation `protocol` |
| `POST /inutilize` | `{ environment, certificate, model, uf, cnpj, year, series, from, to, reason }` | `INUTILIZED`: `protocol`, `registeredAt`, `inutilizationXml` (`protocol` and the XML `null` on a retry SEFAZ answers 563) |
| `POST /nfse/issue` | `{ environment, certificate, dps }` ([the DPS](#the-dps)) | `AUTHORIZED`: `accessKey`, `number`, `dpsId`, `authorizedAt`, `representative`, `signedXml` (the DPS), `authorizedXml` (the NFS-e), `danfseHtml`, `alerts` |
| `POST /nfse/lookup` | `{ environment, certificate, accessKey }` or `{ …, dpsId }` | `AUTHORIZED` or `CANCELLED` (as `/nfse/issue`, plus `cancellation: { eventXml, registeredAt }`), or `NOT_FOUND` |
| `POST /nfse/cancel` | `{ environment, certificate, accessKey, reasonCode, reason }`: event 101101, `reasonCode` `ERROR` (1), `SERVICE_NOT_RENDERED` (2) or `OTHER` (9), `reason` 15 to 255 characters | `CANCELLED`: `accessKey`, `eventXml`, `registeredAt` |
| `GET /health` | | `{ status: "ok", libraries, nfeSchemas, sefazTlsVerify, nfseSchemas, nfseLayout, sefinTlsVerify }` |

The UF and the issuer of `cancel` and `lookup` are read from the access key.
The `document.keyCode` (`cNF`) is the caller's, drawn once and kept, so a
retried `issue` yields the same key.

**Retrying is safe, and answers like the first call.** SEFAZ's "already done"
codes are settled, not reported: 204 (the key is already authorised) and 205
(already denied) on `issue`/`transmit` look the key up and answer `AUTHORIZED`
or `DENIED` (a different document under the same key stays `REJECTED`); 218
(already cancelled) and 573 (duplicate event) on `cancel` answer `CANCELLED`;
563 (same range already requested) on `/inutilize` answers `INUTILIZED`.

**A request that went out and got no answer** (an empty reply, a receive
error or a timeout after the upload, HTTP 5xx) is settled by looking the key
up FIRST, and the lookup's answer is the answer. Only when the lookup cannot
reach SEFAZ either does an NFC-e being issued answer `CONTINGENCY` (with
`outcomeUnknown: true`); everywhere else it is `RETRYABLE`. A blind
contingency could put a second document on the same sale.

**The net value (NT 2026.008).** From 2027 the IBS/CBS go inside `vProd` and
the price without them travels in `vProdLiq`. A line's optional
`netValueCents` is that figure (the engine's `LineTax.netValueCents`), written
as given; `vUnComLiq` is derived from it over `quantity` with ten decimals, as
`vUnCom` is, and `vProdLiqTot` is their sum. The service derives the unit
value itself (half-up to ten decimals) rather than taking the engine's
`netUnitValue` string (exact, half-even), so the two may differ in the tenth
decimal only: `vUnComLiq × qCom` stays far inside I11c-20's ±0,01 of
`vProdLiq`. Absent or `null` writes none of
the three, byte for byte the document it was before. It is `INVALID` to carry
it on some lines only, or above the line's `valueCents`. Whether a period puts
the tax inside the price is the engine's rate table's call; the service
refuses no date (the `NT_2026_008_NOT_SUPPORTED` refusal of sped-nfe 5.2.9 is
gone with the bump to 5.2.11).

**The Simples Nacional (NT 2026.005).** Three optional fields, each written as
given and left out when absent or `null`, byte for byte the document it was
before: `issuer.ibsCbsRegime` is `tpRegimeIBSCBS` (`REGULAR` 1,
`PENDING_SIMPLES` 2, `PENDING_SIMPLES_EXCESS` 3, `PENDING_SIMPLES_REGULAR` 4), a
line's `simplesActivity` is `cAtivSN`, and its `ibsCbs.simples` is `gTribSN`
(`ibs` may be `null`, `cbs` may not). The note's `gTribSN` totals are the sum of
the items, written as soon as one item has the group, zero included. The
service states no rate and no rounding: the NT has none. It is `INVALID` to
send `ibsCbs.simples` beside `ibsCbs.figures` when the issuer is `SIMPLES`
(CRT 1).

Deploy the service before the host that raises its `@12-apps/fiscal` pin to
1.15.0 or later, never with it or after it. From 1.15.0 the package writes
`issuer.ibsCbsRegime` by itself for a store of the `SIMPLES_IBS_CBS_REGULAR`
regime, from the day that regime took effect, and 1.15.0 is the first service
that accepts the field. An older one refuses it as an unknown field,
`INVALID`, which is never retried by itself: a note being sent is rejected, and
an NFC-e being signed offline waits for a person (`attention`).

**The line's total (`vItem`).** The service sends it on every line: the
value less the discount. `vNFTot` is the sum of them, so it equals `vNF` and
what was paid. Left out, sped-nfe 5.2.14 would add the IBS and the CBS on top
whenever the machine's clock is in 2027 or later.

**A return document.** `operation` maps to `tpNF` (`OUT` 1, `IN` 0) and
`referencedDocuments[].accessKey` to `NFref/refNFe`, in order. Both are
optional: a document without them is `tpNF` 1 with no `NFref`, byte for byte
what it built before they existed. A buyer's return is an NF-e of entry
(`/nfe/issue`, `purpose: "RETURN"`, `operation: "IN"`) that references the
NFC-e. `INVALID` with code `RETURN_ON_NFCE` refuses a return asked of an NFC-e
(an NFC-e has no return purpose), and with code `RETURN_NEEDS_REFERENCE` a
return quoting no document; an NFC-e of entry, and an NFC-e with any
`referencedDocuments` (SEFAZ rejects `NFref` on a model 65 with 708), are
`INVALID` too. The caller sets CFOP 1202 (within the state) or 2202 (between
states) on every line, and a single `NO_PAYMENT` payment; the service checks
neither.

## Errors

Every failure is `{ error: { class, code, message, details, accessKey, signedXml, sefazReply, outcomeUnknown } }`:

| class | HTTP | when |
|---|---|---|
| `REJECTED` | 422 | SEFAZ said no; `code` is its `cStat`. The number is not spent (a denial answers `DENIED`, not an error). |
| `RETRYABLE` | 503 | try again: nothing reached SEFAZ outside NFC-e issuing, a receipt with no protocol yet (103, 105), SEFAZ unable to reach a revocation list (286, 296), rate limiting (656), 999, SEFAZ stopped (108, 109) outside issuing, a reply with no status, a 4xx that is not SEFAZ's. With `outcomeUnknown: true`, look the key up before sending again. |
| `CONTINGENCY` | 503 | issuing an NFC-e: nothing reached SEFAZ, or SEFAZ is stopped (108, 109), or a request with no answer could not be settled by a lookup. Go offline through `/nfce/sign-contingency`. **On an NF-e (model 55)** there is no offline path in this service (no SVC, no EPEC): only 108/109 answer `CONTINGENCY` there, and the host treats it as "retry later". |
| `AUTH` | 401 | the `.pfx` does not open (wrong password, not PKCS#12), the certificate expired, the client certificate was refused at the TLS handshake or by an HTTP 403 from a verified SEFAZ host, or by code (213, 280–285, 290–295). Codes from sped-nfe's `storage/cstat.json`. An HTTP refusal's message names the IIS substatus (403.6 is an IP block, 403.7 a missing client certificate) or quotes the start of SEFAZ's page. |
| `INVALID` | 400 | the request is malformed: the schema, a missing CSC, an XML the layout's XSD refuses, a quantity with more than four decimals, a net value (`netValueCents`) on some lines only or above the line's `valueCents`, the Simples figures (`ibsCbs.simples`) beside the regular ones on a `SIMPLES` issuer. Never retry it as is. |
| `INTERNAL` | 500 | a defect of the service, or a 4xx other than 403/408/429 from the verified SEFAZ host (a wrong web-service address); a retry would repeat it. |

When the call got as far as signing, `accessKey` and `signedXml` come back
with the error: the key is spoken for, and an NFC-e can be signed offline.

## Stateless, and quiet about secrets

- The certificate, its password and the CSC arrive with each call and leave
  with it. The kernel is built per request; no class holds static state.
- Nothing is written to disk. sped-common's own SOAP transport writes the
  private key to a temporary folder before every request; this service gives
  cURL the key in memory instead (`CURLOPT_SSLKEY_BLOB`). The image runs with a
  read-only root filesystem (Apache's pid needs a tmpfs at `/var/run/apache2`).
- The request log is one JSON line per call on stderr: time, method, path,
  status, duration, error class and SEFAZ code. Nothing read from the body is
  ever in it, and stack traces carry no arguments
  (`zend.exception_ignore_args`; in the image from `docker/php.ini`, on a
  bundled PHP from the launch flags below — and the launch token is a
  `#[\SensitiveParameter]` besides).

## Running without Docker (a bundled PHP)

A host that cannot run the image — a desktop register that must issue
offline (FUT-4717) — runs the service with a PHP of its own, bound to the
loopback only, with a token minted at each launch:

```sh
FLAGS="-d display_errors=0 -d log_errors=1 -d zend.exception_ignore_args=1 \
  -d zend.exception_string_param_max_len=0 -d file_uploads=0"
php $FLAGS sidecar/bin/check-platform.php   # exit 1, naming what this PHP or launch lacks
FISCAL_SIDECAR_TOKEN=<random, 32+ chars> \
  php $FLAGS -S 127.0.0.1:<port> -t sidecar/public sidecar/public/index.php
```

- **Always launch with those flags** (`SIDECAR_PHP_LAUNCH_FLAGS` in
  `@12-apps/fiscal/sidecar`, `ini` in `extensions.json`). They are what the
  image's `docker/php.ini` guarantees, and a bundled PHP has none of them on
  its own: without them an error or a deprecation is printed into the response
  ahead of the JSON (the issuer reads that call as unanswered, its outcome
  unknown), and an escaping exception prints its trace WITH arguments.
  `-d` flags rather than `-c docker/php.ini`, whose `error_log = /dev/stderr`
  a Windows desktop does not have. `bin/check-platform.php` fails a launch
  without them (`zend.exception_ignore_args` off, say), and the PHPUnit
  suite starts the service with exactly these flags.

- **Bind `127.0.0.1`, never `0.0.0.0`.** Binding is the launcher's: the
  service cannot tell a loopback caller from another. The token is what keeps
  another process of the same machine out; the launcher passes it in the
  environment, never on the command line (a process listing prints argv).
- **The PHP:** 8.3, with exactly the extensions `extensions.json` lists
  (`@12-apps/fiscal/sidecar/extensions.json`; `SIDECAR_PHP_EXTENSIONS` in
  `@12-apps/fiscal/sidecar`): `curl` (the SEFAZ transport), `dom`, `filter`
  (json-schema), `json`, `libxml`, `mbstring` (sped-common), `openssl`,
  `reflection` (php-enum), `simplexml`, `soap` and `zlib`, plus the
  command-line SAPI with its built-in server. A PHPUnit test keeps the list
  equal to every `ext-*` of `composer.json` and the locked libraries, so a
  library bump that needs a new extension fails here, and
  `bin/check-platform.php` fails the host's build that bundles a PHP without
  it.
- **The libraries:** the tarball ships `composer.json` and `composer.lock`,
  not `vendor/`. A host build runs
  `composer install --no-dev --classmap-authoritative --ignore-platform-req=ext-soap`
  in a copy of `sidecar/` (the Dockerfile's own command) and bundles the
  result with `public/`, `src/` and `schema/`.
- The trust store and the OpenSSL legacy provider are the image's
  (`docker/`): outside it, point `FISCAL_SEFAZ_CA_BUNDLE` at the system bundle
  plus `docker/icp-brasil.pem`, and `OPENSSL_CONF` at `docker/openssl.cnf`.

## Configuration

| variable | default | |
|---|---|---|
| `FISCAL_SIDECAR_TOKEN` | unset | when set (32 characters or more), every route but `/health` answers only a call carrying `Authorization: Bearer <token>`, compared in constant time; any other call is `401` with `{ error: { class: "INVALID", code: "UNAUTHORIZED" } }`, refused before it is routed. The token is never logged nor answered. `createSidecarIssuer({ …, token })` sends it. A service embedded on a computer mints one per launch (FUT-4717); the container image, reached on a private network, may run without one. |
| `FISCAL_SEFAZ_TIMEOUT_SECONDS` | `30` | connect timeout, TLS handshake included; the whole request gets 20 s more |
| `FISCAL_SEFAZ_TLS_VERIFY` | on | SEFAZ's server certificate is verified. `off` is the only value that turns it off, and `/health` then reports `sefazTlsVerify: false`. Unverified, anyone on the path reads every document and can forge SEFAZ's answers. |
| `FISCAL_SEFAZ_CA_BUNDLE` | the image's | a PEM replacing the trust store. The image builds `/etc/ssl/fiscal-sidecar-ca.pem` from its Mozilla bundle plus `docker/icp-brasil.pem` (the ICP-Brasil roots and intermediates ITI publishes, sha256-checked in the Dockerfile): some SEFAZ hosts present ICP-Brasil server certificates, others public ones. Outside the image the system bundle plus that PEM are used. |

The image listens on 8080 as `www-data`, and its `HEALTHCHECK` calls `/health`.
Apache prefork runs at most four workers and PHP caps a request at 128M
(`docker/mpm.conf` argues the numbers: a 990-item NF-e peaks at 36 MB), so the
service needs at most about 512M; a compose memory limit of 640M leaves Apache
its parent process.
OpenSSL's legacy provider is on, because most A1 files issued before 2023 are
encrypted with RC2-40.

**Follow-up: ICP-Brasil root v13.** ITI has published a v13 root that is not
in `docker/icp-brasil.pem`: its fingerprint could not yet be checked against a
source independent of the download. Add it, with the new sha256 in the
Dockerfile, once it is.

## A second library

Each library is a `Module` that registers its own paths
(`src/Nfe/NfeModule.php`, `src/Nfse/NfseModule.php`), listed in
`Kernel::modules()`; the router refuses a path registered twice.

## NFS-e: the Sistema Nacional

`/nfse/issue`, `/nfse/lookup` and `/nfse/cancel` speak to the Sistema Nacional
NFS-e API (Sefin Nacional): `https://sefin.producaorestrita.nfse.gov.br/SefinNacional`
for `homologacao`, `https://sefin.nfse.gov.br/sefinnacional` for `producao`.
Each call is stateless like the NF-e routes: the A1 arrives in the body, is
opened in memory, signs, travels as the TLS client certificate
(`CURLOPT_SSLKEY_BLOB`, the NF-e transport's own connection settings and its
`FISCAL_SEFAZ_*` variables) and is gone when the call answers. Whose
certificate it is (the provider's own, or a representative's) and whose
identity the DPS names are the host's inputs; the service holds neither.

**What a call does.** `issue` validates `dps`, maps it onto the library's
entities, writes the DPS with its `DpsXmlBuilder`, signs `infDPS` (RSA-SHA256,
sped-common's `Signer`, as the NF-e path does), validates the signed DPS
against `schema/nfse/DPS_v1.01.xsd` and posts it gzip + base64 to `/nfse`.
`lookup` gets `/nfse/{key}` (by `dpsId`, `/dps/{id}` first) and then
`/nfse/{key}/eventos/101101/1`. `cancel` writes the `pedRegEvento` of event
101101 with the library's `EventoXmlBuilder`, signs `infPedReg`, validates it
against `pedRegEvento_v1.01.xsd` and posts it to `/nfse/{key}/eventos`.

**Settled, never guessed.** E0014 (this DPS's series, number, municipality and
CNPJ are already an NFS-e) and an issue sent with no answer look the DPS up
and answer its NFS-e; an NFS-e found under the same DPS id but holding another
DPS (a different digest) is `REJECTED`. E0840, E1805 and E0802 on a cancel
(already registered) and a cancel with no answer look the event up and answer
`CANCELLED`. Nothing found after no answer is `RETRYABLE` with
`outcomeUnknown: true`: the same DPS may be sent again. **There is no
contingency for NFS-e**: what cannot reach Sefin is `RETRYABLE`. A Sefin error
list (`erros`/`erro`) is `REJECTED` with `code` the first `Codigo` and
`details` every one; 401/403 and a refused client certificate are `AUTH`.

**The DANFSe is rendered here** (`danfseHtml`): the national DANFSe service was
switched off on 2026-07-01. One self-contained A4 HTML page (inline CSS, the
QR code as inline SVG by chillerlan/php-qrcode, opening
`https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=<key>`), with NT 008's
official pt-BR labels and every value read from the authorized NFS-e, not
from the request. It is stamped `NFS-e SEM VALIDADE JURÍDICA` in homologação
and `NFS-e CANCELADA` once a cancellation is registered. The host prints it or
turns it into a PDF.

### The DPS

```jsonc
{
  "series": 1,                       // 1..89999 (TSSerieDPS)
  "number": 42,                      // 1..999999999999999
  "issuedAt": "2027-03-05T10:00:00-03:00",
  "competence": "2027-03-05",
  "provider": {
    "cnpj": "…", "municipalRegistration": null, "municipalityIbge": "3550308",
    "phone": null, "email": null,
    "simplesNacional": "ME_EPP",                // NOT_OPTANT | MEI | ME_EPP   → opSimpNac 1 | 2 | 3
    "simplesApportionment": "ALL_IN_SIMPLES",   // ME_EPP only: ALL_IN_SIMPLES | ISSQN_OUTSIDE | ALL_OUTSIDE → regApTribSN 1 | 2 | 3
    "specialRegime": "NONE"                     // → regEspTrib 0 (and the other codes of TSRegEspTrib)
  },
  "taker": { "cnpj": "…", "cpf": null, "name": "…", "municipalRegistration": null,
             "address": { "street", "number", "complement", "district", "municipalityIbge", "postalCode" } | null,
             "phone": null, "email": null },
  "service": { "placeIbge": "3550308", "nationalTaxCode": "010501", "municipalTaxCode": null,
               "nbsCode": "115013000", "description": "…" },
  "valueCents": 19990,
  "issqn": { "taxation": "TAXABLE", "withheld": false, "ratePercent": null },
  "approximateTaxPercent": 6.0,      // → totTrib/pTotTribSN; null → indTotTrib 0
  "ibsCbs": { "cst": "000", "classCode": "000001", "operationIndicator": "030101", "personalUse": false } | null
}
```

Every key is present (`null` where it may be absent); an unknown key or a value
outside a table is `INVALID` with one `details` line per field.

**A retry resends the identical `dps`, `issuedAt` included.** When Sefin
answers E0014 (or gave no answer), the service looks the DPS up by its id
(municipality, document, series, number) and compares the digest of the DPS
inside the NFS-e with the one it just signed. The digest covers all of
`infDPS`, `dhEmi` included, so a retry that recomputes `issuedAt` under the
same series and number is `REJECTED` ("a DIFFERENT DPS"), though the NFS-e is
the host's own. Draw the series, number and `issuedAt` once and keep them.

**A Simples Nacional ME** (the platform's own case) sets, in the DPS:
`prest/regTrib/opSimpNac` 3, `regApTribSN` 1 (federal and municipal taxes
apportioned by the Simples), `regEspTrib` 0 (Anexo VI requires 0 for an ME/EPP apportioned
by the Simples), and `valores/trib/totTrib/pTotTribSN` (the Simples'
approximate rate) or `indTotTrib` 0. Whether `issqn.ratePercent` (`pAliq`) is
required or refused depends on the municipality's agreement with the
Sistema Nacional at the competence date (Anexo VI), so it is the host's
input; Sefin answers which with its own code. A non-optant or a MEI that
states an apportionment is `INVALID` here, as Sefin's E0162 would refuse it. NT 009 v1.02 §2.4 adds
three more for a Simples provider, **none of which the published schema
accepts yet**, so none is written: `opSimpNac` 4 (opção pendente),
`prest/regTrib/regApIBSCBSSN` (1 for an ME whose IBS and CBS are apportioned by
the Simples) and `serv/cServ/cAtvSN` (the LC 123/2006 activity code). They are
one field each in `DpsBuilder` once the schema package carries them.

### The layout: NT 009 v1.02 over the v1.01 schemas

The newest schema package Sefin publishes is the Produção Restrita one of
2026-11-24, still `versao="1.01"`: it carries NT 009 v1.01's IBS/CBS groups
but none of v1.02's changes. So `schema/nfse/` is that package, and v1.02 is
followed where it reaches this service, by hand, each place cited:

| NT 009 v1.02 | where it lands | handled by | source |
|---|---|---|---|
| §2.17: the NFS-e id carries the DPS series (5) and a 4-character alphanumeric random code instead of 9 digits | the access key this service reads, answers and accepts in `lookup`/`cancel` | `NfseService::KEY` (`^[0-9]{9}[0-9A-Z]{14}[0-9]{22}[0-9A-Za-z]{4}[0-9]$`, both forms) and the library's `ChaveAcesso` (same pattern, v3.0.0) | NT 009 v1.02, p. 23 |
| §2.18: the `emitRepres` group (`indRepres` 1 legal representative, 2 root CNPJ, 3 attorney; `CNPJ` or `CPF`) | generated by Sefin inside the NFS-e (`NFSe/infNFSe/emitRepres`), never in the DPS | read by the library's `NfseXmlParser` (v3.0.0), answered as `representative: { kind, cnpj, cpf }` and printed on the DANFSe | NT 009 v1.02, pp. 23-24 |
| §2.17, in the cancellation event | `pedRegEvento/infPedReg/chNFSe` and the `PRE` id carry the key; `pedRegEvento_v1.01.xsd` refuses a letter in the code | the event is sent with the real key and validated against the schema with the code's 4 characters read as digits (`NfseService::v101Form`); the key itself is checked by `NfseService::KEY` | NT 009 v1.02, p. 23; `tiposSimples_v1.01.xsd` `TSChaveNFSe` |
| §2.4: `opSimpNac` 4, `regApIBSCBSSN`, `cAtvSN` | the DPS | not written: the schema refuses them (above) | NT 009 v1.02, pp. 8-9 |

The test fixture `tests/fixtures/sefin/nfse-v102-representative.xml` is the
one v1.02 document here: an NFS-e with a §2.17 key and an `emitRepres` group,
written from those pages since no schema can check it. The v1.01 fixture is
validated against `NFSe_v1.01.xsd` in the tests.

`schema/nfse/` is unpacked from
`https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/producao-restrita/esquemas-xsd-producao-restrita-20261124.zip`
(sha256 `1ca83c1a7929f6d5684c9a17700fe3d3a375e4ea12b7ccb832bfc369768902c0`),
files byte for byte (CRLF kept). NT 009 v1.02:
`https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/nt-009-se-cgnfse-v1-02.pdf`
(sha256 `1f68683881d15ec09af01a786ed52861dad0af18d5878665d23d082a5f75a3b0`).
Error codes: Anexo VI v1.04.02 (DPS) and Anexo II (events).

### Decision: the NFS-e library (FUT-2242)

**marcelabeh/emissor-nfse-nacional 3.0.0** builds the DPS and the cancel
event and reads the NFS-e; the sidecar keeps its own transport, signing step
and DANFSe. Compared on 2026-12-07 (Packagist and the repositories):

| library | last release / commit | NT 008 (DANFSe) | NT 009 IBS/CBS | NT 009 v1.02 (§2.17, §2.18) | sped-common | licence |
|---|---|---|---|---|---|---|
| **marcelabeh/emissor-nfse-nacional** | v3.0.0, 2026-12-07 / 2026-12-06 | no DANFSe | v1.01 groups; schemas of 2026-11-24 | **yes, both** (the only one) | yes (^5.1) | LGPL-3.0-or-later |
| mendesalexandre/php-nfse-nacional | v0.48.2, 2026-11-23 | yes (TCPDF) | v1.01, schemas of 2026-10-20 | no | no (Guzzle/PSR-18) | MIT |
| nfse-nacional/nfse-php | v1.27.0-beta, 2026-11-30 / 2026-12-04 | partial | v1.01 + `regApIBSCBSSN` in its DTOs; schemas of 2026-10-20 | no | no (Guzzle, spatie DTO) | MIT |
| quantumtecnology/nfse-nacional | 3.5.0, 2026-10-13 | yes (sped-da dev-master) | v1.01 | no | yes | MIT |
| alves/nfse-php-brazil | v7.0.0, 2026-11-04 | no | no (municipal providers) | no | yes | MIT |

Why: it is the only one that writes NT 009 v1.02's key and reads `emitRepres`,
it targets the newest schemas, and it sits on sped-common, as sped-nfe does,
so one `Certificate` and one `Signer` serve both modules. What is not used:
every one of the five, this one included, writes the private key to a
temporary file to hand cURL a path (its `CertificateManager`/`CurlHttpClient`),
which this service never does; so the sidecar sends through
`Nfse/Transport/CurlSefinTransport` (the NF-e transport's in-memory mTLS). None
renders a DANFSe from the national layout that is current and dependency-light,
so `Nfse/Danfse.php` draws it. LGPL-3.0 is met by using the library unmodified
as a Composer dependency.

No PHP extension is added: the library needs `dom`, `openssl`, `curl`,
`zlib`, `mbstring`, which `extensions.json` already lists.

## Tests

```bash
composer install            # in this folder
vendor/bin/phpunit --testsuite unit
vendor/bin/phpunit --testsuite live   # skips without the variables below
```

The unit suite needs no certificate: it makes a throwaway self-signed A1 in
the test (never written to the repository), validates the signed XML against
the schema package's XSD, plays recorded SEFAZ replies
(`tests/fixtures/sefaz/`) and recorded Sefin Nacional answers
(`tests/fixtures/sefin/`), boots the service with `php -S` to read its request
log after a wrong password, checks that no call writes a file, and drives the
real cURL transport against a local TLS server that never accepts, drops or
hangs after the upload, or refuses the client certificate. CI runs it on every
change under `sidecar/`, and builds the image.

The live suite runs the acceptance against SEFAZ homologação with a real A1 of
a CNPJ accredited for NFC-e: `FISCAL_TEST_PFX_BASE64`,
`FISCAL_TEST_PFX_PASSWORD`, `FISCAL_TEST_CSC`, `FISCAL_TEST_CSC_ID`,
`FISCAL_TEST_CNPJ`, `FISCAL_TEST_UF`; optionally `FISCAL_TEST_IE`,
`FISCAL_TEST_MUNICIPALITY_IBGE`, `FISCAL_TEST_MUNICIPALITY`,
`FISCAL_TEST_TAX_REGIME`, `FISCAL_TEST_SERIES` (default 889), and
`FISCAL_TEST_BASE_URL` to drive a running service. It runs with SEFAZ's
certificate verified, so its first pass also proves the trust store. Mutual
TLS cannot cross an intercepting proxy, so run it where the machine reaches
SEFAZ directly.

## Versions

marcelabeh/emissor-nfse-nacional `3.0.0` and chillerlan/php-qrcode `6.0.1`
for the NFS-e, against the Produção Restrita schemas of 2026-11-24 (NFS-e
v1.01) and the layout of NT 009 v1.02.

sped-nfe `5.2.14`, schema package `PL_010i` (Pacote de Liberação 010i), which
carries NT 2026.008's `vUnComLiq`/`vProdLiq`/`vProdLiqTot` and NT 2026.006's
`gPgtoVinc`. It also has the Simples Nacional fields of the IBS and the CBS
(`tpRegimeIBSCBS`, `cAtivSN`, `gTribSN`); since `@12-apps/fiscal` 1.15.0 the
service writes each one the document carries ("The Simples Nacional", under
[Endpoints](#endpoints)).
