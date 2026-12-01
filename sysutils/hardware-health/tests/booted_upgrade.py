"""Actual-predecessor upgrade fixture; external moves are never package hooks."""

import base64
import json
import re
import shlex
import urllib.request

import booted_vm as qa
from test_identity import REMOVED


PREDECESSOR_SHA256 = "2a1104b557b78555676b75b9f98e85f41e1a7caeeb15d76f3fc089560f3a4559"  # pragma: allowlist secret
PREDECESSOR_COMMIT = "d3c93285f38c2e5465e39b2b1021bdd5a228f2ab"  # pragma: allowlist secret
OLD_KEY, OLD_RUNTIME, OLD_RRD = (value.decode() for value in REMOVED[:3])
OLD_NAMESPACE = bytes((72, 119, 79, 98, 115, 101, 114, 118, 97, 98, 105, 108, 105, 116, 121)).decode()


def php(console, payload, *, sensitive=False):
    return console.shell(
        "set -eu\numask 077\nprintf '%s' " + shlex.quote(payload)
        + " >/var/tmp/hh-upgrade.php\n/usr/local/bin/php -f /var/tmp/hh-upgrade.php\n"
        "rm /var/tmp/hh-upgrade.php\n", seconds=65, sensitive=sensitive,
    )


def install_predecessor(console):
    console.shell(
        "set -eu\n"
        "sha256 -q /usr/local/opnsense/scripts/health/updaterrd.php > /var/tmp/hh-core-health-before\n"
        "pkg -o REPO_AUTOUPDATE=false add /var/tmp/hh-qa-media/predecessor.pkg\n"
        "pkg query '%At:%Av' os-hardware-health | grep -Fq 'product_hash:" + PREDECESSOR_COMMIT + "'\n"
        "pkg check -s os-hardware-health\n", seconds=85,
    )
    print("Exact installed-predecessor archive installed in the disposable guest.", flush=True)


def verify_group_reader(console, web_port, keys, namespace):
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), qa.PinnedHandler(qa.webgui_certificate(console)), qa.NoRedirect()
    )
    base = f"https://127.0.0.1:{web_port}/api/{namespace}"
    code, body, _ = qa.web_request(
        opener, base + "/status/capabilities", headers=keys["hh_group_reporter"]
    )
    assert code == 200 and "capabilities" in json.loads(body), (
        "Group-only reporting user", namespace, code
    )
    for endpoint in ("settings/get", "firmware/identity"):
        assert qa.access_denied(qa.web_request(
            opener, base + "/" + endpoint, headers=keys["hh_group_reporter"]
        )), f"Group-only reporting user gained direct access to {endpoint}"


def provision_group_reader(console, keys):
    payload = r'''<?php
require '/usr/local/etc/inc/config.inc';
$key = (new \OPNsense\Auth\API())->createKey('hh_group_reporter');
if (empty($key['key']) || empty($key['secret'])) {
    throw new \RuntimeException('Group-only API key fixture failed');
}
printf("\nAUTH_KEYS hh_group_reporter %s\n", base64_encode(json_encode($key)));
'''
    output = php(console, payload, sensitive=True)
    match = re.search(r"(?m)^AUTH_KEYS hh_group_reporter ([A-Za-z0-9+/=]+)\r?$", output)
    if match is None:
        raise RuntimeError("Group-only user could not be provisioned after the planned reboot")
    key = json.loads(base64.b64decode(match.group(1)))
    keys["hh_group_reporter"] = {
        "Authorization": "Basic "
        + base64.b64encode((key["key"] + ":" + key["secret"]).encode()).decode()
    }


def prepare_and_replace(console, web_port):
    console.shell(
        "set -eu\numask 077\nmkdir /var/tmp/hh-external-upgrade\n"
        "pkg query '%Fp' os-hardware-health > /var/tmp/hh-external-upgrade/owned-before\n"
        f"mv /usr/local/etc/cron.d/{OLD_RUNTIME} /var/tmp/hh-external-upgrade/disabled-cron\n"
        "service cron onestop\n"
        "tries=0\n"
        f"while pgrep -f '^/usr/local/libexec/{OLD_RUNTIME}( |$)|/usr/local/opnsense/scripts/health/[u]pdaterrd.php' >/dev/null; do\n"
        "tries=$((tries + 1)); test \"$tries\" -lt 21; sleep 5\ndone\n", seconds=115,
    )
    seed = r'''<?php
require '/usr/local/etc/inc/config.inc';
$config = \OPNsense\Core\Config::getInstance();
$config->lock();
$class = 'OPNsense\\@NS@\\@NS@';
$model = new $class();
foreach ([
    'enabled'=>'1', 'interval'=>'3600', 'retention'=>'13',
    'temperature_display_unit'=>'fahrenheit', 'interfaces'=>'em0',
    'cpu_warn'=>'79', 'cpu_critical'=>'94', 'nvme_warn'=>'68', 'nvme_critical'=>'84',
    'max_csv'=>'2222', 'max_json'=>'3333', 'rrd_feed'=>'1',
    'firmware_online'=>'0', 'logs'=>'0', 'smartctl'=>'0', 'smart_ata'=>'0',
] as $field => $value) {
    $model->general->$field = $value;
}
$model->serializeToConfig(false, true);
$node = $config->object()->OPNsense->{'@KEY@'};
$node->addAttribute('upgrade_fixture', 'attributes-preserved');
$users = new \OPNsense\Auth\User();
$dashboard = [
    'options'=>['showHeader'=>true],
    'widgets'=>[['id'=>'@KEY@', 'type'=>'@KEY@', 'x'=>1, 'y'=>2, 'w'=>4, 'h'=>3]],
    'layouts'=>['12'=>['@KEY@'=>['x'=>1, 'y'=>2, 'w'=>4, 'h'=>3]]],
];
if (!$users->getUserByName('root')->dashboard->serialize($dashboard)) {
    throw new \RuntimeException('Dashboard fixture could not be serialized');
}
foreach ([
    'hh_reporter'=>'page-reporting-@RUNTIME@',
    'hh_settings'=>'page-reporting-@RUNTIME@-settings',
    'hh_firmware'=>'page-reporting-@RUNTIME@-firmware',
    'hh_group_reporter'=>'',
    'hh_unprivileged'=>'',
] as $name => $privilege) {
    static $fixtureUid = 2000;
    $knownUids = [];
    foreach ($users->user->iterateItems() as $existing) {
        $knownUids[] = (int)(string)$existing->uid;
    }
    while (in_array($fixtureUid, $knownUids, true)) $fixtureUid++;
    $user = $users->user->add();
    $user->name = $name;
    $user->uid = (string)$fixtureUid++;
    if ((string)$user->uid === '' || !ctype_digit((string)$user->uid)) {
        throw new \RuntimeException("Upgrade user $name did not receive a numeric UID");
    }
    $password = $name === 'hh_group_reporter' ? 'opnsense' : bin2hex(random_bytes(32));
    $user->password = $users->generatePasswordHash($password);
    if ($privilege !== '') $user->priv = $privilege;
}
$fixtureUids = [];
foreach ($users->user->iterateItems() as $fixture) {
    if (!in_array((string)$fixture->name, [
        'hh_reporter','hh_settings','hh_firmware','hh_group_reporter','hh_unprivileged'
    ], true)) continue;
    $uid = (string)$fixture->uid;
    if ($uid === '' || !ctype_digit($uid) || isset($fixtureUids[$uid])) {
        throw new \RuntimeException('Upgrade fixture UIDs are not numeric and unique');
    }
    $fixtureUids[$uid] = true;
}
if (!$users->serializeToConfig(false, true)) {
    throw new \RuntimeException('Upgrade users could not be serialized');
}
$groupModel = new \OPNsense\Auth\Group();
$group = $groupModel->group->add();
$group->name = 'hh_upgrade_reporters';
$group->priv = 'page-reporting-@RUNTIME@';
$groupUid = (string)$users->getUserByName('hh_group_reporter')->uid;
if ($groupUid === '' || !ctype_digit($groupUid)) {
    throw new \RuntimeException('Upgrade group member UID is not numeric');
}
$group->member = $groupUid;
if (!$groupModel->serializeToConfig(false, true)) {
    throw new \RuntimeException('Upgrade group could not be serialized');
}
$health = new \OPNsense\Diagnostics\SystemHealth();
$health->enabled = '1';
$health->serializeToConfig(false, true);
$config->save();
$auth = new \OPNsense\Auth\API();
foreach (['root','hh_reporter','hh_settings','hh_firmware','hh_unprivileged'] as $name) {
    $key = $auth->createKey($name);
    if (empty($key['key']) || empty($key['secret'])) throw new \RuntimeException('API key fixture failed');
    printf("\nAUTH_KEYS %s %s\n", $name, base64_encode(json_encode($key)));
}
'''
    seed = seed.replace("@NS@", OLD_NAMESPACE).replace("@KEY@", OLD_KEY).replace("@RUNTIME@", OLD_RUNTIME)
    output = php(console, seed, sensitive=True)
    keys = {}
    for name, payload in re.findall(r"(?m)^AUTH_KEYS (\w+) ([A-Za-z0-9+/=]+)\r?$", output):
        key = json.loads(base64.b64decode(payload))
        keys[name] = {"Authorization": "Basic " + base64.b64encode((key["key"] + ":" + key["secret"]).encode()).decode()}
    if set(keys) != {"root", "hh_reporter", "hh_settings", "hh_firmware", "hh_unprivileged"}:
        raise RuntimeError("Upgrade roles were not provisioned")
    qa.verify_ui_routes(console, web_port, namespace=OLD_KEY)
    console.shell(
        "set -eu\n"
        f"configctl template reload OPNsense/{OLD_NAMESPACE} | grep -iq '^ok$'\n"
        f"/usr/local/libexec/{OLD_RUNTIME} --sample >/var/tmp/hh-external-upgrade/sample.json\n"
        "/usr/local/opnsense/scripts/health/updaterrd.php -d >/var/tmp/hh-external-upgrade/rrd.log 2>&1\n"
        f"test -s /var/db/rrd/{OLD_RRD}-nvme0-temperature-hardware.rrd\n"
        f"db=/var/db/{OLD_RUNTIME}/samples.sqlite\n"
        "test \"$(sqlite3 -readonly \"$db\" 'SELECT count(*) FROM snapshot_cache WHERE id=1;')\" = 1\n"
        "sqlite3 \"$db\" 'INSERT OR IGNORE INTO samples SELECT epoch-30,payload FROM samples ORDER BY epoch DESC LIMIT 1;'\n"
        "sqlite3 \"$db\" \"INSERT INTO events VALUES (strftime('%s','now')-10, strftime('%Y-%m-%dT%H:%M:%fZ','now','-10 seconds'), 'fixture', 'upgrade', 'info', 'Preserved external-upgrade event');\"\n"
        "cp /var/run/configd.pid /var/tmp/hh-external-upgrade/configd.pid\n"
        f"sha256 -q /usr/local/etc/{OLD_RUNTIME}.conf > /var/tmp/hh-external-upgrade/ini-sha\n"
        "stat -f '%i' \"$db\" > /var/tmp/hh-external-upgrade/db-inode\n"
        "sha256 -q \"$db\" > /var/tmp/hh-external-upgrade/db-sha\n"
        "sqlite3 -readonly \"$db\" 'SELECT epoch,hex(payload) FROM samples ORDER BY epoch;' > /var/tmp/hh-external-upgrade/rows\n"
        "sqlite3 -readonly \"$db\" 'SELECT * FROM events ORDER BY epoch,timestamp,source,kind,message;' > /var/tmp/hh-external-upgrade/events\n"
        "sqlite3 -readonly \"$db\" 'SELECT id,epoch,hex(payload) FROM snapshot_cache;' > /var/tmp/hh-external-upgrade/cache-row\n"
        f"sha256 -q /var/db/rrd/{OLD_RRD}-nvme0-temperature-hardware.rrd > /var/tmp/hh-external-upgrade/rrd-sha\n"
        f"stat -f '%i' /var/db/rrd/{OLD_RRD}-nvme0-temperature-hardware.rrd > /var/tmp/hh-external-upgrade/rrd-inode\n",
        seconds=115,
    )
    move = r'''<?php
require '/usr/local/etc/inc/config.inc';
require_once '/usr/local/opnsense/mvc/script/load_phalcon.php';
(new \OPNsense\Core\ACL())->persist(false);
(new \OPNsense\Base\Menu\MenuSystem())->persist(false);
$config = \OPNsense\Core\Config::getInstance();
$config->lock();
$dom = new \DOMDocument();
if (!$dom->load('/conf/config.xml')) throw new \RuntimeException('Config could not be loaded');
$xpath = new \DOMXPath($dom);
$old = $xpath->query('/opnsense/OPNsense/@KEY@')->item(0);
if (!$old || $xpath->query('/opnsense/OPNsense/hardwarehealth')->length) {
    throw new \RuntimeException('External move requires exactly the predecessor model');
}
$new = $dom->createElement('hardwarehealth');
foreach ($old->attributes as $attribute) $new->setAttribute($attribute->name, $attribute->value);
while ($old->firstChild) $new->appendChild($old->firstChild);
$old->parentNode->replaceChild($new, $old);
file_put_contents('/var/tmp/hh-external-upgrade/model-c14n', $new->C14N());
$values = [
    'page-reporting-@RUNTIME@'=>'page-reporting-hardware-health',
    'page-reporting-@RUNTIME@-settings'=>'page-reporting-hardware-health-settings',
    'page-reporting-@RUNTIME@-firmware'=>'page-reporting-hardware-health-firmware',
];
$privilegeRenames = [
    'user'=>array_fill_keys(array_keys($values), 0),
    'group'=>array_fill_keys(array_keys($values), 0),
];
foreach ($xpath->query('/opnsense/system/user/priv | /opnsense/system/group/priv') as $privilege) {
    $scope = $privilege->parentNode->nodeName;
    $changed = false;
    $tokens = array_values(array_filter(array_map('trim', explode(',', $privilege->textContent)), 'strlen'));
    foreach ($tokens as &$token) {
        if (isset($values[$token])) {
            $old = $token;
            $token = $values[$token];
            $privilegeRenames[$scope][$old]++;
            $changed = true;
        }
    }
    unset($token);
    if ($changed) $privilege->nodeValue = implode(',', $tokens);
}
foreach (array_keys($values) as $old) {
    if ($privilegeRenames['user'][$old] < 1) {
        throw new \RuntimeException("Direct predecessor privilege was not rewritten: $old");
    }
}
if ($privilegeRenames['group']['page-reporting-@RUNTIME@'] !== 1) {
    throw new \RuntimeException('Predecessor group reporting grant was not rewritten exactly once');
}
foreach ($xpath->query('/opnsense/system/user/priv | /opnsense/system/group/priv') as $privilege) {
    $tokens = array_filter(array_map('trim', explode(',', $privilege->textContent)), 'strlen');
    if (array_intersect($tokens, array_keys($values))) {
        throw new \RuntimeException('A predecessor privilege remained in the migrated configuration');
    }
}
$groupNode = $xpath->query('/opnsense/system/group[name="hh_upgrade_reporters"]')->item(0);
$groupUser = $xpath->query('/opnsense/system/user[name="hh_group_reporter"]')->item(0);
if (!$groupNode || !$groupUser) throw new \RuntimeException('Upgrade group fixture is incomplete');
$groupPrivileges = $xpath->query('./priv', $groupNode);
$groupValues = [];
foreach ($groupPrivileges as $privilege) {
    $groupValues = array_merge($groupValues, array_filter(array_map('trim', explode(',', $privilege->textContent)), 'strlen'));
}
if (in_array('page-reporting-@RUNTIME@', $groupValues, true)
    || !in_array('page-reporting-hardware-health', $groupValues, true)) {
    throw new \RuntimeException('Group reporting grant was not migrated cleanly');
}
if ($xpath->query('./priv[normalize-space(.) != ""]', $groupUser)->length !== 0) {
    throw new \RuntimeException('Group-only user unexpectedly has a direct privilege');
}
$widgetRenames = 0;
foreach ($xpath->query('/opnsense/system/user/dashboard') as $node) {
    if (trim($node->textContent) === '') continue;
    $decoded = base64_decode($node->textContent, true);
    if ($decoded === false) throw new \RuntimeException('Malformed saved dashboard Base64');
    $dashboard = json_decode($decoded, true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($dashboard)) throw new \RuntimeException('Malformed saved dashboard structure');
    if (isset($dashboard['widgets'])) {
        foreach ($dashboard['widgets'] as &$widget) {
            $renamed = false;
            foreach (['id','type'] as $field) {
                if (($widget[$field] ?? null) === '@KEY@') {
                    $widget[$field] = 'hardwarehealth';
                    $renamed = true;
                }
            }
            if ($renamed) $widgetRenames++;
        }
        unset($widget);
    }
    if (isset($dashboard['layouts'])) {
        foreach ($dashboard['layouts'] as &$layout) {
            if (isset($layout['@KEY@'])) {
                $layout['hardwarehealth'] = $layout['@KEY@'];
                unset($layout['@KEY@']);
            }
        }
        unset($layout);
    }
    $node->nodeValue = base64_encode(json_encode($dashboard, JSON_THROW_ON_ERROR));
}
if ($widgetRenames === 0) throw new \RuntimeException('No saved predecessor widget was renamed');
if (!$dom->save('/conf/config.xml')) throw new \RuntimeException('External config move could not be saved');
$config->unlock();
$settings = new \OPNsense\Core\AppConfig();
$compiled = 0;
foreach ([$settings->application->cacheDir, $settings->application->tempDir] as $directory) {
    foreach (new \DirectoryIterator($directory) as $file) {
        if ($file->isFile() && (stripos($file->getFilename(), '@KEY@') !== false
            || stripos($file->getFilename(), '@RUNTIME@') !== false)) {
            if ($directory === $settings->application->cacheDir) $compiled++;
            if (!unlink($file->getPathname())) throw new \RuntimeException('Old compiled/model cache could not be removed');
        }
    }
}
if ($compiled === 0) throw new \RuntimeException('No actual predecessor compiled view was exercised');
'''
    php(console, move.replace("@KEY@", OLD_KEY).replace("@RUNTIME@", OLD_RUNTIME))
    console.shell(
        "set -eu\n"
        f"mv /usr/local/etc/{OLD_RUNTIME}.conf /usr/local/etc/hardware-health.conf\n"
        f"mv /var/db/{OLD_RUNTIME} /var/db/hardware-health\n"
        f"for file in /var/db/rrd/{OLD_RRD}-*-hardware.rrd; do\n"
        f"[ -f \"$file\" ] || continue; base=${{file##*/}}; mv \"$file\" \"/var/db/rrd/hardware-health-${{base#{OLD_RRD}-}}\"\ndone\n"
        "pkg query -F /var/tmp/hh-qa-media/candidate.pkg '%Fp' > /var/tmp/hh-external-upgrade/candidate-files\n"
        "test -s /var/tmp/hh-external-upgrade/candidate-files\n"
        "while IFS= read -r file; do\n"
        "if ! grep -Fqx -- \"$file\" /var/tmp/hh-external-upgrade/candidate-files; then\n"
        "case \"$file\" in *'/../'*|*'/./'*) printf 'Unsafe obsolete owned path: %s\\n' \"$file\" >&2; exit 1;; esac\n"
        "case \"$file\" in /usr/local/*) ;; *) printf 'Unsafe obsolete owned path: %s\\n' \"$file\" >&2; exit 1;; esac\n"
        "rm -f -- \"$file\"\n"
        "fi\ndone < /var/tmp/hh-external-upgrade/owned-before\n"
        f"for directory in /usr/local/opnsense/mvc/app/controllers/OPNsense/{OLD_NAMESPACE} "
        f"/usr/local/opnsense/mvc/app/models/OPNsense/{OLD_NAMESPACE} "
        f"/usr/local/opnsense/mvc/app/views/OPNsense/{OLD_NAMESPACE} "
        f"/usr/local/opnsense/service/templates/OPNsense/{OLD_NAMESPACE} "
        f"/usr/local/opnsense/scripts/{OLD_RUNTIME}; do\n"
        "if [ -d \"$directory\" ]; then\n"
        "find \"$directory\" -depth -type d -print > /var/tmp/hh-external-upgrade/empty-directories\n"
        "while IFS= read -r path; do rmdir \"$path\"; done < /var/tmp/hh-external-upgrade/empty-directories\n"
        "fi\n"
        "done\n"
        "pkg -o REPO_AUTOUPDATE=false add -f /var/tmp/hh-qa-media/candidate.pkg\n"
        "pkg check -s os-hardware-health\n"
        "pkg query '%Fp' os-hardware-health > /var/tmp/hh-external-upgrade/owned-after\n"
        "while IFS= read -r file; do\n"
        "if ! grep -Fqx -- \"$file\" /var/tmp/hh-external-upgrade/owned-after; then test ! -e \"$file\"; fi\n"
        "done < /var/tmp/hh-external-upgrade/owned-before\n"
        "cmp -s /var/run/configd.pid /var/tmp/hh-external-upgrade/configd.pid\n"
        f"test ! -e /usr/local/etc/cron.d/{OLD_RUNTIME}\n"
        f"test ! -e /usr/local/etc/{OLD_RUNTIME}.conf\n"
        f"test ! -e /var/db/{OLD_RUNTIME}\n"
        f"test ! -e /usr/local/opnsense/service/conf/actions.d/actions_{OLD_KEY}.conf\n"
        f"test ! -e /usr/local/opnsense/mvc/app/models/OPNsense/{OLD_NAMESPACE}\n"
        f"test ! -e /usr/local/opnsense/mvc/app/controllers/OPNsense/{OLD_NAMESPACE}\n"
        f"test ! -e /usr/local/opnsense/mvc/app/views/OPNsense/{OLD_NAMESPACE}\n"
        "test -f /usr/local/etc/cron.d/hardware-health\n"
        "test ! -e /var/lib/php/tmp/opnsense_acl_cache.json\n"
        "test ! -e /var/lib/php/tmp/opnsense_menu_cache.xml\n",
        seconds=85,
    )
    verify_preserved(console)
    print("External model/dashboard/grant/path/RRD move preserved attributes, INI, DB rows/cache/inode, RRD inode/hash and configd PID through forced replacement.", flush=True)
    return keys


def verify_preserved(console, *, rrd_hash=True):
    check = r'''<?php
require '/usr/local/etc/inc/config.inc';
$model = new \OPNsense\HardwareHealth\HardwareHealth();
foreach (['interval'=>'3600','retention'=>'13','temperature_display_unit'=>'fahrenheit',
    'interfaces'=>'em0','cpu_warn'=>'79','nvme_warn'=>'68','max_csv'=>'2222','max_json'=>'3333'] as $field=>$value) {
    if ((string)$model->general->$field !== $value) throw new \RuntimeException("Lost setting: $field");
}
$dom = new \DOMDocument(); $dom->load('/conf/config.xml'); $xpath = new \DOMXPath($dom);
$node = $xpath->query('/opnsense/OPNsense/hardwarehealth')->item(0);
if ($node->C14N() !== file_get_contents('/var/tmp/hh-external-upgrade/model-c14n')) {
    throw new \RuntimeException('Model values or attributes changed during replacement');
}
$dashboard = (new \OPNsense\Auth\User())->getUserByName('root')->dashboard->deserialize();
$widget = $dashboard['widgets'][0] ?? [];
if ($widget !== ['id'=>'hardwarehealth','type'=>'hardwarehealth','x'=>1,'y'=>2,'w'=>4,'h'=>3]
    || ($dashboard['layouts']['12']['hardwarehealth'] ?? []) !== ['x'=>1,'y'=>2,'w'=>4,'h'=>3]) {
    throw new \RuntimeException('Dashboard placement/type/layout was not preserved');
}
$groupNode = $xpath->query('/opnsense/system/group[name="hh_upgrade_reporters"]')->item(0);
$groupUser = $xpath->query('/opnsense/system/user[name="hh_group_reporter"]')->item(0);
if (!$groupNode || !$groupUser) throw new \RuntimeException('Migrated group fixture is missing');
$groupValues = [];
foreach ($xpath->query('./priv', $groupNode) as $privilege) {
    $groupValues = array_merge($groupValues, array_filter(array_map('trim', explode(',', $privilege->textContent)), 'strlen'));
}
if (in_array('page-reporting-@RUNTIME@', $groupValues, true)
    || !in_array('page-reporting-hardware-health', $groupValues, true)) {
    throw new \RuntimeException('Migrated group grant was not preserved cleanly');
}
if ($xpath->query('./priv[normalize-space(.) != ""]', $groupUser)->length !== 0) {
    throw new \RuntimeException('Migrated group-only user gained a direct privilege');
}
$oldPrivileges = [
    'page-reporting-@RUNTIME@',
    'page-reporting-@RUNTIME@-settings',
    'page-reporting-@RUNTIME@-firmware',
];
foreach ($xpath->query('/opnsense/system/user/priv | /opnsense/system/group/priv') as $privilege) {
    $tokens = array_filter(array_map('trim', explode(',', $privilege->textContent)), 'strlen');
    if (array_intersect($tokens, $oldPrivileges)) {
        throw new \RuntimeException('A predecessor privilege survived package replacement');
    }
}
$memberUid = (string)$xpath->query('./uid', $groupUser)->item(0)->textContent;
$groupMembers = [];
foreach ($xpath->query('./member', $groupNode) as $member) {
    $groupMembers = array_merge($groupMembers, array_filter(array_map('trim', explode(',', $member->textContent)), 'strlen'));
}
if (!in_array($memberUid, $groupMembers, true)
    || !in_array('page-reporting-hardware-health',
        (new \OPNsense\Auth\User())->getUserPrivs('hh_group_reporter'), true)) {
    throw new \RuntimeException('Migrated group membership or inherited reporting grant is missing');
}
'''
    php(console, check.replace("@RUNTIME@", OLD_RUNTIME))
    console.shell("""
set -eu
phase=/var/tmp/hh-external-upgrade
db=/var/db/hardware-health/samples.sqlite
test "$(sha256 -q /usr/local/etc/hardware-health.conf)" = "$(cat "$phase/ini-sha")"
test "$(stat -f '%i' "$db")" = "$(cat "$phase/db-inode")"
test "$(sha256 -q "$db")" = "$(cat "$phase/db-sha")"
sqlite3 -readonly "$db" 'SELECT epoch,hex(payload) FROM samples ORDER BY epoch;' > "$phase/rows-after"
sqlite3 -readonly "$db" 'SELECT * FROM events ORDER BY epoch,timestamp,source,kind,message;' > "$phase/events-after"
sqlite3 -readonly "$db" 'SELECT id,epoch,hex(payload) FROM snapshot_cache;' > "$phase/cache-after"
cmp -s "$phase/rows" "$phase/rows-after"
cmp -s "$phase/events" "$phase/events-after"
cmp -s "$phase/cache-row" "$phase/cache-after"
test "$(sqlite3 -readonly "$db" 'PRAGMA quick_check;')" = ok
test "$(stat -f '%i' /var/db/rrd/hardware-health-nvme0-temperature-hardware.rrd)" = "$(cat "$phase/rrd-inode")"
""")
    if rrd_hash:
        console.shell('set -eu\ntest "$(sha256 -q /var/db/rrd/hardware-health-nvme0-temperature-hardware.rrd)" = "$(cat /var/tmp/hh-external-upgrade/rrd-sha)"\n')


def verify_registered(console, web_port, keys):
    qa.verify_routes(console, web_port, keys)
    provision_group_reader(console, keys)
    verify_group_reader(console, web_port, keys, namespace="hardwarehealth")
    qa.verify_ui_routes(
        console, web_port, username="hh_group_reporter", password=qa.GUEST_LOGIN[1]
    )
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), qa.PinnedHandler(qa.webgui_certificate(console)), qa.NoRedirect()
    )
    base = f"https://127.0.0.1:{web_port}"
    ui_opener = qa.verify_ui_routes(console, web_port)
    code, _, _ = qa.web_request(ui_opener, base + f"/ui/{OLD_KEY}")
    assert code == 404, ("Removed authenticated UI route", code)
    code, _, _ = qa.web_request(opener, base + f"/api/{OLD_KEY}/status/overview", headers=keys["root"])
    assert code == 404, ("Removed authenticated API route", code)
    for role, endpoint in [("hh_settings","settings/get"), ("hh_firmware","firmware/identity")]:
        code, body, _ = qa.web_request(opener, base + "/api/hardwarehealth/" + endpoint, headers=keys[role])
        assert code == 200 and json.loads(body), (role, endpoint, code)
    for role, endpoint in [("hh_settings","firmware/identity"), ("hh_firmware","settings/get")]:
        assert qa.access_denied(qa.web_request(opener, base + "/api/hardwarehealth/" + endpoint, headers=keys[role]))
    code, body, _ = qa.web_request(opener, base + "/api/hardwarehealth/service/apply", data=b"{}", headers=keys["hh_settings"])
    assert code == 200 and json.loads(body)["status"] == "ok", "Settings grant lost its authorized POST"
    code, body, _ = qa.web_request(opener, base + "/api/hardwarehealth/firmware/check", data=b"{}", headers=keys["hh_firmware"])
    assert code == 200 and json.loads(body)["status"] == "disabled", "Offline firmware policy/grant changed"
    code, body, _ = qa.web_request(opener, base + "/api/core/dashboard/get_dashboard", headers=keys["root"])
    data = json.loads(body)
    assert code == 200 and any(widget.get("id") == widget.get("type") == "hardwarehealth"
                              for widget in data["dashboard"]["widgets"]), "Native dashboard filtered the migrated placement"
    assert any(module["id"] == "hardwarehealth" and module["module"] == "HardwareHealth.js"
               for module in data["modules"]), "Native widget module discovery changed"
    console.shell(
        "set -eu\n"
        "service cron onestatus\n"
        f"configctl {OLD_KEY} snapshot > /var/tmp/hh-external-upgrade/removed-action 2>&1 || true\n"
        "grep -iq 'action not allowed or missing' /var/tmp/hh-external-upgrade/removed-action\n"
        "configctl hardware-health snapshot | /usr/local/bin/php -r '$d=json_decode(stream_get_contents(STDIN),true); exit(!empty($d[\"timeline\"]) ? 0 : 1);'\n"
        "grep -Fq /ui/hardwarehealth /var/lib/php/tmp/opnsense_menu_cache.xml\n"
        f"! grep -Fiq '{OLD_KEY}' /var/lib/php/tmp/opnsense_acl_cache.json /var/lib/php/tmp/opnsense_menu_cache.xml\n"
        f"! find /var/lib/php/cache /var/lib/php/tmp -type f -iname '*{OLD_KEY}*' | grep .\n"
        f"! pkg query '%Fp' os-hardware-health | grep -Ei '{OLD_KEY}|{OLD_RUNTIME}|{OLD_RRD}'\n"
    )
    verify_preserved(console, rrd_hash=False)
    qa.lifecycle(console)
    verify_preserved(console, rrd_hash=False)
    verify_group_reader(console, web_port, keys, namespace="hardwarehealth")
    console.shell("""
set -eu
rrd=/var/db/rrd/hardware-health-nvme0-temperature-hardware.rrd
inode=$(stat -f '%i' "$rrd")
test "$(sha256 -q /usr/local/opnsense/scripts/health/updaterrd.php)" = "$(cat /var/tmp/hh-core-health-before)"
/usr/local/opnsense/scripts/health/updaterrd.php -d >/var/tmp/hh-external-upgrade/new-rrd.log 2>&1
test "$(stat -f '%i' "$rrd")" = "$inode"
rrdtool info "$rrd" | grep -Fq 'ds[temperature_c].type = "GAUGE"'
""", seconds=85)
    print("Actual-predecessor upgrade: removed routes/actions/cache/plist; preserved settings, history/cache, dashboard, scoped ACLs, lifecycle and existing native RRD.", flush=True)
