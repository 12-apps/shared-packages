<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse;

use DOMDocument;
use DOMXPath;
use Fiscal\Sidecar\ErrorClass;
use Fiscal\Sidecar\ServiceError;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\ChaveAcesso;
use MarcelaBeh\EmissorNfseNacional\Infrastructure\Xml\Parser\NfseXmlParser;

/**
 * One authorized NFS-e as Sefin returned it, read. The summary (key, number,
 * `dhProc`, the `emitRepres` group of NT 009 v1.02 §2.18) comes from
 * marcelabeh/emissor-nfse-nacional's `NfseXmlParser`; the DANFSe's facts are
 * read here by path, so the page never depends on the parser's array shape.
 *
 * The key is accepted in both forms: v1.01's (27 digits after the inscription)
 * and v1.02's (§2.17: the DPS series and an alphanumeric 4-character code in
 * place of the 9-digit one).
 */
final class NfseDocument
{
    /** NT 009 v1.02 §2.18 `indRepres`. */
    public const REPRESENTATION = [
        '1' => 'LEGAL_REPRESENTATIVE',
        '2' => 'ROOT_CNPJ',
        '3' => 'ATTORNEY',
    ];

    private readonly DOMXPath $path;

    /**
     * @param array<string, mixed> $summary the parser's entry
     */
    private function __construct(
        public readonly string $xml,
        public readonly string $accessKey,
        private readonly array $summary,
        DOMDocument $dom,
    ) {
        $this->path = new DOMXPath($dom);
    }

    /** @throws ServiceError INTERNAL when Sefin's answer is not an NFS-e */
    public static function read(string $xml): self
    {
        // Sefin's documents carry no DTD; one that does is refused before any parser sees it.
        if (stripos($xml, '<!DOCTYPE') !== false) {
            throw self::unreadable('it declares a DTD');
        }
        $dom = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $loaded = $dom->loadXML($xml, LIBXML_NONET);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        $summary = $loaded ? ((new NfseXmlParser())->parse($xml)[0] ?? null) : null;
        $key = is_array($summary) ? ChaveAcesso::doIdNfse($summary['id'] ?? null) : null;
        if ($key === null) {
            throw self::unreadable('no infNFSe with a valid Id');
        }
        return new self($xml, $key, $summary, $dom);
    }

    public function number(): ?string
    {
        return self::text($this->summary['numero'] ?? null);
    }

    /** `dhProc`: when Sefin authorized it. */
    public function authorizedAt(): ?string
    {
        return self::text($this->summary['dataHoraEmissaoNfse'] ?? null);
    }

    public function dpsId(): ?string
    {
        return $this->value('//*[local-name()="infDPS"]/@Id');
    }

    /** The DigestValue of the DPS signature inside the NFS-e: which DPS this is. */
    public function dpsDigest(): ?string
    {
        return $this->value('//*[local-name()="DPS"]/*[local-name()="Signature"]//*[local-name()="DigestValue"]');
    }

    /**
     * Who issued it on the provider's behalf (NT 009 v1.02 §2.18); null when
     * the provider issued it itself.
     *
     * @return array{kind: string, cnpj: string|null, cpf: string|null}|null
     */
    public function representative(): ?array
    {
        $group = $this->summary['emitRepres'] ?? null;
        if (!is_array($group)) {
            return null;
        }
        return [
            'kind' => self::REPRESENTATION[(string) ($group['indRepres'] ?? '')] ?? 'UNKNOWN',
            'cnpj' => self::text($group['cnpj'] ?? null),
            'cpf' => self::text($group['cpf'] ?? null),
        ];
    }

    /** The first node's text at `$query`, or null. */
    public function value(string $query): ?string
    {
        $nodes = $this->path->query($query);
        $node = $nodes === false ? null : $nodes->item(0);
        return $node === null ? null : self::text($node->textContent);
    }

    /** `$query` relative to the first node at `$base`. */
    public function within(string $base, string $query): ?string
    {
        return $this->value("($base)[1]/$query");
    }

    private static function text(mixed $value): ?string
    {
        return is_string($value) && trim($value) !== '' ? trim($value) : null;
    }

    private static function unreadable(string $why): ServiceError
    {
        return new ServiceError(ErrorClass::INTERNAL, "Sefin answered with an NFS-e that could not be read: $why.");
    }
}
