# Speedtest for OPNsense

Speedtest measures internet and network performance **from the OPNsense
firewall**. It combines Cloudflare, LibreSpeed, Speedtest.net (Ookla), M-Lab
NDT7, and iperf3 in one interface for running tests, managing targets, and
reviewing results.

Open **Interfaces > Diagnostics > Speedtest** to use it.
See the [privacy statement](#privacy-statement) before enabling a provider.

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

The screenshots show a real installation and measurement history. Personal
identifiers, IP addresses, private target details, and chart timestamps have
been omitted or generalized; results vary by connection and provider.

![Overview with a completed LibreSpeed measurement and throughput, latency, and jitter gauges](screenshots/overview.png)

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
information is recorded when available. Measurement details present the
interface, source address, gateway, destination address, and address family
from the route lookup where available. This is diagnostic information; a test
is not bound to a particular WAN interface or address family.
Selected-target details show the target name and available identifier; the
test server's location is shown separately when provided.

### Automatic selection

| Policy | How targets are ranked |
| --- | --- |
| **Default network first** | Prefers the configured default network when it is enabled and usable, then considers other providers. |
| **Adaptive** | Combines live latency (60%) and jitter (15%) with recent download (12.5%) and upload (12.5%) history. Sparse history counts less; missing history is not penalized. |
| **Lowest live latency and jitter** | Uses live probe results without throughput history. |

Lower scores rank higher. New configurations use LibreSpeed as the default
network and Adaptive selection. Adaptive and Lowest live latency compare
eligible providers without preferring the default network; the saved preference
is used by Default network first. Existing choices are preserved on upgrade.
Ookla is not used until its terms have been accepted and its provider is enabled.

Adaptive uses the median of up to 20 recent measurements for each direction,
preferring the target's history and falling back to provider history. A
direction's influence increases over its first five measurements. Missing
directions do not inherit the other direction's speed. iperf3 history is used
only when recorded as TCP; UDP reflects an offered rate. Live-probe
risks use a median-based scale rather than the slowest candidate. Scores
depend on the eligible candidates and should not be compared across runs
with different candidate sets. Provider methods and network paths differ;
history describes reported performance, not measurement accuracy or a
guaranteed link-capacity estimate. Older saved results retain their original
scoring details.

## Providers

| Provider | New configuration | Engine | Servers / endpoints |
| --- | --- | --- | --- |
| [Cloudflare](#cloudflare) | Enabled | Built-in HTTP | DNS-routed edge or compatible custom endpoint |
| [LibreSpeed](#librespeed) | Enabled | Built-in HTTP | Public catalog or compatible custom server |
| [Speedtest.net (Ookla)](#speedtestnet-ookla) | Disabled until agreement | Native CLI | Client-discovered servers or numeric target ID |
| [M-Lab NDT7](#m-lab-ndt7) | Disabled until agreement | Built-in TLS/WebSocket | M-Lab Locate; no custom targets |
| [iperf3](#iperf3) | Enabled | Native `iperf3` client | Operator-managed server; no public catalog |

These are defaults for new configurations; saved settings are preserved on
upgrade. A capability means the adapter can report that metric, not that every
test will supply it. Latency methods differ between providers, so results are
not necessarily directly comparable. In **Settings > Providers**, select a
provider name to open its settings, reference links, and **View capabilities**
control. Review the linked provider policies, which may change independently
of this plugin.

### Cloudflare

**Operator and history:** Cloudflare, Inc.; [Speed Test launched in 2020](https://blog.cloudflare.com/test-your-home-network-performance/).
The [upstream measurement library](https://github.com/cloudflare/speedtest)
uses the MIT license; Cloudflare's [service terms](https://www.cloudflare.com/website-terms/)
and [privacy policy](https://www.cloudflare.com/privacypolicy/) also apply.

[Cloudflare Speed Test](https://speed.cloudflare.com/) uses the built-in HTTP
engine, with `https://speed.cloudflare.com` as the default DNS-routed edge.
You can change the edge endpoint or add a compatible custom target. Tests
measure download, upload, and HTTP-probe latency and jitter; packet loss is
not supplied. This is not Cloudflare's browser-based client or its WebRTC
packet-loss test. The adapter uses the service's `/__down` and `/__up`
endpoints, which are not a versioned API. Automated non-browser use is not
explicitly addressed by the service terms reviewed; check the current terms.
Cloudflare's browser test cites up to 200 MB, but this adapter's transfer
volume depends on the connection and settings and can be higher.

Cloudflare's [Speed Test disclosure](https://radar.cloudflare.com/speedtest)
describes truncating IPv4 addresses to `/24` and IPv6 addresses to `/48`, and
sharing anonymized measurement information with partners. This plugin does
not call the browser result-sharing endpoint; service-side data handling is
governed by Cloudflare's policies.

### LibreSpeed

**Operator and history:** LibreSpeed is a community project; its repository
dates to 2016 and its earliest listed release is from 2017. Its
[source](https://github.com/librespeed/speedtest) is licensed under LGPL-3.0.
Consult the selected server operator for its privacy and retention practices.

[LibreSpeed](https://librespeed.org/) uses the built-in HTTP engine. Its
default public catalog is `https://librespeed.org/backend-servers/servers.json`;
you can change the catalog URL or add your own compatible server. Tests
measure download, upload, and HTTP-probe latency and jitter, but not packet
loss. Public servers are independently operated and may have different
availability, performance, and data policies.

### Speedtest.net (Ookla)

**Operator and history:** Ookla, LLC operates Speedtest.net, launched in 2006;
the official [Speedtest CLI was announced in 2019](https://www.ookla.com/articles/introducing-speedtest-cli).
The official CLI is proprietary. Read its [EULA](https://www.speedtest.net/about/eula)
and [privacy policy](https://www.speedtest.net/about/privacy).

[Speedtest.net](https://www.speedtest.net/apps/cli) uses the official Ookla
CLI or a compatible existing `speedtest-cli`. Review and accept the applicable
agreement before enabling it. The CLI measures download, upload, and latency;
the official client can report jitter, and packet loss is shown only when the
client supplies it.

Servers come from the client or a custom numeric target ID. Some legacy CLI
catalogs provide IDs without endpoint addresses, so the plugin cannot
latency-probe those entries. They can still be selected by ID; a custom
target can include a host and port for automatic latency preflight.

**Important:** The official CLI EULA prohibits installation or use on routers,
modems, and other non-personal computer devices. Accepting the dialog does not
override those terms. Do not use the official CLI on a firewall unless you have
permission to do so; leave the provider disabled if you cannot comply.

### M-Lab NDT7

**Operator and history:** Measurement Lab has hosted NDT since 2009 and
[introduced NDT7 in 2020](https://www.measurementlab.net/blog/ndt7-introduction/).
Its [reference server](https://github.com/m-lab/ndt-server) is Apache-2.0
licensed. Review the [privacy policy](https://www.measurementlab.net/privacy/)
and [acceptable use policy](https://www.measurementlab.net/aup/).

[M-Lab NDT7](https://www.measurementlab.net/tests/ndt/) uses a built-in
TLS/WebSocket client and discovers provider-managed servers through M-Lab
Locate. It obtains fresh, short-lived test URLs for each run rather than
storing their access tokens in the catalog. Custom NDT7 targets are not
supported, and no additional Python packages are required.

M-Lab also offers a [browser-based speed test](https://speed.measurementlab.net/).
It measures the browser's connection rather than running from the firewall and
requires acceptance of M-Lab's data policy.

NDT7 measures download and upload using a single TCP stream, with TCP
round-trip or connection latency. It does not supply final jitter or packet
loss, and single-stream throughput can differ from multi-stream results.
Upload uses server-reported application goodput when available, falling back
to server TCP counters or an explicitly labeled client-sent estimate.
When available, the plugin shows the download-side TCP retransmitted-byte
percentage separately from packet loss. M-Lab Locate may also return an
approximate client coordinate used for server selection; it can represent a
region or country rather than the client's actual position.
M-Lab publishes measurement data and the client IP and retains the data
indefinitely; explicit consent is required before discovery or use. Its policy
recommends no more than four automated tests per day and randomized test times.

### iperf3

**Operator and history:** iperf3 is developed by ESnet / Lawrence Berkeley
National Laboratory; its [development began by 2010](https://software.es.net/iperf/faq.html)
and stable 3.x releases date to 2014. The
[upstream project](https://github.com/esnet/iperf) uses a three-clause BSD
license with additional provisions; review its
[LICENSE](https://github.com/esnet/iperf/blob/master/LICENSE).

[iperf3](https://software.es.net/iperf/) requires the native client and a
reachable iperf3 server you manage or have permission to use. Add its host,
port, and TCP or UDP transport in **Settings > Servers & endpoints**; the
default port is `5201`. The server must support reverse tests and permit TCP control
connections and, for UDP tests, UDP traffic on the selected port. There is
no public catalog.

TCP and UDP tests report throughput and TCP-connect latency. TCP-probe
variation can provide jitter; UDP can report jitter and packet loss. UDP
throughput is measured at the configured offered rate, not as a general
link-capacity estimate. A UDP rate of zero uses `100 Mbps`. iperf3 3.17 and
later can provide live transfer samples; older compatible versions provide
the final result.

### Client reconciliation

Cloudflare, LibreSpeed, and NDT7 use built-in engines. Ookla and iperf3 need
compatible native clients. Changing a provider's switch in the UI checks
whether its client is needed:

- If an enabled provider's client is missing, Speedtest attempts installation
  and then checks that the client is available. If setup fails, the provider
  can remain enabled but unavailable; review the warning and use **Retry
  client installation** in **Settings > Providers**.
- Opening the page alone does not install a client. For example, iperf3 is
  enabled by default on a new configuration, but a missing client requires a
  provider switch or the retry control.
- When a provider is disabled, Speedtest attempts to remove its client only
  if Speedtest installed it and no enabled provider or installed package
  requires it. Existing operator-installed clients are reused and preserved.
  A client that cannot be safely removed remains installed, with a message and
  an **unused-client cleanup** retry when applicable.
- A broken existing client is not automatically replaced; repair it before
  retrying. Disabling a provider does not remove its saved targets or erase
  an accepted agreement.

For Ookla, installation may also add `libidn2` if needed. Cleanup preserves
it while the official `speedtest` package or binary is present or another
installed package requires it. Direct API changes do not invoke the UI's
reconciliation; see [Automation](#automation) for the separate dependency
actions.

## Installation and upgrades

Install the package from an OPNsense package repository that provides it, or
build it from this repository on OPNsense or a FreeBSD build host matching the
firewall's ABI and architecture:

```sh
bmake -C benchmarks/speedtest package
ls benchmarks/speedtest/work/pkg/
```

Install the exact package produced by the build as root. For example, if the
file is named `os-speedtest-devel-1.0_64.pkg`:

```sh
pkg add ./benchmarks/speedtest/work/pkg/os-speedtest-devel-1.0_64.pkg
```

Use the actual filename and version from your build. The package can be named
`os-speedtest` or `os-speedtest-devel`, depending on the build.

Before upgrading or switching from another Speedtest package, back up
`/conf/config.xml` and `/var/db/speedtest`. Package variants and older
community packages can share installation paths; do not install overlapping
identities side by side. A locked package must be managed through the normal
OPNsense package workflow.

For optional native clients and their installation and removal behavior, see
[Client reconciliation](#client-reconciliation).

## Get started

1. Open **Interfaces > Diagnostics > Speedtest**.
2. In **Settings > Providers**, review the provider details and enable the
   networks you want. Each provider displays an agreement when switched on;
   use the client retry control if a required client is unavailable.
3. In **Settings > Servers & endpoints**, refresh the public catalog and
   include the targets you want. Add a custom target for your own server or iperf3.
4. In **Settings > Behavior**, choose the default network and automatic
   selection policy.
5. On **Overview**, select **Start speed test**. For a one-off provider or
   server, open **Run a specific test** and choose **Run with these options**.
6. Open **Results** to inspect, search, or export completed measurements.

**Measurement details** opens during a run with placeholders for information
not yet available. The activity chart and selected target update as the
provider reports them. A shareable-result link appears only when supplied.
The jitter meter shows the final result's jitter when available. If
the provider does not supply one, it can instead show clearly labeled
target-check jitter from at least two pre-test samples. HTTP, TCP-connection,
and UDP jitter methods differ and should not be treated as identical.
The run controls require at least one selectable target from an enabled,
available provider. For iperf3, add and enable your own server first.

## Settings

Switches and selections save when changed; text and number fields save when
you finish editing them. The status shows saving or errors, with **Retry**
when needed. Invalid entries are not saved. Custom server dialogs retain an
explicit **Save** because their fields must be validated together.

### Behavior

These settings control automatic runs. The defaults below apply to new
configurations; saved values can differ.

Numeric settings require whole numbers within the ranges below; negative values
and fractions are not accepted. Invalid entries are highlighted before saving.

| Setting | Default | Purpose |
| --- | --- | --- |
| Default network | LibreSpeed | Preferred provider for **Default network first**, when enabled and usable. |
| Automatic selection | Adaptive | Provider/target ranking policy. |
| Auto-check public target catalogs | On | Starts a catalog check when enabled providers need a refresh; discovery may also contact eligible disabled providers. See the [privacy statement](#privacy-statement). |
| Catalog refresh interval | 1,440 minutes | Minimum interval between automatic checks; range 60-525,600 minutes. |
| Maximum candidates per provider | 64 | Maximum targets considered per provider; range 1-100. |
| Latency samples | 3 | Number of probes per target; range 1-10. |
| Probe timeout | 3 seconds | Per-probe timeout; range 1-20 seconds. |
| Probe concurrency | 12 | Maximum concurrent target probes; range 1-32. |
| Transfer duration | 8 seconds | Duration per direction for compatible engines; range 2-30 seconds. Providers with fixed timing use their own duration. |
| Transfer streams | 3 | Concurrent streams for compatible HTTP and TCP iperf3 tests; range 1-8. |

### Providers

The provider overview shows enablement and selectable server and endpoint
counts. Select a provider name to jump to its settings, where you can view
capabilities and follow links to the README, official site, source, privacy
information, and terms. A provider whose client cannot be started shows an
actionable warning. Configure provider settings below the overview:

![Provider overview with enablement and selectable server counts](screenshots/providers.png)

- **Cloudflare:** edge endpoint.
- **LibreSpeed:** public catalog URL.
- **Ookla:** provider enablement and the native client.
- **NDT7:** M-Lab Locate API URL.
- **iperf3:** provider enablement and the native client.

For Cloudflare, LibreSpeed, and NDT7, **Reset to official URL** immediately
restores and saves that provider's default address without changing its
enablement, agreement, or other settings. Changing or resetting an address
does not refresh existing public catalog entries; refresh the catalog when
you want to update them. Custom entries are preserved.

![Provider details, capability information, and reference links](screenshots/provider-details.png)

Provider addresses must be HTTP(S), without credentials or fragments; the
Cloudflare endpoint also cannot have a query string. Leave an address blank to
use its official default. Addresses cannot contain whitespace or backslashes
and are limited to 2,048 bytes.

Enable a provider from either the overview or its settings. Each time you
switch one on, review its disclosure and choose **I agree and continue**;
**Disagree / back out** leaves it disabled. Existing enabled providers are
not disabled on upgrade. Ookla and M-Lab additionally retain the consent
required for their discovery and measurement. Disabling a provider does not
remove its saved targets.

### Servers and endpoints

**All servers & endpoints** combines saved public and custom entries, even for
disabled providers. A measurement target can be a server or an endpoint such
as Cloudflare's DNS-routed edge. Filter by provider, source, provider state,
target inclusion/availability, or endpoint presence. Use the table's search,
sortable columns, and **Included** control to organize the list.

![Server and endpoint catalog filtered to public Cloudflare entries](screenshots/servers-endpoints.png)

For public targets, **Present** means the target was returned by that provider's
last successful catalog check. **Not returned** means it was absent from that
response; it does not prove that the target is offline. Custom targets show
**Configured** and still require a successful connection. Inclusion is a
separate operator choice, and disabled providers or excluded targets are not
eligible for normal automatic selection.

[M-Lab Locate](https://github.com/m-lab/locate/blob/main/USAGE.md#locate-servers-near-the-client)
returns up to four recommendations per check, and its choices can change.
Older targets remain saved to preserve inclusion choices, so a provider may
show, for example, four selectable saved targets out of eight saved records.
Automatic M-Lab measurements request current recommendations again, even if
automatic catalog checks are off. They respect saved exclusions and use the
short-lived URLs in memory; no access tokens are saved in the catalog.
Specific targets can disappear from a new response, in which case refresh the
catalog and choose another target. If no saved M-Lab targets are selectable,
refresh the catalog or check their inclusion before starting from the UI.

iperf3 has no public catalog. `0 of 0` means no operator-managed server is
configured, even if the iperf3 client is enabled. Add a custom server before
running an iperf3 test.

Manual catalog refresh can discover disabled providers when their client and
consent requirements permit it. Refreshing preserves inclusion choices and
custom targets. **Last catalog update (any provider)** is a shared timestamp:
it does not indicate that every provider was checked. The automatic refresh
interval also uses this shared timestamp, so a single-provider update can
delay the next automatic check of other providers.

Use **Custom servers & endpoints** to add, edit, or remove your own targets:

| Provider | Custom target information |
| --- | --- |
| Cloudflare / LibreSpeed | HTTP(S) base URL and, if needed, relative download, upload, latency, and IP paths. |
| Ookla | Numeric network target ID; an optional host and port can be used for latency preflight. |
| iperf3 | Server host, optional port (default `5201`), TCP/UDP transport, and UDP offered rate when applicable (blank or zero uses `100 Mbps`). |
| NDT7 | Provider-managed targets only; configure the Locate API instead. |

Custom target base URLs cannot contain credentials, query strings, or fragments.
The optional port accepts whole numbers from 1 to 65,535; the optional UDP
offered rate accepts whole numbers from 0 to 1,000,000 Mbps. Leave either blank
to use its default.
Public targets display an HTTP(S) URL or a native `host:port` endpoint when
the provider supplies one. An empty endpoint can be expected when a client
returns only a target ID. NDT7 access tokens are obtained for each test and
are not stored in the target catalog.

### Scheduling

Scheduling is off by default and is independent of traffic shaping. Enable
**Create scheduled speedtests** and configure the options. Valid changes save
automatically; changing enablement, frequency, or offset also synchronizes
the scheduled tasks. The measurement count takes effect on the next run:

| Setting | Default | Purpose |
| --- | --- | --- |
| Frequency | 3 | Number of intervals distributed between midnight and 06:00; range 1-6. |
| Schedule offset | 3 minutes | Minute past each scheduled hour; range 0-59. |
| Multiple | 3 | Measurements attempted at each interval; range 1-5. |

These fields require whole numbers within the listed ranges; negative values
are not accepted. Invalid entries are highlighted before saving or applying.

Scheduled runs use the configured automatic selection policy. Check the
OPNsense cron configuration and **System > Log Files > Speedtest** to confirm
that scheduled runs are occurring. Consider provider data policies and
bandwidth usage before scheduling frequent tests. The scheduled command checks
whether scheduling is enabled before each measurement, so disabling or
resetting the schedule stops any remaining measurements in a batch.

### Factory reset

In **Settings > About**, **Reset Speedtest settings** restores the package's
new-install defaults after confirmation. It removes saved provider agreements,
custom and cached targets, and all Speedtest scheduling and shaping settings,
and removes the Speedtest-owned cron jobs. LibreSpeed is the default provider
with Adaptive selection; Cloudflare, LibreSpeed, and iperf3 are enabled, while
Ookla and M-Lab are disabled and require agreement to enable. Scheduling and
automatic shaping are off. Automatic catalog checks are on and may contact
Cloudflare and LibreSpeed after the page reloads. Independently created cron
jobs are not removed.

The reset preserves measurement and shaper history, existing firewall shaper
rules and pipes, interface MSS settings, and installed clients. OPNsense
configuration backups are also retained. Reset requires write access to both
Speedtest and its separate Traffic shaper privilege; active tests, catalog
checks, shaper operations, and settings updates must finish first. If cron
cannot restart, the page reports that settings were reset but old scheduled
tasks may still run; restart cron with `configctl cron restart`, or reload and
retry the reset.

### Traffic shaping

Automatic shaping is optional and disabled by default. Review the selected WAN
interface and existing rules before enabling it. Shaping and scheduling can be
used independently. Settings save automatically; enabling the shaper updates its
scheduled task, but does not create rules or immediately change pipe rates.

![Traffic shaping settings with thresholds, history window, and safety controls](screenshots/traffic-shaping.png)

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
ABI and architecture, plus each provider's client or built-in engine and its
capabilities. It also contains command-line and automation help.

## Results and history

The **Results > Overview** tab displays aggregate statistics and throughput
and latency charts for the latest 20 available measurements. Latency methods
can differ by provider. **Measurements** searches up to 5,000 saved results,
including their recorded details, and offers a network filter, column
selection, and pagination. Select **View** for the recorded measurement,
transfer timeline, target checks, selection rationale, route, warnings, and
raw saved data when available. Raw records can contain IP addresses and route
information. Times are displayed in the browser's local time zone.
Provider warnings are listed individually in measurement details and saved
results. Target checks group endpoints and their available latency, jitter,
sample counts, and adaptive-selection metrics by provider. Saved network
details use labeled fields for available transfer sizes, durations, protocols,
and provider-specific measurements; additional fields and the original record
remain available in the inspector. Transfer sizes use decimal units.
Cloudflare edge-trace details describe a separate request and may differ from
the measurement transfers.

Client location and ISP / network appear beside the external IP only when the
provider supplies them. Locations are estimates, not the test server's
location, and can differ between providers or network routes. The plugin does
not perform a separate IP-geolocation lookup.

| Provider | Client details available to this plugin |
| --- | --- |
| Cloudflare | External IP and country code from the edge trace when supplied; the edge location is a server detail. |
| LibreSpeed | External IP and optional ISP, location, or time zone supplied by the selected backend. |
| Speedtest.net (Ookla) | External IP and ISP from the official client; legacy output may include client coordinates or country. |
| M-Lab NDT7 | External IP and optional approximate coordinates from the existing Locate response; no ISP in the immediate NDT7 response. |
| iperf3 | No public IP, ISP, or client location is supplied by the protocol. |

![Results summary with recent throughput and latency charts](screenshots/results.png)

**Export CSV** downloads the complete local measurement history. **Clear
history** clears local measurement history, including any remaining legacy
CSV. Shaper update history has separate export and clear controls. The
dashboard widget shows the latest measurement and aggregate values.

## Privacy statement

You choose which measurement providers to use. Speedtest stores results on
the firewall and contacts providers to discover or test targets. A contacted
service can see the connection's source IP address, typically your
firewall's public IP, along with information associated with that request or
test. Provider retention and sharing are governed by the provider or server
operator, not by this plugin.

### Information stored on the firewall

Measurement history is stored under `/var/db/speedtest`. A result may contain
the date, client IP, provider, target, connection route, throughput, latency,
jitter, packet loss, test samples, selection evidence, warnings, and
provider-supplied metadata such as ISP, location, or a result link.
Configuration, including provider enablement and agreement settings, is stored
in the OPNsense configuration. Protect configuration backups and exported CSV
files accordingly.

Configuration and history are retained across normal package uninstall and
reinstall; an existing legacy CSV is imported when no current history exists.
**Results > Clear history** clears the local measurement history. Shaper
history has its own clear action. Neither action removes information already
stored or published by a provider.

### Information available to providers

| Provider | Information and policy |
| --- | --- |
| **Cloudflare** | Receives the source IP and HTTP measurement requests; it can infer network or location information and process measurement data under its [privacy policy](https://www.cloudflare.com/privacypolicy/) and [terms](https://www.cloudflare.com/website-terms/). This adapter does not submit results to the browser result-sharing endpoint. |
| **LibreSpeed** | The selected server receives the source IP and HTTP request metadata and may return ISP or location information. Public servers are independently operated, so their own policies determine retention and logging. The adapter does not enable LibreSpeed result sharing. |
| **Speedtest.net (Ookla)** | The CLI communicates the source IP, ISP/device and connection metadata, selected server, and measurements; a shareable result may be provided. Review Ookla's [privacy policy](https://www.speedtest.net/about/privacy) and [CLI EULA](https://www.speedtest.net/about/eula), which prohibits official CLI use on routers, modems, and other non-personal computers. |
| **M-Lab NDT7** | M-Lab publishes measurement data and the client/router IP under CC0, and may archive connection metadata. Review the [M-Lab privacy policy](https://www.measurementlab.net/privacy/) and [acceptable use policy](https://www.measurementlab.net/aup/). M-Lab recommends no more than four automated tests per day. |
| **iperf3** | The operator-selected server receives the client connection, test traffic, and counters. The adapter does not automatically publish results to a cloud service; the server operator may retain its own data. |

Automatic selection may probe several enabled providers before choosing a
target, and a failed transfer may be retried against another target.

### Agreements and your choices

- On a new configuration, Cloudflare, LibreSpeed, and iperf3 are enabled by
  default; Ookla and M-Lab remain disabled until their agreements are accepted.
- In **Settings > Providers**, switch off any provider you do not want used
  for new measurements. You can also exclude individual targets in
  **Settings > Servers & endpoints**.
- Every manual provider enablement displays its agreement. Read the linked
  details and choose **I agree and continue** only if you accept them.
  **Disagree / back out** leaves the provider disabled.
- You can disable a provider later. Disabling it stops its selection for new
  measurements, but does not erase the saved acknowledgement or recall data
  already held by the provider. Re-enabling it requires a new acknowledgement.
- Catalog discovery is separate from measurement enablement. A manual refresh
  or an automatic catalog check can contact a disabled provider if its
  discovery, client, and consent requirements are met. Automatic checks are
  enabled by default and can run when the Speedtest page opens, even before a
  test. To avoid future automatic checks, turn off **Auto-check public target
  catalogs** in **Settings > Behavior**. Automatic tests of an enabled M-Lab
  provider still contact Locate for current targets. To avoid contacting a
  provider, turn off automatic catalog checks, disable it, and avoid manual
  discovery.

M-Lab's published data cannot be recalled by clearing local history or
disabling the provider. Consult each provider's policy for its retention,
sharing, and data-request options.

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
| `settings/toggle_provider/<provider>/<0-or-1>` | Change provider enablement; each off-to-on transition requires `acceptConsent=1` in the POST. |
| `settings/reset_provider_url/<provider>` | Restore the official Cloudflare, LibreSpeed, or NDT7 URL without changing other settings. |
| `settings/factory_reset` | Restore package defaults with `confirm=1`; requires write access and both Speedtest and Traffic shaper privileges. |
| `service/installprovider/<provider>`, `service/removeprovider/<provider>` | Request installation or cleanup of an optional provider client. |
| `settings/search_server`, `settings/refresh_servers/all/0` | Search the saved target catalog or refresh public targets. |
| `settings/add_server`, `settings/set_server/<uuid>`, `settings/del_server/<uuid>` | Manage custom targets. |
| `shaper/autosave` | Save shaper settings and synchronize cron when timing or enablement changes. |
| `shaper/apply`, `shaper/history`, `shaper/export` | Apply pipe updates or inspect/export shaper history. |

Mutating operations require `POST` and the appropriate OPNsense privilege.
The same acknowledgement is required when enabling a provider through
`settings/set`; accepting it does not override a provider's terms.
API callers changing provider state directly must check the `dependency`
fields in `service/providerlist` and call the dependency actions when needed;
the UI performs this reconciliation after a provider switch. First
enabling Ookla or NDT7 through the API requires `acceptConsent=1`, which must
reflect the operator's prior acceptance of the provider's terms.
The traffic-shaper API has a separate privilege. See the
[OPNsense API documentation](https://docs.opnsense.org/development/api.html)
for authentication.

## Troubleshooting

- **A provider cannot be used:** review its agreement and any warning in
  **Providers**. Retry client installation if offered, and check the client
  details in **About**. Do not force-install a client built for an incompatible
  firewall ABI.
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
