<?php

declare(strict_types=1);

/*
 * Records the service's OWN answers, one JSON file per case, for the
 * TypeScript issuer adapter's contract suite
 * (`src/issuer/__tests__/fixtures/sidecar/`). Each case runs the real kernel
 * against one of the recorded SEFAZ replies in `tests/fixtures/sefaz/`, so the
 * TypeScript side replays exactly what this service answers.
 *
 *     php tests/Support/record-answers.php <output dir> [name prefix]
 *
 * A prefix records only the cases whose name starts with it (`nfse-` adds the
 * NFS-e answers without re-signing every NF-e recording).
 *
 * The request is recorded WITHOUT its certificate and CSC: a throwaway
 * self-signed A1 signs each call and is never written anywhere. Never shipped
 * (`!sidecar/tests` in the package's `files`).
 */

use Fiscal\Sidecar\Nfe\Credentials;
use Fiscal\Sidecar\Nfe\Transport\TransportFailure;
use Fiscal\Sidecar\Nfse\DpsBuilder;
use Fiscal\Sidecar\Tests\Support\Fixtures;
use Fiscal\Sidecar\Tests\Support\RecordedSefinTransport;
use Fiscal\Sidecar\Tests\Support\RecordedTransport;
use Fiscal\Sidecar\Tests\Support\SefinFixtures;
use Fiscal\Sidecar\Tests\Support\ThrowawayCertificate;

require dirname(__DIR__) . '/bootstrap.php';

$out = $argv[1] ?? throw new InvalidArgumentException('usage: record-answers.php <output dir> [name prefix]');
$only = $argv[2] ?? '';
$certificate = ThrowawayCertificate::create();
$auth = ['environment' => 'homologacao', 'certificate' => ['pfxBase64' => $certificate->base64(), 'password' => $certificate->password]];
$key = '35261111222333000181650010000012011482139076';
$nfce = Fixtures::issueBody('nfce-simples', $certificate, true);
$late = Fixtures::issueBody('nfce-2027-tax-inside', $certificate, true);
$simples = Fixtures::issueBody('nfce-simples-2027-not-opted', $certificate, true);
$contingency = ['since' => '2026-11-20T12:10:00-03:00', 'reason' => 'SEFAZ unreachable from the store'];
$link = ['accessKey' => $key, 'protocol' => '135260000123456', 'sequence' => 1, 'payments' => [['transactionId' => '7f3c2a91e04b4c1d9a0b11c2d3e4f5a6', 'meansCode' => '17', 'pspCnpjBase' => '08561701', 'receiverCnpj' => '11222333000181']]];
$inutilization = $auth + ['model' => 'nfce', 'uf' => 'SP', 'cnpj' => '11222333000181', 'year' => 2026, 'series' => 1, 'from' => 1300, 'to' => 1305, 'reason' => 'Numbers skipped by a failed batch'];

/** @var array<string, array{string, array<string, mixed>, list<string|TransportFailure>}> $cases */
$cases = [
    'nfce-issue-authorized' => ['/nfce/issue', $nfce, ['authorization-100-authorized']],
    'nfce-issue-denied' => ['/nfce/issue', $nfce, ['authorization-302-denied']],
    'nfce-issue-rejected' => ['/nfce/issue', $nfce, ['authorization-539-duplicate']],
    'nfce-issue-retryable' => ['/nfce/issue', $nfce, ['authorization-656-rate-limited']],
    'nfce-issue-contingency' => ['/nfce/issue', $nfce, ['authorization-108-paused']],
    'nfce-issue-unanswered' => ['/nfce/issue', $nfce, [new TransportFailure(TransportFailure::NO_ANSWER), new TransportFailure(TransportFailure::NOT_SENT)]],
    'nfce-issue-auth' => ['/nfce/issue', $nfce, ['authorization-281-certificate']],
    'nfce-issue-2027' => ['/nfce/issue', $late, ['authorization-100-authorized']],
    'nfce-issue-simples-2027' => ['/nfce/issue', $simples, ['authorization-100-authorized']],
    'nfce-sign-contingency' => ['/nfce/sign-contingency', $nfce + ['contingency' => $contingency], []],
    'nfce-cancel' => ['/nfce/cancel', $auth + ['accessKey' => $key, 'protocol' => '135260000123456', 'reason' => 'Customer gave up the order'], ['cancel-135-registered']],
    'nfce-cancel-late' => ['/nfce/cancel', $auth + ['accessKey' => $key, 'protocol' => '135260000123456', 'reason' => 'Customer gave up the order'], ['cancel-501-late']],
    'nfce-cancel-substitution' => ['/nfce/cancel-substitution', $auth + ['accessKey' => $key, 'protocol' => '135260000123456', 'reason' => 'Replaced by the document issued in contingency', 'substituteAccessKey' => '35261111222333000181650020000000019482139071'], ['cancel-substitution-135-registered']],
    'nfce-link-payment' => ['/nfce/link-payment', $auth + $link, ['link-payment-135-registered']],
    'nfce-link-payment-duplicate' => ['/nfce/link-payment', $auth + ['sequence' => 2] + $link, ['link-payment-573-duplicate-event', 'lookup-100-authorized-with-link-payment']],
    'nfce-link-payment-duplicate-other' => ['/nfce/link-payment', $auth + ['sequence' => 2] + $link, ['link-payment-573-duplicate-event', 'lookup-100-authorized-with-other-link-payment']],
    'nfce-lookup-authorized' => ['/nfce/lookup', $auth + ['accessKey' => $key], ['lookup-100-authorized']],
    'nfce-lookup-not-found' => ['/nfce/lookup', $auth + ['accessKey' => $key], ['lookup-217-not-found']],
    'inutilize' => ['/inutilize', $inutilization, ['inutilize-102-homologated']],
    'inutilize-used' => ['/inutilize', $inutilization, ['inutilize-241-used']],
];

$signedDps = DpsBuilder::sign(
    (new DpsBuilder())->build(SefinFixtures::dps(), 2)['xml'],
    Credentials::open(['pfx' => $certificate->pfx, 'password' => $certificate->password]),
);
$nfseCancel = $auth + ['accessKey' => SefinFixtures::KEY_V102, 'reasonCode' => 'ERROR', 'reason' => 'Issued with the wrong amount'];
/** The NFS-e cases: the replies are Sefin's (`tests/fixtures/sefin/`), so they run with a `RecordedSefinTransport`. */
$nfseCases = [
    'nfse-issue-authorized' => ['/nfse/issue', $auth + ['dps' => SefinFixtures::dps()], [SefinFixtures::issued('nfse-v102-representative', SefinFixtures::KEY_V102)]],
    'nfse-issue-rejected' => ['/nfse/issue', $auth + ['dps' => SefinFixtures::dps()], [SefinFixtures::recorded(400, 'dps-rejected')]],
    'nfse-issue-unanswered' => ['/nfse/issue', $auth + ['dps' => SefinFixtures::dps()], [new TransportFailure(TransportFailure::NO_ANSWER), SefinFixtures::recorded(404, 'not-found')]],
    'nfse-lookup-cancelled' => ['/nfse/lookup', $auth + ['accessKey' => SefinFixtures::KEY_V102], [SefinFixtures::found($signedDps, 'nfse-v102-representative', SefinFixtures::KEY_V102), SefinFixtures::event(200, SefinFixtures::KEY_V102)]],
    'nfse-lookup-not-found' => ['/nfse/lookup', $auth + ['dpsId' => 'DPS355030821122233300018100001000000000000042'], [SefinFixtures::recorded(404, 'not-found')]],
    'nfse-cancel' => ['/nfse/cancel', $nfseCancel, [SefinFixtures::event(201, SefinFixtures::KEY_V102)]],
];

$record = static function (string $name, string $path, array $body, array $replies) use ($out): array {
    [$kernel] = str_starts_with($name, 'nfse-')
        ? Fixtures::kernel(new RecordedTransport(), new RecordedSefinTransport(...$replies))
        : Fixtures::kernel(new RecordedTransport(...$replies));
    $response = Fixtures::call($kernel, 'POST', $path, $body);
    unset($body['certificate'], $body['csc']);
    $file = ['path' => $path, 'request' => $body, 'status' => $response->status, 'body' => $response->body];
    file_put_contents("$out/$name.json", json_encode($file, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n");
    return $response->body;
};

$recorded = 0;
foreach ($cases + $nfseCases as $name => [$path, $body, $replies]) {
    if (!str_starts_with($name, $only)) {
        continue;
    }
    $answer = $record($name, $path, $body, $replies);
    $recorded++;
    if ($name === 'nfce-sign-contingency') {
        $record('nfce-transmit-authorized', '/nfce/transmit', $auth + ['signedXml' => $answer['signedXml']], ['authorization-100-authorized']);
        $recorded++;
    }
}
echo "recorded $recorded answers in $out\n";
