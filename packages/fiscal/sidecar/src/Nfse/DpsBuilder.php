<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Nfse;

use DOMDocument;
use Fiscal\Sidecar\ServiceError;
use MarcelaBeh\EmissorNfseNacional\Domain\Entity\Dps;
use MarcelaBeh\EmissorNfseNacional\Domain\Entity\Endereco;
use MarcelaBeh\EmissorNfseNacional\Domain\Entity\IbsCbsInfo;
use MarcelaBeh\EmissorNfseNacional\Domain\Entity\Prestador;
use MarcelaBeh\EmissorNfseNacional\Domain\Entity\Servico;
use MarcelaBeh\EmissorNfseNacional\Domain\Entity\Tomador;
use MarcelaBeh\EmissorNfseNacional\Domain\Enum\IndicadorDestinacao;
use MarcelaBeh\EmissorNfseNacional\Domain\Enum\IndicadorFinal;
use MarcelaBeh\EmissorNfseNacional\Domain\Enum\RegimeEspecialTributacao;
use MarcelaBeh\EmissorNfseNacional\Domain\Enum\RegimeTributario;
use MarcelaBeh\EmissorNfseNacional\Domain\Enum\TipoAmbiente;
use MarcelaBeh\EmissorNfseNacional\Domain\Enum\TipoEmitente;
use MarcelaBeh\EmissorNfseNacional\Domain\Enum\TipoRetencaoIssqn;
use MarcelaBeh\EmissorNfseNacional\Domain\Enum\TributacaoIssqn;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\Cep;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\Cnpj;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\CodigoClassificacaoTributaria;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\CodigoIndicadorOperacao;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\CodigoMunicipio;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\CodigoSituacaoTributaria;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\Cpf;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\Email;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\Money;
use MarcelaBeh\EmissorNfseNacional\Domain\ValueObject\Telefone;
use MarcelaBeh\EmissorNfseNacional\Infrastructure\Xml\Builder\DpsXmlBuilder;
use NFePHP\Common\Certificate;
use NFePHP\Common\Signer;
use Throwable;

/**
 * The DPS (Declaração de Prestação de Serviço) of NT 009 v1.02 from the
 * request's `dps` object: mapped onto marcelabeh/emissor-nfse-nacional's
 * entities, written by its `DpsXmlBuilder`, signed in memory with the A1 of
 * the call (sped-common's `Signer`, the NF-e path's own) and validated against
 * the published schema (`schema/nfse/DPS_v1.01.xsd`) before anything is sent.
 *
 * The request names concepts, the tables below turn them into the layout's
 * codes, and a value outside a table is INVALID naming the field.
 */
final class DpsBuilder
{
    public const SCHEMA = __DIR__ . '/../../schema/nfse/DPS_v1.01.xsd';
    /** `verAplic` of every DPS this service writes. */
    public const APPLICATION = 'fiscal-sidecar-1';

    /** `opSimpNac`. */
    public const SIMPLES = [
        'NOT_OPTANT' => RegimeTributario::REGIME_NORMAL,
        'MEI' => RegimeTributario::MEI,
        'ME_EPP' => RegimeTributario::SIMPLES_NACIONAL,
    ];

    /** `regApTribSN` (ME/EPP only): where the federal taxes and the ISSQN are apportioned. */
    public const SIMPLES_APPORTIONMENT = [
        'ALL_IN_SIMPLES' => 1,
        'ISSQN_OUTSIDE' => 2,
        'ALL_OUTSIDE' => 3,
    ];

    /** `regEspTrib`. */
    public const SPECIAL_REGIME = [
        'NONE' => RegimeEspecialTributacao::NENHUM,
        'COOPERATIVE' => RegimeEspecialTributacao::ATO_COOPERADO,
        'ESTIMATE' => RegimeEspecialTributacao::ESTIMATIVA,
        'MUNICIPAL_MICROENTERPRISE' => RegimeEspecialTributacao::MICROEMPRESA_MUNICIPAL,
        'NOTARY' => RegimeEspecialTributacao::NOTARIO_REGISTRADOR,
        'SELF_EMPLOYED' => RegimeEspecialTributacao::PROFISSIONAL_AUTONOMO,
        'PROFESSIONAL_SOCIETY' => RegimeEspecialTributacao::SOCIEDADE_PROFISSIONAIS,
        'OTHER' => RegimeEspecialTributacao::OUTROS,
    ];

    /** `tribISSQN`. */
    public const ISSQN_TAXATION = [
        'TAXABLE' => TributacaoIssqn::OPERACAO_TRIBUTAVEL,
        'IMMUNE' => TributacaoIssqn::IMUNIDADE,
        'EXPORT' => TributacaoIssqn::EXPORTACAO,
        'NOT_LEVIED' => TributacaoIssqn::NAO_INCIDENCIA,
    ];

    private const KEYS = ['series', 'number', 'issuedAt', 'competence', 'provider', 'taker', 'service', 'valueCents', 'issqn', 'approximateTaxPercent', 'ibsCbs'];
    private const PROVIDER_KEYS = ['cnpj', 'municipalRegistration', 'municipalityIbge', 'phone', 'email', 'simplesNacional', 'simplesApportionment', 'specialRegime'];
    private const TAKER_KEYS = ['cnpj', 'cpf', 'name', 'municipalRegistration', 'address', 'phone', 'email'];
    private const ADDRESS_KEYS = ['street', 'number', 'complement', 'district', 'municipalityIbge', 'postalCode'];
    private const SERVICE_KEYS = ['placeIbge', 'nationalTaxCode', 'municipalTaxCode', 'nbsCode', 'description'];
    private const ISSQN_KEYS = ['taxation', 'withheld', 'ratePercent'];
    private const IBS_CBS_KEYS = ['cst', 'classCode', 'operationIndicator', 'personalUse'];

    /** @var list<string> */
    private array $problems = [];

    /**
     * @param array<string, mixed> $dps the request's `dps`
     * @return array{dpsId: string, xml: string} the DPS, not yet signed
     * @throws ServiceError INVALID, one detail per field
     */
    public function build(array $dps, int $environment): array
    {
        $this->problems = [];
        $entity = $this->entity($dps, $environment);
        if ($entity === null || $this->problems !== []) {
            throw ServiceError::invalid('The dps does not fit the NFS-e layout.', $this->problems);
        }
        $dpsId = $entity->gerarIdDps();
        return ['dpsId' => $dpsId, 'xml' => (new DpsXmlBuilder())->build($entity)];
    }

    /**
     * Signs `infDPS` and validates the signed DPS against the published schema.
     *
     * @throws ServiceError INVALID when the layout refuses it
     */
    public static function sign(string $xml, Certificate $certificate): string
    {
        $signed = Signer::sign($certificate, $xml, 'infDPS', 'Id', OPENSSL_ALGO_SHA256, [true, false, null, null], 'DPS');
        self::assertSchema($signed, self::SCHEMA, 'DPS');
        return $signed;
    }

    /** @throws ServiceError INVALID with one detail per schema violation */
    public static function assertSchema(string $xml, string $schema, string $what): void
    {
        $dom = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        try {
            $valid = $dom->loadXML($xml, LIBXML_NONET) && $dom->schemaValidate($schema);
            $details = [];
            foreach (libxml_get_errors() as $error) {
                $details[] = trim($error->message);
            }
            libxml_clear_errors();
        } finally {
            libxml_use_internal_errors($previous);
        }
        if (!$valid) {
            throw ServiceError::invalid("The $what does not validate against the NFS-e layout's schema.", $details);
        }
    }

    /** @param array<string, mixed> $dps */
    private function entity(array $dps, int $environment): ?Dps
    {
        $this->closed($dps, self::KEYS, 'dps');
        $provider = $this->object($dps, 'provider', self::PROVIDER_KEYS, false);
        $service = $this->object($dps, 'service', self::SERVICE_KEYS, false);
        $issqn = $this->object($dps, 'issqn', self::ISSQN_KEYS, false);
        $series = $this->integer($dps, 'series', 1, 89_999);
        $number = $this->integer($dps, 'number', 1, 999_999_999_999_999);
        $issuedAt = $this->instant($dps, 'issuedAt');
        $competence = $this->date($dps, 'competence');
        $valueCents = $this->integer($dps, 'valueCents', 1, 99_999_999_999_999);
        if ($provider === null || $service === null || $issqn === null) {
            return null;
        }
        // Every field is checked, so one answer names every problem; the stand-ins never leave.
        $series ??= 1;
        $number ??= 1;
        $valueCents ??= 1;
        $issuedAt ??= new \DateTimeImmutable('2000-01-01T00:00:00-03:00');
        $competence ??= $issuedAt;
        return $this->attempt('dps', fn (): Dps => new Dps(
            tipoAmbiente: $environment === 1 ? TipoAmbiente::PRODUCAO : TipoAmbiente::HOMOLOGACAO,
            dataEmissao: $issuedAt,
            versaoAplicacao: self::APPLICATION,
            serie: $series,
            numero: $number,
            dataCompetencia: $competence,
            tipoEmissao: TipoEmitente::PRESTADOR,
            codigoMunicipioEmissor: new CodigoMunicipio($this->code($provider, 'municipalityIbge', 7, 'provider')),
            prestador: $this->provider($provider),
            servico: $this->service($service, $issqn, $valueCents, $dps['approximateTaxPercent'] ?? null),
            indDest: IndicadorDestinacao::TOMADOR,
            tomador: $this->taker($dps['taker'] ?? null),
            ibscbs: $this->ibsCbs($dps['ibsCbs'] ?? null),
        ));
    }

    /** @param array<string, mixed> $provider */
    private function provider(array $provider): Prestador
    {
        $simples = $this->oneOf($provider, 'simplesNacional', self::SIMPLES, 'provider');
        $apportionment = ($provider['simplesApportionment'] ?? null) === null
            ? null
            : $this->oneOf($provider, 'simplesApportionment', self::SIMPLES_APPORTIONMENT, 'provider');
        if ($apportionment !== null && $simples !== RegimeTributario::SIMPLES_NACIONAL) {
            $this->problems[] = 'provider.simplesApportionment: only an ME/EPP (simplesNacional "ME_EPP") states it.';
        }
        return new Prestador(
            documento: new Cnpj($this->string($provider, 'cnpj', 'provider')),
            inscricaoMunicipal: $this->nullable($provider, 'municipalRegistration', 'provider'),
            razaoSocial: 'Prestador',
            telefone: self::optional($this->nullable($provider, 'phone', 'provider'), static fn (string $v) => new Telefone($v)),
            email: self::optional($this->nullable($provider, 'email', 'provider'), static fn (string $v) => new Email($v)),
            endereco: null,
            regimeTributario: $simples,
            regimeEspecialTributacao: $this->oneOf($provider, 'specialRegime', self::SPECIAL_REGIME, 'provider'),
            regimeApuracaoSimplesNacional: $apportionment,
        );
    }

    private function taker(mixed $taker): ?Tomador
    {
        if (!is_array($taker)) {
            $this->problems[] = 'taker: must be an object.';
            return null;
        }
        $this->closed($taker, self::TAKER_KEYS, 'taker');
        $cnpj = $this->nullable($taker, 'cnpj', 'taker');
        $cpf = $this->nullable($taker, 'cpf', 'taker');
        if (($cnpj === null) === ($cpf === null)) {
            $this->problems[] = 'taker: exactly one of cnpj and cpf.';
            return null;
        }
        return $this->attempt('taker', fn (): Tomador => new Tomador(
            documento: $cnpj !== null ? new Cnpj($cnpj) : new Cpf((string) $cpf),
            razaoSocial: $this->string($taker, 'name', 'taker'),
            telefone: self::optional($this->nullable($taker, 'phone', 'taker'), static fn (string $v) => new Telefone($v)),
            email: self::optional($this->nullable($taker, 'email', 'taker'), static fn (string $v) => new Email($v)),
            endereco: $this->address($taker['address'] ?? null),
            inscricaoMunicipal: $this->nullable($taker, 'municipalRegistration', 'taker'),
        ));
    }

    private function address(mixed $address): ?Endereco
    {
        if ($address === null) {
            return null;
        }
        if (!is_array($address)) {
            $this->problems[] = 'taker.address: must be an object or null.';
            return null;
        }
        $this->closed($address, self::ADDRESS_KEYS, 'taker.address');
        return new Endereco(
            logradouro: $this->string($address, 'street', 'taker.address'),
            numero: $this->string($address, 'number', 'taker.address'),
            complemento: $this->nullable($address, 'complement', 'taker.address'),
            bairro: $this->string($address, 'district', 'taker.address'),
            codigoMunicipio: new CodigoMunicipio($this->code($address, 'municipalityIbge', 7, 'taker.address')),
            cep: new Cep($this->code($address, 'postalCode', 8, 'taker.address')),
        );
    }

    /**
     * @param array<string, mixed> $service
     * @param array<string, mixed> $issqn
     */
    private function service(array $service, array $issqn, int $valueCents, mixed $approximate): Servico
    {
        $rate = $issqn['ratePercent'] ?? null;
        if ($rate !== null && (!is_int($rate) && !is_float($rate) || $rate < 0 || $rate > 9.99)) {
            $this->problems[] = 'issqn.ratePercent: a number from 0 to 9.99, or null.';
            $rate = null;
        }
        if (!is_bool($issqn['withheld'] ?? null)) {
            $this->problems[] = 'issqn.withheld: must be a boolean.';
        }
        if ($approximate !== null && (!is_int($approximate) && !is_float($approximate) || $approximate < 0 || $approximate >= 100)) {
            $this->problems[] = 'approximateTaxPercent: a number from 0 to 99.99, or null.';
            $approximate = null;
        }
        $municipal = $this->nullable($service, 'municipalTaxCode', 'service');
        $nbs = $this->nullable($service, 'nbsCode', 'service');
        if ($nbs !== null && preg_match('/^[0-9]{9}$/', $nbs) !== 1) {
            $this->problems[] = 'service.nbsCode: 9 digits, or null.';
        }
        return new Servico(
            discriminacao: $this->string($service, 'description', 'service'),
            codigoTributacao: $this->code($service, 'nationalTaxCode', 6, 'service'),
            valorServicos: Money::fromCents($valueCents),
            aliquotaIss: $rate === null ? null : (float) $rate,
            localPrestacao: new CodigoMunicipio($this->code($service, 'placeIbge', 7, 'service')),
            codigoNbs: $nbs,
            tribISSQN: $this->oneOf($issqn, 'taxation', self::ISSQN_TAXATION, 'issqn'),
            tpRetISSQN: ($issqn['withheld'] ?? false) === true ? TipoRetencaoIssqn::RETIDO_TOMADOR : TipoRetencaoIssqn::NAO_RETIDO,
            codigoTributacaoMunicipal: $municipal,
            // No estimate of the taxes is the layout's "indTotTrib = 0" (Decreto 8.264/2014).
            totTribTipo: $approximate === null ? 'indTotTrib' : 'pTotTribSN',
            indTotTrib: $approximate === null ? '0' : null,
            pTotTribSN: $approximate === null ? null : (float) $approximate,
        );
    }

    private function ibsCbs(mixed $group): ?IbsCbsInfo
    {
        if ($group === null) {
            return null;
        }
        if (!is_array($group)) {
            $this->problems[] = 'ibsCbs: must be an object or null.';
            return null;
        }
        $this->closed($group, self::IBS_CBS_KEYS, 'ibsCbs');
        $indicator = $this->nullable($group, 'operationIndicator', 'ibsCbs');
        $personal = $group['personalUse'] ?? null;
        if ($personal !== null && !is_bool($personal)) {
            $this->problems[] = 'ibsCbs.personalUse: a boolean, or null.';
            $personal = null;
        }
        return $this->attempt('ibsCbs', fn (): IbsCbsInfo => new IbsCbsInfo(
            cst: new CodigoSituacaoTributaria($this->code($group, 'cst', 3, 'ibsCbs')),
            cClassTrib: new CodigoClassificacaoTributaria($this->code($group, 'classCode', 6, 'ibsCbs')),
            cIndOp: $indicator === null ? null : new CodigoIndicadorOperacao($indicator),
            indFinal: $personal === null ? null : ($personal ? IndicadorFinal::SIM : IndicadorFinal::NAO),
        ));
    }

    /**
     * A library constructor refusing a value is a field problem, not a defect.
     *
     * @template T
     * @param callable(): T $make
     * @return T|null
     */
    private function attempt(string $where, callable $make): mixed
    {
        try {
            return $make();
        } catch (ServiceError $error) {
            throw $error;
        } catch (\InvalidArgumentException | \DomainException | \ValueError $error) {
            $this->problems[] = "$where: {$error->getMessage()}";
        } catch (Throwable $error) {
            $this->problems[] = "$where: " . (new \ReflectionClass($error))->getShortName();
        }
        return null;
    }

    /**
     * @template T
     * @param callable(string): T $make
     * @return T|null
     */
    private static function optional(?string $value, callable $make): mixed
    {
        return $value === null ? null : $make($value);
    }

    /**
     * @param array<string, mixed> $body
     * @param list<string> $keys
     */
    private function closed(array $body, array $keys, string $where): void
    {
        foreach (array_diff(array_keys($body), $keys) as $unknown) {
            $this->problems[] = "$where.$unknown: unknown field.";
        }
        foreach (array_diff($keys, array_keys($body)) as $missing) {
            $this->problems[] = "$where.$missing: required (null where it may be absent).";
        }
    }

    /**
     * @param array<string, mixed> $body
     * @param list<string> $keys
     * @return array<string, mixed>|null
     */
    private function object(array $body, string $key, array $keys, bool $nullable): ?array
    {
        $value = $body[$key] ?? null;
        if (!is_array($value) || ($value !== [] && array_is_list($value))) {
            if (!$nullable || $value !== null) {
                $this->problems[] = "$key: must be an object.";
            }
            return null;
        }
        $this->closed($value, $keys, $key);
        return $value;
    }

    /** @param array<string, mixed> $body */
    private function integer(array $body, string $key, int $min, int $max): ?int
    {
        $value = $body[$key] ?? null;
        if (!is_int($value) || $value < $min || $value > $max) {
            $this->problems[] = "$key: an integer from $min to $max.";
            return null;
        }
        return $value;
    }

    /** @param array<string, mixed> $body */
    private function instant(array $body, string $key): ?\DateTimeImmutable
    {
        $value = $body[$key] ?? null;
        $parsed = is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/', $value) === 1
            ? \DateTimeImmutable::createFromFormat(DATE_ATOM, $value)
            : false;
        if ($parsed === false) {
            $this->problems[] = "$key: ISO 8601 to the second, with its UTC offset (2027-03-05T10:00:00-03:00).";
            return null;
        }
        return $parsed;
    }

    /** @param array<string, mixed> $body */
    private function date(array $body, string $key): ?\DateTimeImmutable
    {
        $value = $body[$key] ?? null;
        $parsed = is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1
            ? \DateTimeImmutable::createFromFormat('!Y-m-d', $value)
            : false;
        if ($parsed === false || $parsed->format('Y-m-d') !== $value) {
            $this->problems[] = "$key: a date, YYYY-MM-DD.";
            return null;
        }
        return $parsed;
    }

    /** @param array<string, mixed> $body */
    private function string(array $body, string $key, string $where): string
    {
        $value = $body[$key] ?? null;
        if (!is_string($value) || trim($value) === '') {
            $this->problems[] = "$where.$key: required text.";
            return '-';
        }
        return trim($value);
    }

    /** @param array<string, mixed> $body */
    private function nullable(array $body, string $key, string $where): ?string
    {
        $value = $body[$key] ?? null;
        if ($value === null) {
            return null;
        }
        if (!is_string($value) || trim($value) === '') {
            $this->problems[] = "$where.$key: text, or null.";
            return null;
        }
        return trim($value);
    }

    /** @param array<string, mixed> $body */
    private function code(array $body, string $key, int $digits, string $where): string
    {
        $value = $body[$key] ?? null;
        if (!is_string($value) || preg_match('/^[0-9]{' . $digits . '}$/', $value) !== 1) {
            $this->problems[] = "$where.$key: $digits digits.";
            return str_repeat('1', $digits);
        }
        return $value;
    }

    /**
     * @template T
     * @param array<string, mixed> $body
     * @param array<string, T> $table
     * @return T
     */
    private function oneOf(array $body, string $key, array $table, string $where): mixed
    {
        $value = $body[$key] ?? null;
        if (!is_string($value) || !array_key_exists($value, $table)) {
            $this->problems[] = "$where.$key: one of " . implode(', ', array_keys($table)) . '.';
            return reset($table);
        }
        return $table[$value];
    }
}
