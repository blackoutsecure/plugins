<?php

/*
 * Copyright (C) 2026 Bill Mcilhargey
 * SPDX-License-Identifier: BSD-2-Clause
 */

namespace OPNsense\Speedtest\Migrations;

use OPNsense\Base\BaseModelMigration;

class M1_2_4 extends BaseModelMigration
{
    public function run($model)
    {
        parent::run($model);
        foreach ($model->getNodeByReference('servers.server')->iterateItems() as $server) {
            if (trim((string)$server->endpoint) !== '') {
                continue;
            }
            $endpoint = trim((string)$server->baseUrl);
            if ($endpoint === '' && trim((string)$server->host) !== '') {
                $host = trim((string)$server->host);
                $port = (int)(string)$server->port;
                if (str_contains($host, ':') && !str_starts_with($host, '[')) {
                    $host = '[' . $host . ']';
                }
                $endpoint = $host . ($port > 0 ? ':' . $port : '');
            }
            $server->endpoint->setValue($endpoint);
        }
    }
}
