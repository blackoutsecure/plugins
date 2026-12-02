function hwNvmeHealth(disk) {
    const spare = disk.health_counters?.available_spare_percent;
    const limit = disk.health_counters?.spare_threshold_percent;
    const percent = value => Number.isFinite(value) && value >= 0 && value <= 100;
    if (disk.critical_warning > 0 || disk.smart_passed === false || (percent(spare) && percent(limit) && spare < limit)) {
        return {state: 'critical', label: 'Critical'};
    }
    return disk.critical_warning === 0 || disk.smart_passed === true ?
        {state: 'ok', label: 'No device warning'} : {state: 'unknown', label: 'Unknown'};
}

function initHwInventory(hardwareStates, capabilityStates, hardwareStatus) {
    'use strict';
    const finite = Number.isFinite;
    const number = value => finite(value) ? value.toLocaleString() : null;
    const temperature = (value, display) => finite(value) ? display.format(value) : null;
    const percent = value => finite(value) && value >= 0 && value <= 100;
    const stateLabel = state => Object.hasOwn(hardwareStates, state) ? hardwareStates[state] : 'Unknown';
    const badge = (state, label = stateLabel(state), showLabel = false) => {
        const target = $('<span class="hw-inventory-state"></span>');
        const icon = hardwareStatus(state, label).appendTo(target);
        if (showLabel) {
            icon.attr('aria-hidden', 'true');
            $('<span></span>').text(label).appendTo(target);
        }
        return target;
    };
    const detail = value => $('<span class="hw-inventory-subtle"></span>').text(value);
    const textOrNode = (target, value) => {
        if (typeof value === 'string') target.text(value);
        else value.appendTo(target);
    };

    function facts(target, readings) {
        Object.entries(readings).forEach(([label, value]) => {
            if (value == null || value === '') return;
            const row = $('<div class="hw-inventory-fact"></div>').appendTo(target);
            $('<dt></dt>').text(label).appendTo(row);
            textOrNode($('<dd></dd>').appendTo(row), value);
        });
    }

    function table(selector, title, headings, rows, empty) {
        const target = $(selector).empty();
        if (!rows.length) {
            if (empty) $('<p class="hw-inventory-note"></p>').text(empty).appendTo(target);
            return;
        }
        const grid = $('<table class="hw-inventory-matrix"></table>').appendTo(target);
        $('<caption class="sr-only"></caption>').text(title).appendTo(grid);
        const header = $('<tr></tr>').appendTo($('<thead></thead>').appendTo(grid));
        headings.forEach(label => $('<th scope="col"></th>').text(label).appendTo(header));
        const body = $('<tbody></tbody>').appendTo(grid);
        rows.forEach(values => {
            const row = $('<tr></tr>').appendTo(body);
            values.forEach((value, i) => textOrNode($(i ? '<td></td>' : '<th scope="row"></th>')
                .appendTo(row), value));
        });
    }

    function platform(data, display, environment, unavailable) {
        const info = data.platform || {}, cpu = data.cpu || {};
        const frequencies = Object.values(cpu.frequencies_mhz || {}).filter(finite);
        const limits = Object.values(cpu.temperature_limits_c || {}).filter(finite);
        const headroom = Object.values(cpu.temperature_headroom_c || {}).filter(finite);
        const stats = ['min', 'avg', 'max'].flatMap(label => {
            const reading = temperature(data.summary?.cpu?.[label + '_c'], display);
            return reading ? [label + ' ' + reading] : [];
        });
        facts($('#hw-platform').empty(), {
            Processor: info.model || unavailable(['platform']),
            'Logical CPUs': number(data.resources?.logical_cpus),
            'Physical memory': finite(info.physical_memory_bytes) ? (info.physical_memory_bytes / 1024 ** 3).toFixed(1) + ' GiB' : null,
            'Execution context': {
                physical: 'Direct OS context; no hypervisor detected',
                virtual: 'Virtual machine',
                container: 'FreeBSD jail or jail-backed container',
                unknown: 'Not verified'
            }[environment],
            'Reported CPU frequency': frequencies.length ? number(Math.max(...frequencies)) + ' MHz' : null,
            'Core temperatures': stats.join(' · '),
            'Reported Tjmax': limits.length ? display.format(Math.min(...limits)) : null,
            'Minimum thermal headroom': headroom.length ?
                display.formatValue(display.fromCelsius(Math.min(...headroom)) - display.fromCelsius(0)) : null,
            'ECC status': badge(data.summary?.memory?.status, stateLabel(data.summary?.memory?.status),
                data.summary?.memory?.status !== 'ok')
        });
        const identifiers = {
            Architecture: info.architecture, 'Operating system': info.operating_system, 'Boot method': info.boot_method,
            OPNsense: info.opnsense_release, FreeBSD: info.freebsd_release, Hypervisor: info.hypervisor,
            Isolation: info.isolation, 'Inventory fingerprint': data.meta?.inventory_fingerprint
        };
        facts($('#hw-platform-identifiers').empty(), identifiers);
        $('#hw-platform-no-identifiers').toggleClass('hidden', Object.values(identifiers).some(Boolean));
    }

    function cooling(data, display, unavailable) {
        const sensors = (data.cpu?.cores || []).map(sensor => {
            const core = /^(?:dev\.cpu\.(\d+)\.temperature|cpu(\d+))$/.exec(sensor.name);
            return core ? {...sensor, name: 'CPU core ' + (core[1] ?? core[2])} : sensor;
        });
        sensors.push(...(data.thermal || []));
        if (finite(data.acpi?.temperature)) sensors.push({name: 'ACPI zone 0', temperature_c: data.acpi.temperature});
        table('#hw-thermal', 'Current temperature sensors', ['Sensor', 'Temperature (' + display.symbol + ')'],
            sensors.map(sensor => [sensor.name, temperature(sensor.temperature_c, display) || unavailable(['sysctl'])]),
            unavailable(['sysctl', 'cpu_temperature', 'platform_thermal']));
        const fans = (data.fans || []).filter(fan => Number.isSafeInteger(fan.rpm) && fan.rpm >= 0);
        const spinning = fans.filter(fan => fan.rpm > 0);
        $('#hw-inventory-fans').text(fans.length ?
            'Fans reporting active: ' + spinning.length + ' / ' + fans.length +
                (spinning.length ? ' · up to ' + number(Math.max(...spinning.map(fan => fan.rpm))) + ' RPM' : '') + '.' :
            'Fan RPM: ' + (data.sources?.fan_rpm === 'disabled' ? 'readings disabled' : unavailable(['fan_rpm'])));
    }

    function spareGauge(spare, limit) {
        if (!percent(spare)) return null;
        const reading = $('<span></span>').text(spare + '%');
        if (percent(limit)) detail('Device threshold: ' + limit + '%').appendTo(reading);
        const bar = $('<svg class="hw-inventory-spare" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">' +
            '<rect class="hw-spare-track" width="100" height="8"/><rect class="hw-spare-value" height="8"/>' +
            '<line y1="0" y2="8" stroke="currentColor" vector-effect="non-scaling-stroke" visibility="hidden"/></svg>');
        bar.find('.hw-spare-value').attr('width', spare);
        if (percent(limit)) {
            bar.find('line').attr('x1', limit).attr('x2', limit).removeAttr('visibility');
        }
        bar.appendTo(reading);
        return reading;
    }

    function storage(data, display, unavailable) {
        const target = $('#hw-storage-summary').empty();
        const nvme = data.nvme || [], pools = data.pools || [];
        const drives = (data.drives || []).filter(drive => drive.transport !== 'nvme' || !nvme.length);
        function device(name, kind, state, reading, measurements) {
            const item = $('<div class="hw-inventory-unit"></div>').appendTo(target);
            const heading = $('<div class="hw-inventory-unit-heading"></div>').appendTo(item);
            const identity = $('<h4></h4>').text(name).appendTo(heading);
            detail(kind).appendTo(identity);
            badge(state, reading, state !== 'ok').appendTo(heading);
            facts($('<dl class="hw-inventory-facts"></dl>').appendTo(item), measurements);
        }
        nvme.forEach(disk => {
            const counters = disk.health_counters || {};
            const name = disk.device.replace(/^\/dev\//, '');
            const model = data.board?.find(row => row.section === 'NVMe ' + name && row.field === 'Model')?.value;
            const spare = counters.available_spare_percent, limit = counters.spare_threshold_percent;
            const health = hwNvmeHealth(disk);
            device(name, model ? 'NVMe controller · ' + model : 'NVMe controller', health.state,
                health.state === 'ok' ? health.label : undefined, {
                    Temperature: temperature(disk.temperature_c, display), 'Available spare': spareGauge(spare, limit),
                    'Endurance used': finite(counters.percentage_used) ? number(counters.percentage_used) + '%' : null,
                    'Media errors': number(counters.media_errors), 'Unsafe shutdowns': number(counters.unsafe_shutdowns)
                });
        });
        drives.forEach(drive => device(drive.name, drive.transport ? drive.transport.toUpperCase() + ' drive' : 'Disk', drive.health, undefined, {
            Model: drive.model, Temperature: temperature(drive.temperature_c, display)
        }));
        pools.forEach(pool => device(pool.name, 'ZFS pool', pool.health, pool.state || undefined, {
            'Data errors': number(pool.data_errors)
        }));
        if (!nvme.length && !drives.length && !pools.length) {
            $('<p class="hw-inventory-note"></p>').text(unavailable(['nvme', 'smart_ata', 'zfs'])).appendTo(target);
        }
    }

    function network(data, unavailable) {
        const routes = new Map((data.routing?.interfaces || []).filter(row => typeof row?.interface === 'string')
            .map(row => [row.interface, row]));
        const nics = new Map((data.nic || []).map(nic => [nic.name, nic]));
        const defaults = new Set(data.resources?.default_route_interfaces || []);
        const selected = new Set(data.meta?.sampling?.interfaces || []);
        const interfaces = [...new Set([...routes.keys(), ...nics.keys(), ...defaults, ...selected])];
        const counterLabels = {crc_errs: 'CRC errors', rx_errs: 'receive errors', local_faults: 'local faults',
            remote_faults: 'remote faults', input_errors: 'input errors', output_errors: 'output errors'};
        const main = [], spares = [];
        interfaces.forEach(name => {
            const route = routes.get(name), nic = nics.get(name);
            const carrier = nic?.status;
            const current = route?.current_default_route || defaults.has(name);
            const assigned = Boolean(route?.assignment);
            const tiered = route?.role === 'backup_gateway' || route?.role === 'available_gateway';
            const fault = Object.entries(nic?.fault_deltas || {})
                .filter(([key, value]) => Object.hasOwn(counterLabels, key) && Number.isSafeInteger(value) && value > 0)
                .sort((a, b) => b[1] - a[1])[0];
            const role = current ? 'Current default route' : route?.role === 'backup_gateway' ? 'Configured backup' :
                tiered ? 'Configured gateway' : route?.role === 'internal' ? 'Internal network' :
                assigned ? 'Assigned interface' : selected.has(name) ? 'Selected for monitoring' :
                route ? 'Unassigned' : 'Role not reported';
            const port = $('<span class="hw-inventory-port"></span>').attr('data-carrier', carrier || 'unknown');
            $('<svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-port"/></svg>').appendTo(port);
            const id = $('<span></span>').text(name).appendTo(port);
            if (assigned) detail(route.description || route.assignment.toUpperCase()).appendTo(id);
            const monitored = assigned || current || tiered || selected.has(name);
            const carrierState = carrier === 'active' ? 'ok' : carrier === 'no carrier' ?
                (monitored ? 'warning' : 'neutral') : 'unknown';
            const carrierLabel = carrier === 'active' ? 'Carrier up' : carrier === 'no carrier' ? 'No carrier' :
                carrier && carrier !== 'unknown' ? carrier : 'Not reported';
            const link = $('<div class="hw-link-status"></div>');
            const linkLabel = fault ? carrierLabel + ' · +' + number(fault[1]) + ' ' + counterLabels[fault[0]] :
                carrierLabel;
            badge(fault ? 'warning' : carrierState, linkLabel, fault || carrier !== 'active').appendTo(link);
            const context = $('<div></div>');
            $('<span></span>').text(role).appendTo(context);
            (route?.gateways || []).forEach(gateway => {
                const membership = [gateway.name, Number.isInteger(gateway.tier) ? 'tier ' + gateway.tier : '',
                    gateway.group].filter(Boolean).join(' · ');
                if (membership) detail(membership).appendTo(context);
            });
            const spare = route?.role === 'link' && !assigned && !current && !selected.has(name) &&
                carrier === 'no carrier' && !fault;
            (spare ? spares : main).push({rank: current ? 0 : tiered ? 1 : assigned ? 2 : 3, values: [port, link, context]});
        });
        const headings = ['Port', 'Link / new errors', 'Routing role'];
        table('#hw-routing-context', 'Configured or observed network ports', headings,
            main.sort((a, b) => a.rank - b.rank).map(row => row.values),
            spares.length ? 'Only unassigned ports without carrier were reported.' : unavailable(['ifconfig', 'nic']));
        $('#hw-inventory-spare-ports').toggleClass('hidden', !spares.length);
        $('#hw-inventory-spare-count').text(spares.length ? '(' + spares.length + ')' : '');
        table('#hw-inventory-spare-table', 'Unassigned ports without carrier', headings, spares.map(row => row.values));
        const gaps = [['routing', 'IPv4'], ['routing_ipv6', 'IPv6']].filter(([key]) =>
            data.sources?.[key] && data.sources[key] !== 'present').map(([, family]) => family);
        $('#hw-routing-status').text(gaps.length ? gaps.join(' and ') + ' routing data unavailable.' :
            !routes.size && !defaults.size ? 'No default-route or gateway context was reported.' :
                'Error increases are from the latest comparable sample interval.');
        const events = data.summary?.link_events_last_hour;
        const hasEvents = Number.isSafeInteger(events) && events >= 0;
        $('#hw-recent-link-events').text(hasEvents ? 'Logged link changes in the last hour: ' + number(events) : '')
            .toggleClass('hidden', !hasEvents);
    }

    function renderDiagnostics(records, capabilities) {
        const failed = code => ['collector_failed', 'command_not_installed', 'permission_denied', 'unavailable'].includes(code);
        const availabilityStates = {
            present: 'ok', supported: 'ok', degraded: 'warning', collector_failed: 'critical',
            command_not_installed: 'warning', permission_denied: 'warning', unavailable: 'warning',
            dependency_missing: 'neutral', disabled: 'neutral', not_exposed: 'neutral', unsupported: 'neutral'
        };
        const availability = code => Object.hasOwn(availabilityStates, code) ? availabilityStates[code] : 'unknown';
        const failures = records.filter(record => failed(record.code)).length;
        $('#hw-inventory-source-count').text(failures ? '(' + failures + ' need attention)' : '');
        table('#hw-sources', 'Data-source health', ['Source', 'Status', 'Detail'],
            [...records].sort((a, b) => Number(failed(b.code)) - Number(failed(a.code)) || a.name.localeCompare(b.name))
                .map(item => [item.name, badge(availability(item.code), item.status, availability(item.code) !== 'ok'), item.detail || '—']),
            'No source status was reported.');
        table('#hw-capabilities', 'Provider capabilities', ['Provider', 'Availability', 'Detail'],
            capabilities.map(item => [
                item.provider, badge(availability(item.capability),
                    Object.hasOwn(capabilityStates, item.capability) ? capabilityStates[item.capability] : 'Unknown',
                    availability(item.capability) !== 'ok'),
                [item.reason, item.age_seconds == null ? '' : item.age_seconds + ' s old',
                    item.duration_ms == null ? '' : item.duration_ms + ' ms'].filter(Boolean).join(' · ') || '—'
            ]), 'No provider capabilities were reported.');
    }

    return {
        renderDiagnostics,
        render(data, display, environment, unavailable) {
            network(data, unavailable);
            storage(data, display, unavailable);
            platform(data, display, environment, unavailable);
            cooling(data, display, unavailable);
        }
    };
}
