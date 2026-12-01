<?php

namespace OPNsense\HardwareHealth;

class IndexController extends \OPNsense\Base\IndexController
{
    public function indexAction()
    {
        $this->view->generalForm = $this->getForm('general');
        $this->view->hardwareScripts = array_map($this->scriptUrl(...), [
            'hardware-health-settings.js',
            'hardware-health-timeline.js',
            'hardware-health-overview.js',
            'hardware-health-inventory.js',
            'hardware-health-firmware-evidence.js',
        ]);
        $this->view->hardwareTemperatureScript = $this->scriptUrl('hardware-health-temperature.js');
        $this->view->hardwareStatusScript = $this->scriptUrl('hardware-health-status.js');
        $this->view->pick('OPNsense/HardwareHealth/index');
    }

    private function scriptUrl(string $name): string
    {
        // A plugin can be reinstalled without changing either its version or the core cache key.
        $path = dirname(__DIR__, 5) . '/www/js/' . $name;
        $hash = is_readable($path) ? hash_file('sha256', $path) : false;
        if ($hash === false) {
            throw new \RuntimeException('Could not read the Hardware Health asset ' . $name);
        }
        return '/ui/js/' . $name . '?v=' . substr($hash, 0, 16);
    }
}
