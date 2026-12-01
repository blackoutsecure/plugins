<?php

namespace OPNsense\HardwareHealth\Api;

use OPNsense\Base\ApiControllerBase;
use OPNsense\Core\Backend;

class ServiceController extends ApiControllerBase
{
    public function applyAction()
    {
        if (!$this->request->isPost()) {
            return ['status' => 'failed', 'message' => 'POST required'];
        }
        $this->throwReadOnly();
        $result = trim((new Backend())->configdRun('template reload OPNsense/HardwareHealth'));
        if (strtolower($result) === 'ok') {
            syslog(LOG_NOTICE, 'hardware-health: code=settings_applied');
        }
        return ['status' => strtolower($result)];
    }

    public function rescanAction()
    {
        if (!$this->request->isPost()) {
            return ['status' => 'failed', 'message' => gettext('POST required')];
        }
        $this->throwReadOnly();
        $result = json_decode((new Backend())->configdRun('hardware-health sample'), true);
        return is_array($result) && isset($result['status']) ? $result : [
            'status' => 'failed',
            'message' => gettext('The sampler did not return a result. See System Logs.'),
        ];
    }
}
