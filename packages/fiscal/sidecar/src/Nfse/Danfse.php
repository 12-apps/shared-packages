<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse;

use chillerlan\QRCode\Output\QRMarkupSVG;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;

/**
 * The DANFSe (Documento Auxiliar da NFS-e), rendered here: the national
 * service that drew it was switched off on 2026-07-01, so whoever issues an
 * NFS-e draws its own. One self-contained A4 HTML page — inline CSS, the QR
 * code as inline SVG, no remote asset — that the host prints or turns into a
 * PDF. Its labels are the document's official pt-BR labels (NT 008), not copy.
 *
 * Every value comes from the authorized NFS-e itself, never from the request,
 * so the page shows what Sefin holds.
 */
final class Danfse
{
    /** The public lookup the QR code opens (NT 008, DANFSe layout). */
    public const LOOKUP_URL = 'https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=';

    private const SIMPLES = [
        '1' => 'Não Optante',
        '2' => 'Optante - Microempreendedor Individual (MEI)',
        '3' => 'Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)',
        '4' => 'Optante - Opção pendente',
    ];
    private const SIMPLES_APPORTIONMENT = [
        '1' => 'Regime de apuração dos tributos federais e municipal pelo SN',
        '2' => 'Regime de apuração dos tributos federais pelo SN e o ISSQN pela NFS-e conforme respectiva legislação municipal do tributo',
        '3' => 'Regime de apuração dos tributos federais e municipal pela NFS-e conforme respectivas legislações federal e municipal de cada tributo',
    ];
    private const ISSQN = [
        '1' => 'Operação Tributável',
        '2' => 'Imunidade',
        '3' => 'Exportação de Serviço',
        '4' => 'Não Incidência',
    ];
    private const WITHHOLDING = [
        '1' => 'Não Retido',
        '2' => 'Retido pelo Tomador',
        '3' => 'Retido pelo Intermediário',
    ];
    private const REPRESENTATION = [
        '1' => 'Representante legal',
        '2' => 'Estabelecimento do mesmo CNPJ raiz',
        '3' => 'Procurador',
    ];

    private const DPS = '//*[local-name()="infDPS"]';
    private const PROVIDER = '//*[local-name()="infNFSe"]/*[local-name()="emit"]';
    private const TAKER = '//*[local-name()="infDPS"]/*[local-name()="toma"]';
    private const SERVICE = '//*[local-name()="infDPS"]/*[local-name()="serv"]';
    private const DPS_VALUES = '//*[local-name()="infDPS"]/*[local-name()="valores"]';
    private const NFSE_VALUES = '//*[local-name()="infNFSe"]/*[local-name()="valores"]';

    /** @param bool $cancelled a cancellation event is registered for it */
    public static function html(NfseDocument $nfse, bool $cancelled = false): string
    {
        $d = $nfse;
        $homologation = $d->within(self::DPS, '*[local-name()="tpAmb"]') === '2';
        $stamp = match (true) {
            $cancelled => 'NFS-e CANCELADA',
            $homologation => 'NFS-e SEM VALIDADE JURÍDICA',
            default => null,
        };
        $repres = '//*[local-name()="infNFSe"]/*[local-name()="emitRepres"]';
        $representative = $d->value($repres) === null ? '' : self::section('REPRESENTANTE QUE EMITIU A NFS-e', [
            ['Tipo de representação', self::REPRESENTATION[(string) $d->within($repres, '*[local-name()="indRepres"]')] ?? '-'],
            ['CNPJ / CPF', self::document($d->within($repres, '*[local-name()="CNPJ"]') ?? $d->within($repres, '*[local-name()="CPF"]'))],
        ]);
        $taker = $d->value(self::TAKER) === null
            ? self::section('TOMADOR DO SERVIÇO', [['', 'Tomador não identificado']])
            : self::section('TOMADOR DO SERVIÇO', [
                ['CNPJ / CPF / NIF', self::document(self::party($d, self::TAKER, 'CNPJ') ?? self::party($d, self::TAKER, 'CPF') ?? self::party($d, self::TAKER, 'NIF'))],
                ['Inscrição Municipal', self::party($d, self::TAKER, 'IM') ?? '-'],
                ['Telefone', self::party($d, self::TAKER, 'fone') ?? '-'],
                ['Nome / Nome Empresarial', self::party($d, self::TAKER, 'xNome') ?? '-'],
                ['E-mail', self::party($d, self::TAKER, 'email') ?? '-'],
                ['Endereço', self::address($d, self::TAKER)],
                ['Município', $d->within(self::TAKER, '/*[local-name()="end"]//*[local-name()="cMun"]') ?? '-'],
                ['CEP', $d->within(self::TAKER, '/*[local-name()="end"]//*[local-name()="CEP"]') ?? '-'],
            ]);
        $key = $d->accessKey;

        $body = self::header($d, $key)
            . self::section('EMITENTE DA NFS-e', [
                ['Prestador do Serviço', ''],
                ['CNPJ / CPF / NIF', self::document(self::party($d, self::PROVIDER, 'CNPJ') ?? self::party($d, self::PROVIDER, 'CPF'))],
                ['Inscrição Municipal', self::party($d, self::PROVIDER, 'IM') ?? '-'],
                ['Telefone', self::party($d, self::PROVIDER, 'fone') ?? '-'],
                ['Nome / Nome Empresarial', self::party($d, self::PROVIDER, 'xNome') ?? '-'],
                ['E-mail', self::party($d, self::PROVIDER, 'email') ?? '-'],
                ['Endereço', self::address($d, self::PROVIDER)],
                ['Município', $d->value('//*[local-name()="infNFSe"]/*[local-name()="xLocEmi"]') ?? '-'],
                ['CEP', $d->within(self::PROVIDER, '*[local-name()="enderNac"]/*[local-name()="CEP"]') ?? '-'],
                ['Simples Nacional na Data de Competência', self::SIMPLES[(string) $d->value(self::DPS . '/*[local-name()="prest"]//*[local-name()="opSimpNac"]')] ?? '-'],
                ['Regime de Apuração Tributária pelo SN', self::SIMPLES_APPORTIONMENT[(string) $d->value(self::DPS . '/*[local-name()="prest"]//*[local-name()="regApTribSN"]')] ?? '-'],
            ])
            . $representative
            . $taker
            . self::section('SERVIÇO PRESTADO', [
                ['Código de Tributação Nacional', trim(($d->within(self::SERVICE, '/*[local-name()="cServ"]/*[local-name()="cTribNac"]') ?? '-') . ' - ' . ($d->value('//*[local-name()="infNFSe"]/*[local-name()="xTribNac"]') ?? ''), ' -')],
                ['Código de Tributação Municipal', $d->within(self::SERVICE, '/*[local-name()="cServ"]/*[local-name()="cTribMun"]') ?? '-'],
                ['Código NBS', $d->within(self::SERVICE, '/*[local-name()="cServ"]/*[local-name()="cNBS"]') ?? '-'],
                ['Local da Prestação', $d->value('//*[local-name()="infNFSe"]/*[local-name()="xLocPrestacao"]') ?? '-'],
                ['Descrição do Serviço', $d->within(self::SERVICE, '/*[local-name()="cServ"]/*[local-name()="xDescServ"]') ?? '-'],
            ])
            . self::section('TRIBUTAÇÃO MUNICIPAL', [
                ['Tributação do ISSQN', self::ISSQN[(string) $d->within(self::DPS_VALUES, '/*[local-name()="trib"]/*[local-name()="tribMun"]/*[local-name()="tribISSQN"]')] ?? '-'],
                ['Município de Incidência do ISSQN', $d->value('//*[local-name()="infNFSe"]/*[local-name()="xLocIncid"]') ?? '-'],
                ['Retenção do ISSQN', self::WITHHOLDING[(string) $d->within(self::DPS_VALUES, '/*[local-name()="trib"]/*[local-name()="tribMun"]/*[local-name()="tpRetISSQN"]')] ?? '-'],
                ['Base de Cálculo do ISSQN', self::money($d->within(self::NFSE_VALUES, '*[local-name()="vBC"]'))],
                ['Alíquota Aplicada', self::percent($d->within(self::NFSE_VALUES, '*[local-name()="pAliqAplic"]'))],
                ['ISSQN Apurado', self::money($d->within(self::NFSE_VALUES, '*[local-name()="vISSQN"]'))],
            ])
            . self::section('VALOR TOTAL DA NFS-e', [
                ['Valor do Serviço', self::money($d->within(self::DPS_VALUES, '/*[local-name()="vServPrest"]/*[local-name()="vServ"]'))],
                ['Desconto Incondicionado', self::money($d->within(self::DPS_VALUES, '//*[local-name()="vDescIncond"]'))],
                ['Desconto Condicionado', self::money($d->within(self::DPS_VALUES, '//*[local-name()="vDescCond"]'))],
                ['Total das Retenções', self::money($d->within(self::NFSE_VALUES, '*[local-name()="vTotalRet"]'))],
                ['Valor Líquido da NFS-e', self::money($d->within(self::NFSE_VALUES, '*[local-name()="vLiq"]'))],
            ])
            . self::section('TOTAIS APROXIMADOS DOS TRIBUTOS', [
                ['Percentual aproximado (Simples Nacional)', self::percent($d->within(self::DPS_VALUES, '//*[local-name()="pTotTribSN"]'))],
            ])
            . self::section('INFORMAÇÕES COMPLEMENTARES', [
                ['', $d->value('//*[local-name()="infNFSe"]/*[local-name()="xOutInf"]') ?? '-'],
            ]);

        return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>DANFSe '
            . self::e($d->number() ?? '') . '</title><style>' . self::CSS . '</style></head><body><main class="page">'
            . ($stamp === null ? '' : '<div class="stamp">' . self::e($stamp) . '</div>')
            . $body . '</main></body></html>';
    }

    private const CSS = '@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;font:9pt/1.3 Arial,Helvetica,sans-serif;color:#000}'
        . '.page{position:relative;max-width:190mm;margin:0 auto}.stamp{position:absolute;top:90mm;left:0;right:0;text-align:center;'
        . 'font-size:28pt;font-weight:bold;color:rgba(200,0,0,.35);transform:rotate(-20deg);pointer-events:none}'
        . 'header{display:flex;gap:4mm;border:1px solid #000;padding:2mm}header .id{flex:1}header h1{font-size:12pt;margin:0 0 1mm}'
        . 'header .qr{width:28mm;height:28mm}header .qr svg{width:100%;height:100%}section{border:1px solid #000;border-top:0;padding:1.5mm 2mm}'
        . 'section h2{font-size:8pt;margin:0 0 1mm}dl{display:grid;grid-template-columns:repeat(3,1fr);gap:1mm 3mm;margin:0}'
        . 'dt{font-size:7pt;color:#333}dd{margin:0;word-break:break-word}.key{font-family:monospace;font-size:8.5pt}';

    private static function header(NfseDocument $d, string $key): string
    {
        $qr = (new QRCode(new QROptions([
            'outputInterface' => QRMarkupSVG::class,
            'outputBase64' => false,
            'svgAddXmlHeader' => false,
            'drawLightModules' => false,
        ])))->render(self::LOOKUP_URL . $key);
        $rows = [
            ['Chave de Acesso da NFS-e', '<span class="key">' . self::e(trim(chunk_split($key, 5, ' '))) . '</span>', true],
            ['Número da NFS-e', self::e($d->number() ?? '-'), true],
            ['Competência da NFS-e', self::e(self::date($d->within(self::DPS, '*[local-name()="dCompet"]'))), true],
            ['Data e Hora da emissão da NFS-e', self::e(self::instant($d->authorizedAt())), true],
            ['Número da DPS', self::e($d->within(self::DPS, '*[local-name()="nDPS"]') ?? '-'), true],
            ['Série da DPS', self::e($d->within(self::DPS, '*[local-name()="serie"]') ?? '-'), true],
            ['Data e Hora da emissão da DPS', self::e(self::instant($d->within(self::DPS, '*[local-name()="dhEmi"]'))), true],
        ];
        return '<header><div class="id"><h1>DANFSe v1.0 — Documento Auxiliar da NFS-e</h1>' . self::grid($rows)
            . '</div><div class="qr" title="Consulta pública da NFS-e">' . $qr . '</div></header>';
    }

    /** @param list<array{0: string, 1: string}> $rows */
    private static function section(string $title, array $rows): string
    {
        return '<section><h2>' . self::e($title) . '</h2>'
            . self::grid(array_map(static fn (array $r): array => [$r[0], self::e($r[1]), true], $rows)) . '</section>';
    }

    /** @param list<array{0: string, 1: string, 2: bool}> $rows values already escaped */
    private static function grid(array $rows): string
    {
        $html = '<dl>';
        foreach ($rows as [$label, $value]) {
            $html .= '<div><dt>' . self::e($label) . '</dt><dd>' . $value . '</dd></div>';
        }
        return $html . '</dl>';
    }

    private static function party(NfseDocument $d, string $base, string $tag): ?string
    {
        return $d->within($base, '*[local-name()="' . $tag . '"]');
    }

    private static function address(NfseDocument $d, string $base): string
    {
        $parts = [];
        foreach (['xLgr', 'nro', 'xCpl', 'xBairro'] as $tag) {
            $parts[] = $d->within($base, '/*[local-name()="end" or local-name()="enderNac"]/*[local-name()="' . $tag . '"]')
                ?? $d->within($base, '/*[local-name()="end" or local-name()="enderNac"]//*[local-name()="' . $tag . '"]');
        }
        $parts = array_values(array_filter($parts, static fn (?string $p): bool => $p !== null));
        return $parts === [] ? '-' : implode(', ', $parts);
    }

    private static function document(?string $digits): string
    {
        return match (true) {
            $digits === null => '-',
            preg_match('/^([0-9A-Z]{2})([0-9A-Z]{3})([0-9A-Z]{3})([0-9A-Z]{4})([0-9]{2})$/', $digits, $m) === 1 => "$m[1].$m[2].$m[3]/$m[4]-$m[5]",
            preg_match('/^([0-9]{3})([0-9]{3})([0-9]{3})([0-9]{2})$/', $digits, $m) === 1 => "$m[1].$m[2].$m[3]-$m[4]",
            default => $digits,
        };
    }

    private static function money(?string $value): string
    {
        return $value === null || !is_numeric($value) ? '-' : 'R$ ' . number_format((float) $value, 2, ',', '.');
    }

    private static function percent(?string $value): string
    {
        return $value === null || !is_numeric($value) ? '-' : number_format((float) $value, 2, ',', '.') . '%';
    }

    private static function date(?string $value): string
    {
        $date = $value === null ? false : \DateTimeImmutable::createFromFormat('!Y-m-d', $value);
        return $date === false ? '-' : $date->format('d/m/Y');
    }

    private static function instant(?string $value): string
    {
        $at = $value === null ? false : \DateTimeImmutable::createFromFormat(DATE_ATOM, $value);
        return $at === false ? ($value ?? '-') : $at->format('d/m/Y H:i:s');
    }

    private static function e(string $text): string
    {
        return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5, 'UTF-8');
    }
}
