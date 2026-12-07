<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Tests\Unit;

use Fiscal\Sidecar\Http\Response;
use Fiscal\Sidecar\Nfe\Transport\TransportFailure;
use Fiscal\Sidecar\Nfse\DpsBuilder;
use Fiscal\Sidecar\Nfse\NfseService;
use Fiscal\Sidecar\Nfse\Sefin;
use Fiscal\Sidecar\Nfse\Transport\SefinHttpReply;
use Fiscal\Sidecar\Tests\Support\Fixtures;
use Fiscal\Sidecar\Tests\Support\RecordedSefinTransport;
use Fiscal\Sidecar\Tests\Support\RecordedTransport;
use Fiscal\Sidecar\Tests\Support\SefinFixtures;
use Fiscal\Sidecar\Tests\Support\ThrowawayCertificate;
use NFePHP\Common\Signer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** `/nfse/issue`, `/nfse/lookup`, `/nfse/cancel`, end to end in-process, against recorded Sefin answers. */
final class NfseEndpointsTest extends TestCase
{
    private const HOMOLOGATION = 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional';

    private static ThrowawayCertificate $certificate;

    public static function setUpBeforeClass(): void
    {
        self::$certificate = ThrowawayCertificate::create();
    }

    public function testIssueSignsTheDpsSendsItAndAnswersTheAuthorizedNfse(): void
    {
        $sefin = new RecordedSefinTransport(SefinFixtures::issued());

        $response = $this->issue($sefin);

        self::assertSame(200, $response->status, $response->encoded());
        self::assertSame('AUTHORIZED', $response->body['status']);
        self::assertSame(SefinFixtures::KEY_V101, $response->body['accessKey']);
        self::assertSame('42', $response->body['number']);
        self::assertSame('DPS355030821122233300018100001000000000000042', $response->body['dpsId']);
        self::assertSame('2027-03-05T10:00:03-03:00', $response->body['authorizedAt']);
        self::assertNull($response->body['representative']);
        self::assertSame(['A0001: Alerta de teste.'], $response->body['alerts']);
        self::assertStringContainsString('<NFSe', $response->body['authorizedXml']);
        self::assertTrue(Signer::isSigned($response->body['signedXml'], 'infDPS'));
        self::assertSame([['POST', self::HOMOLOGATION . '/nfse']], self::calls($sefin));
        self::assertSame($response->body['signedXml'], SefinFixtures::dpsOf($sefin->sent[0]), 'the DPS sent is the DPS answered');
    }

    public function testTheDanfseIsRenderedFromTheAuthorizedNfse(): void
    {
        $html = $this->issue(new RecordedSefinTransport(SefinFixtures::issued()))->body['danfseHtml'];

        self::assertStringStartsWith('<!DOCTYPE html>', $html);
        self::assertStringContainsString('DANFSe v1.0', $html);
        self::assertStringContainsString(trim(chunk_split(SefinFixtures::KEY_V101, 5, ' ')), $html);
        self::assertStringContainsString('<svg', $html, 'the QR code is inline SVG');
        self::assertStringContainsString('NFS-e SEM VALIDADE JURÍDICA', $html, 'a homologação NFS-e says so');
        self::assertStringContainsString('11.222.333/0001-81', $html);
        self::assertStringContainsString('Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)', $html);
        self::assertStringContainsString('Regime de apuração dos tributos federais e municipal pelo SN', $html);
        self::assertStringContainsString('R$ 199,90', $html);
        self::assertStringContainsString('6,00%', $html);
        self::assertStringContainsString('Loja Exemplo Ltda', $html);
        self::assertDoesNotMatchRegularExpression('#(src|href)=["\']https?://#', $html, 'no remote asset');
    }

    public function testAnNt009v102NfseCarriesTheSeriesInItsKeyAndTheRepresentativeWhoIssuedIt(): void
    {
        $sefin = new RecordedSefinTransport(SefinFixtures::issued('nfse-v102-representative', SefinFixtures::KEY_V102));

        $response = $this->issue($sefin);

        self::assertSame(200, $response->status, $response->encoded());
        self::assertSame(SefinFixtures::KEY_V102, $response->body['accessKey']);
        self::assertSame('00001', substr($response->body['accessKey'], 40, 5), 'the DPS series sits in the key (§2.17)');
        self::assertSame(['kind' => 'ATTORNEY', 'cnpj' => null, 'cpf' => '52998224725'], $response->body['representative']);
        self::assertStringContainsString('Procurador', $response->body['danfseHtml']);
        self::assertStringContainsString('529.982.247-25', $response->body['danfseHtml']);
    }

    public function testProductionGoesToTheProductionApi(): void
    {
        $sefin = new RecordedSefinTransport(SefinFixtures::issued());

        $this->issue($sefin, ['environment' => 'producao']);

        self::assertSame('https://sefin.nfse.gov.br/sefinnacional/nfse', $sefin->sent[0]['url']);
        self::assertStringContainsString('<tpAmb>1</tpAmb>', SefinFixtures::dpsOf($sefin->sent[0]));
    }

    public function testARejectionCarriesSefinsCodeAndMessage(): void
    {
        $response = $this->issue(new RecordedSefinTransport(SefinFixtures::recorded(400, 'dps-rejected')));

        self::assertSame(422, $response->status);
        $error = $response->body['error'];
        self::assertSame('REJECTED', $error['class']);
        self::assertSame('E0312', $error['code']);
        self::assertStringStartsWith('O código de tributação nacional informado', $error['message']);
        self::assertCount(1, $error['details']);
        self::assertStringStartsWith('E0312: ', $error['details'][0]);
        self::assertStringContainsString('<DPS', (string) $error['signedXml']);
        self::assertFalse($error['outcomeUnknown']);
    }

    public function testADpsAlreadyIssuedIsSettledByLookingItUp(): void
    {
        $signed = null;
        $sefin = new RecordedSefinTransport(
            static function (array $request) use (&$signed): SefinHttpReply {
                $signed = SefinFixtures::dpsOf($request);
                return SefinFixtures::recorded(400, 'dps-already-issued');
            },
            SefinFixtures::dpsFound(),
            static fn (): SefinHttpReply => SefinFixtures::found((string) $signed),
        );

        $response = $this->issue($sefin);

        self::assertSame(200, $response->status, $response->encoded());
        self::assertSame('AUTHORIZED', $response->body['status']);
        self::assertSame(SefinFixtures::KEY_V101, $response->body['accessKey']);
        self::assertSame([
            ['POST', self::HOMOLOGATION . '/nfse'],
            ['GET', self::HOMOLOGATION . '/dps/DPS355030821122233300018100001000000000000042'],
            ['GET', self::HOMOLOGATION . '/nfse/' . SefinFixtures::KEY_V101],
        ], self::calls($sefin));
    }

    public function testADifferentDpsUnderTheSameSeriesAndNumberIsRejected(): void
    {
        $other = $this->signedDps(['valueCents' => 50000]);
        $sefin = new RecordedSefinTransport(
            SefinFixtures::recorded(400, 'dps-already-issued'),
            SefinFixtures::dpsFound(),
            SefinFixtures::found($other),
        );

        $response = $this->issue($sefin);

        self::assertSame(422, $response->status);
        self::assertSame('E0014', $response->body['error']['code']);
        self::assertStringContainsString('DIFFERENT DPS', $response->body['error']['message']);
        self::assertSame(SefinFixtures::KEY_V101, $response->body['error']['accessKey']);
    }

    public function testATimeoutAfterTheDpsWentOutIsSettledByTheDpsLookup(): void
    {
        $signed = null;
        $sefin = new RecordedSefinTransport(
            static function (array $request) use (&$signed): never {
                $signed = SefinFixtures::dpsOf($request);
                throw new TransportFailure(TransportFailure::NO_ANSWER, null, 'cURL error 28 after the request went out');
            },
            SefinFixtures::dpsFound(),
            static fn (): SefinHttpReply => SefinFixtures::found((string) $signed),
        );

        $response = $this->issue($sefin);

        self::assertSame(200, $response->status, $response->encoded());
        self::assertSame('AUTHORIZED', $response->body['status']);
    }

    public function testATimeoutWithNoNfseFoundIsRetryableAndSaysTheOutcomeWasUnknown(): void
    {
        $response = $this->issue(new RecordedSefinTransport(
            new TransportFailure(TransportFailure::NO_ANSWER, null, 'cURL error 28 after the request went out'),
            SefinFixtures::recorded(404, 'not-found'),
        ));

        self::assertSame(503, $response->status);
        self::assertSame('RETRYABLE', $response->body['error']['class']);
        self::assertTrue($response->body['error']['outcomeUnknown']);
        self::assertStringContainsString('again is safe', $response->body['error']['message']);
        self::assertStringContainsString('<DPS', (string) $response->body['error']['signedXml'], 'the same DPS can be sent again');
    }

    public function testATimeoutWhoseLookupAlsoFailsIsRetryableWithAnUnknownOutcome(): void
    {
        $response = $this->issue(new RecordedSefinTransport(
            new TransportFailure(TransportFailure::NO_ANSWER, null, 'cURL error 28 after the request went out'),
            new TransportFailure(TransportFailure::NOT_SENT, null, 'cURL error 7 before the request went out'),
        ));

        self::assertSame(503, $response->status);
        self::assertSame('RETRYABLE', $response->body['error']['class']);
        self::assertTrue($response->body['error']['outcomeUnknown']);
    }

    public function testATimeoutWhoseLookupSefinRefusesIsStillAnUnknownOutcome(): void
    {
        $issue = $this->issue(new RecordedSefinTransport(
            new TransportFailure(TransportFailure::NO_ANSWER, null, 'cURL error 28 after the request went out'),
            SefinFixtures::recorded(400, 'dps-rejected'),
        ));
        $cancel = $this->cancel(new RecordedSefinTransport(
            new TransportFailure(TransportFailure::NO_ANSWER, null, 'cURL error 28 after the request went out'),
            SefinFixtures::recorded(400, 'event-rejected'),
        ));

        self::assertSame([503, 503], [$issue->status, $cancel->status]);
        self::assertSame(['RETRYABLE', 'RETRYABLE'], [$issue->body['error']['class'], $cancel->body['error']['class']]);
        self::assertSame([true, true], [$issue->body['error']['outcomeUnknown'], $cancel->body['error']['outcomeUnknown']]);
    }

    /** @return array<string, array{0: string}> */
    public static function unreadableAcceptances(): array
    {
        return [
            'not gzip + base64' => ['{"chaveAcesso":"' . SefinFixtures::KEY_V101 . '","nfseXmlGZipB64":"not-base64-gzip"}'],
            'no document field' => ['{"chaveAcesso":"' . SefinFixtures::KEY_V101 . '"}'],
            'a document that is not an NFS-e' => ['{"nfseXmlGZipB64":"' . Sefin::pack('<NFSe/>') . '"}'],
        ];
    }

    #[DataProvider('unreadableAcceptances')]
    public function testAnIssueSefinAcceptedButWhoseNfseCannotBeReadIsSettledByTheDpsLookup(string $body): void
    {
        $signed = null;
        $settled = $this->issue(new RecordedSefinTransport(
            static function (array $request) use (&$signed, $body): SefinHttpReply {
                $signed = SefinFixtures::dpsOf($request);
                return new SefinHttpReply(201, $body);
            },
            SefinFixtures::dpsFound(),
            static fn (): SefinHttpReply => SefinFixtures::found((string) $signed),
        ));
        $unsettled = $this->issue(new RecordedSefinTransport(
            new SefinHttpReply(201, $body),
            SefinFixtures::recorded(404, 'not-found'),
        ));

        self::assertSame(200, $settled->status, $settled->encoded());
        self::assertSame('AUTHORIZED', $settled->body['status']);
        self::assertSame(503, $unsettled->status, $unsettled->encoded());
        self::assertSame('RETRYABLE', $unsettled->body['error']['class']);
        self::assertTrue($unsettled->body['error']['outcomeUnknown'], 'Sefin accepted it: never a known refusal');
    }

    /** @return array<string, array{0: string}> */
    public static function unreadableEvents(): array
    {
        return [
            'empty' => ['{"eventoXmlGZipB64":""}'],
            'not gzip + base64' => ['{"eventoXmlGZipB64":"not-base64-gzip"}'],
            'not XML' => ['{"eventoXmlGZipB64":"' . Sefin::pack('not xml') . '"}'],
        ];
    }

    #[DataProvider('unreadableEvents')]
    public function testACancelSefinAcceptedButWhoseEventCannotBeReadIsSettledByTheEventLookup(string $body): void
    {
        $settled = $this->cancel(new RecordedSefinTransport(new SefinHttpReply(200, $body), SefinFixtures::event(200)));
        $unsettled = $this->cancel(new RecordedSefinTransport(
            new SefinHttpReply(200, $body),
            SefinFixtures::recorded(404, 'not-found'),
        ));

        self::assertSame(200, $settled->status, $settled->encoded());
        self::assertSame('CANCELLED', $settled->body['status']);
        self::assertSame(503, $unsettled->status, $unsettled->encoded());
        self::assertSame('RETRYABLE', $unsettled->body['error']['class']);
        self::assertTrue($unsettled->body['error']['outcomeUnknown'], 'Sefin accepted it: never a known refusal');
    }

    public function testTheApiDownIsRetryableAndNeverContingency(): void
    {
        $response = $this->issue(new RecordedSefinTransport(
            new TransportFailure(TransportFailure::NOT_SENT, null, 'cURL error 7 before the request went out'),
        ));

        self::assertSame(503, $response->status);
        self::assertSame('RETRYABLE', $response->body['error']['class']);
        self::assertFalse($response->body['error']['outcomeUnknown'], 'nothing went out');
    }

    public function testARefusedClientCertificateIsAuth(): void
    {
        $tls = $this->issue(new RecordedSefinTransport(
            new TransportFailure(TransportFailure::TLS_REFUSED, null, 'cURL error 35: the client certificate was refused'),
        ));
        $http = $this->issue(new RecordedSefinTransport(SefinFixtures::recorded(401, 'unauthorized')));

        self::assertSame([401, 401], [$tls->status, $http->status]);
        self::assertSame(['AUTH', 'AUTH'], [$tls->body['error']['class'], $http->body['error']['class']]);
    }

    public function testAWrongPasswordOrAnExpiredCertificateIsAuthAndNothingIsSent(): void
    {
        $sefin = new RecordedSefinTransport();
        [$kernel] = Fixtures::kernel(new RecordedTransport(), $sefin);
        $body = SefinFixtures::body(self::$certificate, ['dps' => SefinFixtures::dps()]);
        $body['certificate']['password'] = 'not-the-password';
        $expired = ThrowawayCertificate::create('11222333000181', 0);

        $wrong = Fixtures::call($kernel, 'POST', '/nfse/issue', $body);
        sleep(1);
        $old = Fixtures::call($kernel, 'POST', '/nfse/issue', SefinFixtures::body($expired, ['dps' => SefinFixtures::dps()]));

        self::assertSame([401, 401], [$wrong->status, $old->status]);
        self::assertStringContainsString('password is wrong', $wrong->body['error']['message']);
        self::assertStringContainsString('expired', $old->body['error']['message']);
        self::assertSame([], $sefin->sent);
    }

    public function testAnInvalidDpsIsRefusedBeforeAnythingIsSentNamingEachField(): void
    {
        $sefin = new RecordedSefinTransport();
        $dps = SefinFixtures::dps(['series' => 90000, 'issuedAt' => '2027-03-05 10:00', 'provider' => ['simplesNacional' => 'SOMETIMES']]);
        unset($dps['taker']['email']);

        $response = $this->issue($sefin, ['dps' => $dps]);

        self::assertSame(400, $response->status);
        self::assertSame('INVALID', $response->body['error']['class']);
        $details = implode("\n", $response->body['error']['details']);
        self::assertStringContainsString('series: an integer from 1 to 89999', $details);
        self::assertStringContainsString('issuedAt', $details);
        self::assertStringContainsString('provider.simplesNacional: one of NOT_OPTANT, MEI, ME_EPP', $details);
        self::assertStringContainsString('taker.email: required', $details);
        self::assertSame([], $sefin->sent);
    }

    public function testLookupByKeyAnswersAuthorizedWhenNoCancellationIsRegistered(): void
    {
        $sefin = new RecordedSefinTransport(
            SefinFixtures::found($this->signedDps()),
            SefinFixtures::recorded(404, 'not-found'),
        );

        $response = $this->lookup($sefin, ['accessKey' => SefinFixtures::KEY_V101]);

        self::assertSame(200, $response->status, $response->encoded());
        self::assertSame('AUTHORIZED', $response->body['status']);
        self::assertNull($response->body['cancellation']);
        self::assertSame([
            ['GET', self::HOMOLOGATION . '/nfse/' . SefinFixtures::KEY_V101],
            ['GET', self::HOMOLOGATION . '/nfse/' . SefinFixtures::KEY_V101 . '/eventos/101101/1'],
        ], self::calls($sefin));
    }

    public function testLookupAnswersCancelledWithTheEventAndAStampedDanfse(): void
    {
        $response = $this->lookup(
            new RecordedSefinTransport(SefinFixtures::found($this->signedDps()), SefinFixtures::event(200)),
            ['accessKey' => SefinFixtures::KEY_V101],
        );

        self::assertSame('CANCELLED', $response->body['status']);
        self::assertStringContainsString('<evento', $response->body['cancellation']['eventXml']);
        self::assertSame('2027-03-05T11:00:04-03:00', $response->body['cancellation']['registeredAt']);
        self::assertStringContainsString('NFS-e CANCELADA', $response->body['danfseHtml']);
    }

    public function testLookupByDpsIdFindsTheKeyFirst(): void
    {
        $sefin = new RecordedSefinTransport(
            SefinFixtures::dpsFound(SefinFixtures::KEY_V102),
            SefinFixtures::found($this->signedDps(), 'nfse-v102-representative', SefinFixtures::KEY_V102),
            SefinFixtures::recorded(404, 'not-found'),
        );

        $response = $this->lookup($sefin, ['dpsId' => 'DPS355030821122233300018100001000000000000042']);

        self::assertSame('AUTHORIZED', $response->body['status']);
        self::assertSame(SefinFixtures::KEY_V102, $response->body['accessKey']);
    }

    public function testLookupOfWhatSefinDoesNotHoldIsNotFound(): void
    {
        $byKey = $this->lookup(new RecordedSefinTransport(SefinFixtures::recorded(404, 'not-found')), ['accessKey' => SefinFixtures::KEY_V101]);
        $byDps = $this->lookup(
            new RecordedSefinTransport(SefinFixtures::recorded(404, 'not-found')),
            ['dpsId' => 'DPS355030821122233300018100001000000000000042'],
        );

        self::assertSame(['NOT_FOUND', 'NOT_FOUND'], [$byKey->body['status'], $byDps->body['status']]);
    }

    public function testLookupNamesExactlyOneDocument(): void
    {
        $both = $this->lookup(new RecordedSefinTransport(), ['accessKey' => SefinFixtures::KEY_V101, 'dpsId' => 'DPS355030821122233300018100001000000000000042']);
        $neither = $this->lookup(new RecordedSefinTransport(), []);
        $nfeKey = $this->lookup(new RecordedSefinTransport(), ['accessKey' => str_repeat('1', 44)]);

        self::assertSame([400, 400, 400], [$both->status, $neither->status, $nfeKey->status]);
    }

    public function testLookupWithTheApiDownIsRetryable(): void
    {
        $response = $this->lookup(
            new RecordedSefinTransport(new TransportFailure(TransportFailure::NO_ANSWER, null, 'HTTP 502')),
            ['accessKey' => SefinFixtures::KEY_V101],
        );

        self::assertSame(503, $response->status);
        self::assertSame('RETRYABLE', $response->body['error']['class']);
    }

    public function testCancelSignsTheEventAndAnswersCancelled(): void
    {
        $sefin = new RecordedSefinTransport(SefinFixtures::event());

        $response = $this->cancel($sefin, 'SERVICE_NOT_RENDERED');

        self::assertSame(200, $response->status, $response->encoded());
        self::assertSame('CANCELLED', $response->body['status']);
        self::assertSame(SefinFixtures::KEY_V101, $response->body['accessKey']);
        self::assertSame('2027-03-05T11:00:04-03:00', $response->body['registeredAt']);
        self::assertSame([['POST', self::HOMOLOGATION . '/nfse/' . SefinFixtures::KEY_V101 . '/eventos']], self::calls($sefin));
        $request = (string) Sefin::unpack($sefin->sent[0]['json']['pedidoRegistroEventoXmlGZipB64']);
        DpsBuilder::assertSchema($request, NfseService::SCHEMA_EVENT, 'cancellation request');
        self::assertTrue(Signer::isSigned($request, 'infPedReg'));
        self::assertStringContainsString('<infPedReg Id="PRE' . SefinFixtures::KEY_V101 . '101101">', $request);
        self::assertStringContainsString('<cMotivo>2</cMotivo>', $request);
        self::assertStringContainsString('<CNPJAutor>11222333000181</CNPJAutor>', $request, 'the author is the certificate\'s CNPJ');
    }

    public function testAnNt009v102KeyIsCancelledThoughTheV101SchemaCannotReadItsCode(): void
    {
        $sefin = new RecordedSefinTransport(SefinFixtures::event(201, SefinFixtures::KEY_V102));
        [$kernel] = Fixtures::kernel(new RecordedTransport(), $sefin);

        $response = Fixtures::call($kernel, 'POST', '/nfse/cancel', SefinFixtures::body(self::$certificate, [
            'accessKey' => SefinFixtures::KEY_V102,
            'reasonCode' => 'OTHER',
            'reason' => 'Issued with the wrong amount',
        ]));

        self::assertSame(200, $response->status, $response->encoded());
        $request = (string) Sefin::unpack($sefin->sent[0]['json']['pedidoRegistroEventoXmlGZipB64']);
        self::assertStringContainsString('<chNFSe>' . SefinFixtures::KEY_V102 . '</chNFSe>', $request, 'the real key is sent');
        self::assertStringContainsString('<cMotivo>9</cMotivo>', $request);
        self::assertTrue(Signer::isSigned($request, 'infPedReg'));
    }

    public function testACancellationAlreadyRegisteredIsSettledByTheEventLookup(): void
    {
        $sefin = new RecordedSefinTransport(SefinFixtures::recorded(400, 'event-already-registered'), SefinFixtures::event(200));

        $response = $this->cancel($sefin);

        self::assertSame(200, $response->status, $response->encoded());
        self::assertSame('CANCELLED', $response->body['status']);
        self::assertSame('GET', $sefin->sent[1]['method']);
    }

    public function testAnE0840WithNoCancellationFoundIsTheRejection(): void
    {
        $response = $this->cancel(new RecordedSefinTransport(
            SefinFixtures::recorded(400, 'event-already-registered'),
            SefinFixtures::recorded(404, 'not-found'),
        ));

        self::assertSame(422, $response->status);
        self::assertSame('E0840', $response->body['error']['code']);
    }

    public function testACancelRejectionCarriesSefinsCodeAndMessage(): void
    {
        $response = $this->cancel(new RecordedSefinTransport(SefinFixtures::recorded(400, 'event-rejected')));

        self::assertSame(422, $response->status);
        self::assertSame('E1831', $response->body['error']['code']);
        self::assertStringContainsString('NFS-e indicada não existe', $response->body['error']['message']);
        self::assertSame(SefinFixtures::KEY_V101, $response->body['error']['accessKey']);
    }

    public function testACancelWithNoAnswerIsSettledByTheEventLookup(): void
    {
        $found = $this->cancel(new RecordedSefinTransport(
            new TransportFailure(TransportFailure::NO_ANSWER, null, 'cURL error 28 after the request went out'),
            SefinFixtures::event(200),
        ));
        $missing = $this->cancel(new RecordedSefinTransport(
            new TransportFailure(TransportFailure::NO_ANSWER, null, 'cURL error 28 after the request went out'),
            SefinFixtures::recorded(404, 'not-found'),
        ));

        self::assertSame('CANCELLED', $found->body['status']);
        self::assertSame(503, $missing->status);
        self::assertTrue($missing->body['error']['outcomeUnknown']);
    }

    public function testACancelNeedsAKnownReasonCodeAndAReasonOfFifteenCharacters(): void
    {
        $code = $this->cancel(new RecordedSefinTransport(), 'BECAUSE');
        [$kernel] = Fixtures::kernel(new RecordedTransport(), new RecordedSefinTransport());
        $short = Fixtures::call($kernel, 'POST', '/nfse/cancel', SefinFixtures::body(self::$certificate, [
            'accessKey' => SefinFixtures::KEY_V101,
            'reasonCode' => 'ERROR',
            'reason' => 'too short',
        ]));

        self::assertSame([400, 400], [$code->status, $short->status]);
    }

    public function testNoAnswerOrLogQuotesTheCertificateOrItsPassword(): void
    {
        $sefin = new RecordedSefinTransport(SefinFixtures::issued(), SefinFixtures::event());
        [$kernel, $log] = Fixtures::kernel(new RecordedTransport(), $sefin);
        $issued = Fixtures::call($kernel, 'POST', '/nfse/issue', SefinFixtures::body(self::$certificate, ['dps' => SefinFixtures::dps()]));
        $cancelled = Fixtures::call($kernel, 'POST', '/nfse/cancel', SefinFixtures::body(self::$certificate, [
            'accessKey' => SefinFixtures::KEY_V101,
            'reasonCode' => 'ERROR',
            'reason' => 'Issued with the wrong amount',
        ]));

        $everything = Fixtures::logText($log) . $issued->encoded() . $cancelled->encoded();
        self::assertSame([200, 200], [$issued->status, $cancelled->status]);
        self::assertStringNotContainsString(self::$certificate->password, $everything);
        self::assertStringNotContainsString(substr(self::$certificate->base64(), 100, 24), $everything);
        self::assertStringNotContainsString('PRIVATE KEY', $everything);
    }

    /** @return array<string, array{0: string}> */
    public static function utf16(): array
    {
        return ['UTF-16LE with BOM' => ['LE'], 'UTF-16BE with BOM' => ['BE']];
    }

    /**
     * Every Sefin document the service parses, sent as UTF-16 with a DTD whose
     * entity reads a local file: none is read, none answered, none expanded.
     */
    #[DataProvider('utf16')]
    public function testNoUtf16DocumentDeclaringADtdIsReadOnAnyPath(string $order): void
    {
        $secret = (string) tempnam(sys_get_temp_dir(), 'xxe');
        file_put_contents($secret, 'SECRET-XXE-MARKER');
        try {
            $nfse = SefinFixtures::hostile(SefinFixtures::nfse($this->signedDps()), $secret, $order);
            $event = SefinFixtures::hostile(SefinFixtures::cancelEvent(), $secret, $order);
            $answers = [
                'issue' => $this->issue(new RecordedSefinTransport(
                    SefinFixtures::packed(201, 'nfseXmlGZipB64', $nfse),
                    SefinFixtures::recorded(404, 'not-found'),
                )),
                'lookup' => $this->lookup(new RecordedSefinTransport(
                    SefinFixtures::packed(200, 'nfseXmlGZipB64', $nfse),
                    SefinFixtures::recorded(404, 'not-found'),
                ), ['accessKey' => SefinFixtures::KEY_V101]),
                'lookup event' => $this->lookup(new RecordedSefinTransport(
                    SefinFixtures::found($this->signedDps()),
                    SefinFixtures::packed(200, 'eventoXmlGZipB64', $event),
                ), ['accessKey' => SefinFixtures::KEY_V101]),
                'cancel' => $this->cancel(new RecordedSefinTransport(
                    SefinFixtures::packed(201, 'eventoXmlGZipB64', $event),
                    SefinFixtures::packed(200, 'eventoXmlGZipB64', $event),
                )),
            ];
        } finally {
            unlink($secret);
        }

        $read = [];
        foreach ($answers as $path => $response) {
            if ($response->status === 200 || str_contains($response->encoded(), 'SECRET-XXE-MARKER')) {
                $read[] = $path . ' (HTTP ' . $response->status
                    . (str_contains($response->encoded(), 'SECRET-XXE-MARKER') ? ', entity expanded' : '') . ')';
            }
        }
        self::assertSame([], $read, 'paths that read a document declaring a DTD');
    }

    /** @param array<string, mixed> $override */
    private function issue(RecordedSefinTransport $sefin, array $override = []): Response
    {
        [$kernel] = Fixtures::kernel(new RecordedTransport(), $sefin);
        return Fixtures::call($kernel, 'POST', '/nfse/issue', array_replace(
            SefinFixtures::body(self::$certificate, ['dps' => SefinFixtures::dps()]),
            $override,
        ));
    }

    /** @param array<string, mixed> $fields */
    private function lookup(RecordedSefinTransport $sefin, array $fields): Response
    {
        [$kernel] = Fixtures::kernel(new RecordedTransport(), $sefin);
        return Fixtures::call($kernel, 'POST', '/nfse/lookup', SefinFixtures::body(self::$certificate, $fields));
    }

    private function cancel(RecordedSefinTransport $sefin, string $code = 'ERROR'): Response
    {
        [$kernel] = Fixtures::kernel(new RecordedTransport(), $sefin);
        return Fixtures::call($kernel, 'POST', '/nfse/cancel', SefinFixtures::body(self::$certificate, [
            'accessKey' => SefinFixtures::KEY_V101,
            'reasonCode' => $code,
            'reason' => 'Issued with the wrong amount',
        ]));
    }

    /** A DPS signed by this test's certificate, as an earlier call would have sent it. */
    private function signedDps(array $override = []): string
    {
        $built = (new DpsBuilder())->build(SefinFixtures::dps($override), 2);
        return DpsBuilder::sign($built['xml'], \Fiscal\Sidecar\Nfe\Credentials::open([
            'pfx' => self::$certificate->pfx,
            'password' => self::$certificate->password,
        ]));
    }

    /** @return list<array{0: string, 1: string}> */
    private static function calls(RecordedSefinTransport $sefin): array
    {
        return array_map(static fn (array $s): array => [$s['method'], $s['url']], $sefin->sent);
    }
}
