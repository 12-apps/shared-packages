<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Tests\Unit;

use DOMDocument;
use Fiscal\Sidecar\Nfe\Credentials;
use Fiscal\Sidecar\Nfse\DpsBuilder;
use Fiscal\Sidecar\Nfse\NfseDocument;
use Fiscal\Sidecar\ServiceError;
use Fiscal\Sidecar\Tests\Support\SefinFixtures;
use Fiscal\Sidecar\Tests\Support\ThrowawayCertificate;
use NFePHP\Common\Certificate;
use NFePHP\Common\Signer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The DPS against the published schema (`schema/nfse/`, Produção Restrita
 * 2026-11-24), its signature, and the Simples Nacional fields an ME sets.
 */
final class NfseDpsTest extends TestCase
{
    private static Certificate $certificate;

    public static function setUpBeforeClass(): void
    {
        $throwaway = ThrowawayCertificate::create();
        self::$certificate = Credentials::open(['pfx' => $throwaway->pfx, 'password' => $throwaway->password]);
    }

    /** @return array<string, array{0: array<string, mixed>}> */
    public static function variants(): array
    {
        return [
            'an ME of the Simples, company taker, IBS/CBS group' => [[]],
            'a person as taker, no address' => [['taker' => ['cnpj' => null, 'cpf' => '52998224725', 'address' => null, 'email' => null]]],
            'a MEI, no estimate of the taxes, no IBS/CBS group' => [[
                'provider' => ['simplesNacional' => 'MEI', 'simplesApportionment' => null],
                'approximateTaxPercent' => null,
                'ibsCbs' => null,
            ]],
            'a company outside the Simples, ISSQN withheld at a rate' => [[
                'provider' => ['simplesNacional' => 'NOT_OPTANT', 'simplesApportionment' => null, 'municipalRegistration' => '12345678'],
                'issqn' => ['withheld' => true, 'ratePercent' => 2.5],
            ]],
            'the last online series' => [['series' => 89999, 'number' => 999_999_999_999_999]],
        ];
    }

    /** @param array<string, mixed> $override */
    #[DataProvider('variants')]
    public function testTheSignedDpsValidatesAgainstThePublishedSchema(array $override): void
    {
        $signed = $this->signed($override);

        DpsBuilder::assertSchema($signed, DpsBuilder::SCHEMA, 'DPS');
        self::assertTrue(Signer::isSigned($signed, 'infDPS'));
    }

    public function testTheSignatureIsRsaSha256OverInfDpsWithTheCallersCertificate(): void
    {
        $signed = $this->signed();
        $dom = new DOMDocument();
        $dom->loadXML($signed);
        $id = $dom->getElementsByTagName('infDPS')->item(0)?->getAttribute('Id');

        self::assertSame('DPS355030821122233300018100001000000000000042', $id);
        self::assertStringContainsString('<Reference URI="#' . $id . '">', $signed);
        self::assertStringContainsString('Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"', $signed);
        $pem = preg_replace('/-----[^-]+-----|\s/', '', (string) self::$certificate->publicKey);
        self::assertStringContainsString((string) $pem, preg_replace('/\s/', '', $signed));
    }

    public function testATamperedDpsNoLongerVerifies(): void
    {
        $tampered = str_replace('<vServ>199.90</vServ>', '<vServ>1.00</vServ>', $this->signed());

        $this->expectException(\Throwable::class);
        Signer::isSigned($tampered, 'infDPS');
    }

    public function testTheDpsIdCarriesTheSeriesAndTheNumber(): void
    {
        $built = (new DpsBuilder())->build(SefinFixtures::dps(['series' => 7, 'number' => 1234]), 2);

        self::assertSame('DPS3550308' . '2' . '11222333000181' . '00007' . '000000000001234', $built['dpsId']);
    }

    public function testAnMeOfTheSimplesSetsOpSimpNac3RegApTribSn1AndTheSimplesTaxEstimate(): void
    {
        $signed = $this->signed();

        self::assertStringContainsString('<regTrib><opSimpNac>3</opSimpNac><regApTribSN>1</regApTribSN><regEspTrib>0</regEspTrib></regTrib>', $signed);
        self::assertStringContainsString('<totTrib><pTotTribSN>6.00</pTotTribSN></totTrib>', $signed);
        self::assertStringContainsString('<CST>000</CST><cClassTrib>000001</cClassTrib>', $signed);
    }

    public function testTheApportionmentBelongsToAnMeOrEppOnly(): void
    {
        try {
            (new DpsBuilder())->build(SefinFixtures::dps(['provider' => ['simplesNacional' => 'MEI']]), 2);
            self::fail('a MEI with an apportionment was built');
        } catch (ServiceError $error) {
            self::assertSame(['provider.simplesApportionment: only an ME/EPP (simplesNacional "ME_EPP") states it.'], $error->details);
        }
    }

    public function testTheSchemaRefusesWhatTheLayoutRefuses(): void
    {
        $broken = str_replace('<cTribNac>010501</cTribNac>', '<cTribNac>1</cTribNac>', $this->signed());

        try {
            DpsBuilder::assertSchema($broken, DpsBuilder::SCHEMA, 'DPS');
            self::fail('the schema accepted a 1-digit cTribNac');
        } catch (ServiceError $error) {
            self::assertSame('INVALID', $error->class->value);
            self::assertStringContainsString('cTribNac', implode("\n", $error->details));
        }
    }

    public function testTheRecordedNfseOfTheFixturesIsAValidNfseV101(): void
    {
        // The v1.01 fixture is what Sefin returns today; v1.02's (emitRepres,
        // the alphanumeric key) has no published schema yet, so it is checked
        // by what NT 009 v1.02 §2.17 and §2.18 say instead (NfseEndpointsTest).
        $nfse = SefinFixtures::nfse($this->signed());

        DpsBuilder::assertSchema($nfse, dirname(DpsBuilder::SCHEMA) . '/NFSe_v1.01.xsd', 'NFS-e');
        self::assertSame(SefinFixtures::KEY_V101, NfseDocument::read($nfse)->accessKey);
    }

    public function testAnNfseThatDeclaresADtdIsNeverParsed(): void
    {
        $this->expectExceptionMessage('it declares a DTD');
        NfseDocument::read('<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><NFSe>&e;</NFSe>');
    }

    /** @return array<string, array{0: string}> */
    public static function utf16(): array
    {
        return ['UTF-16LE with BOM' => ['LE'], 'UTF-16BE with BOM' => ['BE']];
    }

    #[DataProvider('utf16')]
    public function testAUtf16NfseThatDeclaresADtdIsNeverParsed(string $order): void
    {
        $secret = (string) tempnam(sys_get_temp_dir(), 'xxe');
        file_put_contents($secret, 'SECRET-XXE-MARKER');
        try {
            NfseDocument::read(SefinFixtures::hostile(SefinFixtures::nfse($this->signed()), $secret, $order));
            self::fail('a UTF-16 NFS-e declaring a DTD was read');
        } catch (ServiceError $error) {
            self::assertStringContainsString('it declares a DTD', $error->getMessage());
            self::assertStringNotContainsString('SECRET-XXE-MARKER', $error->getMessage());
        } finally {
            unlink($secret);
        }
    }

    /** @param array<string, mixed> $override */
    private function signed(array $override = []): string
    {
        $built = (new DpsBuilder())->build(SefinFixtures::dps($override), 2);
        return DpsBuilder::sign($built['xml'], self::$certificate);
    }
}
