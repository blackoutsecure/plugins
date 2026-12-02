<?php

namespace OPNsense\Base {
    class ApiMutableModelControllerBase
    {
        public static $saved;
        public $request;
        public $readOnly = false;
        public $model;
        public $saves = 0;
        public $fullValidation = false;
        public $saveError = false;

        public function throwReadOnly()
        {
            if ($this->readOnly) {
                throw new \RuntimeException('Read-only session');
            }
        }

        protected function getModel()
        {
            return $this->model;
        }

        protected function save($validateFullModel = false)
        {
            $this->throwReadOnly();
            $this->fullValidation = $validateFullModel;
            if ($this->saveError) {
                throw new \RuntimeException('Validation failed');
            }
            $this->saves++;
            return ['result' => 'saved'];
        }

        public function getAction()
        {
            return self::$saved;
        }
    }
}

namespace OPNsense\Core {
    class Backend
    {
        public static $inventory = '';
        public static $calls = [];
        public static $applyResult = 'OK';

        public function configdRun($action, $detach = null, $timeout = null, $connectTimeout = null)
        {
            self::$calls[] = $action;
            if ([$action, $detach, $timeout, $connectTimeout] ===
                ['template reload OPNsense/HardwareHealth', null, null, null]) {
                return self::$applyResult;
            }
            if ([$action, $detach, $timeout, $connectTimeout] !== ['firmware local', false, 5, 2]) {
                throw new \RuntimeException('Expected only the bounded local package inventory action.');
            }
            return self::$inventory;
        }
    }

    class Config
    {
        public static function getInstance()
        {
            return new self();
        }

        public function object()
        {
            return simplexml_load_string(
                '<opnsense><interfaces><lan><if>igc0</if><descr>LAN &amp; Lab &lt;A&gt;</descr></lan>'
                . '<wan><if>ix1</if></wan><opt1><if>ix99</if><descr>Spare</descr></opt1>'
                . '<guest><if>vtnet0</if><descr>Guest</descr></guest></interfaces></opnsense>'
            );
        }
    }
}

namespace OPNsense\HardwareHealth\Api {
    class Fixture
    {
        public static $inventory;
        public static $executables = [];
        public static $logs = [];
    }

    function syslog($priority, $message)
    {
        Fixture::$logs[] = [$priority, $message];
    }

    function net_get_interfaces()
    {
        return Fixture::$inventory;
    }

    function is_executable($path)
    {
        return in_array($path, Fixture::$executables, true);
    }

    function is_file($path)
    {
        return in_array($path, ['/boot/kernel/ncthwm.ko', '/boot/kernel/pchtherm.ko'], true);
    }

    function php_uname($mode)
    {
        return $mode === 'r' ? '15.1-RELEASE-p7' : '';
    }
}

namespace {
    use OPNsense\Base\ApiMutableModelControllerBase;
    use OPNsense\Core\Backend;
    use OPNsense\HardwareHealth\Api\Fixture;
    use OPNsense\HardwareHealth\Api\SettingsController;

    require __DIR__ . '/../src/opnsense/mvc/app/controllers/OPNsense/HardwareHealth/Api/SettingsController.php';

    function check($condition, $label)
    {
        if (!$condition) {
            throw new \RuntimeException($label);
        }
    }

    $controller = new SettingsController();
    $saved = static function (array $devices) {
        $options = [];
        foreach ($devices as $device) {
            $options[$device] = ['value' => $device, 'selected' => 1];
        }
        ApiMutableModelControllerBase::$saved = [
            'hardwarehealth' => ['general' => ['interfaces' => $options, 'interval' => '60']]
        ];
    };
    $options = static fn (array $response) => $response['hardwarehealth']['general']['interfaces'];

    Fixture::$inventory = [
        'ix1' => [], 'igc10' => [], 'igc0' => [], 'igc2' => [], 'vtnet0' => [], 'lo0' => [],
    ];
    $saved(['']);
    $result = $controller->getAction();
    $found = $options($result);
    check(array_keys($found) === ['igc0', 'igc2', 'igc10', 'ix1', 'vtnet0'],
        'Only detected supported physical or guest ports appear, in natural order.');
    check(!array_filter(array_column($found, 'selected')),
        'An empty saved selection keeps All as the default.');
    check($found['igc0']['value'] === 'LAN &amp; Lab &lt;A&gt; (igc0)'
        && $found['ix1']['value'] === 'WAN (ix1)'
        && $found['vtnet0']['value'] === 'Guest (vtnet0)',
        'Assigned labels are escaped and retain each port name.');
    check(!isset($result['interface_inventory_message'])
        && $result['hardwarehealth']['general']['interval'] === '60',
        'Successful inventory preserves other settings.');

    $saved(['ix1', 'ix99']);
    $result = $controller->getAction();
    $found = $options($result);
    check($found['ix1']['selected'] === 1 && $found['ix99']['selected'] === 1
        && $found['igc0']['selected'] === 0,
        'Saved multi-selection, including a detached port, survives loading.');
    check(str_contains($found['ix99']['value'], 'not detected'),
        'A detached port is clearly labeled.');

    Fixture::$inventory = false;
    $result = $controller->getAction();
    check(isset($result['interface_inventory_message'])
        && array_keys($options($result)) === ['ix1', 'ix99'],
        'Failed discovery preserves saved ports and tells the user.');
    check($options($result)['ix99']['selected'] === 1
        && !str_contains($options($result)['ix99']['value'], 'not detected'),
        'Failed discovery cannot be presented as device absence.');

    Fixture::$inventory = ['lo0' => []];
    $saved(['']);
    $result = $controller->getAction();
    check(isset($result['interface_inventory_message']) && $options($result) === [],
        'An appliance without supported ports has no false choices.');

    $package = static fn ($name, $version, $origin) =>
        "$name|||$version|||Fixture package|||1MiB|||0|||0|||BSD|||OPNsense|||$origin";
    $nativeSets = [$package('base', '26.7.10', 'opnsense/base'), $package('kernel', '26.7.10', 'opnsense/kernel')];
    Backend::$inventory = implode("\n", array_merge($nativeSets, [
        $package('os-hardware-health', '0.3.0_1', 'opnsense/os-hardware-health'),
        $package('sqlite3', '3.54.1,1', 'databases/sqlite3'),
        $package('smartmontools', '7.5_3', 'sysutils/smartmontools'),
        $package('os-cpu-microcode-intel', '1.1_1', 'sysutils/os-cpu-microcode-intel'),
        $package('unrelated-package', '1.0', 'misc/unrelated-package'),
    ]));
    Fixture::$executables = ['/usr/bin/curl', '/usr/local/sbin/x86info'];
    $status = $controller->dependenciesAction();
    check($status['packages']['os-hardware-health'] === '0.3.0_1'
        && $status['packages']['sqlite3'] === '3.54.1,1'
        && $status['packages']['os-cpu-microcode-intel'] === '1.1_1'
        && $status['packages']['os-cpu-microcode-amd'] === null
        && !array_key_exists('unrelated-package', $status['packages']),
        'Only relevant installed versions and confirmed absences are returned.');
    check($status['packages']['curl'] === null && $status['curl']
        && $status['packages']['smartmontools'] === '7.5_3' && !$status['smartmontools']
        && $status['x86info'],
        'Package registration is distinct from command availability.');
    check($status['fan_driver'] === ['module_file' => true, 'kernel_release' => '15.1-RELEASE-p7'],
        'The native fan module file and running kernel release are reported separately from packages.');
    check($status['thermal_driver'] === ['module_file' => true, 'kernel_release' => '15.1-RELEASE-p7'],
        'The native thermal module file and running kernel release are reported separately from packages.');

    Backend::$inventory = implode("\n", $nativeSets);
    $status = $controller->dependenciesAction();
    check($status['packages'] === null && $status['curl'] && !$status['smartmontools'],
        'A failed package database lookup cannot claim packages are missing or disable working commands.');
    Backend::$inventory .= "\n" . $package('sqlite3', '<bad>', 'databases/sqlite3');
    check($controller->dependenciesAction()['packages'] === null,
        'An invalid version is not exposed as installed package data.');

    $controller->request = new class {
        public $post = false;
        public $confirm;
        public function isPost() { return $this->post; }
        public function getPost($key) { return $key === 'confirm' ? $this->confirm : null; }
    };
    $controller->model = new class {
        public $resets = 0;
        public function Default() { $this->resets++; }
    };
    Backend::$calls = [];
    check($controller->resetAction()['result'] === 'failed' && $controller->model->resets === 0,
        'GET cannot restore defaults.');
    $controller->request->post = true;
    foreach ([null, '', true, 'other'] as $confirmation) {
        $controller->request->confirm = $confirmation;
        check($controller->resetAction()['result'] === 'failed' && $controller->model->resets === 0,
            'POST requires the explicit reset confirmation.');
    }
    $controller->request->confirm = 'reset';
    $controller->readOnly = true;
    try {
        $controller->resetAction();
        throw new \LogicException('Read-only reset accepted.');
    } catch (\RuntimeException $error) {
        check($error->getMessage() === 'Read-only session' && $controller->model->resets === 0
            && $controller->saves === 0 && Backend::$calls === [],
            'Read-only reset cannot change the model, save or apply.');
    }
    $controller->readOnly = false;
    $result = $controller->resetAction();
    check($result['result'] === 'saved' && $result['status'] === 'ok'
        && $controller->model->resets === 1 && $controller->saves === 1 && $controller->fullValidation,
        'Confirmed POST resets the entire model and persists with full model validation.');
    check(Backend::$calls === ['template reload OPNsense/HardwareHealth'],
        'Reset only regenerates this plugin configuration; no data deletion or unrelated service calls.');
    Backend::$applyResult = 'failed';
    $result = $controller->resetAction();
    check($result['result'] === 'saved' && $result['status'] === 'failed'
        && str_contains($result['message'], 'saved but could not be applied')
        && end(Fixture::$logs)[0] === LOG_ERR,
        'Apply failures explicitly distinguish persisted defaults from applied settings and are logged.');
    $controller->saveError = true;
    Backend::$calls = [];
    try {
        $controller->resetAction();
        throw new \LogicException('Failed persistence accepted.');
    } catch (\RuntimeException $error) {
        check($error->getMessage() === 'Validation failed' && Backend::$calls === [],
            'Validation or save failure must not apply defaults or return success.');
    }
    echo "Settings API inventory and guarded factory reset checks passed.\n";
}
