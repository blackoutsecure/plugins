#!/usr/bin/env python3
"""Exercise a clean, serial-console OPNsense VM with host-only test forwards."""

import argparse
import base64
import contextlib
import http.client
import http.cookiejar
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import secrets
import shlex
import shutil
import socket
import ssl
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request


GUEST_LOGIN = ("root", "opnsense")


class Console:
    def __init__(self, transport):
        self.transport = transport
        self.pending = b""

    def send(self, text):
        for line in text.splitlines(keepends=True):
            self.transport.sendall(line.encode())
            time.sleep(0.02)

    def until(self, pattern, seconds=40, sensitive=False):
        pattern = re.compile(pattern)
        deadline = time.monotonic() + seconds
        while True:
            if match := pattern.search(self.pending):
                self.last_match = match
                prior = self.pending[:match.start()]
                self.pending = self.pending[match.end():]
                return prior
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                tail = self.pending[-210:]
                if sensitive or b"AUTH_KEYS" in self.pending:
                    tail = b"(authentication provisioning output omitted)"
                raise TimeoutError(f"Guest did not reach {pattern.pattern!r}; console ended with {tail!r}")
            self.transport.settimeout(min(remaining, 2))
            try:
                chunk = self.transport.recv(16384)
            except socket.timeout:
                continue
            if not chunk:
                raise ConnectionError("Guest serial console closed")
            self.pending = (self.pending + chunk)[-(512 * 1024):]

    def shell(self, script, seconds=45, sensitive=False):
        tag = secrets.token_hex(8)
        payload = base64.b64encode(script.encode()).decode()
        path = f"/var/tmp/hh-qa-{tag}"
        lines = [f"umask 077; : > {path}"]
        lines.extend(f"printf '%s' '{payload[i:i + 280]}' >> {path}" for i in range(0, len(payload), 280))
        lines.append(f"/usr/bin/b64decode -r {path} | /bin/sh; result=$?; /bin/rm -f {path}; "
                     f"printf '\\n{tag}=%s\\n' \"$result\"")
        self.send("\n".join(lines) + "\n")
        output = self.until(rb"\r?\n" + tag.encode() + rb"=(\d+)\r?\n", seconds=seconds, sensitive=sensitive)
        text = output.decode(errors="replace")
        if self.last_match.group(1) != b"0":
            detail = "Output withheld" if sensitive else text[-2400:]
            raise RuntimeError(f"Guest command failed: {detail}")
        return text


def wait_for_console(path, vm):
    boot = time.monotonic() + 25
    while time.monotonic() < boot and vm.poll() is None:
        transport = socket.socket(socket.AF_UNIX)
        try:
            transport.connect(str(path))
        except (FileNotFoundError, ConnectionRefusedError):
            transport.close()
            time.sleep(0.4)
        else:
            return transport
    raise RuntimeError("Private QEMU serial socket did not become available")


def port():
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        return listener.getsockname()[1]


def boot_guest(console):
    console.until(rb"login:\s*$", seconds=300)
    console.send(GUEST_LOGIN[0] + "\n")
    console.until(rb"Password:\s*$")
    console.send(GUEST_LOGIN[1] + "\n")
    console.until(rb"Enter an option:\s*$", seconds=45)
    console.send("8\n")
    console.until(rb"[#%] \s*$")
    console.send("exec /bin/sh -i\n")
    console.until(rb"[#%] \s*$")
    console.send("stty -echo\n")
    result = console.shell(
        "set -eu\n"
        "ifconfig em0 | grep -q 'inet 192.168.1.1 '\n"
        "opnsense-version\n"
        "freebsd-version -ku\n"
        "pkg info -e sqlite3\n"
    )
    versions = re.findall(r"(?m)^(?:OPNsense \d+\.[^\r\n]*|\d+\.\d+-RELEASE[^\r\n]*)\r?$", result)
    if versions:
        print("Guest: " + ", ".join(dict.fromkeys(value.strip() for value in versions)), flush=True)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, newurl):
        return None


class PinnedConnection(http.client.HTTPSConnection):
    def __init__(self, host, *, certificate, **options):
        self.certificate = certificate
        super().__init__(host, context=ssl._create_unverified_context(), **options)

    def connect(self):
        super().connect()
        if self.sock.getpeercert(binary_form=True) != self.certificate:
            self.close()
            raise ssl.SSLCertVerificationError("WebGUI peer does not match the certificate from the guest console")


class PinnedHandler(urllib.request.HTTPSHandler):
    def __init__(self, certificate):
        super().__init__()
        self.certificate = certificate

    def https_open(self, request):
        return self.do_open(
            lambda host, **options: PinnedConnection(host, certificate=self.certificate, **options), request
        )


def web_request(opener, url, *, data=None, headers=None):
    request = urllib.request.Request(url, headers=headers or {}, data=data)
    try:
        response = opener.open(request, timeout=12)
    except urllib.error.HTTPError as error:
        return error.code, error.read(5 * 1024 * 1024), error.headers
    with response:
        return response.status, response.read(5 * 1024 * 1024), response.headers


def access_denied(response):
    code, _, headers = response
    if code in (401, 403):
        return True
    if code in (301, 302, 303):
        location = urllib.parse.urlsplit(headers.get("Location", ""))
        return location.netloc in ("", "192.168.1.1") and location.path in ("/", "/index.php", "/ui/core/login")
    return False


def put_iso(path, workspace, candidate, predecessor=None):
    media = workspace / "media"
    media.mkdir(mode=0o700)
    shutil.copyfile(candidate, media / "candidate.pkg")
    if predecessor is not None:
        shutil.copyfile(predecessor, media / "predecessor.pkg")
    subprocess.run(
        ["/usr/bin/hdiutil", "makehybrid", "-iso", "-joliet", "-o", str(path), str(media)],
        stdout=subprocess.DEVNULL, check=True, timeout=20,
    )


def activate_media(console):
    console.shell(
        "set -eu\n"
        "mkdir -p /var/tmp/hh-qa-media\n"
        "mount_cd9660 -o ro /dev/cd0 /var/tmp/hh-qa-media\n"
        "test -f /var/tmp/hh-qa-media/candidate.pkg\n"
    )


def fresh_install(console):
    output = console.shell(
        "set -eu\n"
        "! pkg info -e os-hardware-health\n"
        "sha256 -q /usr/local/opnsense/scripts/health/updaterrd.php > /var/tmp/hh-core-health-before\n"
        "pkg -o REPO_AUTOUPDATE=false add /var/tmp/hh-qa-media/candidate.pkg\n"
        "pkg check -s os-hardware-health\n"
        "test -s /usr/local/etc/hardware-health.conf\n"
        "test -f /usr/local/etc/cron.d/hardware-health\n",
        seconds=75,
    )
    if "Hardware Health: could not generate settings" in output:
        raise RuntimeError("A native package lifecycle hook reported failure")


def provision_api_keys(console):
    payload = r"""
<?php
require_once '/usr/local/etc/inc/config.inc';
$config = \OPNsense\Core\Config::getInstance();
$config->lock();
$model = new \OPNsense\Auth\User();
foreach (['hh_reporter' => 'page-reporting-hardware-health', 'hh_unprivileged' => ''] as $name => $priv) {
    if ($model->getUserByName($name)) {
        exit(2);
    }
    $user = $model->user->add();
    $user->name = $name;
    $user->password = $model->generatePasswordHash(bin2hex(random_bytes(32)));
    if ($priv !== '') {
        $user->priv = $priv;
    }
}
$model->serializeToConfig(false, true);
$config->save();
$auth = new \OPNsense\Auth\API();
foreach (['root', 'hh_reporter', 'hh_unprivileged'] as $name) {
    $key = $auth->createKey($name);
    if (!is_array($key) || empty($key['key']) || empty($key['secret'])) {
        exit(3);
    }
    printf("\nAUTH_KEYS %s %s\n", $name, base64_encode(json_encode($key)));
}
"""
    output = console.shell(
        "set -eu\numask 077\nprintf '%s' " + shlex.quote(payload)
        + " >/var/tmp/hh-auth.php\n/usr/local/bin/php -f /var/tmp/hh-auth.php\n",
        seconds=65, sensitive=True,
    )
    keys = {}
    for name, payload in re.findall(r"(?m)^AUTH_KEYS (root|hh_reporter|hh_unprivileged) ([A-Za-z0-9+/=]+)\r?$", output):
        key = json.loads(base64.b64decode(payload))
        keys[name] = {"Authorization": "Basic " + base64.b64encode((key["key"] + ":" + key["secret"]).encode()).decode()}
    if set(keys) != {"root", "hh_reporter", "hh_unprivileged"}:
        raise RuntimeError("Native API key provisioning did not return all roles")
    return keys


def webgui_certificate(console):
    output = console.shell("set -eu\n/usr/bin/openssl x509 -in /usr/local/etc/lighttpd_webgui/cert.pem\n")
    certificate = re.search(r"-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----", output)
    if certificate is None:
        raise RuntimeError("No public WebGUI certificate received over the private serial console")
    return ssl.PEM_cert_to_DER_cert(certificate[0].replace("\r", ""))


def verify_cache_refresh(console, web_port, keys):
    # Model caches and saved state must survive a scoped route-cache refresh.
    seed = r'''
<?php
require "/usr/local/opnsense/mvc/script/load_phalcon.php";
function withoutHardwareRoutes(array $values): array {
    $list = array_is_list($values);
    foreach ($values as $key => $value) {
        if (is_array($value)) {
            $values[$key] = withoutHardwareRoutes($value);
        } elseif (is_string($value) && str_contains($value, 'hardwarehealth')) {
            unset($values[$key]);
        }
    }
    return $list ? array_values($values) : $values;
}
(new \OPNsense\Core\ACL())->persist(false);
(new \OPNsense\Base\Menu\MenuSystem())->persist(false);
$directory = (new \OPNsense\Core\AppConfig())->application->tempDir;
$acl = "$directory/opnsense_acl_cache.json";
$menu = "$directory/opnsense_menu_cache.xml";
$stale = json_encode(withoutHardwareRoutes(json_decode(file_get_contents($acl), true, 512, JSON_THROW_ON_ERROR)), JSON_THROW_ON_ERROR);
if (str_contains($stale, 'hardwarehealth')) {
    throw new \RuntimeException('Stale route ACL fixture was not seeded');
}
file_put_contents($acl, $stale);
file_put_contents($menu, str_replace('/ui/hardwarehealth', '/ui/unavailable', file_get_contents($menu)));
file_put_contents("$directory/mdl_cache_hh_upgrade_sentinel", 'preserved model cache');
printf("HH_CACHE_DIR=%s\n", $directory);
'''
    output = console.shell(
        "set -eu\n"
        "tries=0\n"
        "until test -s /var/db/hardware-health/samples.sqlite && "
        "sqlite3 -readonly /var/db/hardware-health/samples.sqlite 'SELECT min(epoch) FROM samples;' | grep -q '[0-9]'; do\n"
        "tries=$((tries + 1)); test \"$tries\" -lt 19; sleep 5\n"
        "done\n"
        "printf '%s' " + shlex.quote(seed)
        + " >/var/tmp/hh-seed-cache.php\n/usr/local/bin/php -f /var/tmp/hh-seed-cache.php\n",
        seconds=140,
    )
    cache_dir = re.search(r"HH_CACHE_DIR=(/[^\r\n]+)", output).group(1)
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), PinnedHandler(webgui_certificate(console)), NoRedirect()
    )
    base = f"https://127.0.0.1:{web_port}/api"
    response = web_request(opener, base + "/hardwarehealth/status/capabilities", headers=keys["hh_reporter"])
    assert access_denied(response), "Stale ACL must reproduce canonical denial for the scoped reporter"
    console.shell("""
set -eu
cache=""" + shlex.quote(cache_dir) + """
state=/var/tmp/hh-cache-upgrade-state
mkdir "$state"
sha256 -q /usr/local/etc/hardware-health.conf /conf/config.xml > "$state/config"
cp /var/run/configd.pid "$state/configd.pid"
db=/var/db/hardware-health/samples.sqlite
inode=$(stat -f '%i' "$db")
stamp=$(sqlite3 -readonly "$db" 'SELECT min(epoch) FROM samples;')
test -n "$stamp"
pkg -o REPO_AUTOUPDATE=false add -f /var/tmp/hh-qa-media/candidate.pkg
test ! -e "$cache/opnsense_acl_cache.json"
test ! -e "$cache/opnsense_menu_cache.xml"
test "$(cat "$cache/mdl_cache_hh_upgrade_sentinel")" = 'preserved model cache'
sha256 -q /usr/local/etc/hardware-health.conf /conf/config.xml > "$state/current"
cmp -s "$state/config" "$state/current"
cmp -s /var/run/configd.pid "$state/configd.pid"
test "$(stat -f '%i' "$db")" = "$inode"
test "$(sqlite3 -readonly "$db" 'SELECT min(epoch) FROM samples;')" = "$stamp"
pkg check -s os-hardware-health
""", seconds=75)
    # No restart, TTL wait or intervening request may hide stale authorization.
    code, body, _ = web_request(opener, base + "/hardwarehealth/status/capabilities", headers=keys["hh_reporter"])
    assert code == 200 and "capabilities" in json.loads(body), "First scoped canonical request must succeed"
    verify_ui_routes(console, web_port)
    console.shell(
        "set -eu\n"
        "grep -Fq /ui/hardwarehealth " + shlex.quote(cache_dir + "/opnsense_menu_cache.xml") + "\n"
    )
    print("Stale denial reproduced; ACL/menu caches absent immediately; first scoped request passed without restart; model cache/config/history preserved.", flush=True)


def verify_routes(console, web_port, keys):
    console.shell("set -eu\nconfigctl webgui restart\n", seconds=40)
    console.shell("""
set -eu
tries=0
until [ -s /var/db/hardware-health/samples.sqlite ] &&
    /usr/local/sbin/configctl hardware-health overview | /usr/local/bin/php -r '$d=json_decode(stream_get_contents(STDIN),true); exit(isset($d["meta"]["sampled_at"]) ? 0 : 1);'
do
    tries=$((tries + 1))
    test "$tries" -lt 19
    sleep 5
done
""", seconds=110)
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), PinnedHandler(webgui_certificate(console)), NoRedirect()
    )
    for namespace in ("hardwarehealth",):
        base = f"https://127.0.0.1:{web_port}/api/{namespace}"
        for endpoint in ("status/overview", "status/capabilities", "status/snapshot", "status/dashboard"):
            response = web_request(opener, f"{base}/{endpoint}")
            assert access_denied(response), ("anonymous", namespace, endpoint, response[0])
            response = web_request(opener, f"{base}/{endpoint}", headers=keys["hh_unprivileged"])
            assert access_denied(response), ("unprivileged", namespace, endpoint, response[0])
            code, body, _ = web_request(opener, f"{base}/{endpoint}", headers=keys["hh_reporter"])
            assert code == 200, ("reporter", namespace, endpoint, code)
            data = json.loads(body)
            if endpoint in ("status/overview", "status/snapshot"):
                assert "microcode" not in data
                assert set(data.get("cpu_identity", {})) <= {"model", "vendor", "vendor_source", "environment"}
            if endpoint == "status/overview":
                assert data["meta"]["sampled_at"] and data["meta"]["read_only"] and not data["timeline"]
            elif endpoint == "status/capabilities":
                assert next(c for c in data["capabilities"] if c["id"] == "ecc")["health"] == "unknown"
            elif endpoint == "status/snapshot":
                assert data["meta"]["sampled_at"] and data["timeline"]
            else:
                assert data["status"] == "present" and data["nvme"], data["status"]
        for endpoint in ("settings/get", "settings/dependencies", "firmware/identity", "firmware/microcode"):
            for role in ("hh_reporter", "hh_unprivileged"):
                response = web_request(opener, f"{base}/{endpoint}", headers=keys[role])
                assert access_denied(response), (role, namespace, endpoint, response[0])
        for endpoint in ("settings/set", "firmware/check", "service/apply", "service/rescan"):
            for role in ("hh_reporter", "hh_unprivileged"):
                response = web_request(opener, f"{base}/{endpoint}", data=b"{}", headers=keys[role])
                assert access_denied(response), (role, namespace, endpoint, response[0])
        code, body, _ = web_request(opener, f"{base}/settings/get", headers=keys["root"])
        assert code == 200 and "hardwarehealth" in json.loads(body)
        code, body, _ = web_request(opener, f"{base}/service/apply", data=b"{}", headers=keys["root"])
        assert code == 200 and json.loads(body)["status"] == "ok", ("admin POST", namespace, code)
    verify_ui_routes(console, web_port)
    print("Live TLS: HardwareHealth APIs enforce scoped roles and POST behavior; native UI passed.", flush=True)


def verify_ui_routes(
    console, web_port, namespace="hardwarehealth",
    username=GUEST_LOGIN[0], password=GUEST_LOGIN[1],
):
    class LoginForm(HTMLParser):
        def __init__(self):
            super().__init__()
            self.hidden = {}

        def handle_starttag(self, tag, attrs):
            values = dict(attrs)
            if tag == "input" and values.get("type") == "hidden" and values.get("name"):
                self.hidden[values["name"]] = values.get("value", "")

    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), PinnedHandler(webgui_certificate(console)),
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()), NoRedirect()
    )
    base = f"https://127.0.0.1:{web_port}"
    code, body, _ = web_request(opener, base + "/")
    assert code == 200 and b"usernamefld" in body, "Disposable WebGUI login form unavailable"
    form = LoginForm()
    form.feed(body.decode())
    payload = urllib.parse.urlencode({
        **form.hidden, "usernamefld": username, "passwordfld": password, "login": "1"
    }).encode()
    code, _, _ = web_request(opener, base + "/", data=payload)
    assert code in (302, 303), "Disposable WebGUI login failed"
    code, body, _ = web_request(opener, base + "/ui/" + namespace)
    assert code == 200 and b"Hardware Overview" in body and ("/api/" + namespace + "/settings/set").encode() in body
    return opener


def verify_native_rrd(console):
    console.shell(r"""
set -eu
collector=/usr/local/libexec/hardware-health
conf=/usr/local/etc/hardware-health.conf
rrd=/var/db/rrd/hardware-health-nvme0-temperature-hardware.rrd
fail () { printf '%s\n' "$1" >&2; exit 1; }
test "$(sha256 -q /usr/local/opnsense/scripts/health/updaterrd.php)" = "$(cat /var/tmp/hh-core-health-before)" ||
    fail "Native reporting code changed"
test ! -e "$rrd" || fail "Supplemental report existed before the first native updater run"
"$collector" --reporting-health | /usr/local/bin/php -r '$d=json_decode(stream_get_contents(STDIN),true); exit($d["status"] === "present" ? 0 : 1);' ||
    fail "Native feed did not default on"
/usr/local/bin/php -r '
require_once "/usr/local/etc/inc/config.inc";
$config = \OPNsense\Core\Config::getInstance();
$config->lock();
$health = new \OPNsense\Diagnostics\SystemHealth();
if ($health->enabled->isEmpty()) {
    $health->enabled = "1";
    $health->serializeToConfig(false, true);
    $config->save();
} else {
    $config->unlock();
}
'
previous=/var/tmp/hh-rrd-settings
cp -p "$conf" "$previous"
trap 'cp -p "$previous" "$conf"' EXIT
grep -q '^rrd_feed=1$' "$conf" || fail "No rendered RRD setting"
tries=0
until "$collector" --reporting-health | /usr/local/bin/php -r '$d=json_decode(stream_get_contents(STDIN),true); exit($d["status"] === "present" && is_numeric($d["nvme"][0]["temperature_c"] ?? null) ? 0 : 1);'
do
    tries=$((tries + 1))
    if [ "$tries" -ge 19 ]; then
        "$collector" --reporting-health | /usr/local/bin/php -r '$d=json_decode(stream_get_contents(STDIN),true); printf("Feed status: %s; NVMe temperature: %s\n", $d["status"], json_encode($d["nvme"][0]["temperature_c"] ?? null));'
        fail "No usable NVMe temperature"
    fi
    sleep 5
done
/usr/local/opnsense/scripts/health/updaterrd.php -d > /var/tmp/hh-rrd-updater.log 2>&1 ||
    { tail -10 /var/tmp/hh-rrd-updater.log; fail "Native updater failed"; }
test -s "$rrd" || { tail -10 /var/tmp/hh-rrd-updater.log; fail "Native report was not created"; }
rrdtool info "$rrd" | grep -Fq 'ds[temperature_c].type = "GAUGE"' || fail "Unexpected RRD data source"
""", seconds=112)
    print("Native Health sourced the default-enabled NVMe GAUGE; the stock updater was unchanged.", flush=True)


def lifecycle(console):
    console.shell("""
set -eu
umask 077
phase=/var/tmp/hh-qa-state
mkdir "$phase"
conf=/usr/local/etc/hardware-health.conf
db=/var/db/hardware-health/samples.sqlite
media=/var/tmp/hh-qa-media
cp /var/run/configd.pid "$phase/configd.pid"
pkg query '%Fp' os-hardware-health > "$phase/new-files"
sha256 -q "$conf" /conf/config.xml > "$phase/config"
inode=$(stat -f '%i' "$db")
stamp=$(sqlite3 -readonly "$db" 'SELECT min(epoch) FROM samples;')
test -n "$stamp"
preserved () {
    sha256 -q "$conf" /conf/config.xml > "$phase/current"
    cmp -s "$phase/config" "$phase/current"
    cmp -s /var/run/configd.pid "$phase/configd.pid"
    test "$(stat -f '%i' "$db")" = "$inode"
    test "$(sqlite3 -readonly "$db" 'SELECT min(epoch) FROM samples;')" = "$stamp"
    test "$(sqlite3 -readonly "$db" 'PRAGMA quick_check;')" = ok
}
pkg -o REPO_AUTOUPDATE=false add -f "$media/candidate.pkg"
pkg check -s os-hardware-health
preserved
pkg delete -y os-hardware-health
preserved
while IFS= read -r file; do test ! -e "$file"; done < "$phase/new-files"
pkg -o REPO_AUTOUPDATE=false add "$media/candidate.pkg"
pkg check -s os-hardware-health
preserved
""", seconds=115)
    print("Booted package manager: forced reinstall, removal and reinstallation preserved config/history.", flush=True)


@contextlib.contextmanager
def guest(command, workspace):
    serial = workspace / "serial"
    serial.unlink(missing_ok=True)
    with (workspace / "qemu.log").open("wb") as diagnostics:
        with subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=diagnostics, stderr=diagnostics) as vm:
            try:
                with contextlib.closing(wait_for_console(serial, vm)) as transport:
                    yield Console(transport), vm
            finally:
                if vm.poll() is None:
                    vm.terminate()
                    try:
                        vm.wait(timeout=9)
                    except subprocess.TimeoutExpired:
                        vm.kill()
                        vm.wait(timeout=5)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("disk", type=Path, help="verified official OPNsense 26.7 nano-amd64 raw disk")
    parser.add_argument("candidate", type=Path, help="new os-hardware-health package")
    parser.add_argument("--predecessor", type=Path, help="exact installed predecessor for external upgrade gate")
    parser.add_argument("--qemu", default="qemu-system-x86_64")
    parser.add_argument("--qemu-img", default="qemu-img")
    args = parser.parse_args()
    disk, candidate = (value.resolve(strict=True) for value in (args.disk, args.candidate))
    predecessor = args.predecessor.resolve(strict=True) if args.predecessor else None
    if predecessor is not None:
        import booted_upgrade as upgrade
        import hashlib
        if hashlib.sha256(predecessor.read_bytes()).hexdigest() != upgrade.PREDECESSOR_SHA256:
            raise ValueError("Predecessor does not match the approved installed archive")
    with tempfile.TemporaryDirectory(prefix="hh-guest.", dir="/tmp") as temporary:
        workspace = Path(temporary)
        overlay = workspace / "guest.qcow2"
        subprocess.run(
            [args.qemu_img, "create", "-q", "-f", "qcow2", "-F", "raw", "-b", str(disk), str(overlay)],
            check=True, timeout=12,
        )
        serial = workspace / "serial"
        iso = workspace / "fixtures.iso"
        nvme = workspace / "empty-nvme.img"
        with nvme.open("xb") as test_drive:
            test_drive.truncate(32 * 1024 * 1024)
        put_iso(iso, workspace, candidate, predecessor)
        web_port = port()
        command = [
            args.qemu, "-name", "hardware-health-disposable", "-display", "none",
            "-machine", "q35,accel=tcg", "-m", "3072", "-smp", "2",
            "-drive", f"file={overlay},if=ide,format=qcow2",
            "-drive", f"file={iso},if=ide,media=cdrom,readonly=on", "-boot", "order=c",
            "-drive", f"file={nvme},if=none,id=qa-nvme,format=raw",
            "-device", "nvme,drive=qa-nvme,serial=HH-DISPOSABLE",
            "-chardev", f"socket,id=serial,path={serial},server=on,wait=on", "-serial", "chardev:serial",
            "-netdev", f"user,id=lan,net=192.168.1.0/24,restrict=on,hostfwd=tcp:127.0.0.1:{web_port}-192.168.1.1:443",
            "-device", "e1000,netdev=lan",
            "-netdev", "user,id=wan,restrict=on", "-device", "e1000,netdev=wan",
            "-monitor", "none", "-no-reboot",
        ]
        with guest(command, workspace) as (console, vm):
            boot_guest(console)
            activate_media(console)
            if predecessor is not None:
                upgrade.install_predecessor(console)
            else:
                fresh_install(console)
                keys = provision_api_keys(console)
                print("Fresh candidate installed; native API keys provisioned on the disposable appliance.", flush=True)
            console.send("/sbin/shutdown -p now\n")
            assert vm.wait(timeout=75) == 0
        with guest(command, workspace) as (console, _vm):
            boot_guest(console)
            activate_media(console)
            if predecessor is not None:
                keys = upgrade.prepare_and_replace(console, web_port)
                console.send("/sbin/shutdown -p now\n")
                assert _vm.wait(timeout=75) == 0
            else:
                verify_cache_refresh(console, web_port, keys)
                verify_routes(console, web_port, keys)
                lifecycle(console)
                verify_routes(console, web_port, keys)
                verify_native_rrd(console)
        if predecessor is not None:
            with guest(command, workspace) as (console, _vm):
                boot_guest(console)
                activate_media(console)
                upgrade.verify_registered(console, web_port, keys)


if __name__ == "__main__":
    main()
