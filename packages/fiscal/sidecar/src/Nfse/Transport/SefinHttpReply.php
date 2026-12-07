<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse\Transport;

/** One HTTP answer of the API: its status and its body, verbatim. */
final class SefinHttpReply
{
    public function __construct(
        public readonly int $status,
        public readonly string $body,
    ) {
    }

    /**
     * The body as a JSON object, or `null` when it is not one (an HTML error
     * page of a proxy, an empty body).
     *
     * @return array<string, mixed>|null
     */
    public function json(): ?array
    {
        $decoded = json_decode($this->body, true, 64);
        return is_array($decoded) && !array_is_list($decoded) ? $decoded : null;
    }
}
