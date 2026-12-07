<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse;

use Composer\InstalledVersions;
use Fiscal\Sidecar\Http\Request;
use Fiscal\Sidecar\Http\Response;
use Fiscal\Sidecar\Http\Router;
use Fiscal\Sidecar\Module;
use Fiscal\Sidecar\Nfe\Input;
use Fiscal\Sidecar\Nfse\Transport\SefinTransport;

/**
 * The NFS-e of the Sistema Nacional (`/nfse/...`): marcelabeh/emissor-nfse-nacional
 * builds the DPS and the cancellation event and reads the NFS-e; the sidecar
 * signs, sends over its own in-memory mTLS transport and draws the DANFSe.
 */
final class NfseModule implements Module
{
    /** The schemas in `schema/nfse/` (Produção Restrita package of 2026-11-24). */
    public const SCHEMES = 'NFSe_v1.01-20261124';
    /** The layout the DPS follows (Nota Técnica 009 v1.02 of the Sistema Nacional NFS-e). */
    public const LAYOUT = 'NT009-v1.02';
    public const LIBRARY = 'marcelabeh/emissor-nfse-nacional';
    public const QR_LIBRARY = 'chillerlan/php-qrcode';

    public function __construct(private readonly SefinTransport $transport)
    {
    }

    public function register(Router $router): void
    {
        $router->add('POST', '/nfse/issue', fn (Request $r): Response => $this->service()->issue(self::in($r)));
        $router->add('POST', '/nfse/lookup', fn (Request $r): Response => $this->service()->lookup(self::in($r)));
        $router->add('POST', '/nfse/cancel', fn (Request $r): Response => $this->service()->cancel(self::in($r)));
    }

    public function libraries(): array
    {
        return [
            self::LIBRARY => (string) InstalledVersions::getPrettyVersion(self::LIBRARY),
            self::QR_LIBRARY => (string) InstalledVersions::getPrettyVersion(self::QR_LIBRARY),
        ];
    }

    public function health(): array
    {
        return ['nfseSchemas' => self::SCHEMES, 'nfseLayout' => self::LAYOUT, 'sefinTlsVerify' => $this->transport->verifiesServer()];
    }

    /** A fresh service per call: nothing one call opens is reachable from the next. */
    private function service(): NfseService
    {
        return new NfseService($this->transport);
    }

    private static function in(Request $request): Input
    {
        return new Input($request->json());
    }
}
