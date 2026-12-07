<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse;

use DOMDocument;

/**
 * The one door every document Sefin returns goes through before any parser
 * sees it. Sefin's documents carry no DTD, so one that declares a DTD is never
 * read: the check is on the parsed document (`doctype`), never on the bytes,
 * which a UTF-16 document spells without an ASCII `<!DOCTYPE`. Loading here
 * is `LIBXML_NONET` without `LIBXML_NOENT`, so no entity is fetched or
 * expanded while deciding.
 */
final class SefinXml
{
    /** The document, or null when it is not well-formed XML or declares a DTD. */
    public static function load(string $xml): ?DOMDocument
    {
        $dom = self::parsed($xml);
        return $dom !== null && $dom->doctype === null ? $dom : null;
    }

    /** Whether `$xml` is well-formed and declares a DTD: the reason it is refused. */
    public static function declaresDtd(string $xml): bool
    {
        return self::parsed($xml)?->doctype !== null;
    }

    private static function parsed(string $xml): ?DOMDocument
    {
        if ($xml === '') {
            return null;
        }
        $dom = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $loaded = $dom->loadXML($xml, LIBXML_NONET);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        return $loaded ? $dom : null;
    }
}
