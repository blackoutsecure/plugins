<?php

namespace OPNsense\Base {
    class ApiMutableModelControllerBase
    {
        public $request;
        public $model;
        public $saveResult = ['result' => 'saved'];
        public $saveCalls = 0;
        public $parentSetCalls = 0;
        public $readOnly = false;

        public function setAction()
        {
            ++$this->parentSetCalls;
            return $this->request->isPost() ? $this->saveResult : ['result' => 'failed'];
        }

        protected function getModel()
        {
            return $this->model;
        }

        protected function invalidateModel()
        {
        }

        protected function throwReadOnly()
        {
            if ($this->readOnly) {
                throw new UserException('Read-only user');
            }
        }

        public function getUserName()
        {
            return 'test-user';
        }

        protected function validateAndSave($node = null, $prefix = null)
        {
            ++$this->saveCalls;
            return $this->saveResult;
        }
    }

    class UserException extends \Exception
    {
    }
}

namespace OPNsense\Core {
    class Config
    {
        private static $instance;
        public $locked = false;
        public $locks = 0;
        public $values = [];
        public $xml = null;
        public $onLock = null;

        public static function getInstance()
        {
            return self::$instance ??= new self();
        }

        public function lock()
        {
            if ($this->locked) {
                throw new \RuntimeException('Configuration already locked');
            }
            $this->locked = true;
            ++$this->locks;
            if ($this->onLock !== null) {
                ($this->onLock)($this);
            }
        }

        public function unlock()
        {
            $this->locked = false;
        }

        public function object()
        {
            return $this->xml ?? (object)['OPNsense' => (object)['speedtest' => (object)$this->values]];
        }
    }

    class ACL
    {
        public static $allowed = true;
        public static $checks = [];

        public function isPageAccessible($username, $url)
        {
            self::$checks[] = [$username, $url];
            return self::$allowed;
        }
    }

    class Backend
    {
        public static $responses = [];
        public static $calls = [];

        public function configdRun($command)
        {
            self::$calls[] = $command;
            return array_shift(self::$responses);
        }

        public function configdpRun($command, $params, $detach = false, $timeout = 120)
        {
            self::$calls[] = $command;
            return array_shift(self::$responses);
        }
    }
}

namespace {
    if (!function_exists('gettext')) {
        function gettext($message)
        {
            return $message;
        }
    }

    require __DIR__ . '/../src/opnsense/mvc/app/controllers/OPNsense/Speedtest/Api/SettingsController.php';

    class TestRequest
    {
        public $post = true;
        public $values = [];

        public function isPost()
        {
            return $this->post;
        }

        public function getPost($key)
        {
            return $this->values[$key] ?? null;
        }
    }

    class TestField
    {
        public $value;
        public $default;

        public function __construct($value, $default)
        {
            $this->value = $value;
            $this->default = $default;
        }

        public function getDefault(): string
        {
            return $this->default;
        }

        public function setValue($value)
        {
            $this->value = $value;
        }

        public function __toString(): string
        {
            return (string)$this->value;
        }
    }

    class TestModel
    {
        public $fields;

        public function __construct()
        {
            $this->fields = [
                'cloudflareBaseUrl' => new TestField('custom-edge', 'official-edge'),
                'librespeedListUrl' => new TestField('custom-catalog', 'official-catalog'),
                'ndt7LocateUrl' => new TestField('custom-locate', 'official-locate'),
                'ndt7Consent' => new TestField('0', '0'),
                'ndt7Enabled' => new TestField('0', '0'),
                'ooklaConsent' => new TestField('1', '0'),
                'ooklaEnabled' => new TestField('0', '0'),
                'cloudflareEnabled' => new TestField('0', '1'),
                'librespeedEnabled' => new TestField('0', '1'),
                'iperf3Enabled' => new TestField('0', '1'),
            ];
        }

        public function getNodeByReference($name)
        {
            return $this->fields[$name] ?? null;
        }

        public function values()
        {
            return array_map(fn($field) => $field->value, $this->fields);
        }

        public function __get($name)
        {
            return $this->fields[$name] ?? null;
        }
    }

    class TestSettingsController extends \OPNsense\Speedtest\Api\SettingsController
    {
        public function runSetHook()
        {
            $this->setActionHook();
        }
    }

    function expect($condition, $message)
    {
        if (!$condition) {
            throw new \RuntimeException($message);
        }
    }

    function expectAgreement(callable $action, string $message)
    {
        try {
            $action();
        } catch (\OPNsense\Base\UserException $exception) {
            return;
        }
        throw new \RuntimeException($message);
    }

    $cases = [
        'cloudflare' => 'cloudflareBaseUrl',
        'librespeed' => 'librespeedListUrl',
        'ndt7' => 'ndt7LocateUrl',
    ];
    $config = \OPNsense\Core\Config::getInstance();
    foreach ($cases as $provider => $field) {
        $controller = new \OPNsense\Speedtest\Api\SettingsController();
        $controller->request = new TestRequest();
        $controller->model = new TestModel();
        $before = $controller->model->values();
        $result = $controller->resetProviderUrlAction($provider);
        $expected = $before;
        $expected[$field] = $controller->model->fields[$field]->default;
        expect($result === [
            'result' => 'saved',
            'field' => $field,
            'value' => $expected[$field],
        ], "Unexpected reset response for $provider");
        expect($controller->model->values() === $expected, "Reset changed another field for $provider");
        expect($controller->saveCalls === 1 && !$config->locked, "Reset did not save or unlock for $provider");
    }

    $controller = new \OPNsense\Speedtest\Api\SettingsController();
    $controller->request = new TestRequest();
    $controller->model = new TestModel();
    $before = $controller->model->values();
    $locks = $config->locks;
    $controller->request->post = false;
    expect(isset($controller->resetProviderUrlAction('cloudflare')['error']), 'GET must be rejected');
    $controller->request->post = true;
    foreach (['ookla', 'iperf3', 'unknown'] as $provider) {
        expect(isset($controller->resetProviderUrlAction($provider)['error']), "Invalid provider accepted: $provider");
    }
    expect($controller->saveCalls === 0 && $config->locks === $locks, 'Invalid request attempted a save');
    expect($controller->model->values() === $before, 'Invalid request changed a field');

    unset($controller->model->fields['cloudflareBaseUrl']);
    expect(isset($controller->resetProviderUrlAction('cloudflare')['error']), 'Missing field must fail');
    expect(!$config->locked && $controller->saveCalls === 0, 'Missing field did not unlock safely');

    $controller->model = new TestModel();
    $controller->model->fields['cloudflareBaseUrl']->default = '';
    expect(isset($controller->resetProviderUrlAction('cloudflare')['error']), 'Missing default must fail');
    expect(!$config->locked && $controller->saveCalls === 0, 'Missing default did not unlock safely');

    $controller->model = new TestModel();
    $controller->saveResult = ['result' => 'failed', 'validations' => ['url' => 'Invalid URL']];
    $result = $controller->resetProviderUrlAction('cloudflare');
    expect($result === $controller->saveResult && !$config->locked, 'Validation failure was not preserved');

    $urlPrefix = 'https://locate.example.com/';
    $urlCases = [
        ['cloudflareBaseUrl', '', true],
        ['cloudflareBaseUrl', 'https://speed.example.com/path', true],
        ['cloudflareBaseUrl', 'https://speed.example.com/?0', false],
        ['librespeedListUrl', 'https://catalog.example.com/list?region=us', true],
        ['ndt7LocateUrl', 'https://locate.example.com/v2?policy=geo', true],
        ['ndt7LocateUrl', 'http://localhost:3000/api?policy=geo', true],
        ['ndt7LocateUrl', 'https://[::1]:8443/path', true],
        ['ndt7LocateUrl', 'ftp://locate.example.com/', false],
        ['ndt7LocateUrl', 'https://user:pass@locate.example.com/', false],
        ['ndt7LocateUrl', 'https://@locate.example.com/', false],
        ['ndt7LocateUrl', 'https://locate.example.com/#fragment', false],
        ['ndt7LocateUrl', 'https://locate.example.com/white space', false],
        ['ndt7LocateUrl', 'https://locate.example.com/\\path', false],
        ['ndt7LocateUrl', 'https://locate.example.com:65536/', false],
        ['ndt7LocateUrl', $urlPrefix . str_repeat('a', 2048 - strlen($urlPrefix)), true],
        ['ndt7LocateUrl', $urlPrefix . str_repeat('a', 2049 - strlen($urlPrefix)), false],
        ['ndt7LocateUrl', 123, false],
    ];
    foreach ($urlCases as [$field, $url, $valid]) {
        $controller = new \OPNsense\Speedtest\Api\SettingsController();
        $controller->request = new TestRequest();
        $controller->request->values['speedtest'] = [$field => $url];
        $result = $controller->setAction();
        if ($valid) {
            expect($result['result'] === 'saved' && $controller->parentSetCalls === 1, "Valid URL rejected: $field");
        } else {
            expect(
                isset($result['validations']['speedtest.' . $field]) && $controller->parentSetCalls === 0,
                "Invalid URL reached save: $field"
            );
        }
    }

    $controller = new \OPNsense\Speedtest\Api\SettingsController();
    $controller->request = new TestRequest();
    $controller->request->values['speedtest'] = ['refreshInterval' => '60'];
    expect($controller->setAction()['result'] === 'saved', 'Unrelated setting was rejected');
    expect($controller->parentSetCalls === 1, 'Unrelated setting did not reach model validation');

    foreach (['cloudflare', 'librespeed', 'ookla', 'ndt7', 'iperf3'] as $provider) {
        $controller = new \OPNsense\Speedtest\Api\SettingsController();
        $controller->request = new TestRequest();
        $controller->model = new TestModel();
        $field = $provider . 'Enabled';
        expectAgreement(
            fn() => $controller->toggleProviderAction($provider, '1'),
            "Enabling $provider without agreement succeeded"
        );
        expect(!$config->locked && $controller->saveCalls === 0, "Rejected $provider toggle did not unlock");
        $controller->request->values['acceptConsent'] = '1';
        expect($controller->toggleProviderAction($provider, '1')['result'] === 'saved', "Agreed $provider toggle failed");
        expect((string)$controller->model->fields[$field] === '1', "$provider was not enabled");
        unset($controller->request->values['acceptConsent']);
        expect($controller->toggleProviderAction($provider, '1')['result'] === 'saved', "Idempotent $provider toggle failed");
        expect($controller->toggleProviderAction($provider, '0')['result'] === 'saved', "Disabling $provider failed");
        expectAgreement(
            fn() => $controller->toggleProviderAction($provider, '1'),
            "Re-enabling $provider without a new agreement succeeded"
        );
        expect((string)$controller->model->fields[$field] === '0' && !$config->locked, "$provider was enabled after rejection");
        if (in_array($provider, ['ookla', 'ndt7'], true)) {
            expect((string)$controller->model->fields[$provider . 'Consent'] === '1', "$provider consent was not preserved");
        }
    }

    $controller = new TestSettingsController();
    $controller->request = new TestRequest();
    $controller->model = new TestModel();
    $config->values = ['cloudflareEnabled' => '0', 'ooklaConsent' => '1'];
    $controller->request->values['speedtest'] = ['cloudflareEnabled' => '1'];
    $controller->model->fields['cloudflareEnabled']->setValue('1');
    expectAgreement(fn() => $controller->runSetHook(), 'Generic settings enabled a provider without agreement');
    $controller->request->values['acceptConsent'] = '1';
    $controller->runSetHook();
    unset($controller->request->values['acceptConsent']);
    $config->values['cloudflareEnabled'] = '1';
    $controller->runSetHook();

    $controller = new TestSettingsController();
    $controller->request = new TestRequest();
    $controller->model = new TestModel();
    $config->values = ['ooklaConsent' => '1'];
    foreach (['cloudflare', 'librespeed', 'ookla', 'ndt7', 'iperf3'] as $provider) {
        $controller->request->values['speedtest'] = ['defaultProvider' => $provider];
        expectAgreement(fn() => $controller->runSetHook(), "Disabled $provider accepted as default");
        $controller->model->fields[$provider . 'Enabled']->setValue('1');
        if ($provider === 'ndt7') {
            $controller->model->fields['ndt7Consent']->setValue('1');
        }
        $controller->runSetHook();
        $controller->model->fields[$provider . 'Enabled']->setValue('0');
    }
    $controller->request->values['speedtest'] = ['defaultProvider' => 'unknown'];
    expectAgreement(fn() => $controller->runSetHook(), 'Unknown default provider accepted');
    $controller->request->values['speedtest'] = ['refreshInterval' => '60'];
    $controller->runSetHook();

    $controller = new TestSettingsController();
    $controller->request = new TestRequest();
    $controller->model = new TestModel();
    $config->values = ['ooklaConsent' => '0', 'ooklaEnabled' => '0'];
    $controller->request->values['speedtest'] = ['ooklaConsent' => '1'];
    expectAgreement(fn() => $controller->runSetHook(), 'Ookla consent change enabled the provider without agreement');
    $controller->request->values['acceptConsent'] = '1';
    $controller->runSetHook();
    expect((string)$controller->model->fields['ooklaEnabled'] === '1', 'Agreed Ookla consent did not enable the provider');

    $controller = new \OPNsense\Speedtest\Api\SettingsController();
    $controller->request = new TestRequest();
    \OPNsense\Core\Backend::$calls = [];
    $controller->request->post = false;
    expect($controller->factoryResetAction()['state'] === 'unchanged', 'Factory reset accepted GET');
    $controller->request->post = true;
    $controller->readOnly = true;
    expect($controller->factoryResetAction()['state'] === 'unchanged', 'Read-only user could reset settings');
    $controller->readOnly = false;
    \OPNsense\Core\ACL::$allowed = false;
    expect($controller->factoryResetAction()['state'] === 'unchanged',
        'User without shaper access could reset settings');
    \OPNsense\Core\ACL::$allowed = true;
    expect($controller->factoryResetAction()['state'] === 'unchanged', 'Unconfirmed reset was accepted');
    expect(!\OPNsense\Core\Backend::$calls, 'A rejected reset reached configd');
    expect(
        end(\OPNsense\Core\ACL::$checks) === ['test-user', '/api/speedtest/shaper/autosave'],
        'Factory reset checked the wrong shaper privilege'
    );
    $controller->request->values['confirm'] = '1';
    \OPNsense\Core\Backend::$responses = [
        '{"result":"saved"}',
        '{"result":"partial","message":"Cron restart failed"}',
        'not json',
    ];
    expect($controller->factoryResetAction()['result'] === 'saved', 'Authorized reset failed');
    expect($controller->factoryResetAction()['result'] === 'partial', 'Partial reset was hidden');
    expect($controller->factoryResetAction()['result'] === 'unknown', 'Invalid backend reply was treated as success');
    expect(
        \OPNsense\Core\Backend::$calls === array_fill(0, 3, 'speedtest factory-reset'),
        'Factory reset called the wrong backend action'
    );

    $controller = new \OPNsense\Speedtest\Api\SettingsController();
    $controller->request = new TestRequest();
    $controller->model = new TestModel();
    $config->xml = new \SimpleXMLElement(
        '<opnsense><OPNsense><speedtest><ndt7Consent>1</ndt7Consent></speedtest></OPNsense></opnsense>'
    );
    $config->onLock = function ($lockedConfig) {
        unset($lockedConfig->xml->OPNsense->speedtest);
    };
    \OPNsense\Core\Backend::$responses = [
        '{"providers":[{"id":"cloudflare","enabled":true,"supportsPublicDiscovery":true}]}',
        '{"servers":[{"provider":"cloudflare","name":"edge"}],"providers":["cloudflare"]}',
    ];
    $result = $controller->refreshServersAction('all', '0');
    expect(isset($result['error']) && str_contains($result['error'], 'changed'),
        'A catalog check started before reset could restore stale targets');
    expect(!$config->locked && $controller->saveCalls === 0, 'Stale catalog results were saved or left locked');
    $config->xml = null;
    $config->onLock = null;
    echo "Provider URL validation, reset, and agreement actions passed\n";
}
