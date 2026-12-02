<?php

namespace OPNsense\HardwareHealth\Api;

use OPNsense\Base\ApiControllerBase;
use OPNsense\Core\Backend;
use OPNsense\HardwareHealth\HardwareHealth;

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
        $result = $this->readResult('firmware_identity');
        if ($result['status'] !== 'failed' || isset($result['inventory_status'])) {
            $settings = (new HardwareHealth())->general;
            $reference = [
                'manufacturer' => trim((string)$settings->reference_manufacturer),
                'model' => trim((string)$settings->reference_model),
                'revision' => trim((string)$settings->reference_revision),
            ];
            foreach ($reference as $value) {
                if (preg_match('~^[A-Za-z0-9 .,_()+:/#-]{0,80}$~D', $value) !== 1) {
                    $result['manual_reference'] = ['status' => 'invalid'];
                    return $result;
                }
            }
            $result['manual_reference'] = ['status' => array_filter($reference, 'strlen') ? 'present' : 'not_set']
                + $reference;
        }
        return $result;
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
