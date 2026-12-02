<?php

namespace OPNsense\HardwareHealth\Api;

use OPNsense\Base\ApiMutableModelControllerBase;
use OPNsense\Core\Backend;
use OPNsense\Core\Config;

class SettingsController extends ApiMutableModelControllerBase
{
    protected static $internalModelClass = 'OPNsense\HardwareHealth\HardwareHealth';
    protected static $internalModelName = 'hardwarehealth';

    public function resetAction()
    {
        if (!$this->request->isPost()) {
            return ['result' => 'failed', 'message' => gettext('POST required')];
        }
        $this->throwReadOnly();
        if ($this->request->getPost('confirm') !== 'reset') {
            return ['result' => 'failed', 'message' => gettext('Confirm restoring Hardware Health factory defaults.')];
        }

        $this->getModel()->Default();
        $this->save(true);
        syslog(LOG_NOTICE, 'hardware-health: code=factory_defaults_restored');
        $applied = strtolower(trim((new Backend())->configdRun('template reload OPNsense/HardwareHealth'))) === 'ok';
        if (!$applied) {
            syslog(LOG_ERR, 'hardware-health: code=factory_defaults_apply_failed');
        }
        return [
            'result' => 'saved',
            'status' => $applied ? 'ok' : 'failed',
            'message' => $applied ?
                gettext('Factory defaults restored and applied. Saved readings and firewall settings were preserved.') :
                gettext('Factory defaults were saved but could not be applied. Save Settings again to retry applying them.'),
        ];
    }

    public function getAction()
    {
        $result = parent::getAction();
        if (!isset($result['hardwarehealth']['general']['interfaces'])) {
            return $result;
        }

        $supported = static fn (string $device): bool => preg_match(
            '/^(ix|igc|igb|em|ixl|ice|re|bge|ena|vtnet|vmx|xn|hn)[0-9]{1,10}$/D',
            $device
        ) === 1;
        $saved = array_filter(array_keys($result['hardwarehealth']['general']['interfaces']), $supported);
        $inventory = net_get_interfaces();
        $detected = is_array($inventory) ? array_filter(array_keys($inventory), $supported) : [];
        $devices = array_unique(array_merge($detected, $saved));
        natsort($devices);

        $descriptions = [];
        $assignments = Config::getInstance()->object()->interfaces ?? null;
        foreach ($assignments?->children() ?? [] as $id => $assignment) {
            $device = (string)$assignment->if;
            $descriptions[$device] = trim((string)$assignment->descr) ?: strtoupper($id);
        }

        $options = [];
        foreach ($devices as $device) {
            $description = $descriptions[$device] ?? '';
            $label = $description !== '' && $description !== $device ? "$description ($device)" : $device;
            if (is_array($inventory) && !in_array($device, $detected, true)) {
                $label .= ' — ' . gettext('not detected');
            }
            $options[$device] = [
                'value' => htmlspecialchars($label, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'),
                'selected' => (int)in_array($device, $saved, true),
            ];
        }

        $result['hardwarehealth']['general']['interfaces'] = $options;
        if (!is_array($inventory)) {
            $result['interface_inventory_message'] = gettext('Could not list interfaces. Saved selections are preserved. Reload the page to retry.');
        } elseif (!$detected) {
            $result['interface_inventory_message'] = gettext('No supported interfaces are detected.');
        }
        return $result;
    }

    public function dependenciesAction()
    {
        return [
            'smartmontools' => is_executable('/usr/local/sbin/smartctl'),
            'dmidecode' => is_executable('/usr/local/sbin/dmidecode'),
            'curl' => is_executable('/usr/local/bin/curl') || is_executable('/usr/bin/curl'),
            'x86info' => is_executable('/usr/local/bin/x86info') || is_executable('/usr/local/sbin/x86info'),
            'efivar' => is_executable('/usr/sbin/efivar'),
            'fan_driver' => [
                'module_file' => is_file('/boot/kernel/ncthwm.ko') || is_file('/boot/modules/ncthwm.ko'),
                'kernel_release' => php_uname('r'),
            ],
            'thermal_driver' => [
                'module_file' => is_file('/boot/kernel/pchtherm.ko') || is_file('/boot/modules/pchtherm.ko'),
                'kernel_release' => php_uname('r'),
            ],
            'packages' => $this->installedVersions(),
        ];
    }

    private function installedVersions(): ?array
    {
        $versions = array_fill_keys([
            'os-hardware-health', 'sqlite3', 'curl', 'smartmontools', 'dmidecode', 'x86info',
            'os-smart', 'os-dmidecode', 'os-cpu-microcode-intel', 'os-cpu-microcode-amd',
        ], null);
        $inventory = (new Backend())->configdRun('firmware local', false, 5, 2);
        $hasPackages = false;
        foreach (explode("\n", trim($inventory)) as $line) {
            $fields = explode('|||', $line);
            if (count($fields) !== 9 || in_array($fields[8], ['opnsense/base', 'opnsense/kernel'], true)) {
                continue;
            }
            [$name, $version] = $fields;
            if ($name === '' || !preg_match('/^[A-Za-z0-9._,+~-]{1,64}$/D', $version)) {
                if (array_key_exists($name, $versions)) {
                    return null;
                }
                continue;
            }
            $hasPackages = true;
            if (array_key_exists($name, $versions)) {
                $versions[$name] = $version;
            }
        }
        // The native query may print synthetic base/kernel rows even if pkg cannot read its database.
        return $hasPackages ? $versions : null;
    }
}
