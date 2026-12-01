# History, RRD, and retention

The default cadence is 60 seconds, configurable from 15 to 3600. The default
retention is seven days. One private SQLite database stores bounded normalized
samples, events, and a singleton latest snapshot. Writes use an immediate
transaction, age pruning, and a 256 MiB database-page budget.

Reports cap event and sample rows according to the OPNsense settings and stop
above the serialization budget. Limits are disclosed as truncation; missing
samples are not fabricated.

Fresh installations enable the supplemental native feed. Saved opt-outs remain
unchanged. Native RRD files use canonical `hardware-health-*` identifiers:

- `hardware-health-nvmeN-temperature-hardware.rrd`
- `hardware-health-(ix|igc)N-faults-hardware.rrd`

Temperatures are Celsius gauges. Fault counters are nonnegative DERIVE series.
OPNsense owns the one-minute Health scheduler and RRD retention. When sharing,
a device, or native Health is disabled, updates stop; existing graphs remain
under native controls.

Package removal leaves OPNsense-managed RRD files and the private diagnostic
database in place. This is intentional state preservation, not an orphaned
package dependency; native RRD reset or a separately authorized data purge owns
their lifecycle.

Hardware History remains separate for synchronized snapshots, gaps, events, and
exports. It does not replace native Health graph controls or CPU/memory history.
