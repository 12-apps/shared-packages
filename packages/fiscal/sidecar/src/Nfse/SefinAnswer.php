<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse;

use Fiscal\Sidecar\Nfse\Transport\SefinHttpReply;

/**
 * One answer of the Sefin Nacional API, read: its HTTP status, its JSON and
 * the errors it lists. The API spells the list `erros` (a list) or `erro` (one
 * object or a list), and each entry's keys `Codigo`/`codigo`,
 * `Descricao`/`descricao`, `Complemento`/`complemento`; every spelling seen in
 * the published examples is read.
 */
final class SefinAnswer
{
    /**
     * @param array<string, mixed> $json
     * @param list<array{code: string|null, message: string, complement: string|null}> $errors
     */
    private function __construct(
        public readonly int $status,
        public readonly array $json,
        public readonly array $errors,
        public readonly string $raw,
    ) {
    }

    public static function from(SefinHttpReply $reply): self
    {
        $json = $reply->json() ?? [];
        return new self($reply->status, $json, self::errorsOf($json), $reply->body);
    }

    public function ok(): bool
    {
        return $this->status >= 200 && $this->status < 300;
    }

    public function notFound(): bool
    {
        return $this->status === 404;
    }

    public function string(string $field): ?string
    {
        $value = $this->json[$field] ?? null;
        return is_string($value) && $value !== '' ? $value : null;
    }

    /** The XML of a `…XmlGZipB64` field. */
    public function xml(string $field): ?string
    {
        return Sefin::unpack($this->json[$field] ?? null);
    }

    public function hasError(string ...$codes): bool
    {
        foreach ($this->errors as $error) {
            if (in_array($error['code'], $codes, true)) {
                return true;
            }
        }
        return false;
    }

    /** @return list<string> `E0001: message (complement)`, one per error */
    public function errorLines(): array
    {
        return array_map(
            static fn (array $e): string => ($e['code'] !== null ? $e['code'] . ': ' : '') . $e['message']
                . ($e['complement'] !== null ? " ({$e['complement']})" : ''),
            $this->errors,
        );
    }

    /** @return list<string> the `alertas` of an accepted call, read like its errors */
    public function alerts(): array
    {
        $alerts = $this->json['alertas'] ?? null;
        return is_array($alerts) ? (new self(0, ['erros' => $alerts], self::errorsOf(['erros' => $alerts]), ''))->errorLines() : [];
    }

    /**
     * @param array<string, mixed> $json
     * @return list<array{code: string|null, message: string, complement: string|null}>
     */
    private static function errorsOf(array $json): array
    {
        $found = [];
        foreach (['erros', 'Erros', 'erro', 'Erro'] as $key) {
            $list = $json[$key] ?? null;
            if (!is_array($list)) {
                continue;
            }
            foreach (array_is_list($list) ? $list : [$list] as $entry) {
                if (!is_array($entry)) {
                    continue;
                }
                $code = self::field($entry, 'Codigo');
                $message = self::field($entry, 'Descricao') ?? self::field($entry, 'Mensagem') ?? '';
                if ($code === null && $message === '') {
                    continue;
                }
                $found[] = ['code' => $code, 'message' => $message, 'complement' => self::field($entry, 'Complemento')];
            }
        }
        return $found;
    }

    /** @param array<mixed> $entry */
    private static function field(array $entry, string $name): ?string
    {
        $value = $entry[$name] ?? $entry[lcfirst($name)] ?? null;
        return is_scalar($value) && trim((string) $value) !== '' ? trim((string) $value) : null;
    }
}
