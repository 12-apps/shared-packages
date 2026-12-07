<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Tests\Support;

use Fiscal\Sidecar\Nfe\Credentials;
use Fiscal\Sidecar\Nfse\Sefin;
use Fiscal\Sidecar\Nfse\Transport\SefinHttpReply;
use MarcelaBeh\EmissorNfseNacional\Domain\Entity\Evento;
use MarcelaBeh\EmissorNfseNacional\Domain\Enum\TipoEvento;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\ChaveAcesso;
use MarcelaBeh\EmissorNfseNacional\Infrastructure\Xml\Builder\EventoXmlBuilder;
use NFePHP\Common\Signer;

/**
 * The recorded answers of `tests/fixtures/sefin/`, filled in: the NFS-e and
 * event templates get the request's own DPS and key, and are signed by a
 * throwaway "Sefin" certificate, as Sefin signs what it returns.
 */
final class SefinFixtures
{
    public const DIR = __DIR__ . '/../fixtures/sefin/';
    /** v1.01's key: 27 digits after the inscription. */
    public const KEY_V101 = '35503082211222333000181000000000004227031234567890';
    /** NT 009 v1.02 §2.17's key: the DPS series (00001) and an alphanumeric code (K7Q2). */
    public const KEY_V102 = '355030822112223330001810000000000042270300001K7Q25';

    private static ?ThrowawayCertificate $sefin = null;

    /** @return array<string, mixed> the `dps` of a request: an ME of the Simples Nacional, a company taker */
    public static function dps(array $override = []): array
    {
        return array_replace_recursive([
            'series' => 1,
            'number' => 42,
            'issuedAt' => '2027-03-05T10:00:00-03:00',
            'competence' => '2027-03-05',
            'provider' => [
                'cnpj' => '11222333000181',
                'municipalRegistration' => null,
                'municipalityIbge' => '3550308',
                'phone' => null,
                'email' => null,
                'simplesNacional' => 'ME_EPP',
                'simplesApportionment' => 'ALL_IN_SIMPLES',
                'specialRegime' => 'NONE',
            ],
            'taker' => [
                'cnpj' => '11444777000161',
                'cpf' => null,
                'name' => 'Loja Exemplo Ltda',
                'municipalRegistration' => null,
                'address' => [
                    'street' => 'Rua das Flores',
                    'number' => '10',
                    'complement' => null,
                    'district' => 'Centro',
                    'municipalityIbge' => '3304557',
                    'postalCode' => '20010000',
                ],
                'phone' => null,
                'email' => 'financeiro@example.com',
            ],
            'service' => [
                'placeIbge' => '3550308',
                'nationalTaxCode' => '010501',
                'municipalTaxCode' => null,
                'nbsCode' => '115013000',
                'description' => 'Licenciamento de software - assinatura mensal',
            ],
            'valueCents' => 19990,
            'issqn' => ['taxation' => 'TAXABLE', 'withheld' => false, 'ratePercent' => null],
            'approximateTaxPercent' => 6.0,
            'ibsCbs' => ['cst' => '000', 'classCode' => '000001', 'operationIndicator' => '030101', 'personalUse' => false],
        ], $override);
    }

    /** @return array<string, mixed> */
    public static function body(ThrowawayCertificate $certificate, array $fields): array
    {
        return [
            'environment' => 'homologacao',
            'certificate' => ['pfxBase64' => $certificate->base64(), 'password' => $certificate->password],
        ] + $fields;
    }

    /** The signed DPS a `POST /nfse` request carried. */
    public static function dpsOf(array $request): string
    {
        return (string) Sefin::unpack($request['json']['dpsXmlGZipB64'] ?? null);
    }

    /** An authorized NFS-e wrapping `$signedDps`, signed by "Sefin". */
    public static function nfse(string $signedDps, string $template = 'nfse-v101', string $key = self::KEY_V101): string
    {
        $dps = (string) preg_replace('/^<\?xml[^>]*\?>\s*/', '', $signedDps);
        $xml = strtr((string) file_get_contents(self::DIR . "$template.xml"), ['{{DPS}}' => $dps, '{{KEY}}' => $key]);
        return self::signAgain(trim($xml), 'infNFSe');
    }

    /** A registered cancellation event of `$key`, signed by "Sefin". */
    public static function cancelEvent(string $key = self::KEY_V101, ?string $signedRequest = null): string
    {
        $request = $signedRequest ?? Signer::sign(
            self::sefin(),
            (new EventoXmlBuilder())->build(new Evento(
                TipoEvento::CANCELAMENTO,
                new ChaveAcesso($key),
                new \DateTimeImmutable('2027-03-05T11:00:00-03:00'),
                'fiscal-sidecar-1',
                2,
                '11222333000181',
                null,
                '1',
                'Emitida com o valor errado',
            )),
            'infPedReg',
            'Id',
            OPENSSL_ALGO_SHA256,
            [true, false, null, null],
            'pedRegEvento',
        );
        $request = (string) preg_replace('/^<\?xml[^>]*\?>\s*/', '', $request);
        $xml = strtr((string) file_get_contents(self::DIR . 'event-cancel.xml'), ['{{PEDIDO}}' => $request, '{{KEY}}' => $key]);
        return self::signAgain(trim($xml), 'infEvento');
    }

    /** `POST /nfse` 201: the NFS-e of the DPS the request carried. */
    public static function issued(string $template = 'nfse-v101', string $key = self::KEY_V101): callable
    {
        return static fn (array $request): SefinHttpReply => self::json(201, [
            'tipoAmbiente' => 2,
            'versaoAplicativo' => 'SefinNacional_1.5.0',
            'dataHoraProcessamento' => '2027-03-05T10:00:03.1234567-03:00',
            'idDps' => 'DPS355030821122233300018100001000000000000042',
            'chaveAcesso' => $key,
            'nfseXmlGZipB64' => Sefin::pack(self::nfse(self::dpsOf($request), $template, $key)),
            'alertas' => [['Codigo' => 'A0001', 'Descricao' => 'Alerta de teste.', 'Complemento' => null]],
        ]);
    }

    /** `GET /nfse/{chave}` 200 with the NFS-e of `$signedDps`. */
    public static function found(string $signedDps, string $template = 'nfse-v101', string $key = self::KEY_V101): SefinHttpReply
    {
        return self::json(200, [
            'tipoAmbiente' => 2,
            'versaoAplicativo' => 'SefinNacional_1.5.0',
            'dataHoraProcessamento' => '2027-03-05T10:05:00.1234567-03:00',
            'chaveAcesso' => $key,
            'nfseXmlGZipB64' => Sefin::pack(self::nfse($signedDps, $template, $key)),
        ]);
    }

    /** `GET /dps/{id}` 200. */
    public static function dpsFound(string $key = self::KEY_V101): SefinHttpReply
    {
        return self::json(200, [
            'tipoAmbiente' => 2,
            'versaoAplicativo' => 'SefinNacional_1.5.0',
            'dataHoraProcessamento' => '2027-03-05T10:05:00.1234567-03:00',
            'idDps' => 'DPS355030821122233300018100001000000000000042',
            'chaveAcesso' => $key,
        ]);
    }

    /** `POST /nfse/{chave}/eventos` 201 or `GET …/eventos/101101/1` 200. */
    public static function event(int $status = 201, string $key = self::KEY_V101): SefinHttpReply
    {
        return self::json($status, [
            'tipoAmbiente' => 2,
            'versaoAplicativo' => 'SefinNacional_1.5.0',
            'dataHoraProcessamento' => '2027-03-05T11:00:04.1234567-03:00',
            'eventoXmlGZipB64' => Sefin::pack(self::cancelEvent($key)),
        ]);
    }

    /**
     * `$xml` re-encoded as UTF-16 (`LE` or `BE`, with its BOM) and declaring a
     * DTD whose external entity reads `$file`: the entity replaces the NFS-e
     * number, or opens the root of any other document. Its bytes hold no
     * ASCII `<!DOCTYPE`, so only a parsed check can see the DTD.
     */
    public static function hostile(string $xml, string $file, string $order): string
    {
        $body = (string) preg_replace('/^<\?xml[^>]*\?>\s*/', '', $xml);
        $body = str_contains($body, '<nNFSe>')
            ? (string) preg_replace('#<nNFSe>[^<]*</nNFSe>#', '<nNFSe>&e;</nNFSe>', $body, 1)
            : (string) preg_replace('/^(<[^>]+>)/', '$1&e;', $body, 1);
        $declared = '<?xml version="1.0" encoding="UTF-16"?>'
            . '<!DOCTYPE x [<!ENTITY e SYSTEM "file://' . $file . '">]>' . $body;
        return $order === 'BE'
            ? "\xFE\xFF" . mb_convert_encoding($declared, 'UTF-16BE', 'UTF-8')
            : "\xFF\xFE" . mb_convert_encoding($declared, 'UTF-16LE', 'UTF-8');
    }

    /** `$xml` answered as Sefin would, gzip + base64 in `$field`. */
    public static function packed(int $status, string $field, string $xml): SefinHttpReply
    {
        return self::json($status, ['tipoAmbiente' => 2, $field => Sefin::pack($xml)]);
    }

    /** A recorded JSON file, as answered with `$status`. */
    public static function recorded(int $status, string $name): SefinHttpReply
    {
        return new SefinHttpReply($status, (string) file_get_contents(self::DIR . "$name.json"));
    }

    /** @param array<string, mixed> $body */
    private static function json(int $status, array $body): SefinHttpReply
    {
        return new SefinHttpReply($status, (string) json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    }

    /**
     * Sign `$tag` with "Sefin"'s certificate, appending the Signature to the
     * root. `Signer::sign` returns a document untouched once it holds any
     * Signature, and Sefin's envelope holds the issuer's (the DPS, the
     * pedRegEvento), so its private builder is called directly.
     */
    private static function signAgain(string $xml, string $tag): string
    {
        $dom = new \DOMDocument('1.0', 'UTF-8');
        $dom->preserveWhiteSpace = false;
        $dom->loadXML($xml);
        $node = $dom->getElementsByTagName($tag)->item(0);
        $create = new \ReflectionMethod(Signer::class, 'createSignature');
        $create->invoke(null, self::sefin(), $dom, $dom->documentElement, $node, 'Id', OPENSSL_ALGO_SHA256, [true, false, null, null]);
        return (string) $dom->saveXML($dom->documentElement);
    }

    private static function sefin(): \NFePHP\Common\Certificate
    {
        self::$sefin ??= ThrowawayCertificate::create('00394460005887');
        return Credentials::open(['pfx' => self::$sefin->pfx, 'password' => self::$sefin->password]);
    }
}
