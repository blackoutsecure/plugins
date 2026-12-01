<?php

namespace OPNsense\RRD\Stats;

class HardwareHealth extends Base
{
    public function run()
    {
        $feed = $this->jsonShellCmd('/bin/timeout 4 /usr/local/libexec/hardware-health --reporting-health');
        if (in_array($feed['status'] ?? null, ['disabled', 'stale', 'not_exposed'], true)) {
            return [];
        }
        if (
            ($feed['status'] ?? null) !== 'present' || ($feed['schema_version'] ?? null) !== 2
            || !is_array($feed['nvme'] ?? null) || !is_array($feed['nic'] ?? null)
        ) {
            syslog(LOG_WARNING, 'hardware-health: code=rrd_feed_unavailable');
            return [];
        }

        $data = ['nvme' => [], 'nic' => []];
        foreach ($feed['nvme'] as $drive) {
            $device = $drive['device'] ?? null;
            $temperature = $drive['temperature_c'] ?? null;
            if (
                is_string($device) && preg_match('~^/dev/(nvme(0|[1-9][0-9]?))$~D', $device, $match)
                && (int)$match[2] < 64
                && (is_int($temperature) || is_float($temperature)) && is_finite($temperature)
            ) {
                $data['nvme'][$match[1]] = ['temperature_c' => $temperature];
            }
        }
        foreach ($feed['nic'] as $port) {
            $name = $port['name'] ?? null;
            if (is_string($name) && preg_match('/^(ix|igc)(0|[1-9][0-9]?)$/D', $name, $match)
                && (int)$match[2] < 64) {
                $counters = [];
                foreach (['local_faults', 'remote_faults', 'crc_errs', 'rx_errs'] as $key) {
                    $value = $port['counters'][$key] ?? null;
                    if (is_int($value) && $value >= 0) {
                        $counters[$key] = $value;
                    }
                }
                if ($counters) {
                    $data['nic'][$name] = $counters;
                }
            }
        }
        return $data;
    }
}
