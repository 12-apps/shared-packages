<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse;

use Fiscal\Sidecar\ErrorClass;
use Fiscal\Sidecar\Http\Response;
use Fiscal\Sidecar\Nfe\Credentials;
use Fiscal\Sidecar\Nfe\Input;
use Fiscal\Sidecar\Nfe\Transport\TransportFailure;
use Fiscal\Sidecar\Nfse\Transport\SefinTransport;
use Fiscal\Sidecar\ServiceError;
use MarcelaBeh\EmissorNfseNacional\Domain\Entity\Evento;
use MarcelaBeh\EmissorNfseNacional\Domain\Enum\TipoEvento;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\ChaveAcesso;
use MarcelaBeh\EmissorNfseNacional\Infrastructure\Xml\Builder\EventoXmlBuilder;
use MarcelaBeh\EmissorNfseNacional\Infrastructure\Xml\Exception\XmlException;
use MarcelaBeh\EmissorNfseNacional\Infrastructure\Xml\Parser\EventoXmlParser;
use NFePHP\Common\Certificate;
use NFePHP\Common\Signer;
use Throwable;

/**
 * `/nfse/issue`, `/nfse/lookup`, `/nfse/cancel` over the Sefin Nacional API.
 * Stateless like the NF-e routes: everything a call needs, the certificate
 * included, is in its body and gone when it answers.
 *
 * A call is settled, never guessed: a DPS Sefin already turned into an NFS-e
 * (E0014) and a DPS sent with no answer are both answered by looking the DPS
 * up, and a cancel Sefin already holds (E0840) by looking the event up — so a
 * retried call answers what the first one did. NFS-e has no contingency: a DPS
 * that cannot be sent is RETRYABLE.
 */
final class NfseService
{
    public const SCHEMA_EVENT = __DIR__ . '/../../schema/nfse/pedRegEvento_v1.01.xsd';
    /** The 50-character key, v1.01's form and v1.02's (§2.17: series + alphanumeric code). */
    public const KEY = '/^[0-9]{9}[0-9A-Z]{14}[0-9]{22}[0-9A-Za-z]{4}[0-9]$/';
    public const DPS_ID = '/^DPS[0-9]{7}[12][0-9A-Z]{14}[0-9]{20}$/';
    /** `cMotivo` of the cancellation event (101101). */
    public const CANCEL_REASONS = ['ERROR' => '1', 'SERVICE_NOT_RENDERED' => '2', 'OTHER' => '9'];
    public const CANCEL_EVENT = '101101';

    /** The DPS's series, number, place and CNPJ are already in an NFS-e. */
    private const DPS_ALREADY_ISSUED = 'E0014';
    /** An event of this kind is already registered for the NFS-e. */
    private const EVENT_ALREADY_REGISTERED = ['E0840', 'E1805', 'E0802'];

    public function __construct(
        private readonly SefinTransport $transport,
        private readonly DpsBuilder $builder = new DpsBuilder(),
    ) {
    }

    /** `POST /nfse/issue`: build, sign and send one DPS. */
    public function issue(Input $in): Response
    {
        $environment = $in->environment();
        $dps = $in->object('dps');
        $certificate = Credentials::open($in->certificate());
        $built = $this->builder->build($dps, $environment);
        $signed = DpsBuilder::sign($built['xml'], $certificate);
        $sefin = new Sefin($this->transport, $environment, $certificate);
        try {
            $answer = $sefin->submitDps($signed);
        } catch (TransportFailure $failure) {
            if ($failure->kind === TransportFailure::NO_ANSWER) {
                return $this->issueSettledByDps($sefin, $built['dpsId'], $signed, 'The DPS was sent and Sefin did not answer');
            }
            throw self::failed($failure, false)->withDocument(null, $signed);
        }
        if ($answer->ok()) {
            // Sefin accepted the DPS: what it became is settled, never guessed, even when its answer cannot be read.
            try {
                return $this->authorized(NfseDocument::read((string) $answer->xml('nfseXmlGZipB64')), $signed, $answer->alerts());
            } catch (ServiceError $unreadable) {
                return $this->issueSettledByDps($sefin, $built['dpsId'], $signed, "Sefin accepted the DPS (HTTP {$answer->status}) "
                    . 'but its answer could not be read (' . $unreadable->getMessage() . ')');
            }
        }
        if ($answer->hasError(self::DPS_ALREADY_ISSUED)) {
            return $this->issueSettledByDps($sefin, $built['dpsId'], $signed, null);
        }
        throw self::refused($answer)->withDocument(null, $signed);
    }

    /** `POST /nfse/lookup`: by access key, or by DPS id when the key is not known. */
    public function lookup(Input $in): Response
    {
        $environment = $in->environment();
        $byKey = $in->has('accessKey');
        if ($byKey === $in->has('dpsId')) {
            throw ServiceError::invalid('Name the NFS-e by exactly one of accessKey and dpsId.');
        }
        $key = $byKey ? $in->pattern('accessKey', self::KEY, 'the 50-character NFS-e access key') : null;
        $dpsId = $byKey ? null : $in->pattern('dpsId', self::DPS_ID, 'the 45-character DPS id');
        $sefin = new Sefin($this->transport, $environment, Credentials::open($in->certificate()));
        try {
            $key ??= $this->keyOfDps($sefin, (string) $dpsId);
            if ($key === null) {
                return new Response(200, ['status' => 'NOT_FOUND', 'accessKey' => null, 'dpsId' => $dpsId]);
            }
            $found = $sefin->nfse($key);
            if ($found->notFound()) {
                return new Response(200, ['status' => 'NOT_FOUND', 'accessKey' => $key, 'dpsId' => $dpsId]);
            }
            $xml = $found->ok() ? $found->xml('nfseXmlGZipB64') : null;
            if ($xml === null) {
                throw self::refused($found);
            }
            $nfse = NfseDocument::read($xml);
            $event = $this->cancellation($sefin, $key);
        } catch (TransportFailure $failure) {
            throw self::failed($failure, false);
        }
        return new Response(200, self::described($nfse, $event !== null) + [
            'status' => $event === null ? 'AUTHORIZED' : 'CANCELLED',
            'cancellation' => $event,
        ]);
    }

    /** `POST /nfse/cancel`: event 101101, signed by the certificate of the call. */
    public function cancel(Input $in): Response
    {
        $environment = $in->environment();
        $key = $in->pattern('accessKey', self::KEY, 'the 50-character NFS-e access key');
        $code = $in->pattern('reasonCode', '/^(ERROR|SERVICE_NOT_RENDERED|OTHER)$/', 'ERROR, SERVICE_NOT_RENDERED or OTHER');
        $reason = $in->text('reason', 15, 255);
        $certificate = Credentials::open($in->certificate());
        $signed = self::signedCancel($certificate, $environment, $key, self::CANCEL_REASONS[$code], $reason);
        $sefin = new Sefin($this->transport, $environment, $certificate);
        try {
            $answer = $sefin->submitEvent($key, $signed);
        } catch (TransportFailure $failure) {
            if ($failure->kind !== TransportFailure::NO_ANSWER) {
                throw self::failed($failure, false)->withDocument($key, $signed);
            }
            return $this->cancelSettledByEvent($sefin, $key, $signed, null);
        }
        if ($answer->ok()) {
            // Sefin accepted the event: an answer that cannot be read is settled by the lookup, never called a refusal.
            $eventXml = (string) $answer->xml('eventoXmlGZipB64');
            return SefinXml::load($eventXml) !== null
                ? self::cancelled($key, $eventXml)
                : $this->cancelSettledByEvent($sefin, $key, $signed, null, "Sefin accepted the cancellation (HTTP {$answer->status}) "
                    . 'but its event could not be read');
        }
        if ($answer->hasError(...self::EVENT_ALREADY_REGISTERED)) {
            return $this->cancelSettledByEvent($sefin, $key, $signed, self::refused($answer));
        }
        throw self::refused($answer)->withDocument($key, $signed);
    }

    /**
     * The NFS-e a DPS became, found by the DPS id. `$unknownBecause` says why
     * the outcome is not known (no answer, or an acceptance that could not be
     * read), so not finding it means the same DPS may be sent again; null is
     * Sefin's E0014, which says the NFS-e exists.
     */
    private function issueSettledByDps(Sefin $sefin, string $dpsId, string $signed, ?string $unknownBecause): Response
    {
        $why = $unknownBecause ?? 'Sefin says this DPS is already an NFS-e';
        $unsettled = static fn (string $what): ServiceError => (new ServiceError(
            ErrorClass::RETRYABLE,
            "$why; $what",
            outcomeUnknown: $unknownBecause !== null,
        ))->withDocument(null, $signed);
        try {
            $key = $this->keyOfDps($sefin, $dpsId);
            $answer = $key === null ? null : $sefin->nfse($key);
            $xml = $answer !== null && $answer->ok() ? $answer->xml('nfseXmlGZipB64') : null;
            $nfse = $xml === null ? null : NfseDocument::read($xml);
        } catch (TransportFailure | ServiceError $failure) {
            // A lookup that fails, that Sefin refuses, or whose NFS-e cannot be read settles nothing.
            throw $unsettled('the lookup that would settle it failed (' . $failure->getMessage() . ').');
        }
        if ($nfse === null) {
            throw $unsettled($unknownBecause !== null
                ? 'Sefin holds no NFS-e for it yet. Sending the same DPS again is safe.'
                : 'Sefin does not return it yet.');
        }
        $ours = self::digestOf($signed);
        if ($nfse->dpsDigest() !== null && $ours !== null && $nfse->dpsDigest() !== $ours) {
            throw (new ServiceError(
                ErrorClass::REJECTED,
                'Sefin holds a DIFFERENT DPS under this series and number (its digest is not this DPS\'s).',
                self::DPS_ALREADY_ISSUED,
                [],
                $nfse->accessKey,
            ))->withDocument(null, $signed);
        }
        return $this->authorized($nfse, $signed, []);
    }

    /**
     * The cancellation Sefin holds, answered as CANCELLED; else the original
     * refusal, or RETRYABLE with an unknown outcome for `$unknownBecause`.
     */
    private function cancelSettledByEvent(
        Sefin $sefin,
        string $key,
        string $signed,
        ?ServiceError $original,
        string $unknownBecause = 'The cancellation was sent and Sefin did not answer',
    ): Response {
        try {
            $event = $this->cancellation($sefin, $key);
        } catch (TransportFailure | ServiceError $failure) {
            throw (new ServiceError(
                ErrorClass::RETRYABLE,
                'The cancellation could not be settled: the event lookup failed (' . $failure->getMessage() . ').',
                outcomeUnknown: $original === null,
            ))->withDocument($key, $signed);
        }
        if ($event !== null) {
            return new Response(200, ['status' => 'CANCELLED', 'accessKey' => $key] + $event);
        }
        throw ($original ?? new ServiceError(
            ErrorClass::RETRYABLE,
            "$unknownBecause; Sefin holds no cancellation yet. Sending it again is safe.",
            outcomeUnknown: true,
        ))->withDocument($key, $signed);
    }

    /** @throws TransportFailure */
    private function keyOfDps(Sefin $sefin, string $dpsId): ?string
    {
        $answer = $sefin->dps($dpsId);
        if ($answer->notFound()) {
            return null;
        }
        $key = $answer->ok() ? $answer->string('chaveAcesso') : null;
        if ($key === null || preg_match(self::KEY, $key) !== 1) {
            throw self::refused($answer);
        }
        return $key;
    }

    /**
     * The cancellation event of `$key`, or null.
     *
     * @return array{eventXml: string, registeredAt: string|null}|null
     * @throws TransportFailure
     */
    private function cancellation(Sefin $sefin, string $key): ?array
    {
        $answer = $sefin->event($key, self::CANCEL_EVENT, 1);
        if ($answer->notFound()) {
            return null;
        }
        $xml = $answer->ok() ? $answer->xml('eventoXmlGZipB64') : null;
        if ($xml === null) {
            throw self::refused($answer);
        }
        $xml = self::readableEvent($xml);
        return ['eventXml' => $xml, 'registeredAt' => self::registeredAt($xml)];
    }

    /** @param list<string> $alerts */
    private function authorized(NfseDocument $nfse, string $signed, array $alerts): Response
    {
        return new Response(200, ['status' => 'AUTHORIZED'] + self::described($nfse, false) + [
            'signedXml' => $signed,
            'alerts' => $alerts,
        ]);
    }

    /** @return array<string, mixed> what every answer naming an NFS-e carries */
    private static function described(NfseDocument $nfse, bool $cancelled): array
    {
        return [
            'accessKey' => $nfse->accessKey,
            'number' => $nfse->number(),
            'dpsId' => $nfse->dpsId(),
            'authorizedAt' => $nfse->authorizedAt(),
            'representative' => $nfse->representative(),
            'authorizedXml' => $nfse->xml,
            'danfseHtml' => Danfse::html($nfse, $cancelled),
        ];
    }

    private static function cancelled(string $key, string $eventXml): Response
    {
        return new Response(200, [
            'status' => 'CANCELLED',
            'accessKey' => $key,
            'eventXml' => $eventXml,
            'registeredAt' => self::registeredAt($eventXml),
        ]);
    }

    private static function signedCancel(Certificate $certificate, int $environment, string $key, string $code, string $reason): string
    {
        $cnpj = (string) $certificate->getCnpj();
        $cpf = (string) $certificate->getCpf();
        try {
            $xml = (new EventoXmlBuilder())->build(new Evento(
                TipoEvento::CANCELAMENTO,
                new ChaveAcesso($key),
                new \DateTimeImmutable('now', new \DateTimeZone('America/Sao_Paulo')),
                DpsBuilder::APPLICATION,
                $environment,
                $cnpj !== '' ? $cnpj : null,
                $cnpj === '' && $cpf !== '' ? $cpf : null,
                $code,
                $reason,
            ));
        } catch (Throwable $error) {
            throw ServiceError::invalid('The cancellation does not fit the NFS-e layout.', [$error->getMessage()]);
        }
        $signed = Signer::sign($certificate, $xml, 'infPedReg', 'Id', OPENSSL_ALGO_SHA256, [true, false, null, null], 'pedRegEvento');
        DpsBuilder::assertSchema(str_replace($key, self::v101Form($key), $signed), self::SCHEMA_EVENT, 'cancellation request');
        return $signed;
    }

    /**
     * The key as the v1.01 schema can read it. NT 009 v1.02 §2.17 lets the
     * last 4 characters before the check digit be letters, which the published
     * `pedRegEvento_v1.01.xsd` (TSChaveNFSe, the `PRE` id) does not accept
     * yet; the key itself is checked by `KEY`, so the schema judges the rest
     * of the event with those 4 characters read as digits.
     */
    private static function v101Form(string $key): string
    {
        return substr($key, 0, 45) . (string) preg_replace('/[^0-9]/', '0', substr($key, 45, 4)) . substr($key, 49);
    }

    /**
     * The event as Sefin returned it, once it loads with no DTD (`SefinXml`):
     * it is answered to the host as is, so it is checked like any document read.
     *
     * @throws ServiceError INTERNAL otherwise
     */
    private static function readableEvent(string $eventXml): string
    {
        if (SefinXml::load($eventXml) === null) {
            throw new ServiceError(ErrorClass::INTERNAL, 'Sefin answered with an event that could not be read: '
                . (SefinXml::declaresDtd($eventXml) ? 'it declares a DTD.' : 'it is not well-formed XML.'));
        }
        return $eventXml;
    }

    private static function registeredAt(string $eventXml): ?string
    {
        if (SefinXml::load($eventXml) === null) {
            return null;
        }
        try {
            return (new EventoXmlParser())->parse($eventXml)->dhProc->format(DATE_ATOM);
        } catch (XmlException) {
            // An event Sefin registered is answered whatever its shape; the time is then unknown.
            return null;
        }
    }

    /** A Sefin answer that refused the call, classified. */
    private static function refused(SefinAnswer $answer): ServiceError
    {
        if (in_array($answer->status, [401, 403], true)) {
            return new ServiceError(
                ErrorClass::AUTH,
                "Sefin refused the client certificate (HTTP {$answer->status}).",
                null,
                $answer->errorLines(),
                sefazReply: $answer->raw,
            );
        }
        $first = $answer->errors[0] ?? null;
        return new ServiceError(
            ErrorClass::REJECTED,
            $first === null ? "Sefin answered HTTP {$answer->status} with no error list." : $first['message'],
            $first['code'] ?? null,
            $answer->errorLines(),
            sefazReply: $answer->raw,
        );
    }

    /** A transport failure, classified. NFS-e has no contingency: what did not go out is RETRYABLE. */
    private static function failed(TransportFailure $failure, bool $afterNoAnswer): ServiceError
    {
        return match ($failure->kind) {
            TransportFailure::TLS_REFUSED, TransportFailure::SEFAZ_HTTP => new ServiceError(
                ErrorClass::AUTH,
                'Sefin refused the connection: ' . $failure->getMessage() . '.',
            ),
            TransportFailure::NO_ANSWER => new ServiceError(
                ErrorClass::RETRYABLE,
                'Sefin did not answer: ' . $failure->getMessage() . '.',
                outcomeUnknown: $afterNoAnswer,
            ),
            default => new ServiceError(
                ErrorClass::RETRYABLE,
                'Sefin could not be reached: ' . $failure->getMessage() . '.',
            ),
        };
    }

    private static function digestOf(string $signed): ?string
    {
        return preg_match('#<DigestValue>([^<]+)</DigestValue>#', $signed, $match) === 1 ? $match[1] : null;
    }
}
