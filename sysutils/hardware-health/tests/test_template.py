#!/usr/bin/env python3
"""Verify settings rendering using the Jinja environment shipped with OPNsense."""

import configparser
import pathlib
import sys

import jinja2


path = (
    pathlib.Path(__file__).resolve().parents[1]
    / "src/opnsense/service/templates/OPNsense/HardwareHealth/hardware-health.conf"
    if len(sys.argv) == 1
    else pathlib.Path(sys.argv[1])
)
source = sys.stdin.read() if len(sys.argv) > 1 and sys.argv[1] == "-" else path.read_text()
template = jinja2.Environment(
    trim_blocks=True, extensions=["jinja2.ext.do", "jinja2.ext.loopcontrols"]
).from_string(source)

cases = [
    ({}, "1"),
    ({"enabled": "0"}, "0"),
    ({"enabled": "1"}, "1"),
    ({"enabled": False}, "0"),
    ({"enabled": True}, "1"),
    ({"enabled": 0}, "0"),
    ({"enabled": 1}, "1"),
    ({"enabled": ""}, "0"),
    ({"enabled": None}, "0"),
]
for settings, expected in cases:
    config = configparser.ConfigParser()
    config.read_string(template.render(OPNsense={"hardwarehealth": {"general": settings}}))
    assert config["general"]["enabled"] == expected, settings
    assert config["general"]["interval"] == "60", settings
    assert config["general"]["retention"] == "7", settings

config = configparser.ConfigParser()
config.read_string(template.render())
assert config["general"]["enabled"] == "1"
assert config["general"]["device_profile"] == "auto"
assert config["general"]["fan_rpm"] == "1"
assert config["general"]["firmware_online"] == "0"
assert config["general"]["smart_ata"] == "0"
assert config["general"]["firmware_catalog"] == "auto"
thresholds = {
    "cpu_warn": ("80", "55"),
    "cpu_critical": ("95", "75"),
    "nvme_warn": ("70", "60"),
    "nvme_critical": ("85", "75"),
    "flap_warn": ("3", "4"),
    "flap_critical": ("6", "8"),
}
for key, (recommended, _) in thresholds.items():
    assert config["general"][key] == recommended, key
custom = {key: saved for key, (_, saved) in thresholds.items()}
generated = configparser.ConfigParser()
generated.read_string(template.render(OPNsense={"hardwarehealth": {
    "general": {
        **custom,
        "device_profile": "cwwk_nseries_6port",
        "rrd_feed": "1",
        "syslog_nvme": "1",
    }
}}))
assert generated["general"]["device_profile"] == "cwwk_nseries_6port"
for key, saved in custom.items():
    assert generated["general"][key] == saved, key
default_on = ("rrd_feed", "syslog_nvme")
for key in default_on:
    assert config["general"][key] == "1"
    assert generated["general"][key] == "1"
for saved, expected in (("0", "0"), (0, "0"), (False, "0"), (True, "1")):
    generated.read_string(template.render(OPNsense={"hardwarehealth": {
        "general": dict.fromkeys(default_on, saved)
    }}))
    for key in default_on:
        assert generated["general"][key] == expected, (key, saved)
unknown_settings = configparser.ConfigParser()
unknown = {
    f"{metric}_{severity}": "85"
    for metric in ("cpu_usage", "memory", "swap", "disk_space")
    for severity in ("warn", "critical")
}
unknown.update({
    "reference_manufacturer": "CWWK",
    "reference_model": "CW-Example",
    "reference_revision": "V1.1",
})
unknown_settings.read_string(template.render(OPNsense={"hardwarehealth": {
    "general": {**unknown, "firmware_system_check": "1", "redact": "0", "smartctl": "1"}
}}))
assert "firmware_system_check" not in unknown_settings["general"]
assert not unknown.keys() & unknown_settings["general"].keys()
assert "redact" not in unknown_settings["general"]
assert unknown_settings["general"]["smart_ata"] == "0"
for disabled in ("0", 0, False):
    config.read_string(template.render(OPNsense={"hardwarehealth": {
        "general": {"firmware_online": disabled, "firmware_catalog": "dec600"}
    }}))
    assert config["general"]["firmware_online"] == "0"
    assert config["general"]["firmware_catalog"] == "dec600"
print("OPNsense settings template defaults, custom thresholds, and opt-outs passed.")
