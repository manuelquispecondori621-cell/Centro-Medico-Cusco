<?php
declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';

use Greenter\Model\Client\Client;
use Greenter\Model\Company\Address;
use Greenter\Model\Company\Company;
use Greenter\Model\Sale\FormaPagos\FormaPagoContado;
use Greenter\Model\Sale\Invoice;
use Greenter\Model\Sale\Legend;
use Greenter\Model\Sale\Note;
use Greenter\Model\Sale\SaleDetail;
use Greenter\Model\Voided\Voided;
use Greenter\Model\Voided\VoidedDetail;
use Greenter\See;
use Greenter\Ws\Services\SunatEndpoints;

header('Content-Type: application/json; charset=utf-8');

$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function jsonOut(int $code, array $data): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function resolveCertPath(): ?string {
    $candidates = [
        getenv('SUNAT_CERT_PATH') ?: '',
        '/certs/certificate.pem',
        '/tmp/greenter-certs/prod.pem',
        '/tmp/greenter-certs/beta.pem',
    ];
    foreach ($candidates as $path) {
        if ($path !== '' && is_file($path) && is_readable($path)) {
            return $path;
        }
    }
    return null;
}

if ($uriPath === '/api/health' || $uriPath === '/health') {
    $cert = resolveCertPath();
    jsonOut(200, [
        'status' => 'ok',
        'service' => 'sunat-greenter',
        'env' => getenv('SUNAT_ENV') ?: 'prueba',
        'hasCert' => $cert !== null,
    ]);
}

// Validar Bearer Token compartido con NestJS API
$expectedToken = trim((string)(getenv('API_TOKEN') ?: ''));
if ($expectedToken !== '') {
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (!preg_match('/^Bearer\s+(.+)$/i', $authHeader, $m) || !hash_equals($expectedToken, trim($m[1]))) {
        jsonOut(401, ['success' => false, 'error' => 'Unauthorized: invalid Bearer token']);
    }
}

if ($method !== 'POST') {
    jsonOut(405, ['success' => false, 'error' => 'Method not allowed']);
}

$rawBody = file_get_contents('php://input') ?: '';
$data = json_decode($rawBody, true);
if (!is_array($data)) {
    jsonOut(400, ['success' => false, 'error' => 'Invalid JSON payload']);
}

function buildSee(array $payload): See {
    $env = strtolower((string)($payload['environment'] ?? (getenv('SUNAT_ENV') ?: 'prueba')));
    $isProd = ($env === 'produccion' || $env === 'production' || $env === 'prod');

    $certPath = resolveCertPath();
    if ($certPath === null) {
        jsonOut(500, ['success' => false, 'error' => 'No se encontro certificado digital (.pem/.pfx) en /certs']);
    }

    $ruc = $isProd
        ? (trim((string)($payload['company']['ruc'] ?? '')) ?: (string)(getenv('SUNAT_RUC') ?: ''))
        : (trim((string)(getenv('SUNAT_RUC') ?: '')) ?: '20000000001');
    $solUser = trim((string)(getenv('SUNAT_SOL_USER') ?: ($isProd ? '' : 'MODDATOS')));
    $solPass = trim((string)(getenv('SUNAT_SOL_PASS') ?: ($isProd ? '' : 'moddatos')));

    if ($isProd && ($ruc === '' || $solUser === '' || $solPass === '')) {
        jsonOut(500, ['success' => false, 'error' => 'Faltan SUNAT_RUC, SUNAT_SOL_USER o SUNAT_SOL_PASS para produccion']);
    }

    $see = new See();
    $see->setCertificate((string)file_get_contents($certPath));
    $see->setService($isProd ? SunatEndpoints::FE_PRODUCCION : SunatEndpoints::FE_BETA);
    $see->setClaveSOL($ruc, $solUser, $solPass);
    return $see;
}

function buildCompany(array $data): Company {
    $env = strtolower((string)($data['environment'] ?? (getenv('SUNAT_ENV') ?: 'prueba')));
    $isProd = ($env === 'produccion' || $env === 'production' || $env === 'prod');
    $c = is_array($data['company'] ?? null) ? $data['company'] : [];
    $addr = is_array($c['address'] ?? null) ? $c['address'] : [];

    $ruc = trim((string)($c['ruc'] ?? ''));
    if (!$isProd && strlen($ruc) !== 11) {
        $ruc = trim((string)(getenv('SUNAT_RUC') ?: '')) ?: '20000000001';
    }

    $address = (new Address())
        ->setUbigueo((string)($addr['ubigueo'] ?? '080101'))
        ->setDepartamento('CUSCO')
        ->setProvincia('CUSCO')
        ->setDistrito('CUSCO')
        ->setUrbanizacion('-')
        ->setDireccion((string)($addr['direccion'] ?? 'CUSCO'))
        ->setCodLocal('0000');

    return (new Company())
        ->setRuc($ruc)
        ->setRazonSocial((string)($c['razonSocial'] ?? 'CENTRO MEDICO CUSCO'))
        ->setNombreComercial((string)($c['nombreComercial'] ?? ($c['razonSocial'] ?? 'CENTRO MEDICO CUSCO')))
        ->setAddress($address);
}

function buildClient(array $data): Client {
    $cl = is_array($data['client'] ?? null) ? $data['client'] : [];
    $client = (new Client())
        ->setTipoDoc((string)($cl['tipoDoc'] ?? '1'))
        ->setNumDoc((string)($cl['numDoc'] ?? '00000000'))
        ->setRznSocial((string)($cl['rznSocial'] ?? 'CLIENTES VARIOS'));
    if (!empty($cl['address']['direccion'])) {
        $client->setAddress((new Address())->setDireccion((string)$cl['address']['direccion']));
    }
    return $client;
}

function buildDetails(array $items): array {
    $out = [];
    foreach ($items as $it) {
        $d = (new SaleDetail())
            ->setCodProducto((string)($it['codProducto'] ?? 'SERV01'))
            ->setUnidad((string)($it['unidad'] ?? 'ZZ'))
            ->setCantidad((float)($it['cantidad'] ?? 1))
            ->setMtoValorUnitario((float)($it['mtoValorUnitario'] ?? 0))
            ->setDescripcion((string)($it['descripcion'] ?? 'Servicio clinico'))
            ->setMtoBaseIgv((float)($it['mtoBaseIgv'] ?? 0))
            ->setPorcentajeIgv((float)($it['porcentajeIgv'] ?? 0))
            ->setIgv((float)($it['igv'] ?? 0))
            ->setTipAfeIgv((string)($it['tipAfeIgv'] ?? '20'))
            ->setTotalImpuestos((float)($it['totalImpuestos'] ?? 0))
            ->setMtoValorVenta((float)($it['mtoValorVenta'] ?? 0))
            ->setMtoPrecioUnitario((float)($it['mtoPrecioUnitario'] ?? 0));
        $out[] = $d;
    }
    return $out;
}

function amountLegend(float $amount): Legend {
    $intPart = (int)floor($amount);
    $cents = str_pad((string)((int)round(($amount - $intPart) * 100)), 2, '0', STR_PAD_LEFT);
    return (new Legend())
        ->setCode('1000')
        ->setValue("SON {$intPart} CON {$cents}/100 SOLES");
}

function formatSunatResult(See $see, $result, string $seriesNumber): array {
    $xml = $see->getFactory()->getLastXml();
    $xmlB64 = is_string($xml) && $xml !== '' ? base64_encode($xml) : null;

    if (!$result->isSuccess()) {
        $err = $result->getError();
        return [
            'success' => false,
            'numero_completo' => $seriesNumber,
            'xml' => $xmlB64,
            'sunatResponse' => [
                'success' => false,
                'error' => $err ? ($err->getCode() . ': ' . $err->getMessage()) : 'Error SUNAT desconocido',
                'cdrResponse' => [
                    'code' => $err ? (string)$err->getCode() : null,
                    'description' => $err ? (string)$err->getMessage() : null,
                ],
            ],
        ];
    }

    $cdrZip = method_exists($result, 'getCdrZip') ? $result->getCdrZip() : null;
    $cdr = method_exists($result, 'getCdrResponse') ? $result->getCdrResponse() : null;

    return [
        'success' => true,
        'numero_completo' => $seriesNumber,
        'xml' => $xmlB64,
        'sunatResponse' => [
            'success' => true,
            'cdrZip' => is_string($cdrZip) && $cdrZip !== '' ? base64_encode($cdrZip) : null,
            'cdrResponse' => [
                'id' => $cdr ? $cdr->getId() : null,
                'code' => $cdr ? (string)$cdr->getCode() : '0',
                'description' => $cdr ? (string)$cdr->getDescription() : 'Aceptado',
                'notes' => $cdr ? $cdr->getNotes() : [],
            ],
        ],
    ];
}

try {
    $see = buildSee($data);

    if ($uriPath === '/api/invoice/send') {
        $serie = strtoupper((string)($data['serie'] ?? 'B001'));
        $correlativo = (string)($data['correlativo'] ?? '1');
        $seriesNumber = $serie . '-' . str_pad($correlativo, 6, '0', STR_PAD_LEFT);
        $total = (float)($data['mtoImpVenta'] ?? 0);

        $invoice = (new Invoice())
            ->setUblVersion((string)($data['ublVersion'] ?? '2.1'))
            ->setTipoOperacion((string)($data['tipoOperacion'] ?? '0101'))
            ->setTipoDoc((string)($data['tipoDoc'] ?? '03'))
            ->setSerie($serie)
            ->setCorrelativo($correlativo)
            ->setFechaEmision(new DateTime((string)($data['fechaEmision'] ?? 'now')))
            ->setFormaPago(new FormaPagoContado())
            ->setTipoMoneda((string)($data['tipoMoneda'] ?? 'PEN'))
            ->setCompany(buildCompany($data))
            ->setClient(buildClient($data))
            ->setMtoOperGravadas((float)($data['mtoOperGravadas'] ?? 0))
            ->setMtoOperExoneradas((float)($data['mtoOperExoneradas'] ?? 0))
            ->setMtoOperInafectas((float)($data['mtoOperInafectas'] ?? 0))
            ->setMtoIGV((float)($data['mtoIGV'] ?? 0))
            ->setTotalImpuestos((float)($data['totalImpuestos'] ?? 0))
            ->setValorVenta((float)($data['valorVenta'] ?? $total))
            ->setSubTotal((float)($data['subTotal'] ?? $total))
            ->setMtoImpVenta($total)
            ->setDetails(buildDetails(is_array($data['details'] ?? null) ? $data['details'] : []))
            ->setLegends([amountLegend($total)]);

        $res = $see->send($invoice);
        jsonOut(200, formatSunatResult($see, $res, $seriesNumber));
    }

    if ($uriPath === '/api/note/send') {
        $serie = strtoupper((string)($data['serie'] ?? 'BC01'));
        $correlativo = (string)($data['correlativo'] ?? '1');
        $seriesNumber = $serie . '-' . str_pad($correlativo, 6, '0', STR_PAD_LEFT);
        $total = (float)($data['mtoImpVenta'] ?? 0);

        $note = (new Note())
            ->setUblVersion('2.1')
            ->setTipoDoc((string)($data['tipoDoc'] ?? '07'))
            ->setSerie($serie)
            ->setCorrelativo($correlativo)
            ->setFechaEmision(new DateTime((string)($data['fechaEmision'] ?? 'now')))
            ->setTipDocAfectado((string)($data['tipDocAfectado'] ?? '03'))
            ->setNumDocfectado((string)($data['numDocfectado'] ?? 'B001-1'))
            ->setCodMotivo((string)($data['codMotivo'] ?? '01'))
            ->setDesMotivo((string)($data['desMotivo'] ?? 'Anulacion de la operacion'))
            ->setTipoMoneda((string)($data['tipoMoneda'] ?? 'PEN'))
            ->setCompany(buildCompany($data))
            ->setClient(buildClient($data))
            ->setMtoOperGravadas((float)($data['mtoOperGravadas'] ?? 0))
            ->setMtoOperExoneradas((float)($data['mtoOperExoneradas'] ?? 0))
            ->setMtoOperInafectas((float)($data['mtoOperInafectas'] ?? 0))
            ->setMtoIGV((float)($data['mtoIGV'] ?? 0))
            ->setTotalImpuestos((float)($data['totalImpuestos'] ?? 0))
            ->setMtoImpVenta($total)
            ->setDetails(buildDetails(is_array($data['details'] ?? null) ? $data['details'] : []))
            ->setLegends([amountLegend($total)]);

        $res = $see->send($note);
        jsonOut(200, formatSunatResult($see, $res, $seriesNumber));
    }

    if ($uriPath === '/api/voided/send') {
        $details = [];
        foreach (is_array($data['details'] ?? null) ? $data['details'] : [] as $it) {
            $details[] = (new VoidedDetail())
                ->setTipoDoc((string)($it['tipoDoc'] ?? '01'))
                ->setSerie((string)($it['serie'] ?? 'F001'))
                ->setCorrelativo((string)($it['correlativo'] ?? '1'))
                ->setDesMotivoBaja((string)($it['desMotivoBaja'] ?? 'Error en emision'));
        }
        $voided = (new Voided())
            ->setCorrelativo((string)($data['correlativo'] ?? '1'))
            ->setFecGeneracion(new DateTime((string)($data['fecGeneracion'] ?? 'now')))
            ->setFecComunicacion(new DateTime((string)($data['fecComunicacion'] ?? 'now')))
            ->setCompany(buildCompany($data))
            ->setDetails($details);

        $res = $see->send($voided);
        if (!$res->isSuccess()) {
            $err = $res->getError();
            jsonOut(200, [
                'success' => false,
                'error' => $err ? ($err->getCode() . ': ' . $err->getMessage()) : 'Error en comunicacion de baja',
            ]);
        }
        $ticket = method_exists($res, 'getTicket') ? $res->getTicket() : null;
        jsonOut(200, [
            'success' => true,
            'ticket' => $ticket,
            'sunatResponse' => ['success' => true, 'ticket' => $ticket],
        ]);
    }

    jsonOut(404, ['success' => false, 'error' => 'Endpoint not found: ' . $uriPath]);
} catch (Throwable $e) {
    jsonOut(500, ['success' => false, 'error' => $e->getMessage()]);
}
