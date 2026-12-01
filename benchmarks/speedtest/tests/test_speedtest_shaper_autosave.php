<?php

namespace OPNsense\Base {
    class ApiMutableModelControllerBase
    {
        public $request;
        public $saveResult = ['result' => 'saved'];
        public $model;

        public function setAction()
        {
            return $this->saveResult;
        }

        protected function getModel()
        {
            return $this->model;
        }

        protected function invalidateModel()
        {
        }
    }

    class UserException extends \Exception
    {
    }
}

namespace OPNsense\Core {
    class Config
    {
        public static $instance;
        public $locked = false;
        public $saves = 0;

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
        }

        public function unlock()
        {
            $this->locked = false;
        }

        public function save()
        {
            ++$this->saves;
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
    }
}

namespace OPNsense\Cron {
    class TestJobs
    {
        public static $items = [];

        public function iterateItems()
        {
            return self::$items;
        }
    }

    class Cron
    {
        public $jobs;

        public function __construct()
        {
            $this->jobs = (object)['job' => new TestJobs()];
        }

        public function newDailyJob($origin, $command, $description)
        {
            $id = 'job' . count(TestJobs::$items);
            TestJobs::$items[$id] = (object)[
                'origin' => $origin, 'command' => $command, 'description' => $description,
                'enabled' => '', 'minutes' => '', 'hours' => '',
            ];
            return $id;
        }

        public function getNodeByReference($path)
        {
            return TestJobs::$items[substr($path, strlen('jobs.job.'))];
        }

        public function performValidation()
        {
            return new \ArrayObject([]);
        }

        public function serializeToConfig()
        {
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

    require __DIR__ . '/../src/opnsense/mvc/app/controllers/OPNsense/Speedtest/Api/ShaperController.php';

    class ShaperRequest
    {
        public $values;

        public function __construct(array $values)
        {
            $this->values = $values;
        }

        public function getPost($key)
        {
            return $key === 'speedtest' ? ['shaper' => $this->values] : null;
        }
    }

    class TestShaperController extends \OPNsense\Speedtest\Api\ShaperController
    {
        public $cronCalls = [];
        public $cronResult = true;

        protected function syncCron($commands)
        {
            $this->cronCalls[] = $commands;
            return $this->cronResult;
        }
    }

    class TestCronController extends \OPNsense\Speedtest\Api\ShaperController
    {
        public function sync($commands)
        {
            return $this->syncCron($commands);
        }
    }

    function expectShaper($condition, $message)
    {
        if (!$condition) {
            throw new \RuntimeException($message);
        }
    }

    $bothJobs = ['speedtest scheduled', 'speedtest setshaper'];
    foreach (['schedule', 'frequency', 'offset'] as $field) {
        $controller = new TestShaperController();
        $controller->request = new ShaperRequest([$field => '0']);
        expectShaper($controller->autosaveAction()['result'] === 'saved', "$field was not saved");
        expectShaper($controller->cronCalls === [$bothJobs], "$field did not synchronize both jobs");

        $controller->cronCalls = [];
        expectShaper($controller->setAction()['result'] === 'saved', "Legacy $field save failed");
        expectShaper($controller->cronCalls === [], "Legacy $field save unexpectedly applied the schedule");
    }

    $controller = new TestShaperController();
    $controller->request = new ShaperRequest(['enabled' => '0']);
    expectShaper($controller->autosaveAction()['result'] === 'saved', 'Shaper toggle was not saved');
    expectShaper($controller->cronCalls === [['speedtest setshaper']], 'Shaper toggle synced wrong jobs');

    foreach (['threshold_down' => '90', 'multiple' => '3'] as $field => $value) {
        $controller = new TestShaperController();
        $controller->request = new ShaperRequest([$field => $value]);
        expectShaper($controller->autosaveAction()['result'] === 'saved', "$field was not saved");
        expectShaper($controller->cronCalls === [], "$field unnecessarily synchronized cron");
    }

    $controller = new TestShaperController();
    $controller->request = new ShaperRequest(['enabled' => '1', 'frequency' => '3']);
    expectShaper($controller->autosaveAction()['result'] === 'saved', 'Combined save failed');
    expectShaper($controller->cronCalls === [$bothJobs], 'Combined save synchronized cron more than once');

    $controller = new TestShaperController();
    $controller->request = new ShaperRequest(['schedule' => '1']);
    $controller->saveResult = ['result' => 'failed', 'validations' => ['speedtest.shaper.schedule' => 'Invalid']];
    expectShaper($controller->autosaveAction() === $controller->saveResult, 'Validation failure was not preserved');
    expectShaper($controller->cronCalls === [], 'Invalid settings attempted a cron update');

    $controller->saveResult = ['result' => 'saved'];
    $controller->cronResult = false;
    $failure = $controller->autosaveAction();
    expectShaper($failure['result'] === 'error', 'Cron failure was reported as success');
    expectShaper(str_contains($failure['message'], 'saved') && str_contains($failure['message'], 'schedule'),
        'Cron failure did not explain the partially saved state');

    \OPNsense\Core\Config::$instance = new \OPNsense\Core\Config();
    \OPNsense\Core\Backend::$calls = [];
    \OPNsense\Core\Backend::$responses = ['Error (1)', 'OK'];
    \OPNsense\Cron\TestJobs::$items = [];
    $controller = new TestCronController();
    $controller->model = (object)['shaper' => (object)[
        'schedule' => '1', 'enabled' => '0', 'frequency' => '3', 'offset' => '3',
    ]];
    expectShaper(!$controller->sync(['speedtest scheduled']), 'Cron restart failure was ignored');
    expectShaper(!$controller->model->shaper->enabled && !\OPNsense\Core\Config::getInstance()->locked,
        'Cron failure changed shaper enablement or retained the lock');
    expectShaper($controller->sync(['speedtest scheduled']), 'Retry did not restart cron');
    expectShaper(count(\OPNsense\Core\Backend::$calls) === 2, 'Retry skipped the cron restart');
    expectShaper(\OPNsense\Core\Config::getInstance()->saves === 1, 'Retry unnecessarily rewrote cron settings');

    \OPNsense\Core\Backend::$calls = [];
    \OPNsense\Cron\TestJobs::$items = [];
    $controller->model->shaper->schedule = '0';
    expectShaper($controller->sync(['speedtest scheduled']), 'No-op disabled schedule failed');
    expectShaper(\OPNsense\Core\Backend::$calls === [], 'No-op disabled schedule restarted cron');
    echo "Shaper autosave and cron synchronization passed\n";
}
