<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse\Transport;

use Fiscal\Sidecar\Nfe\Transport\CurlTransport;
use Fiscal\Sidecar\Nfe\Transport\TransportFailure;
use NFePHP\Common\Certificate;

/**
 * cURL to the NFS-e API with exactly the NF-e transport's connection: the
 * client certificate in memory (`CURLOPT_SSLKEY_BLOB`, nothing written to
 * disk), the server verified against the same trust store, the same timeouts
 * (`FISCAL_SEFAZ_*`). An HTTP status below 500, other than 403, 408 and 429,
 * is the API's own answer and is returned; everything else is a
 * {@see TransportFailure}, classified as {@see CurlTransport::classify()} does.
 */
final class CurlSefinTransport implements SefinTransport
{
    public function __construct(private readonly CurlTransport $connection)
    {
    }

    public static function fromEnvironment(): self
    {
        return new self(CurlTransport::fromEnvironment());
    }

    public function verifiesServer(): bool
    {
        return $this->connection->verifiesServer();
    }

    /**
     * Every cURL option of one request — public so a test can read what is set.
     *
     * @return array<int, mixed>
     */
    public function options(string $method, string $url, ?string $json, Certificate $certificate): array
    {
        $headers = ['Accept: application/json'];
        $options = [CURLOPT_URL => $url];
        if ($method === 'POST') {
            $body = $json ?? '';
            $options += [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body];
            $headers[] = 'Content-Type: application/json';
            $headers[] = 'Content-Length: ' . strlen($body);
        } else {
            $options += [CURLOPT_HTTPGET => true];
        }
        return $options + [CURLOPT_HTTPHEADER => $headers] + $this->connection->connectionOptions($certificate);
    }

    public function send(string $method, string $url, ?string $json, Certificate $certificate): SefinHttpReply
    {
        $curl = curl_init();
        curl_setopt_array($curl, $this->options($method, $url, $json, $certificate));
        $body = curl_exec($curl);
        $errno = curl_errno($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
        $text = is_string($body) ? $body : '';
        $failure = self::classify(
            $errno,
            curl_error($curl),
            // A GET carries no body: it "went out" once the connection answered at all.
            $method === 'GET' ? ($status > 0 ? 1.0 : 0.0) : (float) curl_getinfo($curl, CURLINFO_SIZE_UPLOAD),
            $status,
            (int) curl_getinfo($curl, CURLINFO_HTTP_CONNECTCODE),
            $this->connection->verifiesServer(),
            $text,
        );
        curl_close($curl);
        if ($failure !== null) {
            throw $failure;
        }
        return new SefinHttpReply($status, $text);
    }

    /**
     * `null` when the API answered (any status below 500 but 403, 408 and
     * 429); otherwise what went wrong, as the NF-e transport reads it.
     */
    public static function classify(
        int $errno,
        string $error,
        float $uploaded,
        int $status,
        int $proxyConnect,
        bool $verified,
        string $body = '',
    ): ?TransportFailure {
        if ($errno === 0 && $status >= 200 && $status < 500 && !in_array($status, [403, 408, 429], true)) {
            return null;
        }
        return CurlTransport::classify($errno, $error, $uploaded, $status, $proxyConnect, $verified, $body);
    }
}
