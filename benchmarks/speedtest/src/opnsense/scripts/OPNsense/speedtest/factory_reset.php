#!/usr/local/bin/php
<?php

/*
 * Copyright (C) 2026 Bill Mcilhargey
 * SPDX-License-Identifier: BSD-2-Clause
 */

use OPNsense\Core\Backend;
use OPNsense\Core\Config;

function speedtest_factory_reset(
    Config $config,
    Backend $backend,
    string $runLock,
    string $shaperLock,
    string $catalogLock
): array {
    $locks = [];
    try {
        foreach ([
            [$runLock, 'A Speedtest measurement is running. Wait for it to finish and try again.'],
            [$shaperLock, 'A traffic shaper operation is running. Wait for it to finish and try again.'],
            [$catalogLock, 'A server catalog check is running. Wait for it to finish and try again.'],
        ] as [$path, $busyMessage]) {
            $lock = @fopen($path, 'c+');
            if ($lock === false) {
                syslog(LOG_ERR, "Speedtest factory reset could not open lock $path");
                return ['result' => 'error', 'state' => 'unchanged',
                    'message' => 'Unable to lock Speedtest. Check the system log and try again.'];
            }
            $locks[] = $lock;
            $blocked = 0;
            if (!flock($lock, LOCK_EX | LOCK_NB, $blocked)) {
                if (!$blocked) {
                    syslog(LOG_ERR, "Speedtest factory reset could not acquire lock $path");
                }
                return ['result' => 'error', 'state' => 'unchanged',
                    'message' => $blocked ? $busyMessage :
                        'Unable to lock Speedtest. Check the system log and try again.'];
            }
        }

        try {
            $config->lock();
            $root = $config->object();
            $opnsense = $root->OPNsense ?? null;
            $changed = false;
            if ($opnsense !== null) {
                $jobs = $opnsense->cron->jobs ?? null;
                if ($jobs !== null) {
                    $entries = $jobs->job;
                    for ($index = count($entries) - 1; $index >= 0; --$index) {
                        $job = $entries[$index];
                        if (
                            (string)$job->origin === 'Speedtest' &&
                            in_array((string)$job->command, [
                                'speedtest scheduled', 'speedtest setshaper', 'speedtest run'
                            ], true)
                        ) {
                            unset($entries[$index]);
                            $changed = true;
                        }
                    }
                }
                if (isset($opnsense->speedtest)) {
                    unset($opnsense->speedtest);
                    $changed = true;
                }
            }
            if ($changed) {
                $config->save(['description' => 'Reset Speedtest settings to factory defaults']);
            }
        } catch (\Throwable $exception) {
            syslog(LOG_ERR, 'Speedtest factory reset could not save configuration: ' . $exception->getMessage());
            return ['result' => 'unknown', 'message' =>
                'The reset could not be confirmed. Reload the page and check the settings before retrying.'];
        } finally {
            $config->unlock();
        }

        try {
            $cronRestarted = trim((string)$backend->configdRun('cron restart', false, 30, 5)) === 'OK';
        } catch (\Throwable $exception) {
            syslog(LOG_ERR, 'Speedtest factory reset could not restart cron: ' . $exception->getMessage());
            $cronRestarted = false;
        }
        if (!$cronRestarted) {
            syslog(LOG_ERR, 'Speedtest factory reset saved settings but could not restart cron');
            return ['result' => 'partial', 'message' =>
                'Settings were reset, but cron could not be restarted. Scheduled tasks may still run until cron is restarted.'];
        }
        return ['result' => 'saved'];
    } finally {
        foreach (array_reverse($locks) as $lock) {
            fclose($lock);
        }
    }
}

if (isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    require_once('script/load_phalcon.php');
    require_once('config.inc');

    $result = speedtest_factory_reset(
        Config::getInstance(),
        new Backend(),
        '/var/run/opnsense-speedtest.lock',
        '/var/run/opnsense-speedtest-shaper.lock',
        '/var/run/opnsense-speedtest-catalog.lock'
    );
    echo json_encode($result) . PHP_EOL;
}
