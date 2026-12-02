<?php

namespace OPNsense\Core {
    class Config
    {
        public $xml;
        public $locked = false;
        public $saves = 0;
        public $failSave = false;
        public $path;

        public function __construct(string $xml, ?string $path = null)
        {
            $this->xml = new \SimpleXMLElement($xml);
            $this->path = $path;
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

        public function object()
        {
            return $this->xml;
        }

        public function save($revision = null)
        {
            if ($this->failSave) {
                throw new \RuntimeException('Configuration save failed');
            }
            if ($this->path !== null) {
                file_put_contents($this->path, $this->xml->asXML());
            }
            ++$this->saves;
        }
    }

    class Backend
    {
        public $responses = [];
        public $calls = [];
        public $throw = false;

        public function configdRun($command, $detach = false, $timeout = 120, $connectTimeout = 10)
        {
            $this->calls[] = [$command, $detach, $timeout, $connectTimeout];
            if ($this->throw) {
                throw new \RuntimeException('Cron unavailable');
            }
            return array_shift($this->responses);
        }
    }
}

namespace {
    require __DIR__ . '/../src/opnsense/scripts/OPNsense/speedtest/factory_reset.php';

    function expectReset($condition, string $message): void
    {
        if (!$condition) {
            throw new \RuntimeException($message);
        }
    }

    $runLock = tempnam(sys_get_temp_dir(), 'speedtest-run-');
    $shaperLock = tempnam(sys_get_temp_dir(), 'speedtest-shaper-');
    $catalogLock = tempnam(sys_get_temp_dir(), 'speedtest-catalog-');
    $history = tempnam(sys_get_temp_dir(), 'speedtest-history-');
    $client = tempnam(sys_get_temp_dir(), 'speedtest-client-');
    $configPath = tempnam(sys_get_temp_dir(), 'speedtest-config-');
    file_put_contents($history, 'saved history');
    file_put_contents($client, 'independent client');
    $xml = <<<'XML'
<opnsense>
  <OPNsense>
    <speedtest><ooklaConsent>1</ooklaConsent><defaultProvider>ookla</defaultProvider>
      <shaper><enabled>1</enabled><schedule>1</schedule></shaper>
      <servers><server uuid="custom"><name>Private target</name></server></servers>
    </speedtest>
    <cron><jobs>
      <job uuid="scheduled"><origin>Speedtest</origin><command>speedtest scheduled</command></job>
      <job uuid="foreign"><origin>Other</origin><command>speedtest scheduled</command><minutes>42</minutes></job>
      <job uuid="legacy"><origin>Speedtest</origin><command>speedtest run</command></job>
      <job uuid="custom"><origin>Speedtest</origin><command>other command</command><enabled>1</enabled></job>
      <job uuid="shaper"><origin>Speedtest</origin><command>speedtest setshaper</command></job>
    </jobs></cron>
    <OtherPlugin><setting>keep</setting></OtherPlugin>
  </OPNsense>
  <shaper><pipe><name>existing pipe</name></pipe><rule><name>existing rule</name></rule></shaper>
  <interfaces><wan><mss>1400</mss></wan></interfaces>
</opnsense>
XML;

    try {
        $config = new \OPNsense\Core\Config($xml, $configPath);
        $backend = new \OPNsense\Core\Backend();
        $backend->responses = ['Error (1)', 'OK'];
        $foreign = $config->xml->OPNsense->cron->jobs->job[1]->asXML();
        $custom = $config->xml->OPNsense->cron->jobs->job[3]->asXML();
        $shaper = $config->xml->shaper->asXML();
        $interface = $config->xml->interfaces->asXML();

        $result = speedtest_factory_reset($config, $backend, $runLock, $shaperLock, $catalogLock);
        expectReset($result['result'] === 'partial', 'A failed cron restart was reported as success');
        expectReset(!isset($config->xml->OPNsense->speedtest), 'Speedtest configuration survived the reset');
        $jobs = $config->xml->OPNsense->cron->jobs->job;
        expectReset(count($jobs) === 2, 'The wrong cron jobs were removed');
        expectReset($jobs[0]->asXML() === $foreign && $jobs[1]->asXML() === $custom,
            'An unrelated cron job changed');
        expectReset($config->xml->shaper->asXML() === $shaper, 'Firewall shaping rules changed');
        expectReset($config->xml->interfaces->asXML() === $interface, 'Interface MSS settings changed');
        expectReset((string)$config->xml->OPNsense->OtherPlugin->setting === 'keep', 'Other configuration changed');
        expectReset(file_get_contents($history) === 'saved history', 'History changed');
        expectReset(file_get_contents($client) === 'independent client', 'An independent client changed');
        expectReset($config->saves === 1 && !$config->locked, 'Reset was not saved and unlocked');
        $persisted = simplexml_load_file($configPath);
        expectReset(!isset($persisted->OPNsense->speedtest) && count($persisted->OPNsense->cron->jobs->job) === 2,
            'The reset was not persisted to the configuration file');

        $result = speedtest_factory_reset($config, $backend, $runLock, $shaperLock, $catalogLock);
        expectReset($result['result'] === 'saved', 'A retry did not restart cron');
        expectReset($config->saves === 1 && count($backend->calls) === 2, 'Retry rewrote settings or skipped cron');
        expectReset($backend->calls[0] === ['cron restart', false, 30, 5],
            'Cron restart was not bounded within the reset request');

        foreach ([$runLock, $shaperLock, $catalogLock] as $path) {
            $held = fopen($path, 'c+');
            expectReset(flock($held, LOCK_EX | LOCK_NB), 'Could not hold the test lock');
            $config = new \OPNsense\Core\Config($xml);
            $backend = new \OPNsense\Core\Backend();
            $before = $config->xml->asXML();
            $result = speedtest_factory_reset($config, $backend, $runLock, $shaperLock, $catalogLock);
            expectReset($result['result'] === 'error' && $result['state'] === 'unchanged',
                'A busy lock did not reject reset');
            expectReset($config->xml->asXML() === $before && !$config->locked && !$backend->calls,
                'A busy reset changed configuration');
            fclose($held);
        }

        $locker = <<<'PY'
import fcntl, sys
with open(sys.argv[1], "r+") as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    print("ready", flush=True)
    sys.stdin.read()
PY;
        $process = proc_open(
            ['python3', '-c', $locker, $runLock],
            [['pipe', 'r'], ['pipe', 'w'], ['pipe', 'w']],
            $pipes
        );
        expectReset(is_resource($process), 'Could not start the Python lock holder');
        try {
            stream_set_timeout($pipes[1], 5);
            expectReset(trim((string)fgets($pipes[1])) === 'ready', 'Python lock holder did not start');
            $config = new \OPNsense\Core\Config($xml);
            $backend = new \OPNsense\Core\Backend();
            $result = speedtest_factory_reset($config, $backend, $runLock, $shaperLock, $catalogLock);
            expectReset($result['result'] === 'error' && $result['state'] === 'unchanged',
                'Factory reset did not respect the Python measurement lock');
            expectReset($config->saves === 0 && !$backend->calls, 'A running Python test was reset');
        } finally {
            fclose($pipes[0]);
            fclose($pipes[1]);
            fclose($pipes[2]);
            proc_close($process);
        }

        $config = new \OPNsense\Core\Config($xml);
        $config->failSave = true;
        $backend = new \OPNsense\Core\Backend();
        $result = speedtest_factory_reset($config, $backend, $runLock, $shaperLock, $catalogLock);
        expectReset($result['result'] === 'unknown' && !$config->locked && !$backend->calls,
            'A failed configuration save was not reported safely');

        $config = new \OPNsense\Core\Config('<opnsense><system><hostname>firewall</hostname></system></opnsense>');
        $backend = new \OPNsense\Core\Backend();
        $backend->throw = true;
        $result = speedtest_factory_reset($config, $backend, $runLock, $shaperLock, $catalogLock);
        expectReset($result['result'] === 'partial' && !$config->locked,
            'A cron exception was not reported as a partial reset');
        expectReset($config->saves === 0 && (string)$config->xml->system->hostname === 'firewall',
            'A reset of absent settings changed unrelated configuration');
    } finally {
        unlink($runLock);
        unlink($shaperLock);
        unlink($catalogLock);
        unlink($history);
        unlink($client);
        unlink($configPath);
    }

    echo "Factory reset configuration and lock handling passed\n";
}
