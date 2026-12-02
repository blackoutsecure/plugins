# Copyright (C) 2026 Bill Mcilhargey
# SPDX-License-Identifier: BSD-2-Clause

from concurrent.futures import ThreadPoolExecutor, as_completed
import csv
import json
import math
import os
import platform
import re
import ssl
import statistics
import time
from typing import Dict, Iterable, List, Tuple
from urllib.parse import urlsplit

from .config import Settings, is_relative_http_path, normalize_http_url
from .errors import ProviderUnavailableError, ServerNotFoundError, SpeedtestError
from .history import read_log
from .models import ProbeResult, Server
from .network import measurement_route
from .providers import provider_adapters


ADAPTIVE_WEIGHTS = {"latency": 0.60, "jitter": 0.15, "history": 0.25}
MAX_TRANSFER_RETRIES = 3


class SpeedtestOrchestrator:
    def __init__(self, settings: Settings, adapters=None, progress=None):
        self.settings = settings
        self.adapters = adapters or provider_adapters()
        self.progress = progress

    def _provider_priority(self, provider: str) -> int:
        order = (self.settings.default_provider, "cloudflare", "librespeed")
        return order.index(provider) if provider in order else len(order)

    def provider_ids(self, requested: str = "all") -> List[str]:
        requested = requested.lower()
        if requested == "all":
            return list(self.adapters)
        if requested == "auto":
            return (
                sorted(self.adapters, key=self._provider_priority)
                if self.settings.selection_mode == "preferred"
                else list(self.adapters)
            )
        if requested not in self.adapters:
            raise ServerNotFoundError(f"Unknown provider: {requested}")
        return [requested]

    def provider_status(self) -> Dict:
        providers = []
        configured_counts = {}
        public_counts = {}
        enabled_public_counts = {}
        for server in self.settings.servers:
            configured_counts[server.provider] = configured_counts.get(server.provider, 0) + 1
            if server.source == "public":
                public_counts[server.provider] = public_counts.get(server.provider, 0) + 1
                if server.enabled and server.available:
                    enabled_public_counts[server.provider] = (
                        enabled_public_counts.get(server.provider, 0) + 1
                    )
        for provider_id, adapter in self.adapters.items():
            status = adapter.with_dependency_status(adapter.status(self.settings))
            dependency = status.get("dependency") or {}
            status["configuredServers"] = configured_counts.get(provider_id, 0)
            status["publicServers"] = public_counts.get(provider_id, 0)
            selectable = status.get("enabled") and status.get("available")
            status["activeServers"] = (
                sum(
                    1
                    for server in self.settings.servers
                    if (
                        server.provider == provider_id
                        and server.enabled
                        and server.available
                    )
                )
                if selectable
                else 0
            )
            status["activePublicServers"] = (
                enabled_public_counts.get(provider_id, 0)
                if selectable
                else 0
            )
            status["preferred"] = provider_id == self.settings.default_provider
            status["profile"] = dict(getattr(adapter, "profile", {}))
            providers.append(status)
        dependency_users = {}
        for status in providers:
            dependency = status.get("dependency") or {}
            if dependency.get("required"):
                package = dependency.get("package")
                dependency_users[package] = dependency_users.get(package, 0) + 1
        for status in providers:
            dependency = status.get("dependency") or {}
            if not dependency:
                continue
            package = dependency["package"]
            dependency["inUse"] = dependency_users.get(package, 0) > 0
            dependency["removeAllowed"] = bool(
                dependency["managed"]
                and not dependency["required"]
                and not dependency["inUse"]
            )
        enabled = [provider for provider in providers if provider["enabled"]]
        available = [provider for provider in enabled if provider["available"]]
        return {
            "version": "multi-provider",
            "message": ", ".join(provider["label"] for provider in available)
            if available
            else "No enabled speedtest provider is available",
            "providers": providers,
            "defaultProvider": self.settings.default_provider,
            "selectionMode": self.settings.selection_mode,
            "catalogUpdatedAt": self.settings.last_refresh,
        }

    def about(self) -> Dict:
        version_path = os.environ.get(
            "OPNSENSE_SPEEDTEST_VERSION",
            "/usr/local/opnsense/version/speedtest",
        )
        package_error = ""
        try:
            with open(version_path, "r", encoding="utf-8") as stream:
                package = json.load(stream)
        except (OSError, ValueError, TypeError) as exc:
            package = {
                "product_version": "development",
                "product_hash": "",
                "product_abi": "",
                "product_arch": platform.machine(),
            }
            package_error = str(exc)

        components = []
        for status in self.provider_status()["providers"]:
            provider_id = status["id"]
            adapter = self.adapters[provider_id]
            dependency = status.get("dependency") or {}
            version = status.get("message", "")
            if provider_id == "ookla":
                if dependency.get("available"):
                    client = adapter.client()
                    match = re.search(r"\b\d+\.\d+(?:\.\d+)+\b", client["version"])
                    name = "Speedtest by Ookla" if client["official"] else "speedtest-cli"
                    version = f"{name} {match.group(0)}" if match else client["version"]
                else:
                    version = "Native CLI not detected or could not start"
            elif provider_id == "ndt7":
                version = "Built-in NDT7 TLS/WebSocket client"
            role_parts = [
                value
                for value in (
                    status.get("protocol"),
                    status.get("client"),
                )
                if value
            ]
            if status.get("optionalPackage"):
                role_parts.append("optional package " + status["optionalPackage"])
            components.append(
                {
                    "providerId": provider_id,
                    "name": status["label"],
                    "version": version,
                    "website": status.get("website", ""),
                    "status": "available" if status.get("available") else "unavailable",
                    "enabled": bool(status.get("enabled")),
                    "activeServers": int(status.get("activeServers", 0)),
                    "configuredServers": int(status.get("configuredServers", 0)),
                    "supportsPublicDiscovery": bool(status.get("supportsPublicDiscovery")),
                    "required": bool(dependency and dependency.get("required")),
                    "dependency": dependency,
                    "optionalPackage": dependency.get("package", "") if dependency else "",
                    "profile": dict(getattr(adapter, "profile", {})),
                    "role": " / ".join(role_parts) or "Measurement network adapter",
                    "capabilities": status.get("capabilities", []),
                    "requiresConsent": status.get("requiresConsent", False),
                    "consented": status.get("consented", True),
                }
            )

        python = f"{platform.python_version()} ({platform.python_implementation()})"
        return {
            "package": package,
            "packageError": package_error,
            "runtime": {
                "python": python,
                "openssl": ssl.OPENSSL_VERSION,
                "platform": platform.platform(),
                "architecture": platform.machine(),
            },
            "dependencies": [
                {
                    "name": "Python standard library",
                    "version": python,
                    "status": "available",
                    "required": True,
                    "role": "Configuration, HTTP, history, and orchestration",
                },
                {
                    "name": "Python TLS / OpenSSL",
                    "version": ssl.OPENSSL_VERSION,
                    "status": "available",
                    "required": True,
                    "role": "Verified HTTPS measurement connections",
                },
            ]
            + components,
            "thirdPartyPythonDependencies": [],
        }

    def legacy_ookla_version(self) -> Dict:
        adapter = self.adapters["ookla"]
        version = "none"
        message = "No speedtest package installed"
        client_details = getattr(adapter, "client", None)
        try:
            client = client_details() if client_details is not None else None
            if client is not None:
                version = "binary" if client.get("official") else "cli"
                message = client["version"]
            else:
                status = adapter.status(self.settings)
                if status.get("available"):
                    version = "binary" if status.get("client") == "official" else "cli"
                    message = status.get("message", message)
        except (OSError, ProviderUnavailableError):
            pass
        return {"version": version, "message": message}

    def discover(self, requested: str = "all") -> Dict:
        servers = []
        warnings = []
        providers = []
        for provider_id in self.provider_ids(requested):
            adapter = self.adapters[provider_id]
            if not getattr(adapter, "supports_discovery", True):
                if requested != "all":
                    warnings.append(
                        f"{provider_id} uses operator-managed targets and has no public discovery"
                    )
                continue
            status = adapter.status(self.settings)
            if status.get("requiresConsent") and not status.get("consented"):
                warnings.append(
                    status.get("message", f"{provider_id} requires consent before discovery")
                )
                continue
            if not status.get("available"):
                warnings.append(
                    status.get("message", f"{provider_id} is not available for discovery")
                )
                continue
            try:
                discovered = adapter.discover(self.settings)
            except SpeedtestError as exc:
                warnings.append(str(exc))
                continue
            if not discovered:
                warnings.append(f"{provider_id} returned no public servers")
                continue
            valid = []
            for server in discovered:
                normalized = self._sanitize_public_server(server)
                if normalized is None:
                    warnings.append(f"{provider_id} omitted one invalid public target")
                    continue
                normalized.source = "public"
                normalized.available = True
                valid.append(normalized)
            if valid:
                providers.append(provider_id)
                servers.extend(valid)
        if not servers:
            message = "; ".join(warnings) if warnings else "No public servers were discovered"
            raise ProviderUnavailableError(message)
        return {
            "servers": [self.server_to_config(server) for server in servers],
            "providers": providers,
            "warnings": warnings,
        }

    def _configured(self, provider_id: str, enabled_only: bool = True) -> List[Server]:
        return [
            server
            for server in self.settings.servers
            if (
                server.provider == provider_id
                and (
                    not enabled_only
                    or (server.enabled and server.available)
                )
            )
        ]

    def servers_for_provider(
        self, provider_id: str, *, refresh_for_run: bool = False
    ) -> Tuple[List[Server], List[str]]:
        warnings = []
        if provider_id not in self.adapters:
            raise ServerNotFoundError(f"Unknown provider: {provider_id}")
        if not self.settings.providers.get(provider_id, False):
            return [], [f"{provider_id} is disabled"]
        status = self.adapters[provider_id].status(self.settings)
        if not status.get("enabled"):
            return [], [status.get("message", f"{provider_id} is unavailable")]
        if not status.get("available"):
            return [], [status.get("message", f"{provider_id} is unavailable")]
        configured = self._configured(provider_id, enabled_only=True)
        all_configured = self._configured(provider_id, enabled_only=False)
        has_persisted_records = bool(all_configured)
        has_public_records = any(server.source == "public" for server in all_configured)
        if (
            provider_id == "ndt7" and not refresh_for_run
            and not self.settings.auto_refresh and not has_persisted_records
        ):
            return [], ["No saved M-Lab targets; refresh the catalog before selecting a target"]
        stale = (
            self.settings.auto_refresh
            and time.time() - self.settings.last_refresh
            >= self.settings.refresh_interval * 60
        )
        if configured and not ((has_public_records and stale) or refresh_for_run):
            return self._deduplicate(configured), warnings
        if has_persisted_records:
            if (has_public_records and stale) or refresh_for_run:
                pass
            else:
                return [], [f"All configured {provider_id} servers are disabled"]
        try:
            discovered = self.adapters[provider_id].discover(self.settings)
            discovered_count = len(discovered)
            discovered = [
                normalized
                for server in discovered
                if (normalized := self._sanitize_public_server(server)) is not None
            ]
            if discovered_count and not discovered:
                warnings.append(f"{provider_id} returned no valid public targets")
            elif refresh_for_run and len(discovered) < discovered_count:
                warnings.append(
                    f"M-Lab Locate omitted {discovered_count - len(discovered)} invalid target(s)"
                )
            elif refresh_for_run and not discovered:
                warnings.append("M-Lab Locate returned no current measurement targets")
            disabled_keys = {server.key for server in all_configured if not server.enabled}
            refreshed = [
                server
                for server in discovered
                if server.key not in disabled_keys
            ]
            if refresh_for_run:
                saved_by_key = {
                    server.key: server for server in all_configured if server.source == "public"
                }
                for server in refreshed:
                    previous = saved_by_key.get(server.key)
                    if previous is not None:
                        server.uuid = previous.uuid
            custom = [
                server for server in all_configured
                if (
                    not refresh_for_run and server.source == "custom"
                    and server.enabled and server.available
                )
            ]
            return self._deduplicate(custom + refreshed), warnings
        except SpeedtestError as exc:
            warnings.append(str(exc))
            return ([] if refresh_for_run else self._deduplicate(configured)), warnings

    @staticmethod
    def _clean_public_text(value, maximum: int) -> str:
        text = re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]", "", str(value or "")).strip()
        return text[:maximum]

    def _sanitize_public_server(self, server: Server):
        if server.provider not in self.adapters:
            return None
        server.name = self._clean_public_text(server.name, 160)
        server.server_id = self._clean_public_text(server.server_id, 128)
        server.location = self._clean_public_text(server.location, 160)
        server.country = self._clean_public_text(server.country, 80)
        server.host = self._clean_public_text(server.host, 255)
        if not server.name:
            return None
        if server.provider == "ookla" and not server.server_id.isdigit():
            return None
        if server.provider != "ookla":
            server.base_url = normalize_http_url(server.base_url)
            parsed = urlsplit(server.base_url)
            if (
                not server.base_url
                or not parsed.hostname
                or parsed.username
                or parsed.password
            ):
                return None
        for field in ("download_path", "upload_path", "ping_path", "ip_path"):
            value = self._clean_public_text(getattr(server, field), 512)
            if not is_relative_http_path(value):
                return None
            setattr(server, field, value)
        server.source = "public"
        server.available = True
        return server

    @staticmethod
    def _deduplicate(servers: Iterable[Server]) -> List[Server]:
        unique = {}
        for server in servers:
            unique.setdefault(server.key, server)
        return list(unique.values())

    def list_servers(self, requested: str = "all") -> List[Dict]:
        results = []
        for provider_id in self.provider_ids(requested):
            if not self.settings.providers.get(provider_id, False):
                continue
            servers, _ = self.servers_for_provider(provider_id)
            for server in servers:
                results.append(self.server_to_ui(server))
        return results

    @staticmethod
    def server_to_ui(server: Server) -> Dict:
        payload = {
            "uuid": server.uuid,
            "provider": server.provider,
            "id": server.server_id,
            "serverId": server.server_id,
            "name": server.name,
            "location": server.location,
            "country": server.country,
            "baseUrl": server.base_url,
            "endpoint": server.endpoint,
            "host": server.host,
            "port": server.port,
            "source": server.source,
            "enabled": server.enabled,
            "available": server.available,
            "selectionName": server.selection_name,
            "protocol": server.protocol,
            "bandwidth": server.bandwidth,
        }
        return payload

    @staticmethod
    def server_to_config(server: Server) -> Dict:
        return {
            "enabled": "1" if server.enabled else "0",
            "available": "1" if server.available else "0",
            "provider": server.provider,
            "name": server.name,
            "serverId": server.server_id,
            "location": server.location,
            "country": server.country,
            "baseUrl": server.base_url,
            "endpoint": server.endpoint,
            "host": server.host,
            "port": str(server.port) if server.port else "",
            "downloadPath": server.download_path,
            "uploadPath": server.upload_path,
            "pingPath": server.ping_path,
            "ipPath": server.ip_path,
            "protocol": server.protocol,
            "bandwidth": str(server.bandwidth) if server.bandwidth else "",
            "source": "public",
        }

    def _candidate_servers(self, provider_id: str, warnings=None) -> List[Server]:
        fresh_ndt7 = provider_id == "ndt7" and self.settings.providers.get(provider_id, False)
        servers, messages = self.servers_for_provider(provider_id, refresh_for_run=fresh_ndt7)
        if fresh_ndt7 and warnings is not None:
            warnings.extend(messages)
        custom = [server for server in servers if server.source == "custom"]
        public = [server for server in servers if server.source != "custom"]
        ordered = custom + public
        return ordered[: self.settings.max_candidates]

    def candidates(self, requested: str, warnings=None) -> List[Tuple[str, Server]]:
        candidates = []
        for provider_id in self.provider_ids(requested):
            for server in self._candidate_servers(provider_id, warnings):
                candidates.append((provider_id, server))
        return candidates

    def probe_candidates(self, candidates: List[Tuple[str, Server]]) -> List[ProbeResult]:
        if not candidates:
            raise ProviderUnavailableError("No enabled servers are available for automatic selection")
        results = []
        with ThreadPoolExecutor(max_workers=min(self.settings.probe_workers, len(candidates))) as executor:
            futures = {
                (
                    executor.submit(
                        self.adapters[provider_id].probe,
                        server,
                        self.settings,
                        self.progress,
                    )
                    if self.progress is not None
                    else executor.submit(
                        self.adapters[provider_id].probe,
                        server,
                        self.settings,
                    )
                ): (
                    provider_id,
                    server,
                )
                for provider_id, server in candidates
            }
            total = len(futures)
            checked = 0
            for future in as_completed(futures):
                provider_id, server = futures[future]
                try:
                    result = future.result()
                except Exception as exc:
                    result = ProbeResult(server=server, error=f"{provider_id}: {exc}")
                results.append(result)
                checked += 1
                if self.progress is not None:
                    self.progress.update(
                        "selecting-target",
                        f"Checking measurement target {checked} of {total}",
                        5 + checked / total * 35,
                        checked=checked,
                        total=total,
                    )
        return results

    @staticmethod
    def _history_reading(value):
        if value is None or value == "":
            return None
        reading = float(value)
        if not math.isfinite(reading) or reading < 0:
            raise ValueError("Invalid historical throughput")
        return reading

    def _history_snapshot(self):
        provider_values = {}
        target_values = {}
        warning = ""
        invalid_history = False
        try:
            rows = read_log(250)
        except (OSError, ValueError, csv.Error) as exc:
            rows = []
            warning = f"Historical ranking is unavailable: {exc}"
        for row in rows:
            try:
                provider = str(row[9] or "")
                server_id = str(row[2] or row[3] or "")
                timestamp = str(row[0] or "")
                if provider == "iperf3":
                    details = json.loads(row[13]) if len(row) > 13 and row[13] else {}
                    network = details.get("network", {}) if isinstance(details, dict) else {}
                    if not isinstance(network, dict) or str(network.get("protocol", "")).lower() != "tcp":
                        continue
                download = self._history_reading(row[5])
                upload = self._history_reading(row[6])
                if not provider or (download is None and upload is None):
                    continue
                sample = {
                    "download": download,
                    "upload": upload,
                    "throughput": (
                        math.sqrt(download) * math.sqrt(upload)
                        if download is not None and upload is not None
                        else None
                    ),
                    "timestamp": timestamp,
                }
                provider_values.setdefault(provider, []).append(sample)
                target_values.setdefault((provider, server_id), []).append(sample)
            except (IndexError, TypeError, ValueError, OverflowError):
                invalid_history = True
                continue

        def summarize(groups):
            result = {}
            for key, samples in groups.items():
                recent = samples[:20]
                summary = {
                    "runs": len(recent),
                    "timestamp": recent[0]["timestamp"],
                }
                for direction in ("download", "upload", "throughput"):
                    values = [
                        sample[direction]
                        for sample in recent
                        if sample[direction] is not None
                    ]
                    summary[direction] = statistics.median(values) if values else None
                    summary[direction + "Runs"] = len(values)
                result[key] = summary
            return result

        if invalid_history and not warning:
            warning = "Some invalid historical measurements were omitted from adaptive ranking."
        return summarize(provider_values), summarize(target_values), warning

    @staticmethod
    def _normalized(value: float, maximum: float) -> float:
        if maximum <= 0:
            return 0.0
        return max(0.0, min(1.0, value / maximum))

    @staticmethod
    def _relative_risk(value: float, midpoint: float) -> float:
        return value / (value + midpoint) if value > 0 and midpoint > 0 else 0.0

    def _rank_probes(self, probes: List[ProbeResult]) -> List[ProbeResult]:
        successful = [probe for probe in probes if probe.succeeded]
        if not successful:
            return list(probes)
        if self.settings.selection_mode == "adaptive":
            provider_history, target_history, history_warning = self._history_snapshot()
        else:
            provider_history, target_history, history_warning = {}, {}, ""
        history_for_probe = {}
        for probe in successful:
            server = probe.server
            target = target_history.get(
                (server.provider, server.server_id or server.selection_name)
            )
            provider = provider_history.get(server.provider)
            if server.provider == "iperf3" and server.protocol.lower() == "udp":
                history_for_probe[id(probe)] = (None, "none")
            elif target:
                history_for_probe[id(probe)] = (target, "target")
            elif provider:
                history_for_probe[id(probe)] = (provider, "provider")
            else:
                history_for_probe[id(probe)] = (None, "none")
        latencies = [probe.latency for probe in successful if probe.latency > 0]
        jitters = [
            probe.jitter
            for probe in successful
            if len(probe.samples) > 1 and probe.jitter > 0
        ]
        latency_midpoint = statistics.median(latencies) if latencies else 0.0
        jitter_midpoint = statistics.median(jitters) if jitters else 0.0
        jitter_floor = min(
            (
                self._relative_risk(probe.jitter, jitter_midpoint)
                for probe in successful
                if len(probe.samples) > 1
            ),
            default=0.0,
        )
        maximums = {}
        for direction in ("download", "upload"):
            maximums[direction] = max(
                (
                    history[direction]
                    for history, _ in history_for_probe.values()
                    if history and history.get(direction) is not None
                ),
                default=0.0,
            )
        for probe in successful:
            history, history_source = history_for_probe[id(probe)]
            history_runs = history["runs"] if history else 0
            latency_risk = self._relative_risk(probe.latency, latency_midpoint)
            jitter_available = len(probe.samples) > 1
            jitter_risk = (
                self._relative_risk(probe.jitter, jitter_midpoint)
                if jitter_available else jitter_floor
            )
            history_factors = {}
            for direction in ("download", "upload"):
                value = history.get(direction) if history else None
                runs = history.get(direction + "Runs", 0) if history else 0
                risk = (
                    1.0 - self._normalized(value, maximums[direction])
                    if value is not None and maximums[direction] > 0
                    else 0.0
                )
                history_factors[direction] = {
                    "value": value,
                    "runs": runs,
                    "risk": risk,
                    "confidence": min(1.0, runs / 5.0),
                }
            if self.settings.selection_mode != "adaptive":
                selection_score = probe.latency + probe.jitter * 0.25
                weights = {"latency": 1.0, "jitter": 0.25}
            else:
                weights = ADAPTIVE_WEIGHTS
                selection_score = (
                    latency_risk * weights["latency"]
                    + jitter_risk * weights["jitter"]
                    + weights["history"] * sum(
                        factor["risk"] * factor["confidence"]
                        for factor in history_factors.values()
                    ) / 2.0
                )
            probe.selection_score = selection_score
            download = history_factors["download"]
            upload = history_factors["upload"]
            throughput = history.get("throughput") if history else None
            probe.selection_factors = {
                "mode": self.settings.selection_mode,
                "rawScore": round(probe.score, 3),
                "latencyRisk": round(latency_risk, 4),
                "jitterRisk": round(jitter_risk, 4) if jitter_available else None,
                "historyRisk": round((download["risk"] + upload["risk"]) / 2.0, 4),
                "historyRuns": history_runs,
                "historyThroughputMbps": round(throughput, 2) if throughput is not None else None,
                "historyConfidence": round(min(1.0, history_runs / 5.0), 4),
                "historySource": history_source,
                "historyDownloadMbps": round(download["value"], 2) if download["value"] is not None else None,
                "historyUploadMbps": round(upload["value"], 2) if upload["value"] is not None else None,
                "historyDownloadRuns": download["runs"],
                "historyUploadRuns": upload["runs"],
                "historyDownloadRisk": round(download["risk"], 4) if download["value"] is not None else None,
                "historyUploadRisk": round(upload["risk"], 4) if upload["value"] is not None else None,
                "historyDownloadConfidence": round(download["confidence"], 4),
                "historyUploadConfidence": round(upload["confidence"], 4),
                "weights": weights,
                "warning": history_warning,
            }
        return sorted(
            probes,
            key=lambda probe: (
                not probe.succeeded,
                self._provider_priority(probe.server.provider)
                if self.settings.selection_mode == "preferred"
                else 0,
                probe.selection_score
                if probe.selection_score is not None
                else float("inf"),
                probe.score,
                probe.server.key,
            ),
        )

    def _selection_payload(
        self, chosen: ProbeResult, probes: List[ProbeResult], method: str
    ) -> Dict:
        rows = []
        traces_left = 1 + MAX_TRANSFER_RETRIES
        for probe in probes:
            row = probe.as_dict()
            endpoint = normalize_http_url(probe.server.base_url)
            if endpoint:
                row["serverUrl"] = endpoint
            if self.settings.selection_mode == "adaptive" and probe.succeeded and traces_left:
                row["latencySamples"] = [round(sample, 2) for sample in probe.samples]
                traces_left -= 1
            rows.append(row)
        return {
            "method": method,
            "mode": self.settings.selection_mode,
            "provider": chosen.server.provider,
            "serverId": chosen.server.server_id,
            "serverUuid": chosen.server.uuid,
            "server": chosen.server.selection_name,
            "serverEndpoint": chosen.server.endpoint,
            "latency": round(chosen.latency, 2) if chosen.samples else None,
            "jitter": round(chosen.jitter, 2) if chosen.samples else None,
            "score": round(chosen.score, 2) if chosen.samples else None,
            "selectionScore": round(chosen.selection_score, 4)
            if chosen.selection_score is not None
            else None,
            "selectionFactors": chosen.selection_factors,
            "route": chosen.route,
            "defaultProvider": self.settings.default_provider,
            "probes": rows,
        }

    @staticmethod
    def _result_route(candidate: Server, result: Dict) -> Dict:
        details = result.get("serverDetails")
        if not isinstance(details, dict):
            return {}
        host = str(details.get("ip") or details.get("host") or "").strip()
        base_url = str(details.get("url") or candidate.base_url or "").strip()
        if not host and not base_url:
            return {}
        try:
            port = max(1, min(65535, int(details.get("port") or candidate.port or 0)))
        except (TypeError, ValueError):
            port = candidate.port
        if host:
            try:
                parsed = urlsplit(host if "://" in host else "//" + host)
                if parsed.hostname:
                    host = parsed.hostname
                    port = port or parsed.port or 0
            except ValueError:
                pass
        return measurement_route(
            Server(
                provider=candidate.provider,
                name=candidate.name,
                server_id=candidate.server_id,
                uuid=candidate.uuid,
                host=host,
                port=port,
                base_url=base_url,
                source=candidate.source,
            )
        )

    def select_best(self, requested: str = "auto") -> Tuple[Server, Dict, List[ProbeResult]]:
        warnings = []
        candidates = self.candidates(requested, warnings)
        if not candidates and warnings:
            raise ProviderUnavailableError(
                "No enabled servers are available for automatic selection: " + "; ".join(warnings)
            )
        probes = self.probe_candidates(candidates)
        ranked = self._rank_probes(probes)
        chosen = next((probe for probe in ranked if probe.succeeded), None)
        if (
            self.settings.selection_mode == "preferred"
            and self.settings.default_provider == "ookla"
            and (chosen is None or chosen.server.provider != "ookla")
        ):
            # Some Ookla catalogs supply only IDs. Use an eligible ID rather
            # than letting the native client choose a target outside the catalog.
            legacy = next(
                (
                    server for provider_id, server in candidates
                    if provider_id == "ookla" and server.server_id.isdigit()
                    and not server.host and not server.base_url
                ),
                None,
            )
            if legacy is not None:
                chosen = ProbeResult(server=legacy)
        if chosen is not None:
            chosen.route = measurement_route(chosen.server)
            if self.progress is not None:
                self.progress.update(
                    "target-selected",
                    f"Selected {chosen.server.selection_name}",
                    42,
                    provider=chosen.server.provider,
                    target=chosen.server.selection_name,
                    latency=round(chosen.latency, 2) if chosen.succeeded else None,
                    route=chosen.route,
                )
            method = {
                "preferred": "default-network-first",
                "adaptive": "adaptive-provider-ranking",
                "latency": "lowest-live-latency",
            }[self.settings.selection_mode]
            selection = self._selection_payload(chosen, ranked, method)
            if warnings:
                selection["warnings"] = warnings
            return chosen.server, selection, ranked

        # Legacy speedtest-cli cannot expose endpoint hosts for a preflight. It remains
        # a deliberate last resort because it performs its own server selection.
        legacy_candidate = next(
            (
                server
                for provider_id, server in candidates
                if provider_id == "ookla" and not server.host
            ),
            None,
        )
        if legacy_candidate is None:
            details = "; ".join([probe.error for probe in probes if probe.error] + warnings)
            raise ProviderUnavailableError(
                "No speedtest server passed the latency preflight"
                + (f": {details}" if details else "")
            )
        fallback = ProbeResult(
            server=Server(
                provider="ookla",
                name="Ookla automatic server",
                server_id="",
                source=legacy_candidate.source,
            )
        )
        selection = self._selection_payload(fallback, ranked, "provider-fallback")
        if warnings:
            selection["warnings"] = warnings
        return fallback.server, selection, ranked

    def _explicit_server(self, provider_id: str, server_key: str) -> Server:
        provider_id = provider_id.lower()
        if provider_id not in self.adapters:
            raise ServerNotFoundError(f"Unknown provider: {provider_id}")
        if not self.settings.providers.get(provider_id, False):
            raise ProviderUnavailableError(f"{provider_id} is disabled in Settings")

        if provider_id == "ookla" and (server_key in ("auto", "0", "") or server_key.isdigit()):
            return Server(
                provider="ookla",
                name="Ookla automatic server" if server_key in ("auto", "0", "") else "Ookla server",
                server_id="" if server_key in ("auto", "0", "") else server_key,
                source="custom",
            )

        for server in self._configured(provider_id, enabled_only=True):
            endpoint = (
                f"{server.host}:{server.port}"
                if server.host and server.port
                else server.host
            )
            if server_key in (server.uuid, server.server_id, server.host, endpoint):
                return server

        servers, warnings = self.servers_for_provider(provider_id)
        for server in servers:
            if server_key in (server.uuid, server.server_id):
                return server
        if warnings and not servers:
            raise ProviderUnavailableError(warnings[-1])

        if server_key in ("auto", "0") and servers:
            return servers[0]
        raise ServerNotFoundError(f"{provider_id} server {server_key} is not enabled or no longer exists")

    def run(self, provider_id: str = "auto", server_key: str = "auto") -> Dict:
        provider_id = provider_id.lower() or "auto"
        server_key = server_key.strip() if isinstance(server_key, str) else str(server_key)
        server_key = server_key or "auto"
        retries = []
        if self.progress is not None:
            self.progress.start(provider_id, server_key)
            self.progress.update(
                "selecting-target",
                "Checking the available measurement targets",
                5,
            )

        if provider_id == "auto" and server_key != "auto":
            matches = [
                server
                for server in self.settings.servers
                if (
                    server.enabled
                    and server.available
                    and self.settings.providers.get(server.provider, False)
                    and server.uuid == server_key
                )
            ]
            if len(matches) != 1:
                raise ServerNotFoundError(f"Auto selection server {server_key} was not found")
            provider_id = matches[0].provider
            server = matches[0]
            selection = {
                "method": "manual",
                "provider": provider_id,
                "serverId": server.server_id,
                "serverUuid": server.uuid,
                "server": server.selection_name,
                "probes": [],
            }
        elif server_key == "auto" or (provider_id == "auto" and server_key == "0"):
            server, selection, probes = self.select_best(provider_id)
            ranked = [probe for probe in probes if probe.succeeded]
            retries = [probe.server for probe in ranked if probe.server.key != server.key]
            if self.settings.selection_mode == "preferred":
                seen = {server.provider}
                alternatives, same_provider = [], []
                for candidate in retries:
                    if candidate.provider in seen:
                        same_provider.append(candidate)
                    else:
                        alternatives.append(candidate)
                        seen.add(candidate.provider)
                retries = alternatives + same_provider
            retries = retries[:MAX_TRANSFER_RETRIES]
        else:
            server = self._explicit_server(provider_id, server_key)
            selection = {
                "method": "manual",
                "provider": provider_id,
                "serverId": server.server_id,
                "serverUuid": server.uuid,
                "server": server.selection_name,
                "probes": [],
            }

        if self.progress is not None:
            self.progress.update(
                "preparing-transfer",
                f"Preparing {getattr(self.adapters[server.provider], 'label', server.provider)} "
                f"at {server.selection_name}",
                44,
                provider=server.provider,
                target=server.selection_name,
            )
        candidates = [server] + retries
        failures = []
        for candidate_index, candidate in enumerate(candidates):
            try:
                route = (
                    selection.get("route")
                    if candidate_index == 0
                    else None
                ) or measurement_route(candidate)
                if candidate_index == 0:
                    selection["route"] = route
                if self.progress is not None:
                    self.progress.update(
                        "preparing-transfer",
                        f"Using the OPNsense route through {route.get('interface') or 'the default egress'}",
                        44,
                        provider=candidate.provider,
                        target=candidate.selection_name,
                        route=route,
                    )
                if self.progress is None:
                    result = self.adapters[candidate.provider].run(
                        candidate,
                        self.settings,
                    ).as_dict()
                else:
                    result = self.adapters[candidate.provider].run(
                        candidate,
                        self.settings,
                        self.progress,
                    ).as_dict()
                if not route:
                    route = self._result_route(candidate, result)
                    if route:
                        selection["route"] = route
                if candidate_index:
                    selection["initialTarget"] = {
                        "provider": selection["provider"],
                        "server": selection["server"],
                    }
                    selection["method"] = "latency-fallback"
                    selection["provider"] = candidate.provider
                    selection["serverId"] = candidate.server_id
                    selection["serverUuid"] = candidate.uuid
                    selection["server"] = candidate.selection_name
                    retry_probe = next(
                        (
                            probe
                            for probe in probes
                            if probe.succeeded and probe.server.key == candidate.key
                        ),
                        None,
                    )
                    selection["latency"] = round(retry_probe.latency, 2) if retry_probe else None
                    selection["jitter"] = round(retry_probe.jitter, 2) if retry_probe else None
                    selection["score"] = round(retry_probe.score, 2) if retry_probe else None
                    selection["selectionScore"] = (
                        retry_probe.selection_score if retry_probe else None
                    )
                    selection["selectionFactors"] = (
                        retry_probe.selection_factors if retry_probe else {}
                    )
                    selection["route"] = route
                route = selection.get("route") or {}
                if route:
                    result.setdefault("network", {})["route"] = route
                selection["fallbackErrors"] = failures
                result["selection"] = selection
                result.setdefault("warnings", []).extend(selection.get("warnings", []))
                if self.progress is not None:
                    result["samples"] = self.progress.samples()
                    self.progress.complete(result)
                return result
            except (
                SpeedtestError,
                AttributeError,
                IndexError,
                KeyError,
                OverflowError,
                TypeError,
                ValueError,
            ) as exc:
                detail = str(exc) or type(exc).__name__
                failures.append(
                    f"{candidate.provider}/{candidate.server_id or candidate.name}: {detail}"
                )
        raise ProviderUnavailableError(
            "Speedtest failed on all selected candidates: " + "; ".join(failures)
        )
