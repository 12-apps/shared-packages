<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse;

use Fiscal\Sidecar\Nfe\Transport\TransportFailure;
use Fiscal\Sidecar\Nfse\Transport\SefinTransport;
use NFePHP\Common\Certificate;

/**
 * The Sistema Nacional NFS-e API (Sefin Nacional), one call per method: every
 * document travels as gzip + base64 inside JSON, both ways. Over mTLS with the
 * certificate of the call, through a `SefinTransport`; nothing here keeps
 * anything between two calls.
 *
 * A transport failure (`TransportFailure`) is thrown as is: whether a timeout
 * after the upload is settled by a lookup is `NfseService`'s decision.
 */
final class Sefin
{
    /** `tpAmb` → the API's base address (Manual de Contribuintes, APIs do Emissor Nacional). */
    public const BASES = [
        1 => 'https://sefin.nfse.gov.br/sefinnacional',
        2 => 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional',
    ];

    /** The most a decompressed document may weigh: a DPS is a few kilobytes. */
    private const MAX_XML_BYTES = 5_000_000;

    public function __construct(
        private readonly SefinTransport $transport,
        private readonly int $environment,
        private readonly Certificate $certificate,
    ) {
    }

    /** `POST /nfse`: the signed DPS; a 201 carries the NFS-e. */
    public function submitDps(string $signedDps): SefinAnswer
    {
        return $this->call('POST', '/nfse', ['dpsXmlGZipB64' => self::pack($signedDps)]);
    }

    /** `GET /nfse/{chaveAcesso}`. */
    public function nfse(string $accessKey): SefinAnswer
    {
        return $this->call('GET', '/nfse/' . rawurlencode($accessKey), null);
    }

    /** `GET /dps/{idDps}`: the access key of the NFS-e a DPS became, if any. */
    public function dps(string $dpsId): SefinAnswer
    {
        return $this->call('GET', '/dps/' . rawurlencode($dpsId), null);
    }

    /** `POST /nfse/{chaveAcesso}/eventos`: a signed `pedRegEvento`. */
    public function submitEvent(string $accessKey, string $signedEvent): SefinAnswer
    {
        return $this->call(
            'POST',
            '/nfse/' . rawurlencode($accessKey) . '/eventos',
            ['pedidoRegistroEventoXmlGZipB64' => self::pack($signedEvent)],
        );
    }

    /** `GET /nfse/{chaveAcesso}/eventos/{tipoEvento}/{numSeqEvento}`. */
    public function event(string $accessKey, string $type, int $sequence): SefinAnswer
    {
        return $this->call('GET', '/nfse/' . rawurlencode($accessKey) . "/eventos/$type/$sequence", null);
    }

    public static function pack(string $xml): string
    {
        return base64_encode((string) gzencode($xml, 9));
    }

    /** The XML in a `…XmlGZipB64` field, or null when it is absent or not gzip + base64. */
    public static function unpack(mixed $field): ?string
    {
        if (!is_string($field) || $field === '') {
            return null;
        }
        $zipped = base64_decode($field, true);
        if ($zipped === false) {
            return null;
        }
        $xml = @gzdecode($zipped, self::MAX_XML_BYTES);
        return is_string($xml) && $xml !== '' ? $xml : null;
    }

    /**
     * @param array<string, string>|null $body
     * @throws TransportFailure
     */
    private function call(string $method, string $path, ?array $body): SefinAnswer
    {
        $url = self::BASES[$this->environment] . $path;
        $json = $body === null ? null : (string) json_encode($body, JSON_UNESCAPED_SLASHES);
        return SefinAnswer::from($this->transport->send($method, $url, $json, $this->certificate));
    }
}
