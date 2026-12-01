<?php

function check($condition, $message)
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

$source = file_get_contents(__DIR__ . '/../+POST_INSTALL');
$deinstallSource = file_get_contents(__DIR__ . '/../+POST_DEINSTALL');
check(str_contains($source, 'require "/usr/local/opnsense/mvc/script/load_phalcon.php";'),
    'The hook loads the native MVC bootstrap.');
check(str_contains($deinstallSource, 'require "/usr/local/opnsense/mvc/script/load_phalcon.php";'),
    'The uninstall hook loads the native MVC bootstrap.');
check(!str_contains($source, 'rc.configure_plugins') && !str_contains($source, 'mdl_cache_'),
    'A route upgrade must not reconfigure services or broadly clear model caches.');
$directory = sys_get_temp_dir() . '/hh-hook-' . bin2hex(random_bytes(8));
mkdir($directory, 0700);
$files = array_map(fn ($name) => "$directory/$name",
    ['hook', 'deinstall', 'config', 'configctl', 'bootstrap.php', 'calls', 'acl', 'menu', 'preserved']);
[$hook, $deinstall, $config, $configctl, $bootstrap, $calls, $acl, $menu, $preserved] = $files;
try {
    file_put_contents($bootstrap, <<<'PHP'
<?php
namespace OPNsense\Core {
    class ACL {
        public function invalidateCache() {
            file_put_contents(getenv('HH_HOOK_CALLS'), "acl\n", FILE_APPEND);
            if (getenv('HH_HOOK_FAIL_CACHE') === '1') {
                throw new \RuntimeException('Native cache invalidation failed');
            }
            unlink(getenv('HH_HOOK_ACL'));
        }
    }
}
namespace OPNsense\Base\Menu {
    class MenuSystem {
        public function invalidateCache() {
            file_put_contents(getenv('HH_HOOK_CALLS'), "menu\n", FILE_APPEND);
            unlink(getenv('HH_HOOK_MENU'));
        }
    }
}
PHP);
    file_put_contents($configctl, <<<'SH'
#!/bin/sh
set -eu
printf '%s\n' settings >> "$HH_HOOK_CALLS"
test "${HH_HOOK_FAIL_SETTINGS:-0}" != 1
printf '%s\n' '[general]' 'enabled=0' > "$HH_HOOK_CONFIG"
printf '%s\n' OK
SH);
    chmod($configctl, 0700);
    file_put_contents($hook, str_replace(
        ['/usr/local/bin/php', '/usr/local/sbin/configctl', '/usr/local/etc/hardware-health.conf',
            '/usr/local/opnsense/mvc/script/load_phalcon.php'],
        [escapeshellarg(PHP_BINARY), escapeshellarg($configctl), $config, $bootstrap], $source
    ));
    file_put_contents($deinstall, str_replace(
        ['/usr/local/bin/php', '/usr/local/opnsense/mvc/script/load_phalcon.php'],
        [escapeshellarg(PHP_BINARY), $bootstrap], $deinstallSource
    ));
    $run = function (array $overrides = [], ?string $script = null) use ($hook, $config, $calls, $acl, $menu) {
        $script ??= $hook;
        $environment = array_merge(getenv(), [
            'PKG_ROOTDIR' => '/', 'HH_HOOK_CONFIG' => $config, 'HH_HOOK_CALLS' => $calls,
            'HH_HOOK_ACL' => $acl, 'HH_HOOK_MENU' => $menu,
            'HH_HOOK_FAIL_CACHE' => '0', 'HH_HOOK_FAIL_SETTINGS' => '0',
        ], $overrides);
        $process = proc_open(['/bin/sh', $script], [
            0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w'],
        ], $pipes, null, $environment);
        check(is_resource($process), 'Start the isolated hook fixture.');
        $stdout = stream_get_contents($pipes[1]);
        $stderr = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        return [proc_close($process), $stdout, $stderr];
    };
    $seed = function () use ($calls, $acl, $menu, $preserved) {
        file_put_contents($calls, '');
        file_put_contents($acl, 'old ACL');
        file_put_contents($menu, 'old menu');
        file_put_contents($preserved, 'saved model/session/dashboard data');
    };
    $seed();
    [$status] = $run(['PKG_ROOTDIR' => "$directory/offline"]);
    check($status === 0 && !file_exists($config) && file_get_contents($calls) === '',
        'Offline roots exit before settings initialization and native cache invalidation.');
    [$status] = $run();
    check($status === 0 && file_get_contents($calls) === "settings\nacl\nmenu\n"
        && !file_exists($acl) && !file_exists($menu),
        'Fresh installs initialize settings before invalidating both native route caches.');
    $saved = file_get_contents($config);
    $seed();
    [$status] = $run();
    check($status === 0 && file_get_contents($calls) === "acl\nmenu\n"
        && file_get_contents($config) === $saved && file_get_contents($preserved) === 'saved model/session/dashboard data',
        'Same-name reinstalls refresh routing without changing saved state or reinitializing settings.');
    $seed();
    [$status] = $run([], $deinstall);
    check($status === 0 && file_get_contents($calls) === "acl\nmenu\n"
        && file_exists($config) && file_get_contents($config) === $saved
        && file_get_contents($preserved) === 'saved model/session/dashboard data',
        'Removal invalidates native route caches while preserving OPNsense-owned state.');
    $seed();
    [$status, , $error] = $run(['HH_HOOK_FAIL_CACHE' => '1']);
    check($status !== 0 && str_contains($error, 'could not invalidate native ACL/menu caches')
        && file_get_contents($calls) === "acl\n" && file_exists($menu),
        'Native PHP failure is explicit and cannot become a successful package hook.');
    unlink($config);
    $seed();
    [$status, , $error] = $run(['HH_HOOK_FAIL_SETTINGS' => '1']);
    check($status !== 0 && str_contains($error, 'could not generate settings')
        && file_get_contents($calls) === "settings\n" && file_exists($acl) && file_exists($menu),
        'Failed initialization must not invalidate caches.');
    echo "Native cache hook quoting, initialization order, offline preservation and explicit failure checks passed.\n";
} finally {
    foreach ($files as $file) {
        if (file_exists($file)) {
            unlink($file);
        }
    }
    rmdir($directory);
}
