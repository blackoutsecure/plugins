# Copyright (C) 2026 Bill Mcilhargey
# SPDX-License-Identifier: BSD-2-Clause

import base64
import csv
import hashlib
import io
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from types import SimpleNamespace
from unittest import mock
from urllib.error import URLError


PLUGIN_ROOT = Path(__file__).resolve().parents[1]
SCRIPT_ROOT = PLUGIN_ROOT / "src/opnsense/scripts/OPNsense/speedtest"
sys.path.insert(0, str(SCRIPT_ROOT))

import speedtest_core.history as history  # noqa: E402
import speedtest_core.http as speedtest_http  # noqa: E402
import opn_speedtest  # noqa: E402
import scheduled  # noqa: E402
from speedtest_core.config import Settings, load_settings, normalize_http_url  # noqa: E402
from speedtest_core.errors import ProviderUnavailableError, ServerNotFoundError, SpeedtestError  # noqa: E402
from speedtest_core.history import FIELDS, append_result, clear_history, read_log  # noqa: E402
from speedtest_core.models import PROVIDER_LABELS, ProbeResult, Server, SpeedResult  # noqa: E402
from speedtest_core.network import measurement_route  # noqa: E402
from speedtest_core.orchestrator import SpeedtestOrchestrator  # noqa: E402
from speedtest_core.progress import ProgressReporter, read_progress  # noqa: E402
from speedtest_core.providers.cloudflare import CloudflareAdapter  # noqa: E402
from speedtest_core.providers.iperf3 import Iperf3Adapter  # noqa: E402
from speedtest_core.providers.librespeed import LibreSpeedAdapter  # noqa: E402
from speedtest_core.providers.ndt7 import Ndt7Adapter  # noqa: E402
from speedtest_core.providers.ookla import OoklaAdapter  # noqa: E402
from speedtest_core.providers import provider_adapters  # noqa: E402
from speedtest_core.websocket import WebSocket, WebSocketClosed  # noqa: E402


class ScheduledMeasurementTests(unittest.TestCase):
    def test_measurement_count_is_clamped_to_model_limits(self):
        with tempfile.TemporaryDirectory() as directory:
            config = Path(directory) / "config.xml"
            config.write_text(
                "<opnsense><OPNsense><speedtest><shaper><multiple>99</multiple>"
                "</shaper></speedtest></OPNsense></opnsense>",
                encoding="utf-8",
            )
            self.assertEqual(scheduled.measurement_count(config), 5)
            config.write_text(
                "<opnsense><OPNsense><speedtest><shaper><multiple>invalid</multiple>"
                "</shaper></speedtest></OPNsense></opnsense>",
                encoding="utf-8",
            )
            self.assertEqual(scheduled.measurement_count(config), 3)

    @mock.patch.object(scheduled.os, "killpg")
    @mock.patch.object(scheduled.subprocess, "Popen")
    def test_automatic_measurement_timeout_terminates_its_process_group(
        self, popen, killpg
    ):
        process = popen.return_value
        process.pid = 1234
        process.communicate.side_effect = [
            subprocess.TimeoutExpired(["opn_speedtest.py"], 360),
            ("", ""),
        ]
        result = scheduled.run_measurement()
        self.assertEqual(result["error"], "Automatic Speedtest timed out after 360 seconds")
        self.assertIn("scheduled-run", popen.call_args.args[0])
        self.assertIn("auto", popen.call_args.args[0])
        self.assertTrue(popen.call_args.kwargs["start_new_session"])
        killpg.assert_called_once_with(1234, signal.SIGTERM)

    @mock.patch.object(scheduled.time, "sleep")
    @mock.patch.object(scheduled, "run_measurement")
    @mock.patch.object(scheduled, "measurement_count", return_value=3)
    def test_scheduled_run_keeps_successful_automatic_results(
        self, _count, run_measurement, sleep
    ):
        run_measurement.side_effect = [
            {"provider": "cloudflare", "download": 100.0, "upload": 20.0},
            {"error": "temporary target failure"},
            {"provider": "librespeed", "download": 95.0, "upload": 19.0},
        ]
        result = scheduled.run()
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["attempted"], 3)
        self.assertEqual(result["completed"], 2)
        self.assertEqual(result["download"], 100.0)
        self.assertEqual(result["upload"], 20.0)
        self.assertEqual(sleep.call_count, 2)

    @mock.patch.object(scheduled.time, "sleep")
    @mock.patch.object(scheduled, "run_measurement", return_value={"error": "offline"})
    @mock.patch.object(scheduled, "measurement_count", return_value=1)
    def test_scheduled_run_reports_total_failure(
        self, _count, _run_measurement, _sleep
    ):
        result = scheduled.run()
        self.assertEqual(result["status"], "error")
        self.assertEqual(result["completed"], 0)
        self.assertEqual(result["error"], "offline")

    @mock.patch.object(scheduled.time, "sleep")
    @mock.patch.object(scheduled, "run_measurement")
    @mock.patch.object(scheduled, "measurement_count", return_value=3)
    def test_reset_stops_the_remaining_scheduled_measurements(
        self, _count, run_measurement, sleep
    ):
        run_measurement.side_effect = [
            {"provider": "librespeed", "download": 100.0, "upload": 20.0},
            {"status": "disabled"},
        ]
        result = scheduled.run()
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["attempted"], 1)
        self.assertEqual(result["completed"], 1)
        self.assertIn("disabled", result["message"])
        self.assertEqual(run_measurement.call_count, 2)
        self.assertEqual(sleep.call_count, 1)

    @mock.patch.object(scheduled, "run_measurement", return_value={"status": "disabled"})
    @mock.patch.object(scheduled, "measurement_count", return_value=3)
    def test_disabled_schedule_does_not_run_measurements(self, _count, run_measurement):
        result = scheduled.run()
        self.assertEqual(result["status"], "disabled")
        self.assertEqual(result["attempted"], 0)
        self.assertEqual(result["completed"], 0)
        run_measurement.assert_called_once()

    def test_scheduled_command_after_reset_does_not_measure(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "config.xml"
            path.write_text("<opnsense><OPNsense/></opnsense>", encoding="utf-8")
            env = dict(os.environ, **{
                "OPNSENSE_SPEEDTEST_CONFIG": str(path),
                "OPNSENSE_SPEEDTEST_SCRIPT": str(SCRIPT_ROOT / "opn_speedtest.py"),
                "OPNSENSE_SPEEDTEST_LOCK": str(Path(directory) / "run.lock"),
            })
            completed = subprocess.run(
                [sys.executable, str(SCRIPT_ROOT / "scheduled.py"), "run"],
                env=env, capture_output=True, text=True, timeout=10,
            )
            self.assertEqual(completed.returncode, 0, completed.stderr)
            result = json.loads(completed.stdout)
            self.assertEqual(result["status"], "disabled")
            self.assertEqual(result["attempted"], 0)
            self.assertEqual(result["completed"], 0)

    def test_reset_settings_are_loaded_after_the_run_lock(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "config.xml"
            path.write_text(
                "<opnsense><OPNsense><speedtest><defaultProvider>ookla</defaultProvider>"
                "<shaper><schedule>1</schedule></shaper></speedtest></OPNsense></opnsense>",
                encoding="utf-8",
            )
            env = {
                "OPNSENSE_SPEEDTEST_CONFIG": str(path),
                "OPNSENSE_SPEEDTEST_LOCK": str(Path(directory) / "run.lock"),
            }
            acquire = opn_speedtest.acquire_run_lock

            def reset_after_lock():
                descriptor = acquire()
                path.write_text("<opnsense><OPNsense/></opnsense>", encoding="utf-8")
                return descriptor

            with mock.patch.dict(os.environ, env), \
                    mock.patch.object(opn_speedtest, "acquire_run_lock", side_effect=reset_after_lock), \
                    mock.patch.object(opn_speedtest, "SpeedtestOrchestrator") as orchestrator, \
                    mock.patch.object(opn_speedtest, "append_result"), \
                    mock.patch.object(opn_speedtest, "write_log"):
                orchestrator.return_value.run.return_value = {"provider": "librespeed"}
                opn_speedtest.run(["opn_speedtest.py", "run", "auto", "auto"])
                self.assertEqual(orchestrator.call_args.args[0].default_provider, "librespeed")

                path.write_text(
                    "<opnsense><OPNsense><speedtest><shaper><schedule>1</schedule>"
                    "</shaper></speedtest></OPNsense></opnsense>",
                    encoding="utf-8",
                )
                orchestrator.reset_mock()
                result = opn_speedtest.run(["opn_speedtest.py", "scheduled-run", "auto", "auto"])
                self.assertEqual(result["status"], "disabled")
                orchestrator.assert_not_called()

    def test_catalog_settings_are_loaded_after_the_catalog_lock(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "config.xml"
            path.write_text(
                "<opnsense><OPNsense><speedtest><ndt7Consent>1</ndt7Consent>"
                "</speedtest></OPNsense></opnsense>",
                encoding="utf-8",
            )
            env = {
                "OPNSENSE_SPEEDTEST_CONFIG": str(path),
                "OPNSENSE_SPEEDTEST_CATALOG_LOCK": str(Path(directory) / "catalog.lock"),
            }
            acquire = opn_speedtest.acquire_catalog_lock

            def reset_after_lock():
                descriptor = acquire()
                path.write_text("<opnsense><OPNsense/></opnsense>", encoding="utf-8")
                return descriptor

            with mock.patch.dict(os.environ, env), \
                    mock.patch.object(opn_speedtest, "acquire_catalog_lock", side_effect=reset_after_lock), \
                    mock.patch.object(opn_speedtest, "SpeedtestOrchestrator") as orchestrator:
                opn_speedtest.run(["opn_speedtest.py", "discover", "all"])
                self.assertFalse(orchestrator.call_args.args[0].ndt7_consent)


class InterfaceRenderingTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which("php"), "PHP is required for controller tests")
    def test_provider_url_reset_saves_only_the_requested_field(self):
        completed = subprocess.run(
            [shutil.which("php"), str(PLUGIN_ROOT / "tests/test_speedtest_provider_reset.php")],
            capture_output=True,
            text=True,
        )
        self.assertEqual(completed.returncode, 0, completed.stderr)

    @unittest.skipUnless(shutil.which("php"), "PHP is required for factory reset tests")
    def test_factory_reset_preserves_unrelated_configuration(self):
        completed = subprocess.run(
            [shutil.which("php"), str(PLUGIN_ROOT / "tests/test_speedtest_factory_reset.php")],
            capture_output=True,
            text=True,
        )
        self.assertEqual(completed.returncode, 0, completed.stderr)

    def test_resettable_urls_match_runtime_provider_defaults(self):
        model = ET.parse(
            PLUGIN_ROOT / "src/opnsense/mvc/app/models/OPNsense/Speedtest/Speedtest.xml"
        )
        settings = Settings()
        for field, expected in {
            "cloudflareBaseUrl": settings.cloudflare_base_url,
            "librespeedListUrl": settings.librespeed_list_url,
            "ndt7LocateUrl": settings.ndt7_locate_url,
        }.items():
            with self.subTest(field=field):
                self.assertEqual(model.findtext(f"./items/{field}/default"), expected)

    def test_existing_legacy_speedtest_client_is_preserved(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            binary = root / "bin"
            binary.mkdir()
            pkg_log = root / "pkg.log"
            curl_log = root / "curl.log"
            (binary / "pkg").write_text(
                "#!/bin/sh\n"
                "printf '%s\\n' \"$*\" >> \"$PKG_LOG\"\n"
                "exit 1\n",
                encoding="utf-8",
            )
            (binary / "curl").write_text(
                "#!/bin/sh\n"
                "printf '%s\\n' \"$*\" >> \"$CURL_LOG\"\n"
                "exit 1\n",
                encoding="utf-8",
            )
            for name in ("pkg", "curl"):
                (binary / name).chmod(0o755)
            for exit_status in (0, 1):
                with self.subTest(exit_status=exit_status):
                    client = binary / "speedtest-cli"
                    client.write_text(
                        f"#!/bin/sh\nprintf '%s\\n' 'speedtest-cli 2.1.3'\nexit {exit_status}\n",
                        encoding="utf-8",
                    )
                    client.chmod(0o755)
                    completed = subprocess.run(
                        ["/bin/sh", str(SCRIPT_ROOT / "install_speedtest.sh"), "ookla"],
                        env=dict(
                            os.environ,
                            PATH=str(binary),
                            PKG_LOG=str(pkg_log),
                            CURL_LOG=str(curl_log),
                        ),
                        capture_output=True,
                        text=True,
                    )
                    self.assertEqual(completed.returncode, exit_status)
                    if exit_status:
                        self.assertIn("left untouched", completed.stderr)
                    else:
                        self.assertIn("compatible Speedtest.net client", completed.stdout)
                    self.assertFalse(pkg_log.exists())
                    self.assertFalse(curl_log.exists())

    def test_optional_package_removal_only_touches_managed_packages(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            binary = root / "bin"
            managed = root / "managed"
            binary.mkdir()
            managed.mkdir()
            (managed / "iperf3").touch()
            log = root / "pkg.log"
            fake_pkg = binary / "pkg"
            fake_pkg.write_text(
                "#!/bin/sh\n"
                "printf '%s\\n' \"$*\" >> \"$PKG_LOG\"\n"
                "if [ \"$1\" = query ]; then printf '0\\n'; fi\n"
                "exit 0\n",
                encoding="utf-8",
            )
            fake_pkg.chmod(0o755)
            environment = dict(os.environ)
            environment.update(
                {
                    "PATH": f"{binary}:{environment['PATH']}",
                    "PKG_LOG": str(log),
                    "OPNSENSE_SPEEDTEST_MANAGED_PACKAGES": str(managed),
                }
            )
            subprocess.run(
                [
                    "/bin/sh",
                    str(
                        SCRIPT_ROOT
                        / "install_speedtest.sh"
                    ),
                    "remove-iperf3",
                ],
                env=environment,
                check=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
            )
            self.assertFalse((managed / "iperf3").exists())
            self.assertIn("delete -y iperf3", log.read_text(encoding="utf-8"))
            log.unlink()
            unmanaged = root / "unmanaged"
            unmanaged.mkdir()
            environment["OPNSENSE_SPEEDTEST_MANAGED_PACKAGES"] = str(unmanaged)
            completed = subprocess.run(
                [
                    "/bin/sh",
                    str(SCRIPT_ROOT / "install_speedtest.sh"),
                    "remove-iperf3",
                ],
                env=environment,
                check=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
            )
            self.assertIn("preserving the existing package", completed.stdout)
            self.assertFalse(log.exists())

    def test_optional_package_removal_respects_installed_dependents(self):
        cases = [
            ("remove-iperf3", "iperf3", "", "1", 0, "still required"),
            ("remove-ookla", "libidn2", "", "3", 0, "still required"),
            ("remove-ookla", "libidn2", "0", "0", 0, "installed Speedtest.net client"),
            ("remove-ookla", "libidn2", "", "0", 0, ""),
            ("remove-iperf3", "iperf3", "", "error", 1, "Unable to check"),
        ]
        for action, package, native, count, exit_status, keep_message in cases:
            with self.subTest(package=package, native=native, dependents=count), \
                    tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                managed = root / "managed"
                managed.mkdir()
                marker = managed / package
                marker.touch()
                log = root / "pkg.log"
                fake_pkg = root / "pkg"
                fake_pkg.write_text(
                    "#!/bin/sh\n"
                    "printf '%s\\n' \"$*\" >> \"$PKG_LOG\"\n"
                    "case \"$*\" in\n"
                    "  'query -e %n = \"speedtest\" %#r') printf '%s' \"$NATIVE_COUNT\" ;;\n"
                    "  query*)\n"
                    "    [ \"$DEPENDENT_COUNT\" != error ] || exit 70\n"
                    "    printf '%s\\n' \"$DEPENDENT_COUNT\" ;;\n"
                    "esac\n",
                    encoding="utf-8",
                )
                fake_pkg.chmod(0o755)
                completed = subprocess.run(
                    ["/bin/sh", str(SCRIPT_ROOT / "install_speedtest.sh"), action],
                    env=dict(
                        os.environ,
                        PATH=f"{root}:/bin:/usr/bin",
                        PKG_LOG=str(log),
                        NATIVE_COUNT=native,
                        DEPENDENT_COUNT=count,
                        OPNSENSE_SPEEDTEST_MANAGED_PACKAGES=str(managed),
                    ),
                    capture_output=True,
                    text=True,
                )
                self.assertEqual(completed.returncode, exit_status, completed.stderr)
                calls = log.read_text(encoding="utf-8").splitlines()
                removals = [call for call in calls if "delete " in call]
                if keep_message:
                    self.assertIn(keep_message, completed.stdout + completed.stderr)
                    self.assertTrue(marker.exists())
                    self.assertEqual(removals, [])
                else:
                    self.assertFalse(marker.exists())
                    self.assertEqual(removals, [f"-o AUTOREMOVE=no delete -y {package}"])

    def test_opnsense_plugin_uses_canonical_service_identity(self):
        makefile = (PLUGIN_ROOT / "Makefile").read_text(encoding="utf-8")
        menu = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/models/OPNsense/Speedtest/Menu/Menu.xml"
        ).read_text(encoding="utf-8")
        view = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/views/OPNsense/Speedtest/index.volt"
        ).read_text(encoding="utf-8")
        self.assertEqual(PLUGIN_ROOT.name, "speedtest")
        self.assertIn("PLUGIN_NAME=\t\tspeedtest\n", makefile)
        self.assertNotIn("PLUGIN_CONFLICTS=", makefile)
        self.assertIn('cssClass="fa fa-tachometer-alt fa-fw"', menu)
        self.assertIn('VisibleName="Speedtest" url="/ui/speedtest"', menu)
        self.assertIn('url="/ui/diagnostics/log/core/speedtest"', menu)
        self.assertNotIn('VisibleName="Measurement"', menu)
        self.assertIn("<Interfaces>", menu)
        self.assertIn("<Diagnostics>", menu)
        self.assertIn('url="/ui/speedtest"', menu)
        self.assertIn('class="fa fa-tachometer-alt fa-fw opn-speedtest-mark"', view)
        self.assertNotIn("<svg class=\"opn-speedtest-mark\"", view)
        self.assertIn("speedtest-provider-overview-body", view)
        self.assertIn("speedtest-provider-settings-cloudflare", view)
        self.assertIn("frm_speedtest_provider_ndt7", view)
        self.assertIn('href="#speedtest-settings-scheduling"', view)
        self.assertIn('href="#speedtest-settings-shaping"', view)
        self.assertIn('href="#speedtest-settings-behavior"', view)
        self.assertIn('class="opn-specific-run"', view)
        self.assertNotIn('href="#speedtest-settings-automation"', view)
        self.assertIn("opn-phase-track", view)
        self.assertNotIn("PLUGIN_DEPENDS", makefile)
        installer = (
            PLUGIN_ROOT
            / "src/opnsense/scripts/OPNsense/speedtest/install_speedtest.sh"
        ).read_text(encoding="utf-8")
        actions = (
            PLUGIN_ROOT
            / "src/opnsense/service/conf/actions.d/actions_speedtest.conf"
        ).read_text(encoding="utf-8")
        self.assertNotIn("cargo ", installer)
        self.assertNotIn("[install-rust]", actions)
        self.assertNotIn("/usr/local/bin/python3 ", actions)
        self.assertNotIn("/usr/local/bin/php ", actions)
        self.assertIn(
            "command:/usr/local/opnsense/scripts/OPNsense/speedtest/scheduled.py run",
            actions,
        )
        self.assertIn("[install-provider]", actions)
        self.assertIn("pkg install -y iperf3", installer)
        self.assertIn("remove-iperf3", installer)
        self.assertIn("remove-ookla", installer)
        deinstall = (PLUGIN_ROOT / "+POST_DEINSTALL.post").read_text(encoding="utf-8")
        self.assertIn("PKG_UPGRADE", deinstall)
        self.assertIn("/var/run/opnsense-speedtest-progress.json", deinstall)
        self.assertNotIn("rm -rf /var/db/speedtest\n", deinstall)
        self.assertNotIn("/var/db/speedtest/managed-packages", deinstall)
        acl = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/models/OPNsense/Speedtest/ACL/ACL.xml"
        ).read_text(encoding="utf-8")
        self.assertIn("<pattern>ui/speedtest/*</pattern>", acl)
        index_controller = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/controllers/OPNsense/Speedtest/IndexController.php"
        ).read_text(encoding="utf-8")
        self.assertNotIn("installAction", index_controller)
        self.assertIn("getFormGrid('allServer')", index_controller)
        settings_controller = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/controllers/OPNsense/Speedtest/Api/SettingsController.php"
        ).read_text(encoding="utf-8")
        self.assertIn("array_key_exists('shaper', $posted)", settings_controller)
        self.assertIn("$endpoint === '' && !empty($record['host'])", settings_controller)
        public_server_form = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/controllers/OPNsense/Speedtest/forms/publicServer.xml"
        ).read_text(encoding="utf-8")
        self.assertIn("<id>server.endpoint</id>", public_server_form)
        self.assertIn("<grid_view>", public_server_form)
        all_server_form = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/controllers/OPNsense/Speedtest/forms/allServer.xml"
        ).read_text(encoding="utf-8")
        self.assertIn("<id>server.providerEnabled</id>", all_server_form)
        self.assertIn("<id>server.source</id>", all_server_form)
        self.assertIn("<formatter>rowtoggle</formatter>", all_server_form)
        shaper_script = (
            SCRIPT_ROOT / "shaper.php"
        ).read_text(encoding="utf-8")
        self.assertIn("speedtest_capacity_result", shaper_script)
        self.assertIn("strtolower((string)$details['network']['protocol']) !== 'udp'", shaper_script)
        syslog = (
            PLUGIN_ROOT
            / "src/etc/inc/plugins.inc.d/speedtest.inc"
        ).read_text(encoding="utf-8")
        self.assertIn("function speedtest_syslog", syslog)
        self.assertIn("'facility' => ['speedtest']", syslog)
        model = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/models/OPNsense/Speedtest/Speedtest.xml"
        ).read_text(encoding="utf-8")
        self.assertIn("<ndt7>M-Lab NDT7</ndt7>", model)
        self.assertIn("<iperf3>iperf3</iperf3>", model)
        self.assertIn(
            '<iperf3Enabled type="BooleanField">\n            <default>1</default>',
            model,
        )
        self.assertIn("<ndt7Consent", model)
        self.assertIn("<endpoint type=\"TextField\">", model)
        self.assertIn("<protocol", model)
        migration = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/models/OPNsense/Speedtest/Migrations/M1_2_4.php"
        ).read_text(encoding="utf-8")
        self.assertIn("class M1_2_4", migration)
        self.assertIn("$server->endpoint->setValue($endpoint)", migration)
    def test_provider_dependency_actions_share_the_status_contract(self):
        view = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/views/OPNsense/Speedtest/index.volt"
        ).read_text(encoding="utf-8")
        self.assertIn("installprovider", view)
        self.assertIn("removeprovider", view)
        self.assertIn("speedtestReconcileProviderDependency", view)
        self.assertIn("dependency.installRequired", view)
        self.assertIn("dependency.removeAllowed", view)
        service = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/controllers/OPNsense/Speedtest/Api/ServiceController.php"
        ).read_text(encoding="utf-8")
        self.assertNotIn("['ookla', 'iperf3']", service)
        self.assertIn("providerDependency", service)
        self.assertIn("installRequired", service)
        self.assertIn("removeAllowed", service)

    def test_provider_agreements_are_modal_and_server_enforced(self):
        form_root = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/controllers/OPNsense/Speedtest/forms"
        )
        ookla_form = (form_root / "providerOokla.xml").read_text(encoding="utf-8")
        ndt7_form = (form_root / "providerNdt7.xml").read_text(encoding="utf-8")
        self.assertNotIn("ooklaConsent", ookla_form)
        self.assertNotIn("ndt7Consent", ndt7_form)

        settings_controller = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/controllers/OPNsense/Speedtest/Api/SettingsController.php"
        ).read_text(encoding="utf-8")
        self.assertIn("acceptConsent", settings_controller)
        self.assertIn("consent->setValue('1')", settings_controller)
        self.assertIn("toggleTargetAction", settings_controller)
        self.assertIn("getPost('providerFilter')", settings_controller)

        view = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/views/OPNsense/Speedtest/index.volt"
        ).read_text(encoding="utf-8")
        self.assertIn("speedtestProviderConsentDialog", view)
        self.assertIn("I agree and continue", view)
        self.assertIn("Disagree / back out", view)
        self.assertIn("speedtestBindProviderFormToggles", view)
        self.assertIn("speedtest-target-provider-filter", view)
        self.assertIn("speedtest-target-source-filter", view)
        self.assertIn("speedtest-target-provider-state-filter", view)
        self.assertIn("speedtestRenderTargetProviderSummary", view)
        self.assertIn("request.providerFilter", view)
        self.assertIn("request.stateFilter", view)
        self.assertEqual(view.count('<div class="opn-provider-info">'), 5)
        self.assertEqual(view.count('<div class="opn-provider-config">'), 5)
        self.assertIn(
            "grid-template-columns: minmax(0, 1.25fr) minmax(24rem, 0.75fr)",
            view,
        )

        shaper_controller = (
            PLUGIN_ROOT
            / "src/opnsense/mvc/app/controllers/OPNsense/Speedtest/Api/ShaperController.php"
        ).read_text(encoding="utf-8")
        self.assertIn("array_diff(array_keys($posted), ['shaper'])", shaper_controller)
        self.assertIn("'shaper' => $result['speedtest']['shaper'] ?? []", shaper_controller)

    def test_provider_dependency_actions_return_json_messages(self):
        actions = (
            PLUGIN_ROOT
            / "src/opnsense/service/conf/actions.d/actions_speedtest.conf"
        ).read_text(encoding="utf-8")
        installer = (
            SCRIPT_ROOT / "install_speedtest.sh"
        ).read_text(encoding="utf-8")
        self.assertIn("install_speedtest.sh --json native", actions)
        self.assertIn("install_speedtest.sh --json", actions)
        self.assertIn("JSON_OUTPUT=0", installer)
        self.assertIn('{"result": "ok", "message": sys.argv[1]}', installer)


class ConfigTests(unittest.TestCase):
    def test_new_defaults_match_model_and_existing_choices_are_preserved(self):
        model = ET.parse(
            PLUGIN_ROOT / "src/opnsense/mvc/app/models/OPNsense/Speedtest/Speedtest.xml"
        ).getroot()
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "config.xml"
            for content in (
                None,
                "<opnsense><OPNsense/></opnsense>",
                "<opnsense><OPNsense><speedtest/></OPNsense></opnsense>",
            ):
                if content is not None:
                    path.write_text(content, encoding="utf-8")
                settings = load_settings(str(path))
                self.assertEqual(settings.default_provider, "librespeed")
                self.assertEqual(settings.selection_mode, "adaptive")
                self.assertEqual(model.findtext("./items/defaultProvider/default"), settings.default_provider)
                self.assertEqual(model.findtext("./items/selectionMode/default"), settings.selection_mode)
                self.assertEqual(settings.providers, {
                    "cloudflare": True, "librespeed": True, "ookla": False,
                    "ndt7": False, "iperf3": True,
                })
                for provider, enabled in settings.providers.items():
                    self.assertEqual(
                        model.findtext(f"./items/{provider}Enabled/default"),
                        "1" if enabled else "0",
                    )
                self.assertFalse(settings.schedule_enabled)
                self.assertFalse(settings.ookla_consent)
                self.assertFalse(settings.ndt7_consent)
                self.assertTrue(settings.auto_refresh)
                self.assertEqual(settings.servers, [])
                for field in ("ooklaConsent", "ndt7Consent", "shaper/schedule", "shaper/enabled"):
                    self.assertEqual(model.findtext(f"./items/{field}/default"), "0")
                self.assertEqual(model.findtext("./items/autoRefresh/default"), "1")
            path.write_text(
                "<opnsense><OPNsense><speedtest><defaultProvider>ookla</defaultProvider>"
                "<selectionMode>preferred</selectionMode></speedtest></OPNsense></opnsense>",
                encoding="utf-8",
            )
            existing = load_settings(str(path))
        self.assertEqual(existing.default_provider, "ookla")
        self.assertEqual(existing.selection_mode, "preferred")

    def test_config_reads_provider_flags_and_server_rows(self):
        payload = """<?xml version="1.0"?>
<opnsense>
  <OPNsense>
    <speedtest>
      <ooklaEnabled>0</ooklaEnabled>
      <defaultProvider>cloudflare</defaultProvider>
      <selectionMode>adaptive</selectionMode>
      <librespeedEnabled>1</librespeedEnabled>
      <cloudflareEnabled>1</cloudflareEnabled>
      <ndt7Enabled>1</ndt7Enabled>
      <ndt7Consent>1</ndt7Consent>
      <iperf3Enabled>1</iperf3Enabled>
      <maxCandidates>12</maxCandidates>
      <servers>
        <server uuid="0193f5f0-c3d9-4f5a-9f5c-7d3b9eaf0001">
          <enabled>0</enabled>
          <available>0</available>
          <provider>librespeed</provider>
          <name>Local</name>
          <serverId>local</serverId>
          <baseUrl>https://speed.example.test/backend</baseUrl>
          <source>custom</source>
        </server>
      </servers>
    </speedtest>
  </OPNsense>
</opnsense>
"""
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "config.xml"
            path.write_text(payload, encoding="utf-8")
            settings = load_settings(str(path))
        self.assertFalse(settings.providers["ookla"])
        self.assertTrue(settings.providers["librespeed"])
        self.assertEqual(settings.default_provider, "cloudflare")
        self.assertEqual(settings.selection_mode, "adaptive")
        self.assertTrue(settings.providers["ndt7"])
        self.assertTrue(settings.providers["iperf3"])
        self.assertTrue(settings.ndt7_consent)
        self.assertEqual(settings.max_candidates, 12)
        self.assertEqual(len(settings.servers), 1)
        self.assertFalse(settings.servers[0].enabled)
        self.assertFalse(settings.servers[0].available)
        self.assertEqual(settings.servers[0].source, "custom")

    def test_url_normalization_accepts_protocol_relative_http_servers(self):
        self.assertEqual(
            normalize_http_url("//speed.example.test/backend"),
            "https://speed.example.test/backend",
        )
        self.assertEqual(normalize_http_url("file:///tmp/server"), "")

    def test_url_normalization_rejects_unsafe_or_credentialed_urls(self):
        invalid = [
            "https://user:secret@speed.example.test/backend",
            "https://speed.example.test/backend?token=secret",
            "https://speed.example.test/backend#fragment",
            "https://speed.example.test/back\nend",
            "https://speed.example.test\\backend",
            "https://" + ("a" * 2049),
        ]
        for url in invalid:
            with self.subTest(url=url[:80]):
                self.assertEqual(normalize_http_url(url), "")
        self.assertEqual(
            normalize_http_url(
                "https://speed.example.test/servers.json?region=west",
                allow_query=True,
            ),
            "https://speed.example.test/servers.json?region=west",
        )


class ProviderParsingTests(unittest.TestCase):
    def test_opnsense_websocket_client_masks_and_reads_native_frames(self):
        payload = b"speedtest"
        mask = b"\x01\x02\x03\x04"
        masked = WebSocket._mask(payload, mask)
        self.assertNotEqual(masked, payload)
        self.assertEqual(WebSocket._mask(masked, mask), payload)

        class SocketBuffer:
            def __init__(self, data):
                self.data = bytearray(data)
                self.sent = []

            def recv(self, size):
                chunk = bytes(self.data[:size])
                del self.data[:size]
                return chunk

            def sendall(self, data):
                self.sent.append(data)

            def settimeout(self, timeout):
                self.timeout = timeout

            def fileno(self):
                return 1

            def close(self):
                pass

        frame = bytes((0x81, 8)) + b"complete"
        connection = WebSocket(SocketBuffer(frame))
        opcode, message = connection.receive()
        self.assertEqual(opcode, 0x1)
        self.assertEqual(message, b"complete")

    def test_opnsense_websocket_preserves_frames_after_upgrade(self):
        class UpgradeSocket:
            def __init__(self):
                self.request = b""
                self.response = None
                self.sent = []
                self.timeout = None

            def sendall(self, data):
                if not self.request:
                    self.request = data
                    return
                self.sent.append(data)

            def recv(self, size):
                if self.response is None:
                    request = self.request.decode("ascii")
                    key = request.split("Sec-WebSocket-Key: ", 1)[1].split("\r\n", 1)[0]
                    accept = base64.b64encode(
                        hashlib.sha1(
                            (key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode(
                                "ascii"
                            )
                        ).digest()
                    )
                    self.response = bytearray(
                        b"HTTP/1.1 101 Switching Protocols\r\n"
                        + b"Upgrade: websocket\r\n"
                        + b"Connection: Upgrade\r\n"
                        + b"Sec-WebSocket-Accept: "
                        + accept
                        + b"\r\nSec-WebSocket-Protocol: net.measurementlab.ndt.v7\r\n\r\n"
                        + b"\x82\x04data"
                    )
                chunk = bytes(self.response[:size])
                del self.response[:size]
                return chunk

            def settimeout(self, timeout):
                self.timeout = timeout

            def fileno(self):
                return 1

            def close(self):
                pass

        sock = UpgradeSocket()
        with mock.patch(
            "speedtest_core.websocket.socket.create_connection",
            return_value=sock,
        ):
            connection = WebSocket.connect(
                "ws://ndt.example.test/ndt/v7/download?token=test",
                5,
                "net.measurementlab.ndt.v7",
            )
        opcode, payload = connection.receive()
        self.assertEqual((opcode, payload), (0x2, b"data"))
        connection.close()

    def test_provider_labels_put_network_name_before_connection_type(self):
        self.assertEqual(PROVIDER_LABELS["ookla"], "Speedtest.net (Ookla)")
        self.assertEqual(PROVIDER_LABELS["librespeed"], "LibreSpeed")
        self.assertEqual(PROVIDER_LABELS["cloudflare"], "Cloudflare")
        self.assertEqual(PROVIDER_LABELS["ndt7"], "M-Lab NDT7")
        self.assertEqual(PROVIDER_LABELS["iperf3"], "iperf3")

    def test_default_provider_settings_require_opt_in_only_for_restricted_adapters(self):
        settings = Settings()
        self.assertEqual(settings.default_provider, "librespeed")
        self.assertEqual(settings.selection_mode, "adaptive")
        self.assertFalse(settings.providers["ookla"])
        self.assertFalse(settings.providers["ndt7"])
        self.assertTrue(settings.providers["iperf3"])
        self.assertFalse(settings.ndt7_consent)
        self.assertFalse(settings.ookla_consent)

    def test_optional_provider_packages_are_not_plugin_dependencies(self):
        with tempfile.TemporaryDirectory() as directory:
            managed = Path(directory)
            (managed / "iperf3").touch()
            with mock.patch.dict(
                os.environ,
                {"OPNSENSE_SPEEDTEST_MANAGED_PACKAGES": str(managed)},
            ):
                settings = Settings()
                settings.providers["iperf3"] = True
                adapter = Iperf3Adapter()
                adapter._version = ""
                iperf = adapter.status(settings)
                self.assertFalse(iperf["available"])
                self.assertEqual(iperf["optionalPackage"], "iperf3")
                self.assertEqual(iperf["installProvider"], "iperf3")
                self.assertTrue(iperf["optionalManaged"])
                ookla = OoklaAdapter()
                ookla._client_cache = {
                    "id": "official",
                    "version": "Speedtest by Ookla 1.2.0",
                    "official": True,
                }
                status = ookla.status(settings)
                self.assertFalse(status["enabled"])
                self.assertFalse(status["available"])
                self.assertTrue(status["dependency"]["available"])
                self.assertFalse(status["dependency"]["installRequired"])
                self.assertEqual(status["optionalPackage"], "speedtest")
                self.assertEqual(status["installProvider"], "ookla")
                self.assertFalse(status["optionalManaged"])

    def test_provider_registry_exposes_all_adapters(self):
        self.assertEqual(
            list(provider_adapters()),
            ["cloudflare", "librespeed", "ookla", "ndt7", "iperf3"],
        )
        for adapter in provider_adapters().values():
            self.assertIn("operator", adapter.profile)
            self.assertIn("website", adapter.profile)
            self.assertIn("source", adapter.profile)
            self.assertIn("privacy", adapter.profile)
            self.assertIn("license", adapter.profile)
            self.assertIn("data", adapter.profile)
            self.assertIn("trust", adapter.profile)
        self.assertEqual(provider_adapters()["ookla"].runtime_dependency["package"], "speedtest")
        self.assertEqual(provider_adapters()["iperf3"].runtime_dependency["package"], "iperf3")
        self.assertFalse(provider_adapters()["cloudflare"].runtime_dependency)

    def test_ndt7_discovery_does_not_persist_short_lived_tokens(self):
        adapter = Ndt7Adapter()
        settings = Settings(ndt7_consent=True)
        payload = {
            "results": [
                {
                    "machine": "ndt-test.machine",
                    "hostname": "ndt.example.test",
                    "location": {"city": "Example City", "country": "US"},
                    "urls": {
                        "wss:///ndt/v7/download": (
                            "wss://ndt.example.test/ndt/v7/download?access_token=secret"
                        ),
                        "wss:///ndt/v7/upload": (
                            "wss://ndt.example.test/ndt/v7/upload?access_token=secret"
                        ),
                    },
                }
            ]
        }
        with mock.patch(
            "speedtest_core.providers.ndt7.fetch_json",
            return_value=payload,
        ):
            servers = adapter.discover(settings)
        self.assertEqual(len(servers), 1)
        self.assertEqual(servers[0].server_id, "ndt.example.test")
        self.assertEqual(servers[0].base_url, "https://ndt.example.test")
        self.assertNotIn("access_token", servers[0].base_url)
        self.assertEqual(servers[0].download_path, "ndt/v7/download")
        self.assertEqual(servers[0].location, "Example City")

    def test_ndt7_reuses_one_fresh_locate_response_for_both_directions(self):
        adapter = Ndt7Adapter()
        settings = Settings(ndt7_consent=True)
        payload = {
            "results": [{
                "hostname": "ndt.example.test",
                "location": {"city": "Example", "country": "US"},
                "urls": {
                    "wss:///ndt/v7/download": "wss://ndt.example.test/download?access_token=example-token",
                    "wss:///ndt/v7/upload": "wss://ndt.example.test/upload?access_token=example-token",
                },
            }],
        }
        with mock.patch(
            "speedtest_core.providers.ndt7.fetch_json", return_value=payload
        ) as fetch:
            servers = adapter.discover(settings)
            download = adapter._service_url(settings, "ndt.example.test", "download")
            upload = adapter._service_url(settings, "ndt.example.test", "upload")
        self.assertEqual(fetch.call_count, 1)
        self.assertIn("/download?access_token=example-token", download)
        self.assertIn("/upload?access_token=example-token", upload)
        self.assertNotIn("example-token", json.dumps(servers[0].as_dict()))
        self.assertNotIn(
            "example-token", json.dumps(SpeedtestOrchestrator.server_to_config(servers[0]))
        )

    def test_ndt7_refreshes_an_old_snapshot_and_never_switches_a_selected_target(self):
        adapter = Ndt7Adapter()
        settings = Settings(ndt7_consent=True)
        clock = [100.0]

        def payload(host, token):
            return {"results": [{
                "hostname": host,
                "urls": {
                    "wss:///ndt/v7/download": f"wss://{host}/download?access_token={token}",
                    "wss:///ndt/v7/upload": f"wss://{host}/upload?access_token={token}",
                },
            }]}

        with mock.patch(
            "speedtest_core.providers.ndt7.fetch_json",
            side_effect=[payload("ndt.example.test", "first"), payload("ndt.example.test", "fresh")],
        ) as fetch, mock.patch(
            "speedtest_core.providers.ndt7.time.monotonic", side_effect=lambda: clock[0]
        ):
            adapter.discover(settings)
            clock[0] = 140.0
            download = adapter._service_url(settings, "ndt.example.test", "download")
            upload = adapter._service_url(settings, "ndt.example.test", "upload")
        self.assertEqual(fetch.call_count, 2)
        self.assertIn("access_token=fresh", download)
        self.assertIn("access_token=fresh", upload)

        with mock.patch(
            "speedtest_core.providers.ndt7.fetch_json",
            return_value=payload("another.example.test", "another"),
        ) as fetch:
            adapter.discover(settings)
            with self.assertRaisesRegex(ProviderUnavailableError, "refresh the catalog"):
                adapter._service_url(settings, "ndt.example.test", "download")
        self.assertEqual(fetch.call_count, 1)

    def test_ndt7_specific_target_uses_one_locate_response_and_checks_consent(self):
        adapter = Ndt7Adapter()
        settings = Settings(ndt7_consent=True)
        payload = {"results": [{
            "hostname": "ndt.example.test",
            "urls": {
                "wss:///ndt/v7/download": "wss://ndt.example.test/download?access_token=example",
                "wss:///ndt/v7/upload": "wss://ndt.example.test/upload?access_token=example",
            },
        }]}
        with mock.patch(
            "speedtest_core.providers.ndt7.fetch_json", return_value=payload
        ) as fetch:
            adapter._service_url(settings, "ndt.example.test", "download")
            adapter._service_url(settings, "ndt.example.test", "upload")
            settings.ndt7_consent = False
            with self.assertRaisesRegex(ProviderUnavailableError, "consent is required"):
                adapter._service_url(settings, "ndt.example.test", "upload")
        self.assertEqual(fetch.call_count, 1)

    def test_ndt7_locate_captures_only_ip_based_client_location_headers(self):
        response = mock.MagicMock()
        stream = response.__enter__.return_value
        stream.read.return_value = json.dumps({
            "results": [{
                "hostname": "ndt.example.test",
                "location": {"city": "Washington", "country": "US"},
                "urls": {"wss:///ndt/v7/download": "wss://ndt.example.test/?access_token=secret"},
            }]
        }).encode()
        stream.headers = {
            "X-Locate-Clientlatlon": "40.5,-74.0",
            "X-Locate-Clientlatlon-Method": "appengine-latlong",
            "Set-Cookie": "private",
        }
        headers = {"X-Locate-Clientlatlon": "", "X-Locate-Clientlatlon-Method": ""}
        server_location = {}
        adapter = Ndt7Adapter()
        with mock.patch("speedtest_core.http.open_request", return_value=response) as request:
            url = adapter._service_url(
                Settings(ndt7_consent=True), "ndt.example.test", "download", headers, server_location
            )
        self.assertIn("access_token=secret", url)
        request.assert_called_once()
        location = adapter._client_location(headers)
        self.assertEqual(location["latitude"], 40.5)
        self.assertEqual(location["longitude"], -74.0)
        self.assertEqual(location["locationSource"], "mlab-locate")
        self.assertEqual(server_location, {"city": "Washington", "country": "US"})
        self.assertNotIn("Set-Cookie", headers)
        self.assertNotIn("secret", json.dumps(location))

    def test_ndt7_ignores_user_selected_or_invalid_locate_coordinates(self):
        for method, coordinates in [
            ("user-country", "40.5,-74.0"),
            ("user-region", "40.5,-74.0"),
            ("user-latlon", "40.5,-74.0"),
            ("", "40.5,-74.0"),
            ("appengine-latlong", "NaN,-74"),
            ("appengine-latlong", "91,-74"),
            ("appengine-latlong", "40,-181"),
            ("appengine-latlong", "0,0"),
            ("appengine-latlong", "not coordinates"),
        ]:
            with self.subTest(method=method, coordinates=coordinates):
                self.assertEqual(Ndt7Adapter._client_location({
                    "X-Locate-Clientlatlon": coordinates,
                    "X-Locate-Clientlatlon-Method": method,
                }), {})
        for method in ("appengine-region", "appengine-country", "maxmind-remoteip"):
            self.assertEqual(Ndt7Adapter._client_location({
                "X-Locate-Clientlatlon": "0,-74",
                "X-Locate-Clientlatlon-Method": method,
            })["latitude"], 0)

    def test_ndt7_requires_explicit_publication_consent(self):
        with self.assertRaisesRegex(ProviderUnavailableError, "consent"):
            Ndt7Adapter().discover(Settings())

    def test_ookla_requires_explicit_terms_consent(self):
        with self.assertRaisesRegex(ProviderUnavailableError, "acknowledgement"):
            OoklaAdapter().discover(Settings())

    def test_legacy_ookla_status_does_not_claim_jitter(self):
        adapter = OoklaAdapter()
        adapter._client_cache = {
            "id": "legacy",
            "version": "speedtest-cli 2.1.3",
            "official": False,
        }
        status = adapter.status(Settings(ookla_consent=True))
        self.assertIn("latency", status["capabilities"])
        self.assertNotIn("jitter", status["capabilities"])

    def test_ookla_discovery_accepts_wrapped_and_individual_targets(self):
        adapter = OoklaAdapter()
        adapter._client_cache = {"id": "official", "official": True}
        output = "\n".join(
            [
                json.dumps({"type": "serverList", "servers": [
                    {"id": 100, "name": "First", "host": "one.example.test:8080"},
                    {"name": "Invalid"},
                    None,
                ]}),
                json.dumps({"id": 200, "name": "Second", "host": "two.example.test:444"}),
            ]
        )
        with mock.patch.object(adapter, "_command", return_value=mock.Mock(stdout=output)):
            targets = adapter.discover(Settings(ookla_consent=True))
        self.assertEqual(
            [(server.server_id, server.host, server.port) for server in targets],
            [("100", "one.example.test", 8080), ("200", "two.example.test", 444)],
        )

    def test_enabled_provider_dependency_is_required_and_reconciled(self):
        with tempfile.TemporaryDirectory() as directory:
            managed = Path(directory)
            (managed / "iperf3").touch()
            adapter = Iperf3Adapter()
            settings = Settings(providers={"iperf3": True})
            with mock.patch.dict(
                os.environ,
                {"OPNSENSE_SPEEDTEST_MANAGED_PACKAGES": str(managed)},
            ):
                adapter._version = ""
                missing = SpeedtestOrchestrator(
                    settings,
                    {"iperf3": adapter},
                ).provider_status()["providers"][0]
                adapter._version = "3.18"
                enabled = SpeedtestOrchestrator(
                    settings,
                    {"iperf3": adapter},
                ).provider_status()["providers"][0]
                settings.providers["iperf3"] = False
                disabled = SpeedtestOrchestrator(
                    settings,
                    {"iperf3": adapter},
                ).provider_status()["providers"][0]
        self.assertTrue(missing["dependency"]["required"])
        self.assertFalse(missing["dependency"]["available"])
        self.assertTrue(missing["dependency"]["installRequired"])
        self.assertTrue(enabled["dependency"]["required"])
        self.assertTrue(enabled["dependency"]["available"])
        self.assertTrue(enabled["dependency"]["managed"])
        self.assertTrue(enabled["dependency"]["inUse"])
        self.assertFalse(enabled["dependency"]["removeAllowed"])
        self.assertFalse(disabled["dependency"]["required"])
        self.assertFalse(disabled["dependency"]["inUse"])
        self.assertTrue(disabled["dependency"]["removeAllowed"])

    def test_ndt7_status_uses_the_opnsense_standard_library_client(self):
        settings = Settings(ndt7_consent=True)
        settings.providers["ndt7"] = True
        status = Ndt7Adapter().status(settings)
        self.assertTrue(status["enabled"])
        self.assertTrue(status["available"])
        self.assertEqual(status["client"], "opnsense-python")
        self.assertTrue(status["requiresConsent"])
        self.assertIn("standard-library", status["message"])

    def test_ndt7_provider_resources_include_the_speed_test_and_documentation(self):
        settings = Settings(ndt7_consent=True)
        provider = SpeedtestOrchestrator(
            settings, {"ndt7": Ndt7Adapter()}
        ).provider_status()["providers"][0]
        self.assertEqual(provider["website"], "https://speed.measurementlab.net/")
        self.assertEqual(provider["profile"]["website"], provider["website"])
        self.assertEqual(
            provider["profile"]["documentation"],
            "https://www.measurementlab.net/tests/ndt/",
        )
        self.assertEqual(
            provider["profile"]["privacy"], "https://www.measurementlab.net/privacy/"
        )

    def test_ndt7_normalizes_native_websocket_results(self):
        adapter = Ndt7Adapter()
        progress = mock.Mock()
        directions = {
            "download": {
                "mbps": 100.0,
                "minRtt": 5.0,
                "retransmissionPercent": 0.2,
                "clientIp": "192.0.2.10",
                "serverIp": "192.0.2.20",
                "uuid": "download-uuid",
                "clientLocation": {
                    "latitude": 40.5,
                    "longitude": -74.0,
                    "locationSource": "mlab-locate",
                    "locationMethod": "appengine-latlong",
                },
                "serverLocation": {"city": "Washington", "country": "US"},
            },
            "upload": {
                "mbps": 20.0,
                "measurementSource": "server-application",
                "minRtt": 4.2,
                "retransmissionPercent": 0.0,
                "clientIp": "192.0.2.10",
                "serverIp": "192.0.2.20",
                "uuid": "upload-uuid",
            },
        }
        with mock.patch.object(
            adapter,
            "_run_direction",
            side_effect=lambda _server, _settings, direction, _progress: directions[direction],
        ) as run_direction:
            result = adapter.run(
                Server(
                    provider="ndt7",
                    name="M-Lab NDT7",
                    server_id="ndt.example.test",
                    host="ndt.example.test",
                ),
                Settings(ndt7_consent=True),
                progress,
            )
        self.assertEqual(result.download, 100.0)
        self.assertEqual(result.upload, 20.0)
        self.assertEqual(result.latency, 4.2)
        self.assertIsNone(result.jitter)
        self.assertEqual(result.latency_method, "tcp-min-rtt")
        self.assertEqual(result.client_ip, "192.0.2.10")
        self.assertEqual(result.as_dict()["client"]["latitude"], 40.5)
        self.assertEqual(result.as_dict()["client"]["locationSource"], "mlab-locate")
        self.assertEqual(result.as_dict()["serverDetails"]["location"], "Washington")
        self.assertEqual(result.as_dict()["serverDetails"]["country"], "US")
        self.assertEqual(result.network_metadata["retransmissionPercent"]["download"], 0.2)
        self.assertEqual(result.network_metadata["uploadMeasurementSource"], "server-application")
        self.assertEqual(result.engine, "opnsense-python-websocket")
        self.assertIn("CC0", result.warnings[1])
        self.assertEqual(run_direction.call_count, 2)
        with tempfile.TemporaryDirectory() as directory, mock.patch.dict(
            os.environ, {"OPNSENSE_SPEEDTEST_HISTORY": str(Path(directory) / "history.csv")}
        ):
            append_result(result.as_dict())
            saved = json.loads(read_log(1)[0][13])
        self.assertEqual(saved["client"]["latitude"], 40.5)
        self.assertEqual(saved["server"]["location"], "Washington")
        self.assertEqual(saved["network"]["retransmissionPercent"]["download"], 0.2)
        self.assertEqual(saved["network"]["uploadMeasurementSource"], "server-application")
        directions["upload"]["measurementSource"] = "client"
        with mock.patch.object(
            adapter,
            "_run_direction",
            side_effect=lambda _server, _settings, direction, _progress: directions[direction],
        ):
            estimated = adapter.run(
                Server(provider="ndt7", name="M-Lab", host="ndt.example.test"),
                Settings(ndt7_consent=True),
                progress,
            )
        self.assertIn("estimated from client bytes", estimated.warnings[-1])

    def test_ndt7_does_not_attach_another_connection_location_to_the_client_ip(self):
        adapter = Ndt7Adapter()
        server = Server(provider="ndt7", name="M-Lab", host="ndt.example.test")
        base = {"mbps": 10, "minRtt": 5, "retransmissionPercent": None, "serverIp": "", "uuid": ""}
        download = dict(base, clientIp="192.0.2.10", clientLocation={})
        upload = dict(base, clientIp="192.0.2.11", clientLocation={"latitude": 40.5, "longitude": -74})
        with mock.patch.object(adapter, "_run_direction", side_effect=[download, upload]):
            result = adapter.run(server, Settings(ndt7_consent=True))
        self.assertNotIn("latitude", result.client_metadata)
        upload["clientIp"] = download["clientIp"]
        with mock.patch.object(adapter, "_run_direction", side_effect=[download, upload]):
            result = adapter.run(server, Settings(ndt7_consent=True))
        self.assertEqual(result.client_metadata["latitude"], 40.5)

    def test_ndt7_runs_both_directions_on_the_native_websocket_client(self):
        class Connection:
            def __init__(self, direction):
                self.direction = direction
                self.sent = 0
                self.messages = [
                    (
                        0x2,
                        b"x" * 8192,
                    )
                ] if direction == "download" else []
                self.messages.append(
                    (
                        0x1,
                        json.dumps(
                            {
                                "TCPInfo": {
                                    "ElapsedTime": 1_000_000,
                                    "BytesSent": 12_500_000,
                                    "BytesReceived": 12_500_000,
                                    "BytesRetrans": 0,
                                    "MinRTT": 4200,
                                },
                                "ConnectionInfo": {
                                    "Client": "192.0.2.10:54321",
                                    "Server": "192.0.2.20:443",
                                    "UUID": f"{direction}-uuid",
                                },
                            }
                        ).encode(),
                    )
                )

            def receive(self):
                if not self.messages:
                    raise WebSocketClosed()
                return self.messages.pop(0)

            def send_binary(self, payload):
                self.sent += len(payload)

            def pending(self):
                return 1

            def settimeout(self, timeout):
                self.timeout = timeout

            def fileno(self):
                return 1

            def close(self):
                pass

        adapter = Ndt7Adapter()
        server = Server(
            provider="ndt7",
            name="M-Lab NDT7",
            server_id="ndt.example.test",
            host="ndt.example.test",
        )
        settings = Settings(ndt7_consent=True)
        progress = mock.Mock()
        for direction in ("download", "upload"):
            connection = Connection(direction)
            def service_url(_settings, _host, _direction, headers, server_location):
                headers.update({
                    "X-Locate-Clientlatlon": "40.5,-74.0",
                    "X-Locate-Clientlatlon-Method": "appengine-latlong",
                })
                server_location.update({"city": "Washington", "country": "US"})
                return f"wss://ndt.example.test/{direction}"
            with mock.patch.object(
                adapter,
                "_service_url",
                side_effect=service_url,
            ), mock.patch(
                "speedtest_core.providers.ndt7.WebSocket.connect",
                return_value=connection,
            ):
                result = adapter._run_direction(
                    server,
                    settings,
                    direction,
                    progress,
                )
            self.assertGreater(result["mbps"], 0)
            self.assertEqual(result["minRtt"], 4.2)
            self.assertEqual(result["uuid"], f"{direction}-uuid")
            self.assertEqual(result["clientLocation"]["longitude"], -74.0)
            self.assertEqual(result["serverLocation"]["city"], "Washington")
            progress.sample.assert_called()

    def test_ndt7_upload_reaches_line_rate_while_server_is_quiet(self):
        elapsed = 0.0
        connection = mock.Mock()
        connection.pending.return_value = 0
        connection.receive.side_effect = WebSocketClosed

        def send(payload):
            nonlocal elapsed
            elapsed += len(payload) * 8 / 200_000_000

        def poll(readable, _writable, _exceptional, timeout):
            nonlocal elapsed
            if elapsed >= 1.5:
                return readable, [], []
            elapsed += timeout
            return [], [], []

        connection.send_binary.side_effect = send
        adapter = Ndt7Adapter()
        server = Server(provider="ndt7", name="M-Lab", host="ndt.example.test")
        with mock.patch.object(
            adapter, "_service_url", return_value="wss://ndt.example.test/upload"
        ), mock.patch(
            "speedtest_core.providers.ndt7.WebSocket.connect", return_value=connection
        ), mock.patch(
            "speedtest_core.providers.ndt7.select", SimpleNamespace(select=poll)
        ), mock.patch(
            "speedtest_core.providers.ndt7.time", SimpleNamespace(monotonic=lambda: elapsed)
        ):
            result = adapter._run_direction(server, Settings(ndt7_consent=True), "upload")

        self.assertAlmostEqual(result["mbps"], 200.0, delta=1.0)
        connection.receive.assert_called_once()

    def test_ndt7_upload_grows_frames_when_small_frames_limit_throughput(self):
        elapsed = 0.0
        sizes = []
        connection = mock.Mock()
        connection.pending.return_value = 0
        connection.receive.side_effect = WebSocketClosed

        def send(payload):
            nonlocal elapsed
            sizes.append(len(payload))
            elapsed += 0.001 + len(payload) * 8 / 400_000_000

        def poll(readable, _writable, _exceptional, _timeout):
            return (readable if elapsed >= 7 else []), [], []

        connection.send_binary.side_effect = send
        adapter = Ndt7Adapter()
        server = Server(provider="ndt7", name="M-Lab", host="ndt.example.test")
        with mock.patch.object(
            adapter, "_service_url", return_value="wss://ndt.example.test/upload"
        ), mock.patch(
            "speedtest_core.providers.ndt7.WebSocket.connect", return_value=connection
        ), mock.patch(
            "speedtest_core.providers.ndt7.select", SimpleNamespace(select=poll)
        ), mock.patch(
            "speedtest_core.providers.ndt7.time", SimpleNamespace(monotonic=lambda: elapsed)
        ):
            result = adapter._run_direction(server, Settings(ndt7_consent=True), "upload")

        self.assertEqual(max(sizes), 64 * 1024)
        self.assertGreater(result["mbps"], 150)
        self.assertLess(result["mbps"], 400)
        self.assertEqual(result["measurementSource"], "client")

    def test_ndt7_keeps_zero_server_upload_when_later_messages_have_no_counter(self):
        connection = mock.Mock()
        connection.pending.return_value = 1
        connection.receive.side_effect = [
            (0x1, json.dumps({"AppInfo": {"NumBytes": 0, "ElapsedTime": 1_000_000}}).encode()),
            (0x1, json.dumps({"ConnectionInfo": {"UUID": "measurement"}}).encode()),
            WebSocketClosed(),
        ]
        adapter = Ndt7Adapter()
        server = Server(provider="ndt7", name="M-Lab", host="ndt.example.test")
        with mock.patch.object(
            adapter, "_service_url", return_value="wss://ndt.example.test/upload"
        ), mock.patch(
            "speedtest_core.providers.ndt7.WebSocket.connect", return_value=connection
        ):
            result = adapter._run_direction(server, Settings(ndt7_consent=True), "upload")
        self.assertEqual(result["mbps"], 0)
        self.assertEqual(result["measurementSource"], "server-application")
        self.assertEqual(result["uuid"], "measurement")

    def test_measurement_route_reports_opnsense_egress(self):
        class UdpSocket:
            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

            def connect(self, target):
                self.target = target

            def getsockname(self):
                return ("192.0.2.50", 49152)

        with mock.patch(
            "speedtest_core.network.socket.getaddrinfo",
            return_value=[
                (
                    socket.AF_INET,
                    socket.SOCK_STREAM,
                    0,
                    "",
                    ("198.51.100.20", 443),
                )
            ],
        ), mock.patch(
            "speedtest_core.network.socket.socket",
            return_value=UdpSocket(),
        ), mock.patch(
            "speedtest_core.network.subprocess.run",
            return_value=mock.Mock(
                stdout="gateway: 192.0.2.1\ninterface: ix0\n"
            ),
        ):
            route = measurement_route(
                Server(
                    provider="cloudflare",
                    name="Edge",
                    base_url="https://speed.cloudflare.com",
                )
            )
        self.assertEqual(route["interface"], "ix0")
        self.assertEqual(route["gateway"], "192.0.2.1")
        self.assertEqual(route["localAddress"], "192.0.2.50")

    def test_final_provider_endpoint_replaces_an_unknown_preflight_route(self):
        adapter = mock.Mock()
        adapter.label = "Ookla"
        candidate = Server(
            provider="ookla",
            name="Ookla server",
            server_id="100",
        )
        adapter.run.return_value = SpeedResult(
            provider="ookla",
            timestamp="2026-11-29T00:00:00+00:00",
            client_ip="192.0.2.10",
            server=candidate,
            latency=10.0,
            download=100.0,
            upload=20.0,
            server_metadata={
                "id": "100",
                "host": "speed.example.test",
                "ip": "198.51.100.20",
                "port": 8080,
            },
        )
        resolved_route = {
            "destination": "198.51.100.20",
            "interface": "ix0",
            "gateway": "192.0.2.1",
            "localAddress": "192.0.2.50",
            "family": "IPv4",
        }

        def route_for(server):
            return resolved_route if server.host == "198.51.100.20" else {}

        orchestrator = SpeedtestOrchestrator(
            Settings(
                providers={"ookla": True},
                ookla_consent=True,
            ),
            {"ookla": adapter},
        )
        with mock.patch(
            "speedtest_core.orchestrator.measurement_route",
            side_effect=route_for,
        ):
            result = orchestrator.run("ookla", "100")
        self.assertIsNone(result["jitter"])
        self.assertEqual(result["selection"]["route"], resolved_route)
        self.assertEqual(result["network"]["route"], resolved_route)

    def test_ndt7_normalizes_tcp_measurements_for_live_progress(self):
        adapter = Ndt7Adapter()
        metrics = adapter._measurement_metrics(
            {
                "TCPInfo": {
                    "BytesReceived": 25_000_000,
                    "BytesSent": 30_000_000,
                    "BytesRetrans": 30_000,
                    "ElapsedTime": 2_000_000,
                    "MinRTT": 4200,
                },
                "ConnectionInfo": {
                    "Client": "192.0.2.10:12345",
                    "Server": "192.0.2.20:443",
                    "UUID": "measurement-uuid",
                },
            },
            "upload",
            25_000_000,
            2.0,
        )
        self.assertEqual(metrics["mbps"], 100.0)
        self.assertEqual(metrics["minRtt"], 4.2)
        self.assertEqual(metrics["clientIp"], "192.0.2.10")
        self.assertEqual(metrics["uuid"], "measurement-uuid")
        self.assertEqual(metrics["mbpsSource"], "server-tcp")

    def test_ndt7_prefers_server_application_goodput_to_tcp_or_client_bytes(self):
        adapter = Ndt7Adapter()
        payload = {
            "AppInfo": {"NumBytes": 12_000_000, "ElapsedTime": 2_000_000},
            "TCPInfo": {"BytesReceived": 25_000_000, "ElapsedTime": 2_000_000},
        }
        metrics = adapter._measurement_metrics(payload, "upload", 40_000_000, 2.0)
        self.assertEqual(metrics["mbps"], 48.0)
        self.assertEqual(metrics["mbpsSource"], "server-application")
        del payload["AppInfo"]["NumBytes"]
        metrics = adapter._measurement_metrics(payload, "upload", 40_000_000, 2.0)
        self.assertEqual(metrics["mbps"], 100.0)
        self.assertEqual(metrics["mbpsSource"], "server-tcp")

    def test_iperf3_streams_udp_progress_and_quality(self):
        adapter = Iperf3Adapter()
        adapter._version = "3.21"
        adapter.probe = mock.Mock(
            return_value=ProbeResult(
                server=Server(provider="iperf3", name="Local"),
                latency=3.0,
                jitter=0.5,
                samples=[3.0],
                score=3.0,
            )
        )

        def stream(arguments, timeout, engine, callback):
            reverse = "-R" in arguments
            interval = {
                "event": "interval",
                "data": {
                    "sum": {
                        "end": 1.0,
                        "bits_per_second": (125_000_000 if reverse else 25_000_000),
                        "jitter_ms": 0.8 if reverse else 0.6,
                        "lost_percent": 1.5 if reverse else 1.0,
                    }
                },
            }
            final = {
                "event": "end",
                "data": {
                    "sum_received": {
                        "bits_per_second": (
                            120_000_000 if reverse else 24_000_000
                        ),
                        "jitter_ms": 0.8 if reverse else 0.6,
                        "lost_percent": 1.5 if reverse else 1.0,
                    }
                },
            }
            for event in (interval, final):
                callback(event)
            return [interval, final]

        progress = mock.Mock()
        server = Server(
            provider="iperf3",
            name="Lab iperf3",
            host="iperf.example.test",
            port=5201,
            protocol="udp",
            bandwidth=100,
            source="custom",
        )
        with mock.patch(
            "speedtest_core.providers.iperf3.stream_json_lines",
            side_effect=stream,
        ):
            result = adapter.run(server, Settings(test_duration=2), progress)
        self.assertEqual(result.download, 120.0)
        self.assertEqual(result.upload, 24.0)
        self.assertEqual(result.packet_loss, 1.5)
        self.assertEqual(result.packet_loss_method, "iperf3-udp")
        self.assertEqual(result.jitter, 0.7)
        self.assertEqual(result.jitter_method, "iperf3-udp")
        self.assertEqual(result.latency_method, "tcp-connect")
        progress.sample.assert_any_call("download", 125.0, 1.0, 50.0)
        progress.sample.assert_any_call("upload", 25.0, 1.0, 50.0)

    def test_iperf3_reports_streamed_error_messages(self):
        adapter = Iperf3Adapter()
        adapter._version = "3.21"
        server = Server(provider="iperf3", name="Local", host="iperf.example.test")
        message = "the server is busy running a test"
        for data in (message, {"error": message}):
            def stream(_arguments, _timeout, _engine, callback):
                callback({"event": "error", "data": data})

            with self.subTest(data=data), mock.patch(
                "speedtest_core.providers.iperf3.stream_json_lines", side_effect=stream
            ), self.assertRaisesRegex(ProviderUnavailableError, message):
                adapter._run_direction(server, Settings(), "upload")

    def test_iperf3_reads_standard_json_result_shape(self):
        self.assertEqual(
            Iperf3Adapter._result_sum(
                {
                    "end": {
                        "sum_received": {
                            "bits_per_second": 10_000_000,
                            "jitter_ms": 1.5,
                            "lost_percent": 2.5,
                        }
                    }
                }
            ),
            {
                "bits_per_second": 10_000_000,
                "jitter_ms": 1.5,
                "lost_percent": 2.5,
            },
        )

    def test_iperf3_accepts_bracketed_ipv6_and_embedded_port(self):
        server = Server(
            provider="iperf3",
            name="IPv6",
            host="[2001:db8::10]",
            port=5201,
        )
        self.assertEqual(
            Iperf3Adapter._host_and_port(server),
            ("2001:db8::10", 5201),
        )
        embedded = Server(
            provider="iperf3",
            name="Embedded port",
            host="iperf.example.test:5300",
        )
        self.assertEqual(
            Iperf3Adapter._host_and_port(embedded),
            ("iperf.example.test", 5300),
        )
        embedded_ipv6 = Server(
            provider="iperf3",
            name="Embedded IPv6 port",
            host="[2001:db8::10]:5300",
        )
        self.assertEqual(
            Iperf3Adapter._host_and_port(embedded_ipv6),
            ("2001:db8::10", 5300),
        )

    def test_iperf3_custom_hosts_have_distinct_selection_keys(self):
        first = Server(provider="iperf3", name="One", host="one.example.test", port=5201)
        second = Server(provider="iperf3", name="Two", host="two.example.test", port=5201)
        self.assertNotEqual(first.key, second.key)
        self.assertIn("one.example.test:5201", first.key)
        self.assertEqual(first.endpoint, "one.example.test:5201")

    def test_ookla_server_endpoint_is_preserved_for_api_and_result_display(self):
        server = OoklaAdapter._server_from_json(
            {
                "id": 63762,
                "name": "Metronet",
                "location": "Zionsville, IN",
                "country": "United States",
                "host": "speedtest.example.test",
                "port": 8080,
            }
        )
        self.assertEqual(server.endpoint, "speedtest.example.test:8080")
        payload = SpeedtestOrchestrator.server_to_ui(server)
        self.assertEqual(payload["host"], "speedtest.example.test")
        self.assertEqual(payload["port"], 8080)
        self.assertEqual(payload["endpoint"], "speedtest.example.test:8080")
        self.assertEqual(
            SpeedtestOrchestrator.server_to_config(server)["endpoint"],
            "speedtest.example.test:8080",
        )

    def test_librespeed_preserves_native_backend_paths(self):
        server = LibreSpeedAdapter._server_from_payload(
            {
                "id": 95,
                "name": "Native backend",
                "server": "//librespeed.example.test",
                "dlURL": "backend/garbage",
                "ulURL": "backend/empty",
                "pingURL": "backend/empty",
                "getIpURL": "backend/getIP",
            }
        )
        self.assertEqual(server.base_url, "https://librespeed.example.test")
        self.assertEqual(server.download_path, "backend/garbage")
        self.assertEqual(server.ip_path, "backend/getIP")

    def test_legacy_ookla_list_parser_reads_ids_and_locations(self):
        output = "\n".join(
            [
                "Retrieving speedtest.net configuration...",
                " 12345) Example Networks (London, United Kingdom) [42.7 km]",
                " 67890) Another Networks (Paris, France) [101.0 km]",
            ]
        )
        servers = OoklaAdapter._legacy_servers(output)
        self.assertEqual([server.server_id for server in servers], ["12345", "67890"])
        self.assertEqual(servers[0].name, "Example Networks")
        self.assertEqual(servers[0].location, "London")
        self.assertEqual(servers[0].country, "United Kingdom")

    def test_ookla_adapter_discovers_the_legacy_binary_name(self):
        with mock.patch.dict(os.environ, {}, clear=True), mock.patch(
            "speedtest_core.providers.ookla.shutil.which",
            side_effect=["", "/usr/local/bin/speedtest-cli"],
        ):
            adapter = OoklaAdapter()
        self.assertEqual(adapter.binary, "/usr/local/bin/speedtest-cli")

    def test_legacy_ookla_json_result_uses_the_common_result_format(self):
        adapter = OoklaAdapter()
        adapter._client_cache = {
            "id": "legacy",
            "version": "speedtest-cli 2.1.3",
            "official": False,
        }
        payload = {
            "timestamp": "2026-11-29T00:00:00Z",
            "client": {
                "ip": "192.0.2.10",
                "isp": "Example ISP",
                "internal_ip": "192.0.2.100",
            },
            "server": {
                "id": 12345,
                "sponsor": "Legacy Networks",
                "name": "London",
                "country": "United Kingdom",
                "host": "speed.example.test:8080",
                "url": "http://speed.example.test:8080/speedtest/upload.php",
                "d": 12.5,
                "latency": 9.0,
                "lat": 51.5074,
                "lon": -0.1278,
            },
            "ping": 10.5,
            "packetLoss": 0.4,
            "download": 100_000_000,
            "upload": 20_000_000,
            "bytes_sent": 5_000_000,
            "bytes_received": 25_000_000,
        }
        with mock.patch.object(
            adapter,
            "_command",
            return_value=mock.Mock(stdout=json.dumps(payload)),
        ) as command:
            result = adapter.run(
                Server(provider="ookla", name="Legacy", server_id="12345"),
                Settings(ookla_consent=True),
            )
        output = result.as_dict()
        self.assertEqual(command.call_args.args[0], ["--json", "--server", "12345"])
        self.assertEqual(output["download"], 100.0)
        self.assertEqual(output["upload"], 20.0)
        self.assertEqual(output["latency"], 10.5)
        self.assertIsNone(output["jitter"])
        self.assertEqual(output["jitterMethod"], "not-supplied")
        self.assertEqual(output["clientip"], "192.0.2.10")
        self.assertNotIn("internal_ip", output["client"])
        self.assertEqual(output["serverDetails"]["host"], "speed.example.test:8080")
        self.assertEqual(
            output["serverDetails"]["endpoint"],
            "http://speed.example.test:8080/speedtest/upload.php",
        )
        self.assertEqual(output["link"], "")

    def test_official_ookla_output_uses_bytes_per_second_and_normalizes_server(self):
        adapter = OoklaAdapter()
        adapter._client_cache = {
            "id": "official",
            "version": "Speedtest by Ookla 1.2.0",
            "official": True,
        }
        payload = {
            "timestamp": "2026-11-26T10:00:00Z",
            "interface": {
                "externalIp": "192.0.2.10",
                "name": "igc0",
                "isVpn": False,
            },
            "isp": "Example ISP",
            "server": {
                "id": 10,
                "name": "Example",
                "location": "London",
                "country": "GB",
                "host": "speed.example.test",
                "port": 8080,
            },
            "ping": {"latency": 12.5, "jitter": 1.25},
            "packetLoss": 1.5,
            "download": {"bandwidth": 12500000},
            "upload": {"bandwidth": 2500000},
            "result": {"url": "https://www.speedtest.net/result/example"},
        }
        completed = mock.Mock(stdout=json.dumps(payload))
        with mock.patch.object(adapter, "_command", return_value=completed):
            result = adapter.run(
                Server(provider="ookla", name="Old", server_id="10"),
                Settings(ookla_consent=True),
            )
        output = result.as_dict()
        self.assertEqual(output["download"], 100.0)
        self.assertEqual(output["upload"], 20.0)
        self.assertEqual(output["serverid"], 10)
        self.assertEqual(output["timestamp"], "2026-11-26T10:00:00Z")
        self.assertEqual(output["clientip"], "192.0.2.10")
        self.assertEqual(output["client"]["isp"], "Example ISP")
        self.assertEqual(output["serverDetails"]["id"], 10)
        self.assertEqual(output["serverDetails"]["endpoint"], "speed.example.test:8080")
        self.assertEqual(output["packetLoss"], 1.5)
        self.assertTrue(output["packetLossMeasured"])

    def test_official_ookla_does_not_invent_missing_or_invalid_jitter(self):
        adapter = OoklaAdapter()
        adapter._client_cache = {"id": "official", "official": True}
        payload = {
            "ping": {"latency": 4.0},
            "server": {"id": 10, "name": "Example", "host": "speed.example.test", "port": 8080},
            "download": {"bandwidth": 12500000},
            "upload": {"bandwidth": 2500000},
        }
        server = Server(provider="ookla", name="Example", server_id="10")
        for raw, expected, warning in [
            (None, None, False),
            (0, 0.0, False),
            ("invalid", None, True),
            (-1, None, True),
            (True, None, True),
        ]:
            with self.subTest(jitter=raw):
                payload["ping"]["jitter"] = raw
                with mock.patch.object(adapter, "_command", return_value=mock.Mock(
                    stdout=json.dumps(payload)
                )):
                    result = adapter.run(server, Settings(ookla_consent=True))
                self.assertEqual(result.jitter, expected)
                self.assertEqual(
                    result.jitter_method, "provider" if expected is not None else "not-supplied"
                )
                self.assertEqual(bool(result.warnings), warning)

    def test_official_ookla_live_jitter_is_optional(self):
        adapter = OoklaAdapter()
        server = Server(provider="ookla", name="Example")
        progress = mock.Mock()
        adapter._report_live_event({"type": "ping", "ping": {"latency": 4}}, server, progress)
        self.assertIsNone(progress.update.call_args.kwargs["jitter"])
        adapter._report_live_event(
            {"type": "ping", "ping": {"latency": 4, "jitter": 0}}, server, progress
        )
        self.assertEqual(progress.update.call_args.kwargs["jitter"], 0)

    def test_official_ookla_streams_live_latency_and_throughput(self):
        adapter = OoklaAdapter()
        adapter._client_cache = {
            "id": "official",
            "version": "Speedtest by Ookla 1.2.0",
            "official": True,
        }
        events = [
            {
                "type": "ping",
                "ping": {"latency": 4.2, "jitter": 0.5, "progress": 0.5},
            },
            {
                "type": "download",
                "download": {
                    "bandwidth": 12500000,
                    "elapsed": 1000,
                    "progress": 0.5,
                    "latency": {"iqm": 7.5},
                },
            },
            {
                "type": "upload",
                "upload": {
                    "bandwidth": 2500000,
                    "elapsed": 2000,
                    "progress": 0.75,
                    "latency": {"iqm": 8.5},
                },
            },
            {
                "type": "result",
                "timestamp": "2026-11-26T10:00:00Z",
                "interface": {"externalIp": "192.0.2.10"},
                "server": {"id": 10, "name": "Example", "location": "Test"},
                "ping": {"latency": 4.0, "jitter": 0.4},
                "download": {"bandwidth": 12500000},
                "upload": {"bandwidth": 2500000},
                "result": {},
            },
        ]
        process = mock.Mock()
        process.stdout = io.StringIO(
            "[2026-11-30 10:00:00] ignored diagnostics line\n"
            + "".join(json.dumps(event) + "\n" for event in events)
        )
        process.stderr = io.StringIO()
        process.args = ["speedtest"]
        process.wait.return_value = 0
        progress = mock.Mock()
        with mock.patch("speedtest_core.providers.ookla.subprocess.Popen", return_value=process) as popen:
            result = adapter.run(
                Server(provider="ookla", name="Example", server_id="10"),
                Settings(ookla_consent=True),
                progress,
            )
        self.assertEqual(result.download, 100.0)
        self.assertEqual(result.upload, 20.0)
        self.assertEqual(result.link, "")
        progress.sample.assert_any_call("download", 100.0, 1.0, 50.0)
        progress.sample.assert_any_call("upload", 20.0, 2.0, 75.0)
        phases = [call.args[0] for call in progress.update.call_args_list]
        self.assertIn("measuring-latency", phases)
        self.assertIn("measuring-download", phases)
        self.assertIn("measuring-upload", phases)
        arguments = popen.call_args.args[0]
        self.assertIn("jsonl", arguments)
        self.assertIn("--progress=yes", arguments)

    def test_official_ookla_stream_stops_child_when_progress_handling_fails(self):
        adapter = OoklaAdapter()
        process = mock.Mock()
        process.stdout = io.StringIO(
            json.dumps({"type": "ping", "ping": {"latency": 1, "progress": 1}}) + "\n"
        )
        process.stderr = io.StringIO()
        process.args = ["speedtest"]
        process.poll.return_value = None
        process.wait.return_value = 0
        with mock.patch(
            "speedtest_core.providers.ookla.subprocess.Popen",
            return_value=process,
        ), mock.patch.object(
            adapter,
            "_report_live_event",
            side_effect=RuntimeError("progress write failed"),
        ):
            with self.assertRaisesRegex(RuntimeError, "progress write failed"):
                adapter._stream_official_result(
                    ["-f", "jsonl"],
                    30,
                    Server(provider="ookla", name="Example"),
                    mock.Mock(),
                )
        process.kill.assert_called_once_with()

    def test_http_providers_probe_their_configured_ping_endpoints(self):
        settings = Settings(ping_samples=2)
        libre = Server(
            provider="librespeed",
            name="Libre",
            server_id="libre",
            base_url="https://libre.example.test",
            ping_path="backend/latency",
        )
        with mock.patch(
            "speedtest_core.providers.librespeed.measure_http_latency",
            return_value=(12.0, 1.0, [11.0, 13.0]),
        ) as probe:
            LibreSpeedAdapter().probe(libre, settings)
        probe.assert_called_once_with(
            "https://libre.example.test/backend/latency",
            2,
            settings.probe_timeout,
            True,
        )

        cloud = Server(
            provider="cloudflare",
            name="Cloud",
            server_id="edge",
            base_url="https://speed.example.test",
            ping_path="__down",
        )
        with mock.patch(
            "speedtest_core.providers.cloudflare.measure_http_latency",
            return_value=(8.0, 0.5, [7.5, 8.5]),
        ) as probe:
            CloudflareAdapter().probe(cloud, settings)
        self.assertEqual(probe.call_args.args[0], "https://speed.example.test/__down?bytes=0")

    def test_http_provider_jitter_requires_multiple_latency_samples(self):
        cases = [
            ("cloudflare", CloudflareAdapter(), ({"ip": "192.0.2.1"}, [])),
            ("librespeed", LibreSpeedAdapter(), ("192.0.2.1", {}, [])),
        ]
        for provider, adapter, client_info in cases:
            for samples in ([10.0], [10.0, 11.5]):
                with self.subTest(provider=provider, samples=samples):
                    server = Server(
                        provider=provider, name="Example", base_url="https://speed.example.test"
                    )
                    probe = ProbeResult(server=server, latency=10, jitter=1.5, samples=samples)
                    module = f"speedtest_core.providers.{provider}"
                    with mock.patch.object(adapter, "probe", return_value=probe), \
                        mock.patch.object(adapter, "_client_info", return_value=client_info), \
                        mock.patch(f"{module}.timed_download", return_value=(100.0, [])), \
                        mock.patch(f"{module}.timed_upload", return_value=(20.0, [])):
                        result = adapter.run(server, Settings())
                    self.assertEqual(result.jitter, 1.5 if len(samples) > 1 else None)
                    self.assertEqual(
                        result.jitter_method,
                        "http-probe-variation" if len(samples) > 1 else "not-supplied",
                    )

    def test_iperf3_tcp_jitter_requires_multiple_connection_samples(self):
        adapter = Iperf3Adapter()
        adapter._version = "3.21"
        server = Server(provider="iperf3", name="Example", host="iperf.example.test", protocol="tcp")
        payload = {"end": {"sum_received": {"bits_per_second": 10_000_000}}}
        for samples in ([10.0], [10.0, 11.5]):
            with self.subTest(samples=samples), \
                mock.patch.object(adapter, "probe", return_value=ProbeResult(
                    server=server, latency=10, jitter=1.5, samples=samples
                )), mock.patch.object(adapter, "_run_direction", return_value=payload):
                result = adapter.run(server, Settings())
            self.assertEqual(result.jitter, 1.5 if len(samples) > 1 else None)
            self.assertEqual(
                result.jitter_method,
                "tcp-connect-difference" if len(samples) > 1 else "not-supplied",
            )

    def test_librespeed_keeps_provider_supplied_client_geo_metadata(self):
        response = mock.MagicMock()
        response.__enter__.return_value.read.return_value = json.dumps(
            {
                "processedString": "203.0.113.8 - Example ISP, United States",
                "rawIspInfo": {
                    "ip": "203.0.113.8",
                    "city": "Atlanta",
                    "region": "Georgia",
                    "country": "US",
                    "loc": "33.7490,-84.3880",
                    "org": "AS64500 Example ISP",
                    "timezone": "America/New_York",
                },
            }
        ).encode()
        server = Server(
            provider="librespeed",
            name="Geo target",
            server_id="geo",
            base_url="https://speed.example.test",
            ip_path="backend/getIP.php",
        )
        with mock.patch(
            "speedtest_core.providers.librespeed.open_request",
            return_value=response,
        ):
            ip, metadata, warnings = LibreSpeedAdapter()._client_info(server, Settings())
        self.assertEqual(ip, "203.0.113.8")
        self.assertEqual(metadata["loc"], "33.7490,-84.3880")
        self.assertEqual(metadata["org"], "AS64500 Example ISP")
        self.assertEqual(warnings, [])

    def test_librespeed_uses_client_ip_from_raw_provider_metadata(self):
        response = mock.MagicMock()
        response.__enter__.return_value.read.return_value = json.dumps({
            "rawIspInfo": {
                "ip": "203.0.113.8",
                "city": "Example City",
                "asn": {"asn": "AS64500", "name": "Example ISP"},
            }
        }).encode()
        server = Server(
            provider="librespeed", name="Geo target", base_url="https://speed.example.test",
            ip_path="backend/getIP.php",
        )
        with mock.patch("speedtest_core.providers.librespeed.open_request", return_value=response):
            ip, metadata, warnings = LibreSpeedAdapter()._client_info(server, Settings())
        self.assertEqual(ip, "203.0.113.8")
        self.assertEqual(metadata["asn"]["name"], "Example ISP")
        self.assertEqual(warnings, [])

    def test_cloudflare_keeps_edge_trace_metadata(self):
        response = mock.MagicMock()
        response.__enter__.return_value.read.return_value = (
            b"ip=198.51.100.4\nloc=US\ncolo=ATL\ntls=TLSv1.3\n"
        )
        server = Server(
            provider="cloudflare",
            name="Edge",
            server_id="edge",
            base_url="https://speed.example.test",
        )
        with mock.patch(
            "speedtest_core.providers.cloudflare.open_request",
            return_value=response,
        ):
            metadata, warnings = CloudflareAdapter._client_info(server, Settings())
        self.assertEqual(metadata["colo"], "ATL")
        self.assertEqual(metadata["loc"], "US")
        self.assertEqual(warnings, [])

    def test_cloudflare_reports_no_packet_loss_from_http_only_standard(self):
        adapter = CloudflareAdapter()
        server = Server(
            provider="cloudflare",
            name="Automatic global edge",
            server_id="edge",
            base_url="https://speed.example.test",
            download_path="__down",
            upload_path="__up",
            ping_path="__down",
        )
        with mock.patch.object(adapter, "probe", return_value=ProbeResult(
                server=server,
                latency=20.0,
                jitter=1.0,
                samples=[19, 20, 21],
                score=20.25,
            )), \
            mock.patch.object(adapter, "_client_info", return_value=({"ip": "198.51.100.9"}, [])), \
            mock.patch(
                "speedtest_core.providers.cloudflare.timed_download",
                return_value=(500.0, []),
            ), \
            mock.patch(
                "speedtest_core.providers.cloudflare.timed_upload",
                return_value=(100.0, []),
            ):
            result = adapter.run(server, Settings())
        self.assertIsNone(result.packet_loss)
        self.assertEqual(result.packet_loss_method, "")
        self.assertNotIn("packetLossProbe", result.network_metadata)


class HttpTransferTests(unittest.TestCase):
    def test_public_transport_rejects_redirects_and_private_destinations(self):
        request = mock.Mock(full_url="https://speed.example.test/")
        with self.assertRaises(Exception):
            speedtest_http.NoRedirectHandler().redirect_request(
                request, mock.Mock(), 302, "Found", {}, "https://other.example.test/"
            )
        with mock.patch.object(
            speedtest_http.socket,
            "getaddrinfo",
            return_value=[(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 443))],
        ):
            with self.assertRaisesRegex(ValueError, "non-global"):
                speedtest_http.public_destination("https://speed.example.test")

    def test_public_https_transport_preserves_sni_and_verifies_certificates(self):
        connection = speedtest_http.PinnedHTTPSConnection(
            "speed.example.test",
            "192.0.2.1",
            context=mock.Mock(),
        )
        raw_socket = mock.Mock()
        connection._context = mock.Mock()
        connection._tunnel_host = None
        with mock.patch.object(
            speedtest_http.socket, "create_connection", return_value=raw_socket
        ) as create:
            connection.connect()
        create.assert_called_once_with(
            ("192.0.2.1", 443), connection.timeout, connection.source_address
        )
        connection._context.wrap_socket.assert_called_once_with(
            raw_socket, server_hostname="speed.example.test"
        )

    def test_measurement_endpoints_are_relative_to_the_target(self):
        base = "https://example.test/entry"
        self.assertEqual(
            speedtest_http.endpoint(base, "/backend/empty.php?p=1"),
            "https://example.test/entry/backend/empty.php?p=1",
        )
        for path in ("//other.example.test/ping", "https://other.example.test/ping", "/other:ping"):
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "must be relative"):
                speedtest_http.endpoint(base, path)

    def test_measurement_transport_never_dispatches_to_the_local_file_handler(self):
        with mock.patch("urllib.request.FileHandler.file_open") as file_open:
            with self.assertRaises(URLError):
                speedtest_http.open_request("file://example.invalid/unused", 1)
            file_open.assert_not_called()

    def test_upload_completes_on_slow_links_and_ramps_up_on_fast_links(self):
        for rate, overhead, minimum_rate in (
            (0.08, 0.02, 0.072),
            (150.0, 0.02, 105.0),
            (150.0, 1.2, 3.0),
        ):
            with self.subTest(megabits_per_second=rate, request_overhead=overhead):
                elapsed = 0.0
                sizes = []

                def upload(_url, timeout, data, method):
                    nonlocal elapsed
                    sizes.append(len(data))
                    request_time = overhead + len(data) * 8 / (rate * 1_000_000)
                    if request_time > timeout:
                        elapsed += timeout
                        raise TimeoutError("simulated POST timed out")
                    elapsed += request_time
                    return io.BytesIO(b"ok")

                with mock.patch.object(
                    speedtest_http, "time", SimpleNamespace(perf_counter=lambda: elapsed)
                ), mock.patch.object(speedtest_http, "open_request", side_effect=upload):
                    measured, warnings = speedtest_http.timed_upload(
                        lambda _stream: "https://example.test/upload", 8, 1, 3
                    )

                self.assertEqual(warnings, [])
                self.assertGreaterEqual(measured, minimum_rate)
                self.assertLessEqual(measured, rate)
                self.assertGreater(max(sizes), sizes[0])


class FakeAdapter:
    def __init__(self, provider, latencies, runs, discovered=None):
        self.provider = provider
        self.latencies = latencies
        self.runs = runs
        self.probed = []
        self.discovered = discovered or []

    def status(self, settings):
        return {
            "id": self.provider,
            "label": self.provider.title(),
            "enabled": settings.providers[self.provider],
            "available": True,
            "client": "fake",
            "message": "fake",
            "supportsCustomServers": True,
        }

    def discover(self, settings):
        return self.discovered

    def probe(self, server, settings, progress=None):
        self.probed.append(server.server_id)
        latency = self.latencies[server.server_id]
        jitter = 1.0
        return ProbeResult(
            server=server,
            latency=latency,
            jitter=jitter,
            samples=[latency - 1, latency, latency + 1],
            score=latency + 0.25,
        )

    def run(self, server, settings, progress=None):
        self.runs.append((self.provider, server.server_id))
        if progress is not None:
            progress.sample("download", 100.0, 0.5, 50.0)
        return SpeedResult(
            provider=self.provider,
            timestamp="2026-11-26T00:00:00+00:00",
            client_ip="192.0.2.1",
            server=server,
            latency=self.latencies[server.server_id],
            jitter=1.0,
            download=100.0,
            upload=20.0,
        )


class SelectionHistoryTests(unittest.TestCase):
    def test_unreadable_history_is_reported_without_blocking_live_selection(self):
        orchestrator = SpeedtestOrchestrator(Settings(), {})
        with mock.patch("speedtest_core.orchestrator.read_log", side_effect=csv.Error("invalid CSV")):
            providers, targets, warning = orchestrator._history_snapshot()
        self.assertEqual((providers, targets), ({}, {}))
        self.assertIn("Historical ranking is unavailable", warning)

    def test_history_keeps_directions_separate_and_excludes_udp(self):
        def row(provider, server_id, download, upload, protocol="TCP"):
            return [
                "2026-11-30T00:00:00+00:00", "", server_id, "Target", "",
                download, upload, "5", "", provider, "", "", "",
                json.dumps({"network": {"protocol": protocol}}),
            ]

        rows = [
            row("ndt7", "mlab", "1900", "0"),
            row("ndt7", "mlab", "", "10"),
            row("ndt7", "mlab", "100", ""),
            row("ndt7", "mlab", "nan", "100"),
            row("iperf3", "server", "9000", "9000", "UDP"),
            row("iperf3", "server", "500", "50", "TCP"),
        ]
        orchestrator = SpeedtestOrchestrator(Settings(), {})
        with mock.patch("speedtest_core.orchestrator.read_log", return_value=rows):
            providers, targets, warning = orchestrator._history_snapshot()

        mlab = providers["ndt7"]
        self.assertEqual(mlab["download"], 1000)
        self.assertEqual(mlab["upload"], 5)
        self.assertEqual(mlab["throughput"], 0)
        self.assertEqual((mlab["runs"], mlab["downloadRuns"], mlab["uploadRuns"]), (3, 2, 2))
        self.assertEqual(targets[("ndt7", "mlab")], mlab)
        self.assertEqual(providers["iperf3"]["download"], 500)
        self.assertEqual(providers["iperf3"]["upload"], 50)
        self.assertIn("invalid historical measurements", warning)


class SelectionTests(unittest.TestCase):
    def setUp(self):
        history = mock.patch.object(
            SpeedtestOrchestrator,
            "_history_snapshot",
            return_value=({}, {}, ""),
        )
        history.start()
        self.addCleanup(history.stop)

    def configured_settings(self):
        return Settings(
            default_provider="cloudflare",
            selection_mode="adaptive",
            providers={
                "cloudflare": True,
                "librespeed": True,
                "ookla": True,
                "ndt7": False,
                "iperf3": False,
            },
            ookla_consent=True,
            servers=[
                Server(
                    provider="ookla",
                    name="Ookla custom",
                    server_id="100",
                    uuid="ookla-uuid",
                    source="custom",
                ),
                Server(
                    provider="librespeed",
                    name="Libre custom",
                    server_id="libre",
                    uuid="libre-uuid",
                    base_url="https://speed.example.test",
                    source="custom",
                ),
                Server(
                    provider="cloudflare",
                    name="Cloudflare edge",
                    server_id="edge",
                    uuid="cloudflare-uuid",
                    base_url="https://speed.cloudflare.com",
                    source="custom",
                ),
            ],
            ping_samples=3,
            probe_workers=3,
        )

    def test_iperf_server_list_requires_an_enabled_available_target(self):
        settings = Settings(providers={"iperf3": True}, auto_refresh=False)
        orchestrator = SpeedtestOrchestrator(settings, {"iperf3": FakeAdapter("iperf3", {}, [])})
        self.assertEqual(orchestrator.list_servers("all"), [])
        target = Server(
            provider="iperf3", name="Example", uuid="server-1",
            host="example.test", source="custom", enabled=False,
        )
        settings.servers = [target]
        self.assertEqual(orchestrator.list_servers("all"), [])
        target.enabled = True
        target.available = False
        self.assertEqual(orchestrator.list_servers("all"), [])
        target.available = True
        servers = orchestrator.list_servers("all")
        self.assertEqual(len(servers), 1)
        self.assertEqual(servers[0]["uuid"], "server-1")
        self.assertTrue(servers[0]["enabled"])
        self.assertTrue(servers[0]["available"])
        settings.providers["iperf3"] = False
        self.assertEqual(orchestrator.list_servers("all"), [])

    def test_auto_chooses_lowest_median_latency_across_providers(self):
        runs = []
        adapters = {
            "ookla": FakeAdapter("ookla", {"100": 40.0}, runs),
            "librespeed": FakeAdapter("librespeed", {"libre": 10.0}, runs),
            "cloudflare": FakeAdapter("cloudflare", {"edge": 20.0}, runs),
        }
        orchestrator = SpeedtestOrchestrator(self.configured_settings(), adapters)
        result = orchestrator.run("auto", "auto")
        self.assertEqual(result["provider"], "librespeed")
        self.assertEqual(runs, [("librespeed", "libre")])
        self.assertEqual(result["selection"]["method"], "adaptive-provider-ranking")
        self.assertEqual(len(result["selection"]["probes"]), 3)

    def test_adaptive_ignores_the_default_network_in_close_calls(self):
        runs = []
        adapters = {
            "ookla": FakeAdapter("ookla", {"100": 40.0}, runs),
            "librespeed": FakeAdapter("librespeed", {"libre": 10.0}, runs),
            "cloudflare": FakeAdapter("cloudflare", {"edge": 12.0}, runs),
        }
        orchestrator = SpeedtestOrchestrator(
            self.configured_settings(),
            adapters,
        )
        with mock.patch.object(
            orchestrator,
            "_history_snapshot",
            return_value=({}, {}, ""),
        ):
            server, selection, probes = orchestrator.select_best("auto")
        self.assertEqual(server.provider, "librespeed")
        self.assertEqual(selection["mode"], "adaptive")
        self.assertNotIn("providerPreference", selection["selectionFactors"]["weights"])
        self.assertEqual(probes[0].server.provider, "librespeed")

    def test_default_network_first_tries_ookla_before_other_networks(self):
        settings = self.configured_settings()
        settings.default_provider = "ookla"
        settings.selection_mode = "preferred"
        runs = []
        adapters = {
            "ookla": FakeAdapter("ookla", {"100": 40.0}, runs),
            "cloudflare": FakeAdapter("cloudflare", {"edge": 20.0}, runs),
            "librespeed": FakeAdapter("librespeed", {"libre": 10.0}, runs),
        }
        result = SpeedtestOrchestrator(settings, adapters).run()
        self.assertEqual(runs, [("ookla", "100")])
        self.assertEqual(result["selection"]["method"], "default-network-first")
        self.assertEqual(result["selection"]["probes"][0]["provider"], "ookla")

    def test_default_network_first_skips_unconsented_ookla(self):
        settings = self.configured_settings()
        settings.default_provider = "ookla"
        settings.selection_mode = "preferred"
        settings.ookla_consent = False
        runs = []
        ookla = OoklaAdapter()
        ookla._client_cache = {"id": "official", "version": "1.2.0.84", "official": True}
        adapters = {
            "ookla": ookla,
            "cloudflare": FakeAdapter("cloudflare", {"edge": 20.0}, runs),
            "librespeed": FakeAdapter("librespeed", {"libre": 10.0}, runs),
        }
        with mock.patch.object(ookla, "_command") as command:
            SpeedtestOrchestrator(settings, adapters).run()
        command.assert_not_called()
        self.assertEqual(runs, [("cloudflare", "edge")])

    def test_default_network_first_can_try_a_permitted_ookla_id_without_a_probe(self):
        settings = self.configured_settings()
        settings.default_provider = "ookla"
        settings.selection_mode = "preferred"
        runs = []

        class NoEndpointAdapter(FakeAdapter):
            def probe(self, server, settings, progress=None):
                return ProbeResult(server, error="No endpoint for a preflight")

            def run(self, server, settings, progress=None):
                runs.append((self.provider, server.server_id))
                raise ProviderUnavailableError("Test transfer failed")

        adapters = {
            "ookla": NoEndpointAdapter("ookla", {"100": 40.0}, runs),
            "cloudflare": FakeAdapter("cloudflare", {"edge": 20.0}, runs),
            "librespeed": FakeAdapter("librespeed", {"libre": 10.0}, runs),
        }
        result = SpeedtestOrchestrator(settings, adapters).run()
        self.assertEqual(runs, [("ookla", "100"), ("cloudflare", "edge")])
        self.assertEqual(result["selection"]["initialTarget"]["provider"], "ookla")
        self.assertEqual(result["selection"]["latency"], 20.0)

    def test_adaptive_selection_can_override_cloudflare_with_history(self):
        runs = []
        adapters = {
            "ookla": FakeAdapter("ookla", {"100": 40.0}, runs),
            "librespeed": FakeAdapter("librespeed", {"libre": 10.0}, runs),
            "cloudflare": FakeAdapter("cloudflare", {"edge": 9.0}, runs),
        }
        orchestrator = SpeedtestOrchestrator(
            self.configured_settings(),
            adapters,
        )
        history = {
            "cloudflare": {
                "throughput": 25.0,
                "download": 25.0,
                "upload": 25.0,
                "downloadRuns": 5,
                "uploadRuns": 5,
                "runs": 5,
                "timestamp": "2026-11-29",
            },
            "librespeed": {
                "throughput": 900.0,
                "download": 900.0,
                "upload": 900.0,
                "downloadRuns": 5,
                "uploadRuns": 5,
                "runs": 5,
                "timestamp": "2026-11-29",
            },
            "ookla": {
                "throughput": 400.0,
                "download": 400.0,
                "upload": 400.0,
                "downloadRuns": 5,
                "uploadRuns": 5,
                "runs": 5,
                "timestamp": "2026-11-29",
            },
        }
        with mock.patch.object(
            orchestrator,
            "_history_snapshot",
            return_value=(history, {}, ""),
        ):
            server, selection, _ = orchestrator.select_best("auto")
        self.assertEqual(server.provider, "librespeed")
        self.assertEqual(selection["selectionFactors"]["historyRuns"], 5)

    def test_adaptive_history_excludes_disabled_providers(self):
        settings = self.configured_settings()
        settings.providers["ookla"] = False
        adapters = {
            "cloudflare": FakeAdapter("cloudflare", {"edge": 11.0}, []),
            "librespeed": FakeAdapter("librespeed", {"libre": 10.0}, []),
        }
        orchestrator = SpeedtestOrchestrator(settings, adapters)
        history = {
            "cloudflare": {
                "throughput": 100.0,
                "download": 100.0,
                "upload": 100.0,
                "downloadRuns": 5,
                "uploadRuns": 5,
                "runs": 5,
                "timestamp": "2026-11-29",
            },
            "librespeed": {
                "throughput": 200.0,
                "download": 200.0,
                "upload": 200.0,
                "downloadRuns": 5,
                "uploadRuns": 5,
                "runs": 5,
                "timestamp": "2026-11-29",
            },
            "ookla": {
                "throughput": 1000.0,
                "download": 1000.0,
                "upload": 1000.0,
                "downloadRuns": 5,
                "uploadRuns": 5,
                "runs": 5,
                "timestamp": "2026-11-29",
            },
        }
        with mock.patch.object(
            orchestrator,
            "_history_snapshot",
            return_value=(history, {}, ""),
        ):
            server, selection, _ = orchestrator.select_best("auto")
        self.assertEqual(server.provider, "librespeed")
        self.assertEqual(selection["selectionFactors"]["historyRisk"], 0)

    def test_adaptive_does_not_reward_the_only_provider_with_history(self):
        orchestrator = SpeedtestOrchestrator(self.configured_settings(), {})
        mlab = ProbeResult(
            Server(provider="ndt7", name="M-Lab", server_id="mlab"),
            latency=4.72, jitter=0.68, samples=[4.0, 4.72, 5.0], score=4.89,
        )
        ookla = ProbeResult(
            Server(provider="ookla", name="Ookla", server_id="ookla"),
            latency=2.09, jitter=0.43, samples=[1.8, 2.09, 2.3], score=2.2,
        )
        outlier = ProbeResult(
            Server(provider="librespeed", name="Slow", server_id="slow"),
            latency=692.7, jitter=109.19, samples=[500, 692.7, 800], score=720,
        )
        history = {
            "ndt7": {
                "download": 1766.4, "upload": 15.2, "throughput": 162.05,
                "runs": 2, "downloadRuns": 2, "uploadRuns": 2,
            },
        }
        with mock.patch.object(orchestrator, "_history_snapshot", return_value=(history, {}, "")):
            ranked = orchestrator._rank_probes([mlab, ookla, outlier])
        self.assertIs(ranked[0], ookla)
        self.assertEqual(mlab.selection_factors["historyUploadMbps"], 15.2)
        self.assertEqual(mlab.selection_factors["historySource"], "provider")
        self.assertIsNone(ookla.selection_factors["historyUploadMbps"])
        self.assertEqual(ookla.selection_factors["historySource"], "none")

    def test_adaptive_scores_download_and_upload_independently(self):
        orchestrator = SpeedtestOrchestrator(self.configured_settings(), {})
        slow_upload = ProbeResult(
            Server(provider="ndt7", name="M-Lab", server_id="mlab"),
            latency=5, jitter=1, samples=[4, 5, 6], score=5.25,
        )
        balanced = ProbeResult(
            Server(provider="ookla", name="Ookla", server_id="ookla"),
            latency=5, jitter=1, samples=[4, 5, 6], score=5.25,
        )
        history = {
            "ndt7": {
                "download": 1900, "upload": 0, "throughput": 0,
                "runs": 5, "downloadRuns": 5, "uploadRuns": 5,
            },
            "ookla": {
                "download": 1900, "upload": 950, "throughput": 1343.5,
                "runs": 5, "downloadRuns": 5, "uploadRuns": 5,
            },
        }
        with mock.patch.object(orchestrator, "_history_snapshot", return_value=(history, {}, "")):
            ranked = orchestrator._rank_probes([slow_upload, balanced])
        self.assertIs(ranked[0], balanced)
        self.assertEqual(slow_upload.selection_factors["historyDownloadRisk"], 0)
        self.assertEqual(slow_upload.selection_factors["historyUploadRisk"], 1)
        self.assertAlmostEqual(slow_upload.selection_score - balanced.selection_score, 0.125)

    def test_target_history_is_not_filled_with_another_target_upload(self):
        orchestrator = SpeedtestOrchestrator(self.configured_settings(), {})
        probe = ProbeResult(
            Server(provider="librespeed", name="Target", server_id="target"),
            latency=5, jitter=1, samples=[4, 5, 6], score=5.25,
        )
        provider_history = {
            "librespeed": {
                "download": 900, "upload": 500, "throughput": 670,
                "runs": 5, "downloadRuns": 5, "uploadRuns": 5,
            },
        }
        target_history = {
            ("librespeed", "target"): {
                "download": 100, "upload": None, "throughput": None,
                "runs": 2, "downloadRuns": 2, "uploadRuns": 0,
            },
        }
        with mock.patch.object(
            orchestrator, "_history_snapshot", return_value=(provider_history, target_history, "")
        ):
            orchestrator._rank_probes([probe])
        self.assertEqual(probe.selection_factors["historySource"], "target")
        self.assertEqual(probe.selection_factors["historyDownloadMbps"], 100)
        self.assertIsNone(probe.selection_factors["historyUploadMbps"])
        self.assertEqual(probe.selection_factors["historyUploadConfidence"], 0)

    def test_extreme_probe_does_not_erase_normal_latency_differences(self):
        orchestrator = SpeedtestOrchestrator(self.configured_settings(), {})

        def probe(name, latency):
            return ProbeResult(
                Server(provider="librespeed", name=name, server_id=name),
                latency=latency, jitter=1, samples=[latency, latency, latency],
                score=latency + 0.25,
            )

        first, second = probe("first", 2), probe("second", 4)
        orchestrator._rank_probes([first, second])
        original_difference = second.selection_score - first.selection_score
        outlier = probe("outlier", 700)
        orchestrator._rank_probes([first, second, outlier])
        self.assertGreater(second.selection_score - first.selection_score, 0.09)
        self.assertAlmostEqual(second.selection_score - first.selection_score, original_difference, delta=0.02)
        self.assertGreater(outlier.selection_score, second.selection_score)

    def test_udp_target_does_not_inherit_tcp_throughput_history(self):
        orchestrator = SpeedtestOrchestrator(self.configured_settings(), {})
        probe = ProbeResult(
            Server(provider="iperf3", name="UDP", server_id="one", protocol="udp"),
            latency=5, jitter=1, samples=[4, 5, 6], score=5.25,
        )
        history = {
            "iperf3": {
                "download": 1000, "upload": 500, "throughput": 707,
                "runs": 5, "downloadRuns": 5, "uploadRuns": 5,
            },
        }
        with mock.patch.object(orchestrator, "_history_snapshot", return_value=(history, {}, "")):
            orchestrator._rank_probes([probe])
        self.assertEqual(probe.selection_factors["historySource"], "none")
        self.assertIsNone(probe.selection_factors["historyDownloadMbps"])

    def test_latency_mode_does_not_read_history(self):
        settings = self.configured_settings()
        settings.selection_mode = "latency"
        settings.providers["ookla"] = False
        adapters = {
            "cloudflare": FakeAdapter("cloudflare", {"edge": 20.0}, []),
            "librespeed": FakeAdapter("librespeed", {"libre": 10.0}, []),
        }
        orchestrator = SpeedtestOrchestrator(settings, adapters)
        with mock.patch.object(
            orchestrator,
            "_history_snapshot",
            side_effect=AssertionError("latency mode must not read history"),
        ):
            server, selection, _ = orchestrator.select_best("auto")
        self.assertEqual(server.provider, "librespeed")
        self.assertEqual(selection["method"], "lowest-live-latency")

    def test_disabled_provider_is_not_probed(self):
        settings = self.configured_settings()
        settings.providers["librespeed"] = False
        runs = []
        adapters = {
            "ookla": FakeAdapter("ookla", {"100": 40.0}, runs),
            "librespeed": FakeAdapter("librespeed", {"libre": 1.0}, runs),
            "cloudflare": FakeAdapter("cloudflare", {"edge": 20.0}, runs),
        }
        orchestrator = SpeedtestOrchestrator(settings, adapters)
        result = orchestrator.run("auto", "auto")
        self.assertEqual(result["provider"], "cloudflare")
        self.assertEqual(adapters["librespeed"].probed, [])

    def test_stale_refresh_preserves_disabled_public_server(self):
        disabled = Server(
            provider="librespeed",
            name="Disabled public",
            server_id="disabled",
            base_url="https://disabled.example.test",
            source="public",
            enabled=False,
        )
        enabled = Server(
            provider="librespeed",
            name="New public",
            server_id="new",
            base_url="https://new.example.test",
            source="public",
        )
        moved_disabled = Server(
            provider="librespeed",
            name="Moved disabled public",
            server_id="disabled",
            base_url="https://moved.example.test",
            source="public",
        )
        settings = Settings(
            providers={"ookla": False, "librespeed": True, "cloudflare": False},
            servers=[disabled],
            last_refresh=0,
        )
        adapter = FakeAdapter(
            "librespeed",
            {"new": 12.0},
            [],
            [moved_disabled, enabled],
        )
        orchestrator = SpeedtestOrchestrator(settings, {"librespeed": adapter})
        servers = orchestrator.servers_for_provider("librespeed")[0]
        self.assertEqual([server.server_id for server in servers], ["new"])

    def test_ndt7_automatic_selection_uses_current_recommendations_and_inclusion_choices(self):
        def server(server_id, **kwargs):
            return Server(
                provider="ndt7", name="M-Lab", server_id=server_id,
                host=f"{server_id}.example.test", base_url=f"https://{server_id}.example.test",
                source="public", **kwargs,
            )

        old = server("old", uuid="old-uuid")
        returned = server("returned", uuid="returned-uuid", available=False)
        excluded = server("excluded", uuid="excluded-uuid", enabled=False, available=False)
        settings = Settings(
            providers={"ndt7": True}, ndt7_consent=True, auto_refresh=False,
            servers=[old, returned, excluded],
        )
        adapter = FakeAdapter(
            "ndt7", {"old": 1, "returned": 5, "excluded": 1, "new": 8}, [],
            [server("returned"), server("excluded"), server("new")],
        )
        orchestrator = SpeedtestOrchestrator(settings, {"ndt7": adapter})
        with mock.patch.object(adapter, "discover", wraps=adapter.discover) as discover:
            cached, _ = orchestrator.servers_for_provider("ndt7")
            self.assertEqual([item.server_id for item in cached], ["old"])
            discover.assert_not_called()
            chosen, selection, probes = orchestrator.select_best("auto")
            discover.assert_called_once()
        self.assertEqual(chosen.server_id, "returned")
        self.assertEqual(chosen.uuid, "returned-uuid")
        self.assertEqual(set(adapter.probed), {"returned", "new"})
        self.assertEqual({probe.server.server_id for probe in probes}, {"returned", "new"})
        self.assertEqual(selection["serverUuid"], "returned-uuid")
        self.assertFalse(returned.available)
        self.assertFalse(excluded.enabled)

    def test_ndt7_listing_does_not_discover_without_saved_targets_when_auto_check_is_off(self):
        target = Server(
            provider="ndt7", name="Current", server_id="current.example.test",
            host="current.example.test", base_url="https://current.example.test",
            source="public",
        )
        settings = Settings(
            providers={"ndt7": True}, ndt7_consent=True, auto_refresh=False, servers=[]
        )
        adapter = FakeAdapter("ndt7", {"current.example.test": 5}, [], [target])
        orchestrator = SpeedtestOrchestrator(settings, {"ndt7": adapter})
        with mock.patch.object(adapter, "discover", wraps=adapter.discover) as discover:
            self.assertEqual(orchestrator.list_servers("all"), [])
            discover.assert_not_called()
            chosen, _, _ = orchestrator.select_best("ndt7")
            self.assertEqual(chosen.server_id, "current.example.test")
            discover.assert_called_once()

    def test_ndt7_automatic_run_uses_the_selected_locate_snapshot_without_leaking_tokens(self):
        adapter = Ndt7Adapter()
        settings = Settings(
            providers={"ndt7": True}, ndt7_consent=True, auto_refresh=False,
            servers=[Server(
                provider="ndt7", name="Old", server_id="old.example.test",
                host="old.example.test", base_url="https://old.example.test",
                uuid="old-uuid", source="public",
            )],
        )
        payload = {"results": [{
            "hostname": "current.example.test",
            "urls": {
                "wss:///ndt/v7/download": "wss://current.example.test/download?access_token=example",
                "wss:///ndt/v7/upload": "wss://current.example.test/upload?access_token=example",
            },
        }]}

        def probe(server, _settings, _progress=None):
            return ProbeResult(
                server=server, latency=5, jitter=1, samples=[4, 5, 6], score=5.25
            )

        def transfer(server, current_settings, direction, _progress=None):
            url = adapter._service_url(current_settings, server.host, direction)
            self.assertIn(f"/{direction}?access_token=example", url)
            return {
                "mbps": 100 if direction == "download" else 20,
                "minRtt": 5, "retransmissionPercent": None,
                "clientIp": "", "serverIp": "", "uuid": "",
            }

        with mock.patch(
            "speedtest_core.providers.ndt7.fetch_json", return_value=payload
        ) as fetch, mock.patch.object(adapter, "probe", side_effect=probe), mock.patch.object(
            adapter, "_run_direction", side_effect=transfer
        ), mock.patch("speedtest_core.orchestrator.measurement_route", return_value={}):
            result = SpeedtestOrchestrator(settings, {"ndt7": adapter}).run("ndt7", "auto")
        self.assertEqual(fetch.call_count, 1)
        self.assertEqual(result["serverid"], "current.example.test")
        self.assertEqual((result["download"], result["upload"]), (100, 20))
        self.assertNotIn("access_token", json.dumps(result))

    def test_ndt7_lookup_failure_is_reported_when_other_providers_are_used(self):
        class FailingLocateAdapter(FakeAdapter):
            def discover(self, settings):
                raise ProviderUnavailableError("M-Lab Locate is temporarily unavailable")

        cached = Server(
            provider="ndt7", name="Old", server_id="old", host="old.example.test",
            base_url="https://old.example.test", source="public",
        )
        edge = Server(
            provider="cloudflare", name="Edge", server_id="edge",
            base_url="https://edge.example.test", source="custom",
        )
        settings = Settings(
            providers={"ndt7": True, "cloudflare": True}, ndt7_consent=True,
            auto_refresh=False, servers=[cached, edge],
        )
        ndt = FailingLocateAdapter("ndt7", {"old": 1}, [])
        cloud = FakeAdapter("cloudflare", {"edge": 10}, [])
        result = SpeedtestOrchestrator(settings, {"ndt7": ndt, "cloudflare": cloud}).run()
        self.assertEqual(result["provider"], "cloudflare")
        self.assertEqual(ndt.probed, [])
        self.assertTrue(any("Locate is temporarily unavailable" in item for item in result["warnings"]))
        self.assertEqual(result["selection"]["warnings"], result["warnings"])

        settings.providers["cloudflare"] = False
        with self.assertRaisesRegex(ProviderUnavailableError, "Locate is temporarily unavailable"):
            SpeedtestOrchestrator(settings, {"ndt7": ndt, "cloudflare": cloud}).run()

    def test_ndt7_automatic_selection_reports_partially_invalid_recommendations(self):
        valid = Server(
            provider="ndt7", name="Current", server_id="valid",
            host="valid.example.test", base_url="https://valid.example.test",
        )
        invalid = Server(
            provider="ndt7", name="Invalid", server_id="invalid", base_url="file:///tmp/target"
        )
        settings = Settings(providers={"ndt7": True}, ndt7_consent=True, auto_refresh=False)
        adapter = FakeAdapter("ndt7", {"valid": 5}, [], [valid, invalid])
        chosen, selection, _ = SpeedtestOrchestrator(
            settings, {"ndt7": adapter}
        ).select_best("ndt7")
        self.assertEqual(chosen.server_id, "valid")
        self.assertTrue(any("omitted 1 invalid" in message for message in selection["warnings"]))

    def test_auto_specific_target_rejects_an_unavailable_saved_server(self):
        target = Server(
            provider="librespeed", name="Old", server_id="old", uuid="old-uuid",
            base_url="https://old.example.test", source="public", available=False,
        )
        settings = Settings(providers={"librespeed": True}, auto_refresh=False, servers=[target])
        adapter = FakeAdapter("librespeed", {"old": 1}, [])
        with self.assertRaises(ServerNotFoundError):
            SpeedtestOrchestrator(settings, {"librespeed": adapter}).run("auto", "old-uuid")
        self.assertEqual(adapter.probed, [])

    def test_stale_catalog_refresh_does_not_restore_an_unavailable_custom_target(self):
        custom = Server(
            provider="librespeed", name="Unavailable custom", server_id="custom",
            base_url="https://custom.example.test", source="custom", available=False,
        )
        public = Server(
            provider="librespeed", name="Public", server_id="public",
            base_url="https://public.example.test", source="public",
        )
        settings = Settings(
            providers={"librespeed": True}, auto_refresh=True, last_refresh=0,
            servers=[custom, public],
        )
        adapter = FakeAdapter("librespeed", {}, [], [public])
        servers, _ = SpeedtestOrchestrator(
            settings, {"librespeed": adapter}
        ).servers_for_provider("librespeed")
        self.assertEqual([server.server_id for server in servers], ["public"])

    def test_unavailable_public_target_is_not_selectable(self):
        target = Server(
            provider="librespeed",
            name="Offline public",
            server_id="offline",
            base_url="https://offline.example.test",
            source="public",
            enabled=True,
            available=False,
        )
        settings = Settings(
            providers={"ookla": False, "librespeed": True, "cloudflare": False},
            servers=[target],
            last_refresh=int(time.time()),
        )
        orchestrator = SpeedtestOrchestrator(
            settings,
            {"librespeed": FakeAdapter("librespeed", {"offline": 10.0}, [])},
        )
        servers, warnings = orchestrator.servers_for_provider("librespeed")
        self.assertEqual(servers, [])
        self.assertTrue(warnings)

    def test_public_discovery_rejects_invalid_endpoint_records(self):
        valid = Server(
            provider="librespeed",
            name="Valid",
            server_id="valid",
            base_url="https://speed.example.test",
            download_path="backend/garbage.php",
        )
        invalid = Server(
            provider="librespeed",
            name="Unsafe",
            server_id="unsafe",
            base_url="file:///tmp/speedtest",
        )
        invalid_path = Server(
            provider="librespeed",
            name="Invalid path",
            server_id="invalid-path",
            base_url="https://speed.example.test",
            ip_path="other:lookup",
        )
        adapter = FakeAdapter("librespeed", {"valid": 10.0}, [], [valid, invalid, invalid_path])
        orchestrator = SpeedtestOrchestrator(
            Settings(providers={"ookla": False, "librespeed": True, "cloudflare": False}),
            {"librespeed": adapter},
        )
        payload = orchestrator.discover("librespeed")
        self.assertEqual(len(payload["servers"]), 1)
        self.assertTrue(any("invalid public target" in warning for warning in payload["warnings"]))

    def test_auto_retries_next_provider_when_chosen_transfer_fails(self):
        runs = []

        class FailingAdapter(FakeAdapter):
            def run(self, server, settings, progress=None):
                raise ProviderUnavailableError("simulated transfer failure")

        adapters = {
            "ookla": FakeAdapter("ookla", {"100": 80.0}, runs),
            "librespeed": FailingAdapter("librespeed", {"libre": 5.0}, runs),
            "cloudflare": FakeAdapter("cloudflare", {"edge": 20.0}, runs),
        }
        with tempfile.TemporaryDirectory() as directory, mock.patch.dict(
            os.environ, {"OPNSENSE_SPEEDTEST_HISTORY": str(Path(directory) / "speedtest.csv")}
        ):
            result = SpeedtestOrchestrator(self.configured_settings(), adapters).run("auto", "auto")
            append_result(result)
            saved = json.loads(read_log(1)[0][13])["selection"]
        self.assertEqual(result["provider"], "cloudflare")
        self.assertEqual(saved, result["selection"])
        self.assertEqual(saved["method"], "latency-fallback")
        self.assertEqual(saved["mode"], "adaptive")
        self.assertEqual(saved["initialTarget"]["provider"], "librespeed")
        self.assertEqual(saved["latency"], 20)
        self.assertEqual(saved["probes"][0]["latencySamples"], [4, 5, 6])
        self.assertEqual(saved["probes"][0]["sampleCount"], 3)
        endpoints = {probe["provider"]: probe.get("serverUrl") for probe in saved["probes"]}
        self.assertEqual(endpoints["librespeed"], "https://speed.example.test")
        self.assertEqual(endpoints["cloudflare"], "https://speed.cloudflare.com")
        self.assertIsNone(endpoints["ookla"])
        self.assertTrue(saved["fallbackErrors"])

    def test_auto_retries_next_provider_when_output_parsing_fails(self):
        runs = []

        class MalformedAdapter(FakeAdapter):
            def run(self, server, settings, progress=None):
                raise ValueError("malformed provider payload")

        adapters = {
            "ookla": FakeAdapter("ookla", {"100": 80.0}, runs),
            "librespeed": MalformedAdapter("librespeed", {"libre": 5.0}, runs),
            "cloudflare": FakeAdapter("cloudflare", {"edge": 20.0}, runs),
        }
        result = SpeedtestOrchestrator(
            self.configured_settings(), adapters
        ).run("auto", "auto")
        self.assertEqual(result["provider"], "cloudflare")
        self.assertIn("malformed provider payload", result["selection"]["fallbackErrors"][0])

    def test_legacy_numeric_ookla_selection_does_not_discover_servers(self):
        runs = []

        class NoDiscoveryAdapter(FakeAdapter):
            def discover(self, settings):
                raise AssertionError("numeric Ookla selection must not discover servers")

        adapter = NoDiscoveryAdapter("ookla", {"12345": 15.0}, runs)
        settings = Settings(
            providers={"ookla": True, "librespeed": False, "cloudflare": False}
        )
        result = SpeedtestOrchestrator(settings, {"ookla": adapter}).run("ookla", "12345")
        self.assertEqual(runs, [("ookla", "12345")])
        self.assertEqual(result["provider"], "ookla")

    def test_legacy_zero_keeps_provider_automatic_selection(self):
        runs = []
        adapter = FakeAdapter("ookla", {"": 15.0}, runs)
        settings = Settings(
            providers={"ookla": True, "librespeed": False, "cloudflare": False}
        )
        SpeedtestOrchestrator(settings, {"ookla": adapter}).run("ookla", "0")
        self.assertEqual(runs, [("ookla", "")])
        self.assertEqual(adapter.probed, [])

    def test_empty_provider_discovery_is_not_reported_as_refreshed(self):
        empty = FakeAdapter("ookla", {}, [], [])
        cloud = Server(
            provider="cloudflare",
            name="Cloudflare edge",
            server_id="edge",
            base_url="https://speed.cloudflare.com",
        )
        cloudflare = FakeAdapter("cloudflare", {"edge": 10.0}, [], [cloud])
        result = SpeedtestOrchestrator(
            Settings(
                providers={"cloudflare": True, "ookla": True},
                ookla_consent=True,
            ),
            {"ookla": empty, "cloudflare": cloudflare},
        ).discover("all")
        self.assertEqual(result["providers"], ["cloudflare"])
        self.assertTrue(any("no public servers" in warning for warning in result["warnings"]))

    def test_disabled_provider_can_refresh_its_catalog_without_becoming_selectable(self):
        server = Server(
            provider="cloudflare",
            name="Cloudflare edge",
            server_id="edge",
            base_url="https://speed.cloudflare.com",
        )
        adapter = FakeAdapter("cloudflare", {"edge": 10.0}, [], [server])
        settings = Settings(
            providers={"cloudflare": False},
        )
        result = SpeedtestOrchestrator(
            settings,
            {"cloudflare": adapter},
        ).discover("all")
        self.assertEqual(result["providers"], ["cloudflare"])
        self.assertEqual(result["servers"][0]["baseUrl"], "https://speed.cloudflare.com")
        self.assertEqual(
            SpeedtestOrchestrator(settings, {"cloudflare": adapter}).list_servers("cloudflare"),
            [],
        )

    def test_version_response_keeps_legacy_ookla_contract(self):
        adapter = FakeAdapter("ookla", {}, [])
        result = SpeedtestOrchestrator(Settings(), {"ookla": adapter}).legacy_ookla_version()
        self.assertEqual(result, {"version": "cli", "message": "fake"})

    def test_about_reports_package_runtime_and_no_python_dependencies(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "speedtest-version.json"
            path.write_text(
                json.dumps(
                    {
                        "product_version": "1.0_9",
                        "product_hash": "abc123",
                        "product_abi": "26.7",
                        "product_arch": "amd64",
                    }
                ),
                encoding="utf-8",
            )
            with mock.patch.dict(
                os.environ,
                {"OPNSENSE_SPEEDTEST_VERSION": str(path)},
            ):
                about = SpeedtestOrchestrator(Settings()).about()
        self.assertEqual(about["package"]["product_version"], "1.0_9")
        self.assertTrue(about["runtime"]["python"])
        self.assertTrue(about["runtime"]["openssl"])
        self.assertEqual(about["thirdPartyPythonDependencies"], [])
        components = [
            dependency
            for dependency in about["dependencies"]
            if dependency.get("providerId")
        ]
        self.assertEqual(
            {component["providerId"] for component in components},
            {"cloudflare", "librespeed", "ookla", "ndt7", "iperf3"},
        )
        iperf3 = next(
            component
            for component in components
            if component["providerId"] == "iperf3"
        )
        self.assertTrue(iperf3["enabled"])
        self.assertIn("activeServers", iperf3)
        self.assertIn("configuredServers", iperf3)

    def test_about_reports_installed_clients_without_provider_consent(self):
        ookla = OoklaAdapter()
        ookla._client_cache = {
            "id": "official",
            "version": (
                "Speedtest by Ookla 1.2.0 (build) FreeBSD "
                "The official command line client"
            ),
            "official": True,
        }
        settings = Settings()
        about = SpeedtestOrchestrator(
            settings,
            {"ookla": ookla, "ndt7": Ndt7Adapter()},
        ).about()
        components = {
            item["providerId"]: item
            for item in about["dependencies"]
            if item.get("providerId")
        }
        self.assertFalse(components["ookla"]["enabled"])
        self.assertEqual(components["ookla"]["version"], "Speedtest by Ookla 1.2.0")
        self.assertFalse(components["ndt7"]["enabled"])
        self.assertEqual(
            components["ndt7"]["version"], "Built-in NDT7 TLS/WebSocket client"
        )

    def test_orchestrator_records_live_progress_for_ui_polling(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "progress.json"
            reporter = ProgressReporter(str(path))
            runs = []
            adapters = {
                "ookla": FakeAdapter("ookla", {"100": 40.0}, runs),
                "librespeed": FakeAdapter("librespeed", {"libre": 10.0}, runs),
                "cloudflare": FakeAdapter("cloudflare", {"edge": 20.0}, runs),
            }
            result = SpeedtestOrchestrator(
                self.configured_settings(),
                adapters,
                progress=reporter,
            ).run("auto", "auto")
            self.assertGreater(len(result["selection"].get("probes", [])), 0)
            self.assertTrue(result["samples"])
            with mock.patch.dict(
                os.environ,
                {"OPNSENSE_SPEEDTEST_PROGRESS": str(path)},
            ):
                state = read_progress()
            self.assertFalse(state["active"])
            self.assertEqual(state["phase"], "complete")
            self.assertEqual(state["result"]["samples"][0]["direction"], "download")


class HistoryTests(unittest.TestCase):
    def test_csv_export_neutralizes_spreadsheet_formulas(self):
        with tempfile.TemporaryDirectory() as directory, mock.patch.dict(
            os.environ, {"OPNSENSE_SPEEDTEST_HISTORY": str(Path(directory) / "speedtest.csv")}
        ):
            append_result(
                {
                    "timestamp": "2026-12-01T00:00:00Z",
                    "servername": "=HYPERLINK(\"https://example.invalid\")",
                }
            )
            payload = base64.b64decode(history.export_csv()).decode("utf-8")
            self.assertIn("'=HYPERLINK", payload)

    def test_clear_truncates_active_history_without_replacing_its_inode(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "speedtest.csv"
            with mock.patch.dict(
                os.environ, {"OPNSENSE_SPEEDTEST_HISTORY": str(path)}
            ):
                append_result({"timestamp": "2026-11-30T00:00:00Z"})
                inode = path.stat().st_ino
                clear_history()
                self.assertEqual(path.stat().st_ino, inode)
                self.assertEqual(read_log(), [])
                with path.open("r", encoding="utf-8", newline="") as stream:
                    self.assertEqual(next(csv.reader(stream)), FIELDS)

    def test_history_migrates_to_the_standard_opnsense_data_directory(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "var/db/speedtest/speedtest.csv"
            legacy = Path(directory) / "usr/local/opnsense/speedtest.csv"
            legacy.parent.mkdir(parents=True)
            with legacy.open("w", encoding="utf-8", newline="") as stream:
                csv.writer(stream).writerow(FIELDS)
            with mock.patch.object(history, "DEFAULT_HISTORY_PATH", str(target)), \
                    mock.patch.object(history, "LEGACY_HISTORY_PATH", str(legacy)), \
                    mock.patch.object(history, "history_path", return_value=str(target)):
                history.ensure_history()
                self.assertTrue(target.is_file())
                self.assertEqual(target.read_bytes(), legacy.read_bytes())
                history.clear_history()
                self.assertFalse(legacy.exists())
                self.assertTrue(target.exists())

    def test_legacy_import_keeps_concurrent_appends_and_never_exposes_partial_copy(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "data/speedtest.csv"
            legacy = Path(directory) / "legacy.csv"
            with legacy.open("w", encoding="utf-8", newline="") as stream:
                writer = csv.writer(stream)
                writer.writerow(history.LEGACY_FIELDS)
                writer.writerow([1764115200, "", "1", "Legacy", "", 100, 20, 5, ""])
            copy = history.shutil.copyfileobj
            interleave = True

            def copy_with_concurrent_append(source, destination):
                nonlocal interleave
                if interleave:
                    interleave = False
                    destination.write(source.readline())
                    destination.flush()
                    self.assertFalse(target.exists())
                    append_result(
                        {"timestamp": "2026-11-30T00:00:00Z", "servername": "Concurrent"}
                    )
                copy(source, destination)

            with mock.patch.object(history, "DEFAULT_HISTORY_PATH", str(target)), \
                    mock.patch.object(history, "LEGACY_HISTORY_PATH", str(legacy)), \
                    mock.patch.object(history, "history_path", return_value=str(target)), \
                    mock.patch.object(history.shutil, "copyfileobj", side_effect=copy_with_concurrent_append):
                rows = read_log()
            self.assertEqual([row[3] for row in rows], ["Concurrent", "Legacy"])

    def test_large_adaptive_evidence_survives_history_reads_and_appends(self):
        with tempfile.TemporaryDirectory() as directory, mock.patch.dict(
            os.environ, {"OPNSENSE_SPEEDTEST_HISTORY": str(Path(directory) / "speedtest.csv")}
        ):
            probes = [
                {
                    "provider": provider,
                    "serverId": str(index),
                    "serverUrl": f"https://example.test/{index}/" + "path/" * 300,
                    "latency": 10.25,
                }
                for provider in PROVIDER_LABELS
                for index in range(100)
            ]
            append_result(
                {
                    "timestamp": "2026-11-30T00:00:00Z",
                    "selection": {"mode": "adaptive", "probes": probes},
                }
            )
            append_result({"timestamp": "2026-11-29T00:00:00Z"})
            details = read_log()[0][13]
            self.assertGreater(len(details), 128 * 1024)
            self.assertEqual(json.loads(details)["selection"]["probes"], probes)
            self.assertEqual(history.statistics_result()["samples"], 2)

    def test_oversized_history_evidence_is_rejected_without_writing_a_bad_row(self):
        with tempfile.TemporaryDirectory() as directory, mock.patch.dict(
            os.environ, {"OPNSENSE_SPEEDTEST_HISTORY": str(Path(directory) / "speedtest.csv")}
        ):
            append_result({"timestamp": "2026-11-29T00:00:00Z", "download": 100})
            with self.assertRaisesRegex(SpeedtestError, "DetailsJson"):
                append_result(
                    {
                        "timestamp": "2026-11-30T00:00:00Z",
                        "warnings": ["x" * (8 * 1024 * 1024)],
                    }
                )
            self.assertEqual([row[5] for row in read_log()], ["100"])

    def test_legacy_csv_is_migrated_without_losing_rows(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "speedtest.csv"
            with path.open("w", encoding="utf-8", newline="") as stream:
                writer = csv.writer(stream)
                writer.writerow(FIELDS[:12])
                writer.writerow(
                    [1764115200, "192.0.2.1", "1", "Old", "GB", 100, 20, 5, "https://example.test"]
                )
            with mock.patch.dict(os.environ, {"OPNSENSE_SPEEDTEST_HISTORY": str(path)}):
                rows = read_log()
                append_result(
                    {
                        "timestamp": "2026-11-26T00:00:00+00:00",
                        "provider": "librespeed",
                        "clientip": "192.0.2.2",
                        "serverid": "2",
                        "servername": "New",
                        "country": "US",
                        "download": 200,
                        "upload": 40,
                        "latency": 8,
                        "jitter": 1,
                        "link": "",
                        "selection": {"method": "manual"},
                        "engine": "standard-library",
                        "packetLoss": 0.5,
                        "packetLossMethod": "provider",
                        "client": {
                            "ip": "192.0.2.2",
                            "city": "Atlanta",
                            "region": "Georgia",
                            "country": "US",
                            "org": "Example ISP",
                        },
                        "serverDetails": {"id": "2", "name": "New"},
                        "network": {"protocol": "HTTP"},
                        "samples": [{"direction": "download", "mbps": 200, "time": 1}],
                    }
                )
                self.assertEqual(len(read_log()), 2)
                with path.open("r", encoding="utf-8", newline="") as stream:
                    reader = csv.reader(stream)
                    self.assertEqual(next(reader), FIELDS)
                    newest = list(reader)[-1]
                    self.assertEqual(newest[12], "standard-library")
                    self.assertEqual(json.loads(newest[13])["client"]["city"], "Atlanta")
                    self.assertEqual(newest[14], "0.5")
                clear_history()
            self.assertEqual(path.exists(), True)

    def test_progress_file_records_live_samples_and_final_result(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "progress.json"
            reporter = ProgressReporter(str(path))
            reporter.start("librespeed", "53")
            reporter.update("measuring-download", "Measuring download at 500 Mbps", 50)
            reporter.sample("download", 500.0, 1.25, 50.0)
            reporter.complete({"provider": "librespeed", "download": 500.0, "upload": 100.0})
            with mock.patch.dict(os.environ, {"OPNSENSE_SPEEDTEST_PROGRESS": str(path)}):
                payload = read_progress()
            self.assertFalse(payload["active"])
            self.assertEqual(payload["phase"], "complete")
            self.assertEqual(payload["result"]["samples"][0]["direction"], "download")

    def test_progress_clears_jitter_before_a_retried_transfer(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "progress.json"
            reporter = ProgressReporter(str(path))
            reporter.start("ookla", "first")
            reporter.update("measuring-latency", "Measuring", jitter=7.5)
            self.assertEqual(reporter.state["jitter"], 7.5)
            reporter.update("preparing-transfer", "Retrying", provider="ndt7", target="second")
            with mock.patch.dict(os.environ, {"OPNSENSE_SPEEDTEST_PROGRESS": str(path)}):
                payload = read_progress()
            self.assertNotIn("jitter", payload)


if __name__ == "__main__":
    unittest.main()
