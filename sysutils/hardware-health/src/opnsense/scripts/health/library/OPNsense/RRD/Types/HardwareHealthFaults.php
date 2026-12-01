<?php

namespace OPNsense\RRD\Types;

class HardwareHealthFaults extends Base
{
    public function __construct(string $filename)
    {
        parent::__construct($filename);
        $this->addDatasets(['local_faults', 'remote_faults', 'crc_errs', 'rx_errs'], 'DERIVE', 120);
    }

    public static function wantsStats()
    {
        return 'HardwareHealth';
    }

    public static function payloadSplitter(array $payload)
    {
        foreach ($payload['nic'] ?? [] as $port => $data) {
            yield static::$basedir . "hardware-health-{$port}-faults-hardware.rrd" => $data;
        }
    }
}
