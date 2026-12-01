<?php

namespace OPNsense\Base {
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
}

namespace OPNsense\Core {
    class Backend
    {
        public static $savedOnline = true;
        public static $runtimeOnline = false;
        public static $applyResult = "OK\n";
        public static $calls = [];
        public static $invalidResult = false;

        public function configdRun($command)
        {
            self::$calls[] = $command;
            if ($command === 'template reload OPNsense/HardwareHealth') {
                if (strtolower(trim(self::$applyResult)) === 'ok') {
                    self::$runtimeOnline = self::$savedOnline;
                }
                return self::$applyResult;
            }
            if (!in_array($command, ['hardware-health firmware_identity', 'hardware-health firmware_check'], true)) {
                throw new \RuntimeException('Unexpected backend action: ' . $command);
            }
            if (self::$invalidResult) {
                return 'not JSON';
            }
            return json_encode([
                'status' => $command === 'hardware-health firmware_identity' ? 'not_checked' :
                    (self::$runtimeOnline ? 'manual_review' : 'disabled'),
                'environment' => 'virtual',
                'online_enabled' => self::$runtimeOnline,
            ]);
        }
    }
}

namespace {
    require __DIR__ . '/../src/opnsense/mvc/app/controllers/OPNsense/HardwareHealth/Api/FirmwareController.php';

    use OPNsense\Core\Backend;
    use OPNsense\HardwareHealth\Api\FirmwareController;

    function check($condition, $message)
    {
        if (!$condition) {
            throw new \RuntimeException($message);
        }
    }

    Backend::$savedOnline = true;
    Backend::$runtimeOnline = false;
    Backend::$applyResult = "OK\n";
    Backend::$calls = [];
    Backend::$invalidResult = false;
    $controller = new FirmwareController();
        $controller->request = new class {
            public $post = true;

            public function isPost()
            {
                return $this->post;
            }
        };
        $result = $controller->identityAction();
        check($result['status'] === 'not_checked' && Backend::$calls === ['hardware-health firmware_identity'],
            'Read-only firmware identity must not write settings.');
        Backend::$calls = [];
        $result = $controller->checkAction();
        check($result['online_enabled'] === true && $result['status'] === 'manual_review',
            'A saved opt-in takes effect for the authorized online check.');
        check(Backend::$calls === ['template reload OPNsense/HardwareHealth', 'hardware-health firmware_check'],
            'The authorized POST synchronizes only the plugin template.');

        Backend::$savedOnline = false;
        Backend::$runtimeOnline = true;
        $result = $controller->checkAction();
        check($result['online_enabled'] === false && $result['status'] === 'disabled',
            'A saved opt-out must prevent an online check even when runtime settings were enabled.');

        foreach (['', 'failed', 'configd unavailable'] as $failure) {
            Backend::$applyResult = $failure;
            Backend::$calls = [];
            $result = $controller->checkAction();
            check($result['status'] === 'failed' && count(Backend::$calls) === 1,
                'Template failure must be explicit and must not run a check with stale settings.');
        }
        Backend::$applyResult = 'OK';
        Backend::$invalidResult = true;
        check($controller->identityAction()['status'] === 'failed', 'Invalid collector output must report failure.');

        Backend::$calls = [];
        $controller->request->post = false;
        check($controller->checkAction()['status'] === 'failed' && Backend::$calls === [],
            'Non-POST checks must not synchronize settings or run a check.');
        $controller->request->post = true;
        $controller->readOnly = true;
        try {
            $controller->checkAction();
            throw new \LogicException('Read-only session was accepted.');
        } catch (\RuntimeException $error) {
            check($error->getMessage() === 'Read-only session' && Backend::$calls === [],
                'Read-only protection must run before synchronization.');
        }
    echo "Firmware controller regression checks passed.\n";
}
