<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Tests\Unit;

use DOMDocument;
use DOMXPath;
use Fiscal\Sidecar\Nfe\DocumentMapper;
use Fiscal\Sidecar\Nfe\Model;
use Fiscal\Sidecar\Tests\Support\Fixtures;
use Fiscal\Sidecar\Tests\Support\LibraryClock;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../Support/LibraryClock.php';

/**
 * A note's `vNFTot` is what the customer pays, on any day (FUT-9354). Left to
 * itself, sped-nfe adds the IBS and the CBS to each `vItem` as soon as the
 * machine's clock says 2027, whatever the document says.
 */
final class DocumentTotalTest extends TestCase
{
    /** 21:30 in Brasilia on 31 December 2026: the service's UTC clock is already in 2027. */
    private const NEW_YEARS_EVE = '2026-12-31T21:30:00-03:00';

    /** CBS 10.4%, IBS 0.05% + 0.05%. */
    private const RATES = ['cbs' => 1040, 'ibsUf' => 5, 'ibsMun' => 5];

    protected function tearDown(): void
    {
        LibraryClock::reset();
    }

    /** @return iterable<string, array{string, bool}> the clock, and whether the price has the tax inside by then */
    public static function clocks(): iterable
    {
        yield 'December 2026' => ['2026-12-28T12:00:00-03:00', false];
        yield 'New Year\'s Eve 2026, 21:30' => [self::NEW_YEARS_EVE, false];
        yield 'January 2027' => ['2027-01-15T12:00:00-03:00', false];
        yield 'February 2027' => ['2027-02-28T12:00:00-03:00', false];
        yield 'March 2027' => ['2027-03-01T12:00:00-03:00', true];
    }

    /** @return iterable<string, array{string, bool, list<array{int, int}>, int, list<string>, string}> */
    public static function sales(): iterable
    {
        $sales = [
            // [value, discount] of each line, the change, each vItem, the total
            'a plain sale' => [[[10880, 0], [1999, 0]], 0, ['108.80', '19.99'], '128.79'],
            'a discount' => [[[10880, 1080], [1999, 1]], 0, ['98.00', '19.98'], '117.98'],
            'a fee line' => [[[10880, 0], [1999, 0], [1288, 0]], 0, ['108.80', '19.99', '12.88'], '141.67'],
            'cash with change' => [[[10880, 0], [1999, 0]], 2121, ['108.80', '19.99'], '128.79'],
        ];
        foreach (self::clocks() as $day => [$clock, $inside]) {
            foreach ($sales as $name => $sale) {
                yield "$name, $day" => [$clock, $inside, ...$sale];
            }
        }
    }

    /**
     * @param list<array{int, int}> $lines
     * @param list<string> $items
     */
    #[DataProvider('sales')]
    public function testASaleTotalsWhatWasPaid(
        string $clock,
        bool $inside,
        array $lines,
        int $changeCents,
        array $items,
        string $total,
    ): void {
        $x = self::built(self::sale($clock, $inside, $lines, $changeCents), Model::NFCE, $clock);

        self::assertSame($items, $x('//n:det/n:vItem'));
        self::assertSame([$total], $x('//n:total/n:vNFTot'));
        self::assertSame([$total], $x('//n:ICMSTot/n:vNF'));
        $paid = array_sum(array_map(self::cents(...), $x('//n:detPag/n:vPag')));
        $change = array_sum(array_map(self::cents(...), $x('//n:pag/n:vTroco')));
        self::assertSame($changeCents, $change);
        self::assertSame(self::cents($total), $paid - $change, 'vNFTot is the payments less the change');
    }

    #[DataProvider('clocks')]
    public function testAReturnTotalsTheGoodsItTakesBack(string $clock): void
    {
        $document = ['issuedAt' => $clock] + Fixtures::document('nfe-return-of-nfce');

        $x = self::built($document, Model::NFE, $clock);

        self::assertSame(['350.00'], $x('//n:det/n:vItem'));
        self::assertSame(['350.00'], $x('//n:ICMSTot/n:vNF'));
        self::assertSame(['350.00'], $x('//n:total/n:vNFTot'));
    }

    public function testALineDiscountedToNothingIsWorthNothingEvenWhenItsTaxIsStated(): void
    {
        $document = self::sale(self::NEW_YEARS_EVE, false, [[10880, 0], [1999, 1999]], 0);
        $document['lines'][1]['ibsCbs']['figures'] = self::figures(1999);

        $x = self::built($document, Model::NFCE, self::NEW_YEARS_EVE);

        self::assertSame(['2.08'], $x('//n:det[@nItem="2"]//n:gCBS/n:vCBS'));
        self::assertSame(['108.80', '0.00'], $x('//n:det/n:vItem'));
        self::assertSame(['108.80'], $x('//n:total/n:vNFTot'));
    }

    public function testALineWithNoIbsCbsGroupCountsBesideOneThatHasIt(): void
    {
        $document = self::sale(self::NEW_YEARS_EVE, false, [[10880, 0], [1999, 99]], 0);
        $document['lines'][1]['ibsCbs'] = null;

        $x = self::built($document, Model::NFCE, self::NEW_YEARS_EVE);

        self::assertSame([], $x('//n:det[@nItem="2"]//n:IBSCBS'));
        self::assertSame(['108.80', '19.00'], $x('//n:det/n:vItem'));
        self::assertSame(['127.80'], $x('//n:total/n:vNFTot'));
    }

    public function testANoteWithNoIbsCbsGroupAtAllStillCarriesNeitherTotal(): void
    {
        $document = self::sale(self::NEW_YEARS_EVE, false, [[10880, 0]], 0);
        $document['lines'][0]['ibsCbs'] = null;

        $x = self::built($document, Model::NFCE, self::NEW_YEARS_EVE);

        self::assertSame(['108.80'], $x('//n:ICMSTot/n:vNF'));
        self::assertSame([], $x('//n:det/n:vItem'));
        self::assertSame([], $x('//n:total/n:vNFTot'));
    }

    /** @return iterable<string, array{list<array{int|null, int}|null>, list<string>, list<string>}> */
    public static function simplesFigures(): iterable
    {
        // [IBS, CBS] of each line in cents (null: no gTribSN), then the totals' vIBSSN and vCBSSN.
        yield 'every line' => [[[2, 14], [1, 7], [10, 29]], ['0.13'], ['0.50']];
        yield 'zeros' => [[[0, 0], [0, 0]], ['0.00'], ['0.00']];
        yield 'some lines only' => [[[7, 70], null], ['0.07'], ['0.70']];
        yield 'the CBS alone' => [[[null, 14], [null, 29]], ['0.00'], ['0.43']];
        yield 'many cents' => [array_fill(0, 30, [10, 1]), ['3.00'], ['0.30']];
        yield 'no line' => [[null, null], [], []];
    }

    /**
     * Rules 1275, 1276, 1277 and 1284 of NT 2026.005: the totals exist exactly
     * when an item has the group, and each is the sum of the items.
     *
     * @param list<array{int|null, int}|null> $figures
     * @param list<string> $ibs
     * @param list<string> $cbs
     */
    #[DataProvider('simplesFigures')]
    public function testTheSimplesTotalsAreTheSumOfTheItems(array $figures, array $ibs, array $cbs): void
    {
        $clock = '2027-03-01T12:00:00-03:00';
        $document = self::sale($clock, false, array_fill(0, count($figures), [10880, 0]), 0);
        foreach ($figures as $index => $line) {
            $document['lines'][$index]['ibsCbs'] = ['cst' => '000', 'classCode' => '000001', 'figures' => null];
            if ($line !== null) {
                [$ibsCents, $cbsCents] = $line;
                $document['lines'][$index]['ibsCbs']['simples'] = [
                    'ibs' => $ibsCents === null ? null : ['rateBp' => 4, 'cents' => $ibsCents],
                    'cbs' => ['rateBp' => 36, 'cents' => $cbsCents],
                ];
            }
        }

        $x = self::built($document, Model::NFCE, $clock);

        self::assertSame($ibs, $x('//n:IBSCBSTot/n:gTribSN/n:vIBSSN'));
        self::assertSame($cbs, $x('//n:IBSCBSTot/n:gTribSN/n:vCBSSN'));
        $sum = static fn (string $query): int => array_sum(array_map(self::cents(...), $x($query)));
        self::assertSame($sum('//n:det//n:vIBSSN'), $sum('//n:IBSCBSTot/n:gTribSN/n:vIBSSN'));
        self::assertSame($sum('//n:det//n:vCBSSN'), $sum('//n:IBSCBSTot/n:gTribSN/n:vCBSSN'));
        self::assertSame($x('//n:ICMSTot/n:vNF'), $x('//n:total/n:vNFTot'), 'the group adds nothing to what is paid');
    }

    /**
     * @param list<array{int, int}> $lines
     * @return array<string, mixed>
     */
    private static function sale(string $issuedAt, bool $inside, array $lines, int $changeCents): array
    {
        $document = ['issuedAt' => $issuedAt] + Fixtures::document('nfce-2027-tax-inside');
        $model = $document['lines'][0];
        $document['lines'] = [];
        $paid = 0;
        foreach ($lines as $index => [$value, $discount]) {
            $charged = $value - $discount;
            $paid += $charged;
            $figures = self::figures($inside ? (int) round($charged * 10000 / (10000 + array_sum(self::RATES))) : $charged);
            $tax = $figures['cbsCents'] + $figures['ibsUfCents'] + $figures['ibsMunCents'];
            $document['lines'][] = [
                'id' => "line-$index",
                'code' => "SKU-$index",
                'valueCents' => $value,
                'discountCents' => $discount,
                'netValueCents' => $inside ? $value - $tax : null,
                'ibsCbs' => ['cst' => '000', 'classCode' => '000001', 'figures' => $figures],
            ] + $model;
        }
        $payment = ['card' => null, 'description' => null];
        $document['payments'] = [['method' => 'CASH', 'amountCents' => $paid + $changeCents] + $payment];
        $document['changeCents'] = $changeCents;
        return $document;
    }

    /** @return array<string, int> */
    private static function figures(int $baseCents): array
    {
        $figures = ['baseCents' => $baseCents, 'reductionBp' => 0];
        foreach (self::RATES as $tax => $rateBp) {
            $figures["{$tax}RateBp"] = $rateBp;
            $figures["{$tax}Cents"] = (int) round($baseCents * $rateBp / 10000);
        }
        return $figures;
    }

    /**
     * @param array<string, mixed> $document
     * @return callable(string): list<string> every value a query finds, in document order
     */
    private static function built(array $document, Model $model, string $clock): callable
    {
        LibraryClock::set($clock);
        $xml = (new DocumentMapper())->build($document, $model, 2)['xml'];
        self::assertGreaterThan(0, LibraryClock::reads(), 'the library read the clock this test set, not the machine\'s');
        $dom = new DOMDocument();
        $dom->loadXML($xml);
        $xpath = new DOMXPath($dom);
        $xpath->registerNamespace('n', 'http://www.portalfiscal.inf.br/nfe');
        return static fn (string $query): array => array_map(
            static fn ($node): string => (string) $node->nodeValue,
            iterator_to_array($xpath->query($query), false),
        );
    }

    private static function cents(string $reais): int
    {
        return (int) round((float) $reais * 100);
    }
}
