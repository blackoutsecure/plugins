<?php

namespace OPNsense\RRD\Stats {
    abstract class Base
    {
        public static $feed;

        protected function jsonShellCmd($command)
        {
            if ($command !== '/bin/timeout 4 /usr/local/libexec/hardware-health --reporting-health') {
                throw new \RuntimeException('Unexpected collector command');
            }
            return self::$feed;
        }
    }
}

namespace OPNsense\RRD\Types {
    abstract class Base
    {
        protected static string $basedir = '/graph-fixture/';
    }
}

namespace {
    use OPNsense\RRD\Stats\Base;
    use OPNsense\RRD\Stats\HardwareHealth;
    use OPNsense\RRD\Types\HardwareHealthFaults;
    use OPNsense\RRD\Types\HardwareHealthTemperature;

    $library = __DIR__ . '/../src/opnsense/scripts/health/library/OPNsense/RRD';
    require $library . '/Stats/HardwareHealth.php';
    require $library . '/Types/HardwareHealthFaults.php';
    require $library . '/Types/HardwareHealthTemperature.php';

    function check($condition, $message)
    {
        if (!$condition) {
            throw new \RuntimeException($message);
        }
    }

    $provider = new HardwareHealth();
    foreach (['disabled', 'stale', 'not_exposed'] as $state) {
        Base::$feed = ['status' => $state];
        check($provider->run() === [], 'Unavailable samples must not reach RRD: ' . $state);
    }
    Base::$feed = [
        'status' => 'present',
        'schema_version' => 2,
        'nvme' => [
            ['device' => '/dev/nvme0', 'temperature_c' => 42.5, 'critical_warning' => 2],
            ['device' => '/dev/nvme1', 'temperature_c' => null],
            ['device' => '/dev/nvme_invalid', 'temperature_c' => 40],
            ['device' => '/dev/nvme64', 'temperature_c' => 41],
        ],
        'nic' => [
            ['name' => 'igc3', 'link_up' => true, 'counters' => ['crc_errs' => 0, 'rx_errs' => 12, 'extra' => 123]],
            ['name' => 'ix0', 'counters' => ['crc_errs' => null]],
            ['name' => 'vtnet0', 'counters' => ['crc_errs' => 1]],
            ['name' => 'ix64', 'counters' => ['crc_errs' => 4]],
        ],
    ];
    $payload = $provider->run();
    check(iterator_to_array(HardwareHealthTemperature::payloadSplitter($payload)) === [
        '/graph-fixture/hardware-health-nvme0-temperature-hardware.rrd' => ['temperature_c' => 42.5],
    ], 'Only measured NVMe composite temperatures appear in supplemental graphs.');
    check(iterator_to_array(HardwareHealthFaults::payloadSplitter($payload)) === [
        '/graph-fixture/hardware-health-igc3-faults-hardware.rrd' => ['crc_errs' => 0, 'rx_errs' => 12],
    ], 'Missing counters are not zero, and unrelated fields must not enter graphs.');
    echo "Native Reporting Health supplemental payload checks passed.\n";
}
