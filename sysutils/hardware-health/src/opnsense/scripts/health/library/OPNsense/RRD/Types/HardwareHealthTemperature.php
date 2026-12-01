<?php

namespace OPNsense\RRD\Types;

class HardwareHealthTemperature extends Base
{
    public function __construct(string $filename)
    {
        parent::__construct($filename);
        $this->addDataset('temperature_c', 'GAUGE', 120, -273, 5000);
    }

    public static function wantsStats()
    {
        return 'HardwareHealth';
    }

    public static function payloadSplitter(array $payload)
    {
        foreach ($payload['nvme'] ?? [] as $device => $data) {
            yield static::$basedir . "hardware-health-{$device}-temperature-hardware.rrd" => $data;
        }
    }
}
