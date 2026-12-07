<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Tests\Support;

use Fiscal\Sidecar\Nfe\Transport\TransportFailure;
use Fiscal\Sidecar\Nfse\Transport\SefinHttpReply;
use Fiscal\Sidecar\Nfse\Transport\SefinTransport;
use NFePHP\Common\Certificate;
use RuntimeException;

/**
 * Plays the Sefin Nacional API from queued answers, one per call, in order: a
 * `SefinHttpReply` is answered, a `TransportFailure` thrown. A callable is
 * called with what the request carried (so an answer can embed the DPS the
 * request just signed). Every request is kept in `$sent`.
 */
final class RecordedSefinTransport implements SefinTransport
{
    /** @var list<SefinHttpReply|TransportFailure|callable(array{method: string, url: string, json: array<string, mixed>|null}): SefinHttpReply> */
    private array $queue;

    /** @var list<array{method: string, url: string, json: array<string, mixed>|null, certificate: string}> */
    public array $sent = [];

    public function __construct(SefinHttpReply|TransportFailure|callable ...$answers)
    {
        $this->queue = array_values($answers);
    }

    public function send(string $method, string $url, ?string $json, Certificate $certificate): SefinHttpReply
    {
        $request = [
            'method' => $method,
            'url' => $url,
            'json' => $json === null ? null : json_decode($json, true, 16, JSON_THROW_ON_ERROR),
        ];
        $this->sent[] = $request + ['certificate' => (string) $certificate->publicKey];
        if ($this->queue === []) {
            throw new RuntimeException("No recorded Sefin answer left for $method $url");
        }
        $next = array_shift($this->queue);
        if ($next instanceof TransportFailure) {
            throw $next;
        }
        return $next instanceof SefinHttpReply ? $next : $next($request);
    }

    /** Recorded answers come from no server at all. */
    public function verifiesServer(): bool
    {
        return false;
    }
}
