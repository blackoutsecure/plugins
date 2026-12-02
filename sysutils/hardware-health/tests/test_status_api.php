<?php

namespace OPNsense\Base {
    class ApiControllerBase
    {
    }
}

namespace OPNsense\Core {
    class Backend
    {
        public static $response;

        public function configdRun($command)
        {
            if (!in_array($command, [
                'hardware-health snapshot',
                'hardware-health dashboard',
                'hardware-health overview',
            ], true)) {
                throw new \RuntimeException('Unexpected backend action: ' . $command);
            }
            return self::$response;
        }
    }

    class Config
    {
        public static $config;
        public static int $reads = 0;

        public static function getInstance()
        {
            return new self();
        }

        public function object()
        {
            self::$reads++;
            return self::$config;
        }
    }
}

namespace OPNsense\HardwareHealth {
    class HardwareHealth
    {
        public static $savedUnit;
        public static $savedAutoRefresh;
        public static $savedPageInterval;
        public static int $loads = 0;
        public $general;

        public function __construct()
        {
            self::$loads++;
            $this->general = (object)[
                'temperature_display_unit' => self::$savedUnit,
                'auto_refresh' => self::$savedAutoRefresh,
                'page_refresh_interval' => self::$savedPageInterval,
            ];
        }
    }
}

namespace OPNsense\Routing {
    class Gateways
    {
        public static $items = [];

        public function gatewaysIndexedByName()
        {
            return self::$items;
        }
    }

    class GatewayGroups
    {
        public static $items = [];

        public function getGroupsConfig()
        {
            return self::$items;
        }
    }
}

namespace {
    use OPNsense\Core\Backend;
    use OPNsense\Core\Config;
    use OPNsense\HardwareHealth\Api\StatusController;
    use OPNsense\HardwareHealth\HardwareHealth;
    use OPNsense\Routing\GatewayGroups;
    use OPNsense\Routing\Gateways;

    require __DIR__ . '/../src/opnsense/mvc/app/controllers/OPNsense/HardwareHealth/Api/StatusController.php';

    function check($condition, $label)
    {
        if (!$condition) {
            throw new \RuntimeException($label);
        }
    }

    Config::$config = simplexml_load_string(
        '<opnsense><interfaces><wan><if>ix0</if></wan><lan><if>ix1</if></lan>'
        . '<opt1><if>igc3</if><descr>HOTSPOT</descr></opt1><lo0><if>lo0</if></lo0></interfaces></opnsense>'
    );
    Gateways::$items = [
        'WAN_GW' => ['if' => 'ix0'],
        'HOTSPOT_DHCP' => ['if' => 'igc3'],
    ];
    GatewayGroups::$items = [
        'WAN_FAILOVER' => [
            'tiers' => [1 => ['WAN_GW'], 2 => ['HOTSPOT_DHCP']],
        ],
    ];

    $controller = new StatusController();
    foreach ([[null, 'celsius'], ['fahrenheit', 'fahrenheit'], ['invalid', 'celsius']] as [$saved, $expected]) {
        HardwareHealth::$savedUnit = $saved;
        Backend::$response = '{"meta":{"read_only":true},"summary":{},"nvme":[{"temperature_c":42}]}';
        $snapshot = $controller->snapshotAction();
        check($snapshot['meta']['temperature_display_unit'] === $expected
            && $snapshot['meta']['page_refresh_interval_seconds'] === 30
            && $snapshot['nvme'][0]['temperature_c'] === 42,
            'The snapshot reports the display preference without converting data.');
        Backend::$response = '{"status":"present","nvme":[{"temperature_c":42}],"nic":[]}';
        $dashboard = $controller->dashboardAction();
        check($dashboard['temperature_display_unit'] === $expected
            && $dashboard['nvme'][0]['temperature_c'] === 42,
            'The widget API uses the saved preference and preserves Celsius readings.');
    }
    Backend::$response = '{"meta":{},"summary":{}}';
    foreach ([
        ['0', '120', 0], ['1', '120', 120], ['1', '15', 15], ['1', '3600', 3600],
        ['1', '14', 30], ['1', '3601', 30], ['1', 'invalid', 30],
    ] as [$enabled, $interval, $expected]) {
        HardwareHealth::$savedAutoRefresh = $enabled;
        HardwareHealth::$savedPageInterval = $interval;
        check($controller->snapshotAction()['meta']['page_refresh_interval_seconds'] === $expected,
            'The page receives the saved refresh preference separately from sampler settings.');
    }
    HardwareHealth::$savedAutoRefresh = HardwareHealth::$savedPageInterval = null;
    Backend::$response = '{"status":"disabled"}';
    check($controller->dashboardAction() === ['status' => 'disabled'],
        'Disabled feeds do not expose metrics or presentation settings.');
    Backend::$response = '{"meta":{"sampled_at":"2026-01-02T00:00:00Z"},"summary":{},'
        . '"resources":{"default_route_interfaces":["ix0"]},'
        . '"sources":{"ifconfig:ix1":"collector_failed"},'
        . '"nic":[{"name":"ix0"},{"name":"igc3"}]}';
    $routing = $controller->snapshotAction()['routing'];
    $byInterface = array_column($routing['interfaces'], null, 'interface');
    check($routing['status'] === 'present'
        && $routing['default_route_interfaces'] === ['ix0']
        && $byInterface['ix0']['current_default_route'] === true
        && $byInterface['ix0']['role'] === 'active_route'
        && $byInterface['ix1']['assignment'] === 'lan'
        && $byInterface['ix1']['description'] === null
        && $byInterface['igc3']['assignment'] === 'opt1'
        && $byInterface['igc3']['description'] === 'HOTSPOT'
        && $byInterface['igc3']['role'] === 'backup_gateway'
        && $byInterface['igc3']['gateways'][0]['tier'] === 2
        && !isset($byInterface['lo0'])
        && $routing['links']['gateway_status'] === '/ui/routing/configuration'
        && !str_contains(json_encode($routing), '"address"'),
        'Routing context identifies active and standby interfaces without publishing gateway addresses.');
    Config::$config->interfaces->opt1->descr = "invalid\nlabel";
    check(array_column($controller->snapshotAction()['routing']['interfaces'], null, 'interface')['igc3']['description'] === null,
        'Control characters in descriptions are rejected without changing assignment keys.');
    Config::$config->interfaces->opt1->descr = str_repeat('x', 65);
    check(array_column($controller->snapshotAction()['routing']['interfaces'], null, 'interface')['igc3']['description'] === null,
        'Interface descriptions stay bounded.');
    Config::$config->interfaces->opt1->descr = '   ';
    check(array_column($controller->snapshotAction()['routing']['interfaces'], null, 'interface')['igc3']['description'] === null,
        'Blank descriptions allow assignment-label fallback.');
    Config::$config->interfaces->opt1->descr = ' HOTSPOT ';
    check(array_column($controller->snapshotAction()['routing']['interfaces'], null, 'interface')['igc3']['description'] === 'HOTSPOT',
        'Configured descriptions are trimmed without changing case.');
    Backend::$response = '{"meta":"unexpected","summary":{}}';
    check($controller->snapshotAction()['sources']['collector'] === 'collector_failed',
        'A malformed collector snapshot returns a structured failure.');
    Backend::$response = json_encode([
        'meta' => ['sampled_at' => '2026-01-02T00:00:00Z'],
        'summary' => [],
        'microcode' => [
            'model' => 'Intel Example',
            'vendor' => 'Intel',
            'vendor_source' => 'boot_identity',
            'environment' => 'physical',
            'plugin' => ['version' => '1.1'],
            'revisions' => ['0x21'],
        ],
    ]);
    foreach ([$controller->snapshotAction(), $controller->overviewAction()] as $report) {
        check(!array_key_exists('microcode', $report)
            && $report['cpu_identity'] === [
                'model' => 'Intel Example',
                'vendor' => 'Intel',
                'vendor_source' => 'boot_identity',
                'environment' => 'physical',
            ], 'Reporting exposes only CPU context, not the firmware-only package and revision report.');
    }
    Backend::$response = '{"meta":{"sampled_at":"2026-01-02T00:00:00Z"},"summary":{},'
        . '"capabilities":[{"id":"ecc","health":"unknown"}],'
        . '"timeline":[{"payload":"not part of capabilities"}]}';
    $presentationReads = [Config::$reads, HardwareHealth::$loads];
    $capabilities = $controller->capabilitiesAction();
    check($capabilities === [
        'sampled_at' => '2026-01-02T00:00:00Z',
        'capabilities' => [['id' => 'ecc', 'health' => 'unknown']],
        'errors' => [],
    ], 'Capability responses contain only the bounded cached projection.');
    check([Config::$reads, HardwareHealth::$loads] === $presentationReads,
        'Capability reads do not load routing configuration or display settings.');
    Backend::$response = '{"meta":"unexpected","summary":{}}';
    $unavailable = $controller->capabilitiesAction();
    check($unavailable['sampled_at'] === null && $unavailable['capabilities'] === []
        && $unavailable['errors'][0]['code'] === 'collector_failed',
        'The lightweight capability endpoint retains the shared collector failure handling.');
    echo "Status API display and bounded projection checks passed.\n";
}
