<?php

declare(strict_types=1);

namespace Fiscal\Sidecar;

use Fiscal\Sidecar\Http\Router;

/**
 * One document library behind the service: sped-nfe (models 55 and 65,
 * `Nfe\NfeModule`) and the Sistema Nacional NFS-e (`/nfse/...`,
 * `Nfse\NfseModule`), listed in `Kernel::modules()`.
 */
interface Module
{
    public function register(Router $router): void;

    /**
     * The libraries this module runs, by name, with their installed version.
     *
     * @return array<string, string>
     */
    public function libraries(): array;

    /**
     * What this module adds to `/health`.
     *
     * @return array<string, scalar>
     */
    public function health(): array;
}
