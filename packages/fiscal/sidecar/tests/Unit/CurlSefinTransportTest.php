<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Tests\Unit;

use Fiscal\Sidecar\Nfe\Credentials;
use Fiscal\Sidecar\Nfe\Transport\CurlTransport;
use Fiscal\Sidecar\Nfe\Transport\TransportFailure;
use Fiscal\Sidecar\Nfse\Transport\CurlSefinTransport;
use Fiscal\Sidecar\Tests\Support\ThrowawayCertificate;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** The NFS-e transport: JSON over the NF-e transport's own in-memory mTLS. */
final class CurlSefinTransportTest extends TestCase
{
    public function testTheKeyTravelsInMemoryAndTheServerIsVerified(): void
    {
        $throwaway = ThrowawayCertificate::create();
        $certificate = Credentials::open(['pfx' => $throwaway->pfx, 'password' => $throwaway->password]);
        $transport = new CurlSefinTransport(new CurlTransport());

        $post = $transport->options('POST', 'https://sefin.example/nfse', '{"dpsXmlGZipB64":"x"}', $certificate);
        $get = $transport->options('GET', 'https://sefin.example/nfse/1', null, $certificate);

        self::assertTrue($transport->verifiesServer());
        self::assertStringContainsString('PRIVATE KEY', (string) $post[CURLOPT_SSLKEY_BLOB]);
        self::assertArrayNotHasKey(CURLOPT_SSLKEY, $post, 'no key file path');
        self::assertArrayNotHasKey(CURLOPT_SSLCERT, $post, 'no certificate file path');
        self::assertTrue($post[CURLOPT_SSL_VERIFYPEER]);
        self::assertSame('{"dpsXmlGZipB64":"x"}', $post[CURLOPT_POSTFIELDS]);
        self::assertContains('Content-Type: application/json', $post[CURLOPT_HTTPHEADER]);
        self::assertTrue($get[CURLOPT_HTTPGET]);
        self::assertArrayNotHasKey(CURLOPT_POSTFIELDS, $get);
        self::assertFalse((new CurlSefinTransport(new CurlTransport(30, false)))->verifiesServer());
    }

    /** @return array<string, array{0: int, 1: float, 2: int, 3: string|null}> */
    public static function outcomes(): array
    {
        return [
            '201 authorized' => [0, 100.0, 201, null],
            '400 rejection is an answer' => [0, 100.0, 400, null],
            '404 not found is an answer' => [0, 0.0, 404, null],
            '401 is an answer the service reads as AUTH' => [0, 100.0, 401, null],
            '403 from the verified host refuses the certificate' => [0, 100.0, 403, TransportFailure::TLS_REFUSED],
            '429 rate limit' => [0, 100.0, 429, TransportFailure::REFUSED],
            '502 after the upload' => [0, 100.0, 502, TransportFailure::NO_ANSWER],
            'connection refused' => [CURLE_COULDNT_CONNECT, 0.0, 0, TransportFailure::NOT_SENT],
            'timeout after the upload' => [CURLE_OPERATION_TIMEDOUT, 100.0, 0, TransportFailure::NO_ANSWER],
        ];
    }

    #[DataProvider('outcomes')]
    public function testWhatCameBackIsAnAnswerOrAClassifiedFailure(int $errno, float $uploaded, int $status, ?string $kind): void
    {
        $failure = CurlSefinTransport::classify($errno, '', $uploaded, $status, 0, true);

        self::assertSame($kind, $failure?->kind);
    }
}
