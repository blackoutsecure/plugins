function initHwTimeline() {
    'use strict';
    const kinds = ['cpu', 'thermal', 'nvme', 'nic', 'routing'];
    const counters = {local_faults: 'Local faults', remote_faults: 'Remote faults', crc_errs: 'CRC errors',
        rx_errs: 'Receive errors', input_errors: 'Input errors', output_errors: 'Output errors'};
    const eventNames = {link: 'Link change', thermal: 'Thermal', watchdog: 'Watchdog', alarm: 'Alarm', beep: 'Beep',
        ecc_corrected: 'Corrected ECC', ecc_uncorrected: 'Uncorrected ECC', pcie_fault: 'PCIe', machine_check: 'Machine check',
        throttling: 'Throttling', storage_fault: 'Storage', zfs_fault: 'ZFS', hardware_changed: 'Hardware change',
        power_or_cooling_fault: 'Power or cooling'};
    const patterns = [[], [6, 3], [2, 3], [8, 3, 2, 3], [4, 2, 4, 5]];
    const pattern = i => patterns[i % patterns.length];
    const left = 44, right = 12, top = 17, bottom = 150, height = 176;
    const number = new Intl.NumberFormat(undefined, {notation: 'compact', maximumFractionDigits: 1});
    const clock = new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'});
    const date = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric'});
    const ports = new Set();
    const interfaceLabel = row => row?.description ||
        (typeof row?.assignment === 'string' ? row.assignment.toUpperCase() : '');
    let range, interval, temperature, gaps, positions, eventsAt, plots, routing = [], port = '';
    let pinned = -1, shown = -1, sampleIndex = -1;

    function nearest(times, target) {
        let lo = 0, hi = times.length;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (times[mid] < target) lo = mid + 1; else hi = mid;
        }
        if (!times.length) return -1;
        return lo > 0 && (lo === times.length || target - times[lo - 1] <= times[lo] - target) ? lo - 1 : lo;
    }

    function makePlot(kind) {
        const traces = new Map(), legend = $('#hw-legend-' + kind).empty();
        let min = Infinity, max = -Infinity;
        range.samples.forEach((sample, i) => {
            const add = (label, value) => {
                if (!Number.isFinite(value)) return;
                if (!['nic', 'routing'].includes(kind)) value = temperature.fromCelsius(value);
                if (!traces.has(label)) traces.set(label, {label, points: Array(range.times.length).fill(null)});
                traces.get(label).points[i] = value;
                min = Math.min(min, value); max = Math.max(max, value);
            };
            if (kind === 'routing') {
                const active = sample.resources?.default_route_interfaces;
                if (!Array.isArray(active)) return;
                routing.forEach(row => {
                    const label = interfaceLabel(row);
                    add((label ? label + ' / ' : '') + row.interface, active.includes(row.interface) ? 1 : 0);
                });
            } else if (kind === 'cpu') {
                (sample.cpu?.cores || []).forEach(core => {
                    const id = /^(?:dev\.cpu\.(\d+)\.temperature|cpu(\d+))$/.exec(core.name);
                    add(id ? 'Core ' + (id[1] ?? id[2]) : core.name, core.temperature_c);
                });
            } else if (kind === 'thermal') {
                add('ACPI zone 0', sample.acpi?.temperature);
                (sample.thermal || []).forEach(sensor => add(sensor.name, sensor.temperature_c));
            } else if (kind === 'nvme') {
                (sample.nvme || []).forEach(disk => {
                    const name = disk.device.replace(/^\/dev\//, '');
                    add(name + ' composite', disk.temperature_c);
                    Object.entries(disk.sensors || {}).forEach(([id, value]) => add(name + ' sensor ' + id, value));
                });
            } else if (!gaps[i] && port) {
                const prior = i ? range.samples[i - 1] : range.previous?.sample;
                if (prior?.resources?.boot_epoch && sample.resources?.boot_epoch &&
                    prior.resources.boot_epoch !== sample.resources.boot_epoch) return;
                const before = prior?.nic?.find(nic => nic.name === port)?.counters;
                const after = sample.nic?.find(nic => nic.name === port)?.counters;
                Object.entries(counters).forEach(([key, label]) => {
                    const old = before?.[key], value = after?.[key];
                    if (Number.isSafeInteger(old) && Number.isSafeInteger(value) && old >= 0 && value >= old) add(label, value - old);
                });
            }
        });
        const lines = [...traces.values()];
        if (!lines.length) {
            $('<li></li>').text(kind === 'nic' && port ? 'No comparable counters in this range.' :
                'No recorded readings in this range.').appendTo(legend);
            return {lines};
        }
        lines.forEach((trace, i) => {
            const item = $('<li></li>').appendTo(legend);
            const key = $('<svg class="hw-chart-key" aria-hidden="true" viewBox="0 0 20 4"><line x1="0" x2="20" y1="2" y2="2" stroke="currentColor" stroke-width="2"/></svg>');
            if (pattern(i).length) key.find('line').attr('stroke-dasharray', pattern(i).join(' '));
            key.attr('data-tone', i % 2 ? 'secondary' : 'primary').appendTo(item);
            trace.key = key.get(0);
            $('<span></span>').text(trace.label + ':').appendTo(item);
            trace.reading = $('<strong></strong>').appendTo(item);
        });
        const padding = Math.max(1, (max - min) / 10);
        const low = kind === 'routing' ? 0 : kind === 'nic' ? 0 : min - padding;
        const high = kind === 'routing' ? 1 : Math.max(kind === 'nic' ? 4 : min + padding, max + padding);
        const approx = (high - low) / 4, magnitude = 10 ** Math.floor(Math.log10(approx));
        const step = kind === 'routing' ? 1 :
            Math.max(1, ([1, 2, 5, 10].find(n => n * magnitude >= approx) ?? 10) * magnitude);
        const floor = Math.floor(low / step) * step;
        const ceiling = Math.ceil(high / step) * step;
        return {lines, floor, ceiling, step};
    }

    function setPorts() {
        ports.clear();
        range.samples.forEach(sample => (sample.nic || []).forEach(nic => {
            if (Object.keys(counters).some(key => Number.isFinite(nic.counters?.[key]))) ports.add(nic.name);
        }));
        const options = [...ports].sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
        const active = range.samples.at(-1)?.nic?.find(nic => nic.status === 'active' && ports.has(nic.name));
        if (!ports.has(port)) port = active?.name ?? options[0] ?? '';
        const select = $('#hw-chart-interface').empty().prop('disabled', !options.length);
        if (!options.length) $('<option></option>').text('No recorded interfaces').appendTo(select);
        options.forEach(name => {
            const context = routing.find(row => row.interface === name);
            const label = interfaceLabel(context);
            const role = context?.current_default_route ? ' — current default route' :
                context?.role === 'backup_gateway' ? ' — configured backup' : '';
            $('<option></option>').val(name).text((label ? label + ' / ' : '') + name + role).appendTo(select);
        });
        select.val(port);
    }

    function xAt(time, width) {
        return left + (time - range.start) / (range.end - range.start) * (width - left - right);
    }

    function yAt(value, plot) {
        return bottom - (value - plot.floor) / (plot.ceiling - plot.floor) * (bottom - top);
    }

    function traceColor(ctx, colors, i) {
        ctx.strokeStyle = ctx.fillStyle = colors[i % colors.length];
    }

    function basePlot(plot, width, scale, color, font, seriesColors) {
        const image = document.createElement('canvas');
        image.width = Math.round(width * scale); image.height = Math.round(height * scale);
        const ctx = image.getContext('2d');
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.font = '11px ' + font;
        ctx.fillStyle = ctx.strokeStyle = color;
        const grid = (x1, y1, x2, y2) => {
            ctx.globalAlpha = 0.18;
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
            ctx.globalAlpha = 1;
        };
        const divisions = width >= 450 ? 4 : 2;
        for (let i = 0; i <= divisions; i++) {
            const time = range.start + i / divisions * (range.end - range.start);
            const x = xAt(time, width);
            grid(x, top, x, bottom);
            ctx.textAlign = i === 0 ? 'left' : i === divisions ? 'right' : 'center';
            ctx.fillText((range.end - range.start > 86400000 ? date : clock).format(time), x, bottom + 17);
        }
        if (plot.lines.length) {
            ctx.textAlign = 'right';
            const steps = Math.round((plot.ceiling - plot.floor) / plot.step);
            for (let i = 0; i <= steps; i++) {
                const tick = plot.floor + i * plot.step, y = yAt(tick, plot);
                grid(left, y, width - right, y);
                ctx.fillText(number.format(tick), left - 6, y + 4);
            }
            plot.lines.forEach(({points}, i) => {
                traceColor(ctx, seriesColors, i);
                ctx.lineWidth = 1.8;
                ctx.setLineDash(pattern(i));
                ctx.beginPath();
                let connected = false;
                points.forEach((value, j) => {
                    if (value === null) { connected = false; return; }
                    const x = xAt(range.times[j], width), y = yAt(value, plot);
                    if (connected && !gaps[j]) ctx.lineTo(x, y);
                    else {
                        ctx.moveTo(x, y);
                        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
                    }
                    connected = true;
                });
                ctx.stroke();
            });
        }
        ctx.fillStyle = color;
        eventsAt.forEach((_, time) => ctx.fillRect(xAt(time, width) - 1, top - 9, 2, 7));
        return image;
    }

    function draw() {
        if (!plots) return;
        kinds.forEach(kind => {
            const canvas = document.getElementById('hw-chart-' + kind);
            const width = canvas.clientWidth, scale = Math.min(window.devicePixelRatio || 1, 2);
            if (width <= left + right) return;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            const {color, fontFamily} = getComputedStyle(canvas), plot = plots[kind];
            const seriesColors = plot.lines.slice(0, 2).map(trace => getComputedStyle(trace.key).color);
            const key = [width, scale, color, fontFamily, ...seriesColors].join('|');
            if (plot.key !== key) {
                plot.image = basePlot(plot, width, scale, color, fontFamily, seriesColors);
                plot.key = key;
            }
            if (canvas.width !== plot.image.width) canvas.width = plot.image.width;
            if (canvas.height !== plot.image.height) canvas.height = plot.image.height;
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            ctx.clearRect(0, 0, width, height);
            ctx.drawImage(plot.image, 0, 0, width, height);
            if (shown < 0) return;
            const x = xAt(positions[shown], width);
            ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
            ctx.beginPath(); ctx.moveTo(x, top - 9); ctx.lineTo(x, bottom); ctx.stroke();
            if (sampleIndex < 0) return;
            plot.lines.forEach(({points}, i) => {
                const value = points[sampleIndex];
                if (value === null) return;
                traceColor(ctx, seriesColors, i);
                ctx.beginPath();
                ctx.arc(xAt(range.times[sampleIndex], width), yAt(value, plot), 3, 0, 2 * Math.PI);
                ctx.fill();
            });
        });
    }

    function inspect(index) {
        shown = index;
        const time = positions[index], closest = nearest(range.times, time);
        sampleIndex = Math.abs(range.times[closest] - time) <= interval * 0.6 ? closest : -1;
        const title = [];
        if (sampleIndex >= 0) {
            title.push('Sample: ' + new Date(range.times[sampleIndex]).toLocaleString());
        } else if (index >= 0) {
            title.push('No nearby saved sample');
        }
        if (eventsAt.has(time)) {
            const events = eventsAt.get(time);
            const names = [...new Set(events.map(event => eventNames[event.kind] || 'Event'))];
            title.push(new Date(time).toLocaleString() + ' — ' + events.length + (events.length === 1 ? ' event: ' : ' events: ') + names.join(', '));
        }
        $('#hw-tooltip').text(title.join(' · '));
        kinds.forEach(kind => plots[kind].lines.forEach(trace => {
            const value = trace.points[sampleIndex];
            trace.reading.text(value == null ? '—' :
                kind === 'nic' ? value.toLocaleString() :
                kind === 'routing' ? (value === 1 ? 'Current default route' : 'Not default route') :
                temperature.formatValue(value));
        }));
        draw();
    }

    function pin(index) {
        pinned = index;
        $('#hw-cursor').val(Math.max(0, index)).attr('aria-valuetext', index < 0 ? '' : new Date(positions[index]).toLocaleString());
        inspect(index);
    }

    function chartPosition(event, canvas) {
        const box = canvas.getBoundingClientRect(), span = box.width - left - right;
        if (span <= 0) return -1;
        const offset = Math.max(0, Math.min(1, (event.clientX - box.left - left) / span));
        return nearest(positions, range.start + offset * (range.end - range.start));
    }

    function selectPort(name) {
        if (!ports.has(name) || name === port) return;
        port = name;
        $('#hw-chart-interface').val(port);
        plots.nic = makePlot('nic');
        inspect(shown);
    }

    $('#hw-chart-interface').on('change', function () { selectPort(this.value); });
    $('#hw-cursor').on('input', function () {
        if (positions?.length) pin(Number(this.value));
    });
    $('.hw-chart').on('pointermove', function (event) {
        if (!range || event.pointerType === 'touch') return;
        const next = chartPosition(event, this);
        if (next !== shown) inspect(next);
    }).on('pointerleave', () => {
        if (range && shown !== pinned) inspect(pinned);
    }).on('click', function (event) {
        if (range) pin(chartPosition(event, this));
    });
    $('a[href="#hw-timeline"]').on('shown.bs.tab', draw);
    // OPNsense Auto dispatches resize before the replacement stylesheet finishes loading.
    document.addEventListener('load', event => {
        if (event.target.rel === 'stylesheet' && event.target.href.includes('/ui/themes/')) draw();
    }, true);
    if (window.ResizeObserver) {
        const observer = new window.ResizeObserver(draw);
        kinds.forEach(kind => observer.observe(document.getElementById('hw-chart-' + kind)));
    } else $(window).on('resize', draw);

    return {
        selectPort,
        render(data, display, intervalSeconds = 60, context = {}, preserveSelection = false) {
            const selectedTime = preserveSelection && pinned >= 0 && positions[pinned] !== range.times.at(-1) ?
                positions[pinned] : null;
            range = data;
            temperature = display;
            routing = (context.interfaces || []).filter(row => typeof row?.interface === 'string');
            $('.hw-temperature-unit').text(temperature.symbol);
            interval = intervalSeconds * 1000;
            gaps = range.times.map((time, i) => time - (i ? range.times[i - 1] : range.previous?.time) > interval * 1.5);
            eventsAt = new Map();
            range.markers.forEach(({time, event}) => {
                if (!eventsAt.has(time)) eventsAt.set(time, []);
                eventsAt.get(time).push(event);
            });
            positions = [...new Set([...range.times, ...eventsAt.keys()])].sort((a, b) => a - b);
            setPorts();
            plots = Object.fromEntries(kinds.map(kind => [kind, makePlot(kind)]));
            $('#hw-cursor').attr('max', Math.max(1, positions.length - 1)).prop('disabled', positions.length < 2);
            pin(nearest(positions, selectedTime ?? range.times.at(-1) ?? positions.at(-1)));
        }
    };
}
