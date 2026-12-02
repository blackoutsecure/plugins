<?php

namespace OPNsense\Base {
    class IndexController
    {
        public $view;

        public function getForm($name)
        {
            $file = dirname((new \ReflectionClass($this))->getFileName()) . "/forms/$name.xml";
            return simplexml_load_file($file);
        }
    }

    class ApiControllerBase
    {
        public $request;
        public $readOnly = false;

        public function throwReadOnly()
        {
            if ($this->readOnly) {
                throw new \RuntimeException('Read-only session');
            }
        }
    }

    class ApiMutableModelControllerBase extends ApiControllerBase
    {
        public function setAction()
        {
            $this->throwReadOnly();
            return [static::$internalModelName => static::$internalModelClass];
        }
    }
}

namespace OPNsense\Core {
    class Backend
    {
        public static $calls = [];

        public function configdRun($command)
        {
            self::$calls[] = $command;
            if ($command === 'template reload OPNsense/HardwareHealth') {
                return 'OK';
            }
            if ($command === 'hardware-health sample') {
                return '{"status":"sampled"}';
            }
            throw new \RuntimeException('Unexpected backend action: ' . $command);
        }
    }
}

namespace {
    use OPNsense\Core\Backend;

    function check($condition, $message)
    {
        if (!$condition) {
            throw new \RuntimeException($message);
        }
    }

    $controllers = __DIR__ . '/../src/opnsense/mvc/app/controllers/OPNsense/HardwareHealth';
    require "$controllers/IndexController.php";
    foreach (['Status', 'Settings', 'Firmware', 'Service'] as $controller) {
        require "$controllers/Api/{$controller}Controller.php";
    }

    $view = new class {
        public $generalForm;
        public $hardwareScripts;
        public $hardwareTemperatureScript;
        public $hardwareStatusScript;
        public $picked;

        public function pick($path) { $this->picked = $path; }
    };
    $index = new \OPNsense\HardwareHealth\IndexController();
    $index->view = $view;
    $index->indexAction();
    check($view->picked === 'OPNsense/HardwareHealth/index',
        'The canonical UI renders the Hardware Health view.');
    check((string)$view->generalForm->field[1]->id === 'hardwarehealth.general.temperature_display_unit',
        'Native form lookup uses the canonical model identifier.');
    $scriptPaths = __DIR__ . '/../src/opnsense/www/js/';
    foreach (array_merge($view->hardwareScripts, [$view->hardwareTemperatureScript, $view->hardwareStatusScript]) as $url) {
        $path = parse_url($url, PHP_URL_PATH);
        $revision = substr(hash_file('sha256', $scriptPaths . basename($path)), 0, 16);
        check($url === $path . '?v=' . $revision,
            'Each cached report asset must be keyed by its packaged content.');
    }

    $settings = new \OPNsense\HardwareHealth\Api\SettingsController();
    check($settings->setAction() === [
        'hardwarehealth' => 'OPNsense\HardwareHealth\HardwareHealth',
    ], 'The settings endpoint uses the canonical model and payload key.');
    $settings->readOnly = true;
    try {
        $settings->setAction();
        throw new \LogicException('Read-only settings accepted.');
    } catch (\RuntimeException $error) {
        check($error->getMessage() === 'Read-only session',
            'The canonical settings route retains native read-only protection.');
    }

    $service = new \OPNsense\HardwareHealth\Api\ServiceController();
    $service->request = new class {
        public $post = false;
        public function isPost() { return $this->post; }
    };
    Backend::$calls = [];
    check($service->applyAction()['status'] === 'failed'
        && $service->rescanAction()['status'] === 'failed'
        && Backend::$calls === [], 'GET requests cannot apply settings or rescan.');
    $service->request->post = true;
    check($service->applyAction() === ['status' => 'ok']
        && $service->rescanAction() === ['status' => 'sampled']
        && Backend::$calls === [
            'template reload OPNsense/HardwareHealth',
            'hardware-health sample',
        ], 'Authorized POST requests call only the canonical configd actions.');
    $service->readOnly = true;
    foreach (['applyAction', 'rescanAction'] as $action) {
        Backend::$calls = [];
        try {
            $service->$action();
            throw new \LogicException('Read-only service accepted.');
        } catch (\RuntimeException $error) {
            check($error->getMessage() === 'Read-only session' && Backend::$calls === [],
                'Read-only POSTs cannot execute backend actions.');
        }
    }

    $models = __DIR__ . '/../src/opnsense/mvc/app/models/OPNsense/HardwareHealth';
    $menu = simplexml_load_file("$models/Menu/Menu.xml");
    check(count($menu->xpath('//*[@url]')) === 1
        && count($menu->xpath('/menu/Reporting/HardwareHealth[@url="/ui/hardwarehealth" and @VisibleName="Hardware"]')) === 1,
        'The plugin has one menu entry: Reporting > Hardware.');

    $acl = simplexml_load_file("$models/ACL/ACL.xml");
    $expected = [
        'ui/hardwarehealth/index' => 'page-reporting-hardware-health',
        'api/hardwarehealth/status/dashboard' => 'page-reporting-hardware-health',
        'api/hardwarehealth/status/snapshot' => 'page-reporting-hardware-health',
        'api/hardwarehealth/status/overview' => 'page-reporting-hardware-health',
        'api/hardwarehealth/status/capabilities' => 'page-reporting-hardware-health',
        'api/hardwarehealth/firmware/identity' => 'page-reporting-hardware-health-firmware',
        'api/hardwarehealth/firmware/microcode' => 'page-reporting-hardware-health-firmware',
        'api/hardwarehealth/firmware/check' => 'page-reporting-hardware-health-firmware',
        'api/hardwarehealth/settings/get' => 'page-reporting-hardware-health-settings',
        'api/hardwarehealth/settings/set' => 'page-reporting-hardware-health-settings',
        'api/hardwarehealth/settings/reset' => 'page-reporting-hardware-health-settings',
        'api/hardwarehealth/settings/dependencies' => 'page-reporting-hardware-health-settings',
        'api/hardwarehealth/service/apply' => 'page-reporting-hardware-health-settings',
        'api/hardwarehealth/service/rescan' => 'page-reporting-hardware-health-settings',
    ];
    foreach ($expected as $path => $privilege) {
        $matches = [];
        foreach ($acl->children() as $key => $entry) {
            foreach ($entry->patterns->pattern as $pattern) {
                if (fnmatch((string)$pattern, $path)) {
                    $matches[] = $key;
                }
            }
        }
        check($matches === [$privilege], "$path must have exactly one scoped privilege.");
    }
    foreach ($acl->children() as $key => $entry) {
        foreach ($entry->patterns->pattern as $pattern) {
            $path = (string)$pattern;
            if (str_starts_with($path, 'api/')) {
                check(($expected[$path] ?? null) === $key,
                    "$path must not grant an unlisted action or match a wider API subtree.");
            }
        }
    }
    echo "Canonical UI, model, POST guards and scoped ACL checks passed.\n";
}
