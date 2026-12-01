# Speedtest for OPNsense

Speedtest measures internet and network performance **from the OPNsense
firewall**. It combines Cloudflare, LibreSpeed, Speedtest.net (Ookla), M-Lab
NDT7, and iperf3 in one interface for running tests, managing targets, and
reviewing results.

Open **Interfaces > Diagnostics > Speedtest** to use it.

## Features

- Measure download and upload throughput, latency, jitter, and packet loss
  when the selected provider reports them.
- Choose a provider and target for one test, or use automatic target selection
  with configurable latency probes and optional throughput history.
- Watch live gauges, test phases, and transfer samples when the measurement
  engine supplies them.
- Review saved results, selection evidence, route information, statistics,
  warnings, and provider-supplied result links.
- Search, sort, filter, include, and manage public and custom targets in one
  catalog, including targets from disabled providers.
- Schedule repeated tests independently of traffic shaping.
- Optionally create or update traffic-shaper pipes and review their change
  history.
- Export measurement and shaper history as CSV and add a Speedtest dashboard
  widget.
- Use OPNsense API and `configctl` actions for automation.

Tests generate real network traffic and can briefly use the full connection.
Only one Speedtest measurement runs at a time.

## Screenshots

**Live measurement:** download, upload, latency, and test progress.

![Speedtest overview showing live throughput, latency, and upload progress](images/overview.png)

**Adaptive selection:** target ranking, latency samples, and provider checks.
The server names in this example are redacted.

![Adaptive target selection showing ranked latency samples and provider checks](images/adaptive.png)

## How it works

1. The plugin loads enabled providers and their eligible public or custom
   targets. Public catalogs can be refreshed from provider sources.
2. An automatic run probes eligible targets and ranks them using the selected
   policy. A specific run uses the provider and target you choose.
3. The selected engine performs the transfer. If an automatic run fails, the
   plugin can retry other ranked targets.
4. The result is recorded locally with the available measurements and
   selection details. Scheduling and traffic-shaper updates are separate,
   optional functions.

The firewall's routing table determines the path to each target. Route
information is recorded when available, but a test is not bound to a
particular WAN interface or address family.

### Automatic selection

| Policy | How targets are ranked |
| --- | --- |
| **Default network first** | Prefers the configured default network when it is enabled and usable, then considers other providers. |
| **Adaptive** | Combines live latency and jitter with recent throughput history. Latency has a 60% weight, jitter 15%, and history 25%; sparse history is weighted less heavily. |
| **Lowest live latency and jitter** | Uses live probe results without throughput history. |

Lower scores rank higher. The default network setting initially points to
Ookla, but Ookla is not used until its terms have been accepted and its
provider is enabled. Other enabled, available providers can still be selected.

## Providers

| Provider | Client and targets | Measurements and requirements |
| --- | --- | --- |
| [Cloudflare](https://speed.cloudflare.com/) | Built-in HTTP adapter using a DNS-routed edge endpoint or a compatible custom target. | Download, upload, latency, and jitter. No external client is required; packet loss is not supplied. |
| [LibreSpeed](https://librespeed.org/) | Built-in HTTP adapter using the public LibreSpeed catalog or a compatible custom server. | Download, upload, latency, and jitter. Public servers are independently operated. |
| [Speedtest.net (Ookla)](https://www.speedtest.net/apps/cli) | The official Ookla CLI or a compatible existing `speedtest-cli`; targets are discovered by the client or selected by numeric ID. | Download, upload, latency, jitter, and packet loss when supplied. Explicit acknowledgement of the applicable terms is required. |
| [M-Lab NDT7](https://www.measurementlab.net/tests/ndt/) | Built-in TLS/WebSocket client using M-Lab Locate. No additional Python package is required. | Download, upload, and latency. M-Lab publishes measurement data and the client IP; explicit consent is required before discovery and use. |
| [iperf3](https://software.es.net/iperf/) | Native `iperf3` client and an operator-managed server; there is no public catalog. | TCP or UDP throughput. UDP can report jitter and packet loss at the configured offered rate. |

Cloudflare and LibreSpeed are enabled by default. iperf3 is also enabled by
default but needs an installed client and a custom target. Ookla and NDT7
start disabled until their required agreements are accepted. Existing saved
settings are preserved on upgrade.

The Cloudflare adapter uses HTTP endpoints from the firewall; it is not
Cloudflare's browser-based client or its WebRTC packet-loss test. NDT7 uses a
single TCP stream, so its throughput can differ from multi-stream tests.
iperf3 UDP reports throughput at the configured offered rate rather than a
general link-capacity measurement.

## Installation and upgrades

Install the package from an OPNsense package repository that provides it, or
build it from this repository on OPNsense or a FreeBSD build host matching the
firewall's ABI and architecture:

```sh
bmake -C benchmarks/speedtest package
ls benchmarks/speedtest/work/pkg/
```

Install the exact package produced by the build as root. For example, if the
file is named `os-speedtest-devel-1.0_59.pkg`:

```sh
pkg add ./benchmarks/speedtest/work/pkg/os-speedtest-devel-1.0_59.pkg
```

Use the actual filename and version from your build. The package can be named
`os-speedtest` or `os-speedtest-devel`, depending on the build.

Before upgrading or switching from another Speedtest package, back up
`/conf/config.xml` and `/var/db/speedtest`. Package variants and older
community packages can share installation paths; do not install overlapping
identities side by side. A locked package must be managed through the normal
OPNsense package workflow.

Cloudflare, LibreSpeed, and NDT7 use the built-in Python runtime. Ookla and
iperf3 require compatible native clients; use the provider's install control
when a client is missing. A compatible client already installed by the
operator is reused rather than claimed by the plugin.

## Get started

1. Open **Interfaces > Diagnostics > Speedtest**.
2. In **Settings > Providers**, review the provider details and enable the
   networks you want. Ookla and NDT7 display an agreement before enabling.
3. In **Settings > Targets**, refresh the public catalog and include the
   targets you want. Add a custom target if using your own server or iperf3.
4. In **Settings > Behavior**, choose the default network and automatic
   selection policy.
5. On **Overview**, select **Start speed test**. For a one-off provider or
   server, open **Run a specific test** and choose **Run with these options**.
6. Open **Results** to inspect, search, or export completed measurements.

## Settings

### Behavior

These settings control automatic runs. The defaults below apply to new
configurations; saved values can differ.

| Setting | Default | Purpose |
| --- | --- | --- |
| Default network | Speedtest.net (Ookla) | Preferred provider for **Default network first**, when enabled and usable. |
| Automatic selection | Default network first | Provider/target ranking policy. |
| Auto-check public target catalogs | On | Checks enabled provider catalogs when needed or when the refresh interval has elapsed. |
| Catalog refresh interval | 1,440 minutes | Minimum interval between automatic checks; range 60-525,600 minutes. |
| Maximum candidates per provider | 64 | Maximum targets considered per provider; range 1-100. |
| Latency samples | 3 | Number of probes per target; range 1-10. |
| Probe timeout | 3 seconds | Per-probe timeout; range 1-20 seconds. |
| Probe concurrency | 12 | Maximum concurrent target probes; range 1-32. |
| Transfer duration | 8 seconds | Duration per direction for compatible engines; range 2-30 seconds. Providers with fixed timing use their own duration. |
| Transfer streams | 3 | Concurrent streams for compatible HTTP and TCP iperf3 tests; range 1-8. |

### Providers

The provider overview shows enablement, availability, capabilities, target
counts, and links to each provider's website and policies. Configure provider
endpoints below the overview:

- **Cloudflare:** edge endpoint.
- **LibreSpeed:** public catalog URL.
- **Ookla:** provider enablement and the native client.
- **NDT7:** M-Lab Locate API URL.
- **iperf3:** provider enablement and the native client.

Enable a provider from either the overview or its settings. Where an
agreement is required, **I agree and continue** records the acknowledgement;
**Disagree / back out** leaves it disabled. Disabling a provider does not
remove its saved targets.

### Targets

**All targets** combines saved public and custom entries, even for disabled
providers. Filter by provider, source, provider state, target
inclusion/availability, or endpoint presence. Use the table's search,
sortable columns, and **Included** control to organize the list.

**Available** means a public target was present in the latest catalog; it is
not a guarantee that the server is reachable. Disabled providers and excluded
or unavailable targets are not eligible for normal automatic selection.
Manual catalog refresh can discover disabled providers when their client and
consent requirements permit it. Refreshing preserves inclusion choices and
custom targets.

Use **Custom target editor** to add, edit, or remove your own targets:

| Provider | Custom target information |
| --- | --- |
| Cloudflare / LibreSpeed | HTTP(S) base URL and, if needed, relative download, upload, latency, and IP paths. |
| Ookla | Numeric network target ID; an optional host and port can be used for latency preflight. |
| iperf3 | Server host, optional port (default `5201`), TCP/UDP transport, and UDP offered rate when applicable. |
| NDT7 | Provider-managed targets only; configure the Locate API instead. |

Custom target base URLs cannot contain credentials, query strings, or fragments.
Public targets display an HTTP(S) URL or a native `host:port` endpoint when
the provider supplies one. NDT7 access tokens are obtained for each test and
are not stored in the target catalog.

### Scheduling

Scheduling is off by default and is independent of traffic shaping. Enable
**Create scheduled speedtests**, configure the options, then choose **Save
and apply schedule**:

| Setting | Default | Purpose |
| --- | --- | --- |
| Frequency | 3 | Number of intervals distributed between midnight and 06:00; range 1-6. |
| Schedule offset | 3 minutes | Minute past each scheduled hour; range 0-59. |
| Multiple | 3 | Measurements attempted at each interval; range 1-5. |

Scheduled runs use the configured automatic selection policy. Check the
OPNsense cron configuration and **System > Log Files > Speedtest** to confirm
that scheduled runs are occurring. Consider provider data policies and
bandwidth usage before scheduling frequent tests.

### Traffic shaping

Automatic shaping is optional and disabled by default. Review the selected WAN
interface and existing rules before enabling it. Shaping and scheduling can be
used independently.

| Setting | Default | Purpose |
| --- | --- | --- |
| WAN interface | `wan` | Interface whose shaper rules and pipes are managed. |
| WAN type | Ethernet, fibre, cable | Select Ethernet, VDSL2/PTM, or ADSL/ATM for line-overhead calculations. |
| Download / upload threshold | 90% each | Percentage of the measured rate used for each pipe; range 50-100%. |
| Days of results | 1 | Recent history used to calculate the rate; range 1-30 days. |
| Minimum change | 2% | Change threshold used when deciding whether to update a pipe; range 0-100%. |

The calculation uses the best valid hourly and daily results, rejects high
outliers, lowers rates when necessary, and raises them more conservatively
after repeated healthy results. UDP iperf3 measurements are not used as
capacity estimates.

- **Save shaper settings** saves the configuration.
- **Create shaper** can create missing pipes, queues, and rules for the chosen
  interface. Rules created by the plugin exclude the firewall's own address.
- **Apply now** requests an immediate update. Missing or ambiguous pipe
  assignments are reported without changing pipe rates.
- **Set MSS clamping**, when offered, applies the suggested interface setting.
- **Pipe update history** records changes and can be exported or cleared.

When enabled, the shaper task is scheduled 35 minutes after the last
configured measurement interval. **Shaper calculations use the shared
measurement history, not a per-WAN history.** On multi-WAN systems, make sure
the history represents the selected link and verify the actual measurement
route before using automatic shaping.

### About

**Settings > About** shows the installed package version, build hash, OPNsense
ABI and architecture, plus each provider engine, client availability, and
target readiness. It also contains command-line and automation help.

## Results, history, and privacy

The **Results** page displays aggregate statistics and a chart of the latest
20 measurements. Search up to 5,000 displayed results by date, provider,
target, or location. Select **View** on a result for the recorded measurement,
transfer timeline, target checks, selection rationale, route, and warnings
when available. Times are displayed in the browser's local time zone.

**Export CSV** downloads the complete local measurement history. **Clear
history** clears local measurement history, including any remaining legacy
CSV. Shaper update history has separate export and clear controls. The
dashboard widget shows the latest measurement and aggregate values.

Measurement history is stored under `/var/db/speedtest` and may include the
client IP, provider, target, route, measurements, provider metadata, and
selection evidence. Protect backups and exported CSV files accordingly.
Configuration and history are retained across normal package uninstall and
reinstall; an existing legacy CSV is imported when no current history exists.

Providers can see your firewall's public IP and measurement traffic.
Automatic selection may probe more than one enabled provider, and a failed
transfer may be retried against another target. Provider-side retention and
sharing are controlled by each provider:

- [Ookla terms](https://www.speedtest.net/about/eula) and
  [privacy policy](https://www.speedtest.net/about/privacy): review the CLI's
  restrictions for personal, commercial, and network-device use.
- [M-Lab privacy policy](https://www.measurementlab.net/privacy/): NDT7
  publishes measurement data and the client IP under CC0. M-Lab recommends
  no more than four automated tests per day.
- [Cloudflare privacy policy](https://www.cloudflare.com/privacypolicy/) and
  [service terms](https://www.cloudflare.com/website-terms/).
- LibreSpeed server operators set their own policies; iperf3 sends traffic to
  the server you configure.

Clearing local history cannot delete data already held or published by a
provider. Review the linked terms and policies before enabling a provider.

## Automation

Run these commands on the firewall:

```sh
configctl speedtest about
configctl speedtest providers
configctl speedtest serverlist-provider all
configctl speedtest discover all
configctl speedtest run-provider auto auto
configctl speedtest progress
configctl speedtest results 1000
configctl speedtest showrecent
```

`serverlist-provider all` lists targets eligible for measurement;
`discover all` returns discoverable public targets but does not itself save
them to the catalog. Running a test consumes bandwidth and saves its result.

The plugin also exposes OPNsense API endpoints under `/api/speedtest/`, for
example:

| Endpoint | Purpose |
| --- | --- |
| `service/providerlist`, `service/about`, `service/serverlist/all` | Provider status, package information, and eligible targets. |
| `service/run/auto/auto`, `service/progress` | Start an automatic test and read progress. |
| `service/results/1000`, `service/showrecent`, `download/csv` | Read or export results. |
| `settings/search_server`, `settings/refresh_servers/all/0` | Search the saved target catalog or refresh public targets. |
| `settings/add_server`, `settings/set_server/<uuid>`, `settings/del_server/<uuid>` | Manage custom targets. |
| `shaper/apply`, `shaper/history`, `shaper/export` | Apply pipe updates or inspect/export shaper history. |

Mutating operations require `POST` and the appropriate OPNsense privilege.
The traffic-shaper API has a separate privilege. See the
[OPNsense API documentation](https://docs.opnsense.org/development/api.html)
for authentication.

## Troubleshooting

- **A provider cannot be enabled:** review its agreement, check client
  availability in **Providers** or **About**, and inspect the status message.
  Do not force-install a client built for an incompatible firewall ABI.
- **No target is available:** refresh the catalog and check provider
  enablement, target inclusion, availability, DNS, and firewall connectivity.
  iperf3 requires an operator-managed target; NDT7 discovery requires consent.
- **A test fails or lacks a metric:** inspect **Measurement details** and
  **System > Log Files > Speedtest**. Metrics such as packet loss are blank
  when the selected engine does not supply them.
- **A scheduled test or shaper update does not occur:** check the saved
  schedule, OPNsense cron configuration, shaper settings, and Speedtest logs.
- **Shaper pipes are not updated:** verify that enabled rules identify one
  unambiguous pipe per direction for the selected interface and that suitable
  recent results exist.

## Development and license

From the repository root:

```sh
python3 -m unittest discover \
  -s benchmarks/speedtest/tests -p 'test_*.py'
node --test benchmarks/speedtest/tests/test_speedtest_view.js
```

The plugin code uses the BSD-2-Clause license; source files retain their
individual copyright notices. Provider services and optional native clients
have their own licenses and terms.
