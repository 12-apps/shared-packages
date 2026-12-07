<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse\Transport;

use Fiscal\Sidecar\Nfe\Transport\TransportFailure;
use NFePHP\Common\Certificate;

/**
 * Talks to the Sistema Nacional NFS-e API (Sefin Nacional) over mutual TLS:
 * JSON in, JSON out. Unlike SEFAZ's SOAP services, the API answers a refusal
 * with an HTTP 4xx carrying its JSON (`erros`), so a status below 500 comes
 * back as an answer for the service to read; only what never got an answer is
 * thrown, sorted by {@see TransportFailure}.
 */
interface SefinTransport
{
    /**
     * @param 'GET'|'POST' $method
     * @param string|null $json the body of a POST
     * @throws TransportFailure
     */
    public function send(string $method, string $url, ?string $json, Certificate $certificate): SefinHttpReply;

    /** Whether the API's server certificate is verified. */
    public function verifiesServer(): bool;
}
