<?php

namespace OPNsense\HardwareHealth\Api;

use OPNsense\Base\ApiControllerBase;
use OPNsense\Core\Backend;

class FirmwareController extends ApiControllerBase
{
    private function readResult($action)
    {
        $backend = new Backend();
        if ($action === 'firmware_check') {
            // Only the authorized POST may regenerate configuration before a check.
            $applied = trim($backend->configdRun('template reload OPNsense/HardwareHealth'));
            if (strtolower($applied) !== 'ok') {
                return [
                    'status' => 'failed',
                    'message' => gettext('Could not synchronize saved firmware settings. No firmware check was run.'),
                ];
            }
        }
        $result = json_decode($backend->configdRun('hardware-health ' . $action), true);
        if (!is_array($result) || !isset($result['status'])) {
            return ['status' => 'failed', 'message' => gettext('Could not read the firmware check result.')];
        }
        return $result;
    }

    public function identityAction()
    {
        return $this->readResult('firmware_identity');
    }

    public function microcodeAction()
    {
        $result = json_decode((new Backend())->configdRun('hardware-health microcode'), true);
        if (!is_array($result) || !isset($result['environment'])) {
            return ['status' => 'failed', 'message' => gettext('Could not read CPU microcode status.')];
        }
        return $result;
    }

    public function checkAction()
    {
        if (!$this->request->isPost()) {
            return ['status' => 'failed', 'message' => gettext('POST required')];
        }
        $this->throwReadOnly();
        return $this->readResult('firmware_check');
    }
}
