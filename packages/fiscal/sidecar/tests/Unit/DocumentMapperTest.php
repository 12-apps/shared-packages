<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Tests\Unit;

use DOMDocument;
use DOMXPath;
use Fiscal\Sidecar\Nfe\Credentials;
use Fiscal\Sidecar\Nfe\DocumentMapper;
use Fiscal\Sidecar\Nfe\Model;
use Fiscal\Sidecar\Nfe\NfeModule;
use Fiscal\Sidecar\Nfe\Sefaz;
use Fiscal\Sidecar\ServiceError;
use Fiscal\Sidecar\Tests\Support\Fixtures;
use Fiscal\Sidecar\Tests\Support\RecordedTransport;
use Fiscal\Sidecar\Tests\Support\ThrowawayCertificate;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The neutral shape → sped-nfe's Make → the XML, signed with a throwaway
 * certificate and validated against the schema package's own XSD
 * (`nfe_v4.00.xsd` of PL_010i, Pacote de Liberação 010i).
 */
final class DocumentMapperTest extends TestCase
{
    private const XSD = __DIR__ . '/../../vendor/nfephp-org/sped-nfe/schemes/' . NfeModule::SCHEMES . '/nfe_v4.00.xsd';
    private const PREVIOUS_XSD = __DIR__ . '/../../vendor/nfephp-org/sped-nfe/schemes/PL_010_V1.30/nfe_v4.00.xsd';

    private static ThrowawayCertificate $certificate;

    public static function setUpBeforeClass(): void
    {
        self::$certificate = ThrowawayCertificate::create();
    }

    public function testAnNfceOfASimplesIssuerMapsEveryTagItCarries(): void
    {
        $xml = $this->signed('nfce-simples', Model::NFCE);
        $x = self::xpath($xml);

        self::assertXsdValid($xml);
        self::assertSame('65', $x('//n:ide/n:mod'));
        self::assertSame('48213907', $x('//n:ide/n:cNF'));
        self::assertSame('4', $x('//n:ide/n:tpImp'));
        self::assertSame('1', $x('//n:ide/n:tpEmis'));
        self::assertSame('1', $x('//n:ide/n:indFinal'));
        self::assertSame('', $x('//n:ide/n:indIntermed'), 'no indIntermed at the counter');
        self::assertSame('1', $x('//n:emit/n:CRT'));
        self::assertSame('102', $x('//n:det[@nItem="1"]//n:ICMSSN102/n:CSOSN'));
        self::assertSame('19.9500000000', $x('//n:det[@nItem="1"]/n:prod/n:vUnCom'));
        self::assertSame('2.0000', $x('//n:det[@nItem="1"]/n:prod/n:qCom'));
        self::assertSame('5.23', $x('//n:det[@nItem="1"]/n:imposto/n:vTotTrib'));
        self::assertSame('1.00', $x('//n:det[@nItem="2"]/n:prod/n:vDesc'));
        self::assertSame('Fresh', $x('//n:det[@nItem="2"]/n:infAdProd'));
        self::assertSame('49', $x('//n:det[@nItem="1"]//n:PISOutr/n:CST'));
        // IBS/CBS, as the engine's figures say: rates in percent, four decimals.
        self::assertSame('39.90', $x('//n:det[@nItem="1"]//n:gIBSCBS/n:vBC'));
        self::assertSame('0.9000', $x('//n:det[@nItem="1"]//n:gCBS/n:pCBS'));
        self::assertSame('0.36', $x('//n:det[@nItem="1"]//n:gCBS/n:vCBS'));
        self::assertSame('0.1000', $x('//n:det[@nItem="1"]//n:gIBSUF/n:pIBSUF'));
        self::assertSame('200047', $x('//n:det[@nItem="2"]//n:IBSCBS/n:cClassTrib'));
        self::assertSame('40.0000', $x('//n:det[@nItem="2"]//n:gCBS/n:gRed/n:pRedAliq'));
        self::assertSame('0.5400', $x('//n:det[@nItem="2"]//n:gCBS/n:gRed/n:pAliqEfet'));
        // Payments: a non-integrated credit card with its brand, and cash; the change.
        self::assertSame('03', $x('//n:detPag[1]/n:tPag'));
        self::assertSame('2', $x('//n:detPag[1]/n:card/n:tpIntegra'));
        self::assertSame('01', $x('//n:detPag[1]/n:card/n:tBand'));
        self::assertSame('01', $x('//n:detPag[2]/n:tPag'));
        self::assertSame('4.10', $x('//n:pag/n:vTroco'));
        self::assertSame('9', $x('//n:transp/n:modFrete'));
        self::assertSame('Thank you', $x('//n:infAdic/n:infCpl'));
        self::assertSame('Support Desk', $x('//n:infRespTec/n:xContato'));
        self::assertNotSame('', $x('//n:infNFeSupl/n:qrCode'), 'an NFC-e carries its QR code');
    }

    /** @return iterable<string, array{string}> */
    public static function issueDates(): iterable
    {
        yield 'November 2026' => ['2026-11-20T12:00:00-03:00'];
        yield 'January 2027' => ['2027-01-15T12:00:00-03:00'];
        yield 'March 2027' => ['2027-03-01T12:00:00-03:00'];
    }

    #[DataProvider('issueDates')]
    public function testAPaymentStartedBeforeTheDocumentIsLinkedInGPgtoVinc(string $issuedAt): void
    {
        $document = ['issuedAt' => $issuedAt] + Fixtures::document('nfce-simples');
        $document['payments'][0] = [
            'method' => 'PIX_DYNAMIC', 'amountCents' => 4000, 'card' => null, 'description' => null,
            'linkedTransaction' => [
                'transactionId' => '7f3c2a91e04b4c1d9a0b11c2d3e4f5a6', 'meansCode' => '17',
                'pspCnpjBase' => '08561701', 'receiverCnpj' => '11222333000181',
            ],
        ];
        $document['payments'][1]['linkedTransaction'] = null;
        $xml = $this->signedDocument($document, Model::NFCE);
        $x = self::xpath($xml);

        self::assertXsdValid($xml);
        self::assertSame('7f3c2a91e04b4c1d9a0b11c2d3e4f5a6', $x('//n:gPgtoVinc/n:gPgto[@nPag="1"]/@idTransacao'));
        self::assertSame('17', $x('//n:gPgtoVinc/n:gPgto[@nPag="1"]/n:tpMeioPgto'));
        self::assertSame('11222333000181', $x('//n:gPgtoVinc/n:gPgto/n:CNPJReceb'));
        self::assertSame('08561701', $x('//n:gPgtoVinc/n:gPgto/n:CNPJBasePSP'));
        self::assertSame('', $x('//n:gPgtoVinc/n:gPgto[@nPag="2"]/@nPag'), 'the unlinked cash payment is not in the group');
        self::assertSame('infAdic', self::nextSibling($xml), 'the group sits where the layout puts it, before infAdic');
    }

    /** @return iterable<string, array{string, Model}> */
    public static function everyDocument(): iterable
    {
        yield 'NFC-e' => ['nfce-simples', Model::NFCE];
        yield 'NFC-e with the tax inside the price' => ['nfce-2027-tax-inside', Model::NFCE];
        yield 'NF-e' => ['nfe-normal-company-buyer', Model::NFE];
        yield 'return' => ['nfe-return-of-nfce', Model::NFE];
    }

    /** PL_010i has fields the package before it did not (`tpRegimeIBSCBS`, `cAtivSN`, `gTribSN`): a note not given them carries none. */
    #[DataProvider('everyDocument')]
    public function testANoteUsesNoFieldThePackageBeforePl010iLacked(string $fixture, Model $model): void
    {
        $xml = $this->signed($fixture, $model);

        self::assertXsdValid($xml);
        self::assertTrue(self::xsdValid($xml, self::PREVIOUS_XSD), 'the note is valid against PL_010_V1.30 too');
    }

    /** NT 2026.005 v1.01, the table of fields per issuer: a CRT 1 that did not opt for the regular IBS/CBS. */
    public function testASimplesIssuerNotOptedWritesGTribSnAndNoGIbsCbs(): void
    {
        $xml = $this->assertGolden('nfce-simples-2027-not-opted');
        $x = self::xpath($xml);

        self::assertSame('1', $x('//n:emit/n:CRT'));
        self::assertSame('', $x('//n:emit/n:tpRegimeIBSCBS'));
        self::assertSame('01', $x('//n:det[@nItem="1"]/n:prod/n:cAtivSN'));
        self::assertSame('90', $x('//n:det[@nItem="2"]/n:prod/n:cAtivSN'));
        self::assertStringNotContainsString('<gIBSCBS>', $xml);
        self::assertSame('0.0400', $x('//n:det[@nItem="1"]//n:gTribSN/n:gIBSSN/n:pIBSSN'));
        self::assertSame('0.02', $x('//n:det[@nItem="1"]//n:gTribSN/n:gIBSSN/n:vIBSSN'));
        self::assertSame('0.3600', $x('//n:det[@nItem="1"]//n:gTribSN/n:gCBSSN/n:pCBSSN'));
        self::assertSame('0.14', $x('//n:det[@nItem="1"]//n:gTribSN/n:gCBSSN/n:vCBSSN'));
        self::assertSame('0.00', $x('//n:det[@nItem="2"]//n:gTribSN/n:gIBSSN/n:vIBSSN'), 'a zero is written');
        self::assertSame('0.02', $x('//n:IBSCBSTot/n:gTribSN/n:vIBSSN'));
        self::assertSame('0.18', $x('//n:IBSCBSTot/n:gTribSN/n:vCBSSN'));
    }

    /** The same table: a CRT 1 that opted. The segregated service charge (CST 410) has its class and no figures. */
    public function testASimplesIssuerOptedForTheRegularRegimeWritesGIbsCbsAndNoGTribSn(): void
    {
        $xml = $this->assertGolden('nfce-simples-2027-opted');
        $x = self::xpath($xml);

        self::assertSame('1', $x('//n:emit/n:CRT'));
        self::assertSame('1', $x('//n:emit/n:tpRegimeIBSCBS'));
        self::assertSame('01', $x('//n:det[@nItem="1"]/n:prod/n:cAtivSN'));
        self::assertSame('0.36', $x('//n:det[@nItem="1"]//n:gIBSCBS/n:gCBS/n:vCBS'));
        self::assertSame('410', $x('//n:det[@nItem="3"]//n:IBSCBS/n:CST'));
        self::assertSame('', $x('//n:det[@nItem="3"]//n:gIBSCBS'));
        self::assertStringNotContainsString('gTribSN', $xml);
    }

    /** @return iterable<string, array{string, string, string}> */
    public static function ibsCbsRegimes(): iterable
    {
        yield 'CRT 2 opted' => ['SIMPLES_EXCESS', 'REGULAR', '1'];
        yield 'CRT 3 pending CRT 1' => ['NORMAL', 'PENDING_SIMPLES', '2'];
        yield 'CRT 3 pending CRT 2' => ['NORMAL', 'PENDING_SIMPLES_EXCESS', '3'];
        yield 'CRT 3 pending, regular' => ['NORMAL', 'PENDING_SIMPLES_REGULAR', '4'];
    }

    #[DataProvider('ibsCbsRegimes')]
    public function testEveryIbsCbsRegimeIsWrittenAsItsCode(string $taxRegime, string $regime, string $code): void
    {
        $document = Fixtures::document('nfce-simples');
        $document['issuer'] = ['taxRegime' => $taxRegime, 'ibsCbsRegime' => $regime] + $document['issuer'];
        $xml = $this->signedDocument($document, Model::NFCE);

        self::assertXsdValid($xml);
        self::assertSame($code, self::xpath($xml)('//n:emit/n:tpRegimeIBSCBS'));
    }

    /** Only a CRT 1 chooses between the two groups: a CRT 2 writes both, and its `gTribSN` has the CBS alone. */
    public function testASimplesExcessIssuerWritesBothGroupsWithTheCbsAlone(): void
    {
        $document = Fixtures::document('nfce-simples');
        $document['issuer']['taxRegime'] = 'SIMPLES_EXCESS';
        $document['lines'][0]['ibsCbs']['simples'] = ['ibs' => null, 'cbs' => ['rateBp' => 36, 'cents' => 14]];
        $xml = $this->signedDocument($document, Model::NFCE);
        $x = self::xpath($xml);

        self::assertXsdValid($xml);
        self::assertSame('0.36', $x('//n:det[@nItem="1"]//n:gIBSCBS/n:gCBS/n:vCBS'));
        self::assertSame('0.14', $x('//n:det[@nItem="1"]//n:gTribSN/n:gCBSSN/n:vCBSSN'));
        self::assertStringNotContainsString('gIBSSN', $xml);
    }

    public function testSimplesFiguresBesideTheRegularOnesAreRefusedOnACrt1(): void
    {
        $document = Fixtures::document('nfce-simples');
        $document['lines'][1]['ibsCbs']['simples'] = ['ibs' => null, 'cbs' => ['rateBp' => 0, 'cents' => 0]];

        $error = self::refusal($document, Model::NFCE);

        self::assertSame('INVALID', $error->class->value);
        self::assertSame([
            'lines[1].ibsCbs.simples: not beside figures when the issuer is SIMPLES '
            . '(CRT 1 writes gTribSN, or gIBSCBS once opted for the regular regime, never both; NT 2026.005)',
        ], $error->details);
    }

    public function testNullSimplesFieldsWriteNothing(): void
    {
        $document = Fixtures::document('nfce-simples');
        $document['issuer']['ibsCbsRegime'] = null;
        foreach (array_keys($document['lines']) as $index) {
            $document['lines'][$index]['simplesActivity'] = null;
            $document['lines'][$index]['ibsCbs']['simples'] = null;
        }

        self::assertSame(
            (string) file_get_contents(__DIR__ . '/../fixtures/golden/nfce-simples.xml'),
            (new DocumentMapper())->build($document, Model::NFCE, 2)['xml'],
        );
    }

    public function testADocumentWithNoLinkedPaymentHasNoGPgtoVinc(): void
    {
        $x = self::xpath($this->signed('nfce-simples', Model::NFCE));

        self::assertSame('', $x('//n:gPgtoVinc/n:gPgto/@nPag'));
    }

    public function testA2027NfceCarriesTheEnginesNetValuesOfNt2026008(): void
    {
        $xml = $this->signed('nfce-2027-tax-inside', Model::NFCE);
        $x = self::xpath($xml);

        self::assertXsdValid($xml);
        // vProd is the tax-inclusive price; vProdLiq the engine's figure, as given.
        self::assertSame('108.80', $x('//n:det[@nItem="1"]/n:prod/n:vProd'));
        self::assertSame('100.00', $x('//n:det[@nItem="1"]/n:prod/n:vProdLiq'));
        self::assertSame('100.0000000000', $x('//n:det[@nItem="1"]/n:prod/n:vUnComLiq'));
        self::assertSame('18.98', $x('//n:det[@nItem="2"]/n:prod/n:vProdLiq'));
        self::assertSame('6.3266666667', $x('//n:det[@nItem="2"]/n:prod/n:vUnComLiq'));
        self::assertSame('118.98', $x('//n:total/n:vProdLiqTot'));
        foreach ([1, 2] as $item) {
            $prod = "//n:det[@nItem=\"$item\"]/n:prod";
            $drift = abs((float) $x("$prod/n:vUnComLiq") * (float) $x("$prod/n:qCom") - (float) $x("$prod/n:vProdLiq"));
            self::assertLessThanOrEqual(0.01, $drift, "item $item: vUnComLiq x qCom within 0.01 of vProdLiq (I11c-20)");
        }
        // The Pix it was paid with is linked by its txid (NT 2026.006).
        self::assertSame('17', $x('//n:detPag[1]/n:tPag'));
        self::assertSame('7f3c2a91e04b4c1d9a0b11c2d3e4f5a6', $x('//n:gPgtoVinc/n:gPgto[@nPag="1"]/@idTransacao'));
    }

    public function testANetValueOnSomeLinesOnlyIsInvalid(): void
    {
        $document = Fixtures::document('nfce-2027-tax-inside');
        $document['lines'][1]['netValueCents'] = null;

        try {
            (new DocumentMapper())->build($document, Model::NFCE, 2);
            self::fail('built');
        } catch (ServiceError $error) {
            self::assertSame('INVALID', $error->class->value);
            self::assertStringContainsString('netValueCents on every line or on none', implode("\n", $error->details));
        }
    }

    public function testANetValueAboveTheValueIsInvalid(): void
    {
        $document = Fixtures::document('nfce-2027-tax-inside');
        $document['lines'][0]['netValueCents'] = 10881;

        try {
            (new DocumentMapper())->build($document, Model::NFCE, 2);
            self::fail('built');
        } catch (ServiceError $error) {
            self::assertSame(['lines[0].netValueCents: at most valueCents (vProdLiq is vProd without the IBS/CBS)'], $error->details);
        }
    }

    public function testANullNetValueWritesNoneOfTheNt2026008Tags(): void
    {
        $document = Fixtures::document('nfce-simples');
        $stated = $document;
        foreach (array_keys($stated['lines']) as $index) {
            $stated['lines'][$index]['netValueCents'] = null;
        }

        $xml = (new DocumentMapper())->build($stated, Model::NFCE, 2)['xml'];

        self::assertSame((string) file_get_contents(__DIR__ . '/../fixtures/golden/nfce-simples.xml'), $xml);
        self::assertStringNotContainsString('vProdLiq', $xml);
    }

    public function testAnNfeWithACompanyBuyerAndAnIntermediary(): void
    {
        $xml = $this->signed('nfe-normal-company-buyer', Model::NFE);
        $x = self::xpath($xml);

        self::assertXsdValid($xml);
        self::assertSame('55', $x('//n:ide/n:mod'));
        self::assertSame('1', $x('//n:ide/n:tpImp'));
        self::assertSame('2', $x('//n:ide/n:indPres'));
        self::assertSame('1', $x('//n:ide/n:indIntermed'));
        self::assertSame('11444777000161', $x('//n:infIntermed/n:CNPJ'));
        self::assertSame('11444777000161', $x('//n:dest/n:CNPJ'));
        self::assertSame('1', $x('//n:dest/n:indIEDest'));
        self::assertSame(
            'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL',
            $x('//n:dest/n:xNome'),
            'homologacao replaces the buyer name, as SEFAZ requires',
        );
        self::assertSame('3', $x('//n:emit/n:CRT'));
        self::assertSame('3.5000', $x('//n:det/n:prod/n:qCom'));
        self::assertSame('100.0000000000', $x('//n:det/n:prod/n:vUnCom'));
        self::assertSame('7891000100103', $x('//n:det/n:prod/n:cEAN'));
        self::assertSame('63.00', $x('//n:det//n:ICMS00/n:vICMS'));
        self::assertSame('18.0000', $x('//n:det//n:ICMS00/n:pICMS'));
        self::assertSame('1.6500', $x('//n:det//n:PISAliq/n:pPIS'));
        self::assertSame('26.60', $x('//n:det//n:COFINSAliq/n:vCOFINS'));
        self::assertSame('15', $x('//n:detPag/n:tPag'));
        self::assertSame('0', $x('//n:transp/n:modFrete'));
    }

    public function testAnOfflineNfceCarriesTheContingencyEntry(): void
    {
        $contingency = ['since' => '2026-11-20T12:10:00-03:00', 'reason' => 'SEFAZ unreachable from the store'];
        $xml = $this->signed('nfce-simples', Model::NFCE, $contingency);
        $x = self::xpath($xml);

        self::assertXsdValid($xml);
        self::assertSame('9', $x('//n:ide/n:tpEmis'));
        self::assertSame($contingency['since'], $x('//n:ide/n:dhCont'));
        self::assertSame($contingency['reason'], $x('//n:ide/n:xJust'));
    }

    public function testAReturnIsAnNfeOfEntryThatQuotesTheNfceItReturns(): void
    {
        $xml = $this->signed('nfe-return-of-nfce', Model::NFE);
        $x = self::xpath($xml);

        self::assertXsdValid($xml);
        self::assertSame('55', $x('//n:ide/n:mod'));
        self::assertSame('0', $x('//n:ide/n:tpNF'), 'an entry');
        self::assertSame('4', $x('//n:ide/n:finNFe'), 'a return');
        self::assertSame('35261111222333000181650010000012011482139076', $x('//n:ide/n:NFref/n:refNFe'));
        self::assertSame('1202', $x('//n:det[@nItem="1"]/n:prod/n:CFOP'));
        self::assertSame('90', $x('//n:detPag/n:tPag'));
    }

    public function testEveryReferencedDocumentIsWrittenInOrder(): void
    {
        $document = Fixtures::document('nfe-return-of-nfce');
        $document['referencedDocuments'][] = ['accessKey' => '35261111222333000181650010000012029482139079'];

        $xml = (new DocumentMapper())->build($document, Model::NFE, 2)['xml'];
        $x = self::xpath($xml);

        self::assertSame('35261111222333000181650010000012011482139076', $x('//n:ide/n:NFref[1]/n:refNFe'));
        self::assertSame('35261111222333000181650010000012029482139079', $x('//n:ide/n:NFref[2]/n:refNFe'));
    }

    /**
     * The goldens were written by the mapper BEFORE `operation` and
     * `referencedDocuments` existed (FUT-2238): a document that omits them, or
     * states their defaults, still builds the very same bytes.
     *
     * @return iterable<string, array{string, Model, array{since: string, reason: string}|null, string}>
     */
    public static function documentsBuiltBeforeTheReturn(): iterable
    {
        yield 'NFC-e' => ['nfce-simples', Model::NFCE, null, 'nfce-simples'];
        yield 'NF-e' => ['nfe-normal-company-buyer', Model::NFE, null, 'nfe-normal-company-buyer'];
        $contingency = ['since' => '2026-11-20T12:00:00-03:00', 'reason' => 'SEFAZ fora do ar ha mais de dez minutos'];
        yield 'offline NFC-e' => ['nfce-simples', Model::NFCE, $contingency, 'nfce-simples-contingency'];
    }

    /** @param array{since: string, reason: string}|null $contingency */
    #[DataProvider('documentsBuiltBeforeTheReturn')]
    public function testADocumentWithoutTheReturnFieldsIsUnchangedByteForByte(
        string $fixture,
        Model $model,
        ?array $contingency,
        string $golden,
    ): void {
        $expected = (string) file_get_contents(__DIR__ . "/../fixtures/golden/$golden.xml");
        $document = Fixtures::document($fixture);
        $stated = ['operation' => 'OUT', 'referencedDocuments' => []] + $document;

        self::assertArrayNotHasKey('operation', $document);
        self::assertSame($expected, (new DocumentMapper())->build($document, $model, 2, $contingency)['xml']);
        self::assertSame($expected, (new DocumentMapper())->build($stated, $model, 2, $contingency)['xml']);
    }

    public function testAReturnWithoutAReferenceIsRefusedWithItsCode(): void
    {
        $document = Fixtures::document('nfe-return-of-nfce');
        unset($document['referencedDocuments']);

        $error = self::refusal($document, Model::NFE);

        self::assertSame('INVALID', $error->class->value);
        self::assertSame(DocumentMapper::RETURN_NEEDS_REFERENCE_CODE, $error->sefazCode);
        $document['referencedDocuments'] = [];
        self::assertSame(DocumentMapper::RETURN_NEEDS_REFERENCE_CODE, self::refusal($document, Model::NFE)->sefazCode);
    }

    public function testAReturnOnAnNfceIsRefusedWithItsCode(): void
    {
        $document = Fixtures::document('nfce-simples');
        $document['purpose'] = 'RETURN';
        $document['referencedDocuments'] = [['accessKey' => '35261111222333000181650010000012011482139076']];

        $error = self::refusal($document, Model::NFCE);

        self::assertSame('INVALID', $error->class->value);
        self::assertSame(DocumentMapper::RETURN_ON_NFCE_CODE, $error->sefazCode);
    }

    public function testAnNfceIsNeverAnEntry(): void
    {
        $document = ['operation' => 'IN'] + Fixtures::document('nfce-simples');

        $error = self::refusal($document, Model::NFCE);

        self::assertSame('INVALID', $error->class->value);
        self::assertSame(['operation: an NFC-e takes "OUT" (tpNF 1)'], $error->details);
    }

    public function testAnNfceQuotesNoDocumentButAnEmptyListPasses(): void
    {
        $document = Fixtures::document('nfce-simples');
        $document['referencedDocuments'] = [['accessKey' => '35261111222333000181650010000012011482139076']];

        $error = self::refusal($document, Model::NFCE);

        self::assertSame('INVALID', $error->class->value);
        self::assertSame(['referencedDocuments: an NFC-e takes none (708)'], $error->details);
        $document['referencedDocuments'] = [];
        self::assertSame(
            (string) file_get_contents(__DIR__ . '/../fixtures/golden/nfce-simples.xml'),
            (new DocumentMapper())->build($document, Model::NFCE, 2)['xml'],
        );
    }

    public function testTheCodedRefusalTravelsToTheCallerAndNothingIsSent(): void
    {
        $transport = new RecordedTransport();
        [$kernel] = Fixtures::kernel($transport);
        $body = Fixtures::issueBody('nfce-simples', self::$certificate, true);
        $body['document']['purpose'] = 'RETURN';

        $response = Fixtures::call($kernel, 'POST', '/nfce/issue', $body);

        self::assertSame(400, $response->status);
        self::assertSame(['INVALID', DocumentMapper::RETURN_ON_NFCE_CODE], [
            $response->body['error']['class'],
            $response->body['error']['code'],
        ]);
        self::assertSame([], $transport->sent);
    }

    public function testTheSchemaRefusesAReferenceThatIsNotAnAccessKey(): void
    {
        $transport = new RecordedTransport();
        [$kernel] = Fixtures::kernel($transport);
        $body = Fixtures::issueBody('nfe-return-of-nfce', self::$certificate, false);
        $body['document']['referencedDocuments'] = [['accessKey' => '3526111122233300018165001000001201148213907']];

        $response = Fixtures::call($kernel, 'POST', '/nfe/issue', $body);

        self::assertSame(400, $response->status);
        self::assertSame('INVALID', $response->body['error']['class']);
        self::assertStringContainsString('referencedDocuments', implode(' ', $response->body['error']['details']));
        self::assertSame([], $transport->sent);
    }

    public function testTheSameDocumentAlwaysYieldsTheSameAccessKey(): void
    {
        $document = Fixtures::document('nfce-simples');

        $first = (new DocumentMapper())->build($document, Model::NFCE, 2);
        $second = (new DocumentMapper())->build($document, Model::NFCE, 2);

        self::assertSame($first['accessKey'], $second['accessKey'], 'cNF is the caller\'s, so a retry keeps the key');
    }

    public function testTheXsdCheckIsRealItRefusesABrokenDocument(): void
    {
        $xml = $this->signed('nfce-simples', Model::NFCE);
        $broken = str_replace('<NCM>21069090</NCM>', '<NCM>2106909X</NCM>', $xml);

        self::assertNotSame($xml, $broken);
        self::assertFalse(self::xsdValid($broken));
    }

    public function testWhatOnlyTheXsdRefusesIsInvalidAndNeverSent(): void
    {
        $transport = new RecordedTransport();
        [$kernel] = Fixtures::kernel($transport);
        $body = Fixtures::issueBody('nfce-simples', self::$certificate, true);
        // The JSON schema takes any CFOP of four digits from 1 to 7; the layout has
        // no CFOP starting with 4, and its XSD says so.
        $body['document']['lines'][0]['cfop'] = '4102';

        $response = Fixtures::call($kernel, 'POST', '/nfce/issue', $body);

        self::assertSame(400, $response->status);
        self::assertSame('INVALID', $response->body['error']['class']);
        self::assertSame([], $transport->sent, 'SEFAZ never sees a document the XSD refuses');
    }

    public function testAMalformedEnvelopeIsInvalidBeforeAnythingIsBuilt(): void
    {
        $this->expectException(ServiceError::class);
        (new DocumentMapper())->build(['lines' => []] + Fixtures::document('nfce-simples'), Model::NFCE, 2);
    }

    /** The fixture's XML is its golden file, and the signed one is valid against the XSD. Answers the signed XML. */
    private function assertGolden(string $fixture): string
    {
        self::assertSame(
            (string) file_get_contents(__DIR__ . "/../fixtures/golden/$fixture.xml"),
            (new DocumentMapper())->build(Fixtures::document($fixture), Model::NFCE, 2)['xml'],
        );
        $xml = $this->signed($fixture, Model::NFCE);
        self::assertXsdValid($xml);
        return $xml;
    }

    /** @param array<string, mixed> $document */
    private static function refusal(array $document, Model $model): ServiceError
    {
        try {
            (new DocumentMapper())->build($document, $model, 2);
        } catch (ServiceError $error) {
            return $error;
        }
        self::fail('the mapper built a document it should have refused');
    }

    /** @param array{since: string, reason: string}|null $contingency */
    private function signed(string $fixture, Model $model, ?array $contingency = null): string
    {
        return $this->signedDocument(Fixtures::document($fixture), $model, $contingency);
    }

    /**
     * @param array<string, mixed> $document
     * @param array{since: string, reason: string}|null $contingency
     */
    private function signedDocument(array $document, Model $model, ?array $contingency = null): string
    {
        $built = (new DocumentMapper())->build($document, $model, 2, $contingency);
        $tools = Sefaz::tools(
            new RecordedTransport(),
            Credentials::open(['pfx' => self::$certificate->pfx, 'password' => self::$certificate->password]),
            $model,
            2,
            $document['issuer']['address']['uf'],
            $document['issuer']['cnpj'],
            $model === Model::NFCE ? Fixtures::CSC : null,
        );
        return $tools->signNFe($built['xml']);
    }

    /** @return callable(string): string */
    private static function xpath(string $xml): callable
    {
        $dom = new DOMDocument();
        $dom->loadXML($xml);
        $xpath = new DOMXPath($dom);
        $xpath->registerNamespace('n', 'http://www.portalfiscal.inf.br/nfe');
        return static function (string $query) use ($xpath): string {
            $node = $xpath->query($query)?->item(0);
            return $node === null ? '' : (string) $node->nodeValue;
        };
    }

    /** The element right after `gPgtoVinc` (the layout's order: pag, infIntermed, gPgtoVinc, infAdic). */
    private static function nextSibling(string $xml): string
    {
        $dom = new DOMDocument();
        $dom->loadXML($xml);
        $group = $dom->getElementsByTagName('gPgtoVinc')->item(0);
        $next = $group?->nextSibling;
        return $next === null ? '' : $next->localName;
    }

    private static function assertXsdValid(string $xml): void
    {
        self::assertFileExists(self::XSD);
        self::assertTrue(self::xsdValid($xml), 'the signed XML is valid against ' . NfeModule::SCHEMES);
    }

    private static function xsdValid(string $xml, string $schema = self::XSD): bool
    {
        $dom = new DOMDocument();
        $dom->loadXML($xml);
        $previous = libxml_use_internal_errors(true);
        $valid = $dom->schemaValidate($schema);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        return $valid;
    }
}
