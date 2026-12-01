function syncHwFindingsOverflow(list) {
    if (!list || !list.getClientRects().length) return;
    list.classList.add('hw-findings-scrollable');
    const scrollable = list.scrollHeight > list.clientHeight + 1;
    list.classList.toggle('hw-findings-scrollable', scrollable);
    if (scrollable) list.setAttribute('tabindex', '0');
    else list.removeAttribute('tabindex');
}

function renderHwOverview(data, end, temperature, unavailable) {
    'use strict';
    const r = data.resources || {}, s = data.summary || {};
    const start = end - 30 * 60 * 1000;
    const maxGap = (data.meta?.sampling?.interval_seconds ?? 60) * 1500;
    const samples = (data.timeline || []).filter(sample => {
        const time = Date.parse(sample.timestamp);
        return time >= start && time <= end;
    });
    const finite = Number.isFinite;
    const temp = temperature.format;
    const hottest = values => values.reduce((peak, value) => finite(value) && (peak == null || value > peak) ? value : peak, null);
    const corePeak = row => hottest((row.cpu?.cores || []).map(core => core.temperature_c));
    const diskPeak = row => hottest((row.nvme || []).map(disk => disk.temperature_c));
    const sensorPeak = row => hottest((row.thermal || []).map(sensor => sensor.temperature_c));
    const isAlert = state => ['attention', 'warning', 'critical'].includes(state);
    const healthRank = {unknown: 0, ok: 1, attention: 2, warning: 3, critical: 4};
    const highestHealth = states => states.reduce((highest, state) =>
        (healthRank[state] ?? 0) > (healthRank[highest] ?? 0) ? state : highest, 'unknown');
    const stateLabel = state => state === 'ok' ? 'Normal' :
        ['attention', 'warning'].includes(state) ? 'Warning' :
        state === 'critical' ? 'Critical' : 'Unknown';
    const stateClass = state => state === 'ok' ? 'label-success' :
        ['attention', 'warning'].includes(state) ? 'label-warning' :
        state === 'critical' ? 'label-danger' : 'label-default';

    const routes = (data.routing?.interfaces || []).filter(row => typeof row?.interface === 'string');
    const routeByInterface = new Map(routes.map(row => [row.interface, row]));
    const activeRoutes = new Set(routes.length ? routes.filter(row => row.current_default_route).map(row => row.interface) :
        r.default_route_interfaces || []);
    const backups = new Set(routes.filter(row => row.role === 'backup_gateway' && !activeRoutes.has(row.interface))
        .map(row => row.interface));
    const routeLabel = name => {
        const assignment = routeByInterface.get(name)?.assignment;
        return assignment ? assignment.toUpperCase() + ' (' + name + ')' : name;
    };
    const sources = data.sources || {};
    const nics = new Map((data.nic || []).map(nic => [nic.name, nic]));
    const selected = new Set(data.meta?.sampling?.interfaces || []);
    const portSource = 'ifconfig:';
    const attempted = Object.keys(sources).filter(source => source.startsWith(portSource))
        .map(source => source.slice(portSource.length));
    const observed = [...new Set([...nics.keys(), ...attempted, ...selected])];
    const configured = name => selected.has(name) || activeRoutes.has(name) || backups.has(name) ||
        routeByInterface.get(name)?.assignment || routeByInterface.get(name)?.role === 'available_gateway';
    const scoped = routes.length > 0 || selected.size > 0;
    const links = scoped ? observed.filter(configured) : observed;
    const linkNames = new Set(links);
    const carrier = name => nics.get(name)?.status;
    const linkLosses = links.filter(name => carrier(name) === 'no carrier' && configured(name));
    const list = (names, label = routeLabel) => names.slice(0, 3).map(label).join(', ') +
        (names.length > 3 ? ' +' + (names.length - 3) + ' more' : '');

    const counterLabels = {crc_errs: 'CRC errors', rx_errs: 'Receive errors', local_faults: 'Local faults',
        remote_faults: 'Remote faults', input_errors: 'Input errors', output_errors: 'Output errors'};
    const delta = (nic, key) => {
        const value = nic?.fault_deltas?.[key];
        return Number.isSafeInteger(value) && value >= 0 ? value : null;
    };
    const routeRank = name => activeRoutes.has(name) ? 0 : backups.has(name) ? 1 : 2;
    const comparable = [...nics.values()].flatMap(nic => Object.keys(counterLabels).flatMap(key => {
        const value = delta(nic, key);
        return value === null ? [] : [{name: nic.name, key, value}];
    })).sort((a, b) => routeRank(a.name) - routeRank(b.name) || b.value - a.value);
    const faults = comparable.filter(reading => reading.value > 0);
    const affected = [...new Set([...linkLosses, ...faults.map(reading => reading.name)])];
    const relevant = comparable.filter(reading => linkNames.has(reading.name));
    const compared = new Set(relevant.map(reading => reading.name));
    const defaultLinkEvidence = [...activeRoutes].every(name => carrier(name) === 'active' && compared.has(name));
    const linkState = s.nic?.status === 'ok' && (!relevant.length || !defaultLinkEvidence) ? 'unknown' : s.nic?.status;
    const networkState = highestHealth([linkState, affected.length ? 'warning' : 'unknown']);
    const categoryStates = {
        compute: s.cpu?.status,
        thermal: highestHealth([s.acpi?.status, s.fan?.status]),
        storage: highestHealth([s.nvme?.status, s.storage?.status]),
        network: networkState
    };
    Object.entries(categoryStates).forEach(([category, state]) => {
        $('#hw-category-' + category).removeClass('label-success label-warning label-danger label-default')
            .addClass(stateClass(state)).text(stateLabel(state));
    });

    const unchangedReadings = (measure, current) => {
        const values = samples.map(measure).filter(finite);
        return values.length > 1 && finite(current) && values.at(-1) === current &&
            values.every(value => value === current) ? values.length : 0;
    };

    function trend(target, measure, bounds, label) {
        const points = samples.map(sample => [Date.parse(sample.timestamp), measure(sample)]);
        const values = points.flatMap(([, value]) => finite(value) ? [value] : []);
        if (values.length < 2) return;
        const min = Math.min(...values), max = Math.max(...values);
        const [low, high] = bounds(min, max);
        let previous, line = '';
        for (const [time, value] of points) {
            if (!finite(value)) { previous = null; continue; }
            const x = 2 + (time - start) / (end - start) * 196;
            const y = 28 - (value - low) / (high - low) * 26;
            line += (previous != null && time - previous <= maxGap ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
            previous = time;
        }
        if (!line.includes('L')) return;
        const chart = $('<svg class="hw-overview-trend" viewBox="0 0 200 30" preserveAspectRatio="none" role="img"><path fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>');
        chart.attr('aria-label', 'Last 30 minutes: ' + label(min, max));
        chart.find('path').attr('d', line);
        chart.appendTo(target);
    }

    function temperatureTrend(target, measure, title) {
        trend(target, sample => {
            const value = measure(sample);
            return finite(value) ? temperature.fromCelsius(value) : null;
        }, (min, max) => [min - 2, Math.max(max + 2, min + 8)],
        (min, max) => title + ', ' + min.toFixed(1) + ' to ' + max.toFixed(1) + ' ' + temperature.symbol);
    }

    function metric(target, title, value, caption, state) {
        const item = $('<div class="hw-overview-metric"></div>').appendTo(target);
        const line = $('<div class="hw-overview-line"></div>').appendTo(item);
        const label = $('<span></span>').text(title).appendTo(line);
        if (isAlert(state)) {
            const critical = state === 'critical';
            const flag = $('<span class="hw-overview-flag"></span>').addClass(critical ? 'text-danger' : 'text-warning').appendTo(label);
            $('<i aria-hidden="true" class="fa"></i>').addClass(critical ? 'fa-exclamation-circle' : 'fa-flag').appendTo(flag);
            $('<span></span>').text(critical ? ' Critical' : state === 'attention' ? ' Attention' : ' Warning').appendTo(flag);
        }
        $('<strong class="hw-overview-reading"></strong>').text(value).appendTo(line);
        if (caption) $('<p class="hw-overview-caption"></p>').text(caption).appendTo(item);
        return item;
    }

    function networkDiagnosis() {
        if (s.nic?.status === 'critical') {
            const count = s.link_events_last_hour;
            return (Number.isSafeInteger(count) && count > 0 ?
                count.toLocaleString() + ' link changes were logged in the last hour. The log does not identify a port.' :
                'A critical network alert was reported.') + ' Review the events in History.';
        }
        const primary = affected.filter(name => activeRoutes.has(name));
        const standby = affected.filter(name => backups.has(name));
        const names = primary.length ? primary : standby.length ? standby : affected;
        if (!names.length) {
            return 'A network alert is still active. Check recent fault counters and link events in History; logged events do not identify a port.';
        }
        const scope = primary.length ? 'Default-route link' : standby.length ? 'Configured backup link' : 'Network link';
        const evidence = list(names, name => {
            const counter = faults.find(reading => reading.name === name);
            const detail = [
                carrier(name) === 'no carrier' ? 'no carrier' : '',
                counter ? counterLabels[counter.key] + ' +' + counter.value.toLocaleString() : ''
            ].filter(Boolean).join(', ');
            return routeLabel(name) + ': ' + detail;
        });
        return scope + ' warning: ' + evidence + '. Check the cable, transceiver or peer port. ' +
            (primary.length || standby.length ? 'Use Gateway Status to confirm loss or latency.' : 'Check whether the port should be connected.');
    }

    const boot = r.boot_epoch * 1000, minutes = Math.floor((end - boot) / 60000);
    $('#hw-overview-uptime').text(r.boot_epoch > 0 && minutes >= 0 ?
        'Uptime: ' + (minutes >= 1440 ? Math.floor(minutes / 1440) + 'd ' : '') +
            Math.floor(minutes / 60) % 24 + 'h ' + minutes % 60 + 'm' : '');

    const flags = [...(s.findings || [])];
    linkLosses.filter(name => !selected.has(name)).forEach(name => flags.push(routeLabel(name) + ': no carrier.'));
    const primarySources = ['collector', 'settings', 'sysctl', 'ifconfig', 'nvme', 'sampler', 'history',
        'nic'];
    const failed = Object.entries(sources).some(([source, state]) => primarySources.includes(source.split(':', 1)[0]) &&
        ['collector_failed', 'command_not_installed', 'permission_denied'].includes(state));
    if (failed) flags.push('One or more readings could not be collected. See Data-source health for source status.');
    const health = highestHealth([s.status, s.memory?.status, ...Object.values(categoryStates)]);
    const level = health === 'critical' ? 'danger' : failed || isAlert(health) ? 'warning' : 'info';
    $('#hw-overview-status').removeClass('alert-info alert-warning alert-danger').addClass('alert-' + level);
    $('#hw-overview-state').text(health === 'critical' ? 'Critical hardware findings' :
        isAlert(health) ? 'Hardware needs attention' :
        failed ? 'Some hardware readings are unavailable' :
        health === 'ok' ? 'No warnings in available readings' : 'Some hardware status is unknown');
    let diagnosis = '';
    if (isAlert(health)) {
        if (s.memory?.status === health) diagnosis = 'Memory error events were logged. Review the ECC status and recent events.';
        else if (categoryStates.compute === health) diagnosis = 'CPU temperature needs attention. Check the core readings, cooling and airflow.';
        else if (categoryStates.thermal === health) diagnosis = 'A cooling reading needs attention. Check sensor readings and verify the fan and airflow.';
        else if (categoryStates.storage === health) diagnosis = 'A drive or storage pool needs attention. Check the disk or pool findings and verify your backups.';
        else if (categoryStates.network === health) diagnosis = networkDiagnosis();
        else diagnosis = 'Review the hardware findings for the readings that triggered this status.';
    }
    if (failed) diagnosis += (diagnosis ? ' ' : '') + 'See Data-source health for missing readings.';
    $('#hw-overview-diagnosis').text(diagnosis).toggleClass('hidden', !diagnosis);
    $('#hw-findings-more').text(flags.length && isAlert(health) ? 'View findings (' + flags.length + ')' : 'View hardware evidence')
        .toggleClass('hidden', !diagnosis && !flags.length);
    const allFindings = $('#hw-all-findings').empty();
    (flags.length ? flags : [data.meta?.sampled_at === null ?
        'Waiting for a saved hardware sample.' : 'No findings in the latest sample.'])
        .forEach(message => $('<li></li>').text(message).appendTo(allFindings));

    const compute = $('#hw-quick-compute').empty();
    const peak = corePeak(data);
    const cpu = s.cpu || {};
    const reported = (data.cpu?.cores || []).filter(core => finite(core.temperature_c)).length;
    const cpuCaption = finite(peak) ? reported + (reported === 1 ? ' core reporting' : ' cores reporting') :
        unavailable(['sysctl', 'cpu_temperature']);
    const cpuTemp = metric(compute, 'Hottest CPU core', finite(peak) ? temp(peak) : '—', cpuCaption, cpu.status);
    temperatureTrend(cpuTemp, corePeak, 'Hottest CPU core');

    const cooling = $('#hw-quick-cooling').empty();
    const acpi = data.acpi?.temperature;
    const unchangedAcpi = unchangedReadings(row => row.acpi?.temperature, acpi);
    const acpiCaption = finite(acpi) ?
        'Zone 0 · firmware-reported' + (unchangedAcpi ? ' · unchanged across ' +
            unchangedAcpi + ' saved readings' : '') :
        unavailable(['sysctl', 'acpi']);
    const zone = metric(cooling, 'ACPI temperature', finite(acpi) ? temp(acpi) : '—',
        acpiCaption, s.acpi?.status);
    if (finite(acpi)) temperatureTrend(zone, row => row.acpi?.temperature, 'ACPI zone 0');
    const aux = sensorPeak(data);
    if (finite(aux)) {
        const platform = metric(cooling, 'Hottest additional sensor', temp(aux), 'Platform temperature');
        if (!finite(acpi)) temperatureTrend(platform, sensorPeak, 'Hottest platform sensor');
    }
    const fans = (data.fans || []).filter(fan => Number.isSafeInteger(fan.rpm) && fan.rpm >= 0);
    if (fans.length) {
        const active = fans.filter(fan => fan.rpm > 0);
        metric(cooling, 'Fan tachometers', active.length + ' / ' + fans.length + ' active',
            active.length ? 'Highest reading: ' + Math.max(...active.map(fan => fan.rpm)).toLocaleString() + ' RPM' :
                '0 RPM can mean fan stopped, disconnected or allowed to idle',
            s.fan?.status);
    }

    const storage = $('#hw-quick-storage').empty();
    const drives = data.nvme || [], driveTemp = diskPeak(data);
    const unwell = drives.filter(disk => disk.critical_warning > 0 || disk.smart_passed === false);
    const drive = metric(storage, 'Hottest NVMe drive', finite(driveTemp) ? temp(driveTemp) : '—',
        unwell.length ? unwell.map(disk => disk.device.replace(/^\/dev\//, '')).join(', ') + ': drive health warning' :
            !drives.length || !drives.some(disk => finite(disk.critical_warning) || disk.smart_passed != null) ?
                (finite(driveTemp) ? 'Drive health not reported' : unavailable(['nvme'])) :
                drives.length + (drives.length === 1 ? ' reporting drive' : ' reporting drives'), s.nvme?.status);
    temperatureTrend(drive, diskPeak, 'Hottest NVMe drive');
    if (data.drives?.length || data.pools?.length) {
        const counts = [
            data.drives?.length ? data.drives.length + (data.drives.length === 1 ? ' disk' : ' disks') : '',
            data.pools?.length ? data.pools.length + (data.pools.length === 1 ? ' ZFS pool' : ' ZFS pools') : ''
        ].filter(Boolean);
        metric(storage, 'Storage devices', counts.join(' · '), '', s.storage?.status);
    }

    const network = $('#hw-quick-network').empty();
    const up = links.filter(name => carrier(name) === 'active');
    const down = links.filter(name => carrier(name) === 'no carrier');
    const unreported = links.filter(name => !['active', 'no carrier'].includes(carrier(name)));
    metric(network, 'Link health', up.length || down.length ? up.length + ' / ' + links.length + ' up' : '—',
        links.length ? [
            scoped ? 'Assigned, routed or explicitly selected ports' : 'Reported ports; assignment scope unavailable',
            down.length ? 'No carrier: ' + list(down, name => name) : '',
            unreported.length ? 'Carrier unknown: ' + list(unreported, name => name) : ''
        ].filter(Boolean).join(' · ') : observed.length ? 'No assigned, routed or explicitly selected ports were sampled' :
            unavailable(['ifconfig', 'nic']));

    const routeReads = [['routing', 'IPv4'], ['routing_ipv6', 'IPv6']];
    const missingRoutes = routeReads.filter(([source]) => sources[source] && sources[source] !== 'present')
        .map(([, family]) => family);
    const routeNote = missingRoutes.length ? missingRoutes.join(' and ') + ' routing data unavailable.' : '';
    function pathMetric(title, paths, note) {
        const names = [...paths];
        const problems = names.filter(name => affected.includes(name));
        const missing = names.filter(name => !problems.includes(name) &&
            (carrier(name) !== 'active' || !compared.has(name)));
        const caption = [
            problems.length ? 'Link trouble: ' + list(problems, name => name) : '',
            missing.length ? 'Incomplete link or counter data: ' + list(missing, name => name) : '',
            names.length && !problems.length && !missing.length ? 'No new errors in comparable counters' : '',
            note
        ].filter(Boolean).join(' · ');
        metric(network, title, names.length ? list(names) : '—', caption);
    }
    pathMetric(activeRoutes.size > 1 ? 'Current default routes' : 'Current default route', activeRoutes,
        routeNote || (!activeRoutes.size ? routeReads.every(([source]) => sources[source] === 'present') ?
            'No default route recorded' : 'Default-route data not available' : ''));
    if (backups.size) pathMetric(backups.size > 1 ? 'Configured backup links' : 'Configured backup link', backups, '');

    const savedDelta = (sample, name, key) => delta((sample.nic || []).find(nic => nic.name === name), key);
    const focus = faults[0] || (isAlert(networkState) && comparable.find(({name, key}) =>
        samples.some(sample => savedDelta(sample, name, key) > 0))) ||
        relevant.find(({name}) => carrier(name) === 'active') || relevant[0];
    const chartTitle = focus ? counterLabels[focus.key] + ' on ' + routeLabel(focus.name) : 'New link errors';
    const faultMetric = metric(network, chartTitle, focus ? focus.value.toLocaleString() : '—',
        focus ? 'Since the previous comparable sample' : 'No comparable counters in the latest sample');
    if (focus) {
        trend(faultMetric, sample => savedDelta(sample, focus.name, focus.key), (_, max) => [0, Math.max(1, max) * 1.1],
            (min, max) => chartTitle + ', ' + min.toLocaleString() + ' to ' + max.toLocaleString() + ' per sample');
    }
    const historyLink = $('#hw-overview-nic-history');
    if (focus) historyLink.attr('data-interface', focus.name);
    else historyLink.removeAttr('data-interface');
}
