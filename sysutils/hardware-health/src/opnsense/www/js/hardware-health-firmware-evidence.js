function renderHwFirmwareRows(target, rows) {
    target.empty();
    for (const [label, value] of rows) {
        const row = $('<tr></tr>').appendTo(target);
        $('<th scope="row"></th>').text(label).appendTo(row);
        $('<td></td>').text(value).appendTo(row);
    }
}

function renderHwFirmwareEvidence(data, fields) {
    'use strict';
    const identity = data.identity || {};
    const observation = data.observation || {};
    const day = 86400000;
    const calendar = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeZone: 'UTC'});
    const reported = value => typeof value === 'string' && value.trim() !== '';
    const present = value => typeof value === 'boolean' || reported(value);
    const reading = value => typeof value === 'boolean' ? (value ? 'Supported' : 'Not supported') :
        reported(value) ? value : 'Not reported';

    function releaseDate(value) {
        if (!reported(value)) return NaN;
        const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
        if (!iso && !us) return NaN;
        const [year, month, date] = (iso ? iso.slice(1) : [us[3], us[1], us[2]]).map(Number);
        const time = Date.UTC(year, month - 1, date);
        const normalized = new Date(time);
        return normalized.getUTCFullYear() === year && normalized.getUTCMonth() === month - 1 &&
            normalized.getUTCDate() === date ? time : NaN;
    }

    [
        ['version', identity.bios_version],
        ['vendor', identity.bios_vendor],
        ['boot-mode', observation.boot_method],
        ['uefi', identity.uefi_supported]
    ].forEach(([name, value]) => $('#hw-firmware-' + name).text(reading(value)));

    for (const group of ['system', 'board', 'bios']) {
        const rows = Object.entries(fields).filter(([key]) =>
            group === 'system' ? key.startsWith('system_') : group === 'board' ? key.startsWith('board_') :
                !key.startsWith('system_') && !key.startsWith('board_'));
        const count = rows.filter(([key]) => present(identity[key])).length;
        $('#hw-firmware-fields-' + group).text(count + ' / ' + rows.length + ' reported');
        $('#hw-firmware-meter-' + group).attr('width', 100 * count / rows.length);
        renderHwFirmwareRows($('#hw-firmware-' + group), rows.map(([key, label]) => [label, reading(identity[key])]));
    }

    const released = releaseDate(identity.bios_date);
    const observed = Date.parse(observation.inventory_at);
    const booted = Date.parse(observation.booted_at);
    const age = Math.floor(observed / day) - released / day;
    const hasSpan = Number.isFinite(age) && age > 0 && !identity.conflicting_fields;
    const hasBoot = hasSpan && Number.isFinite(booted) && booted >= released && booted <= observed;
    $('#hw-firmware-dates').toggleClass('hidden', !hasSpan);
    $('#hw-firmware-release-date').toggleClass('hidden', !hasSpan);
    $('#hw-firmware-boot-date').toggleClass('hidden', !hasBoot);
    const bootMark = $('#hw-firmware-boot-mark').toggleClass('hidden', !hasBoot);
    if (hasBoot) {
        const position = 6 + 188 * (booted - released) / (observed - released);
        bootMark.attr('x1', position).attr('x2', position);
    }
    const note = identity.conflicting_fields ? 'Reported identity fields conflict. Dates are not compared.' :
        !Number.isFinite(observed) ? 'No saved inventory timestamp is available for comparison.' :
        !Number.isFinite(released) ? 'No usable BIOS release date was reported.' :
        age < 0 ? 'The reported BIOS release date follows the inventory read. Verify the dates.' :
        'The reported BIOS release and inventory read fall on the same UTC date.';
    $('#hw-firmware-date-note').text(hasSpan ? '' : note).toggleClass('hidden', hasSpan);
    for (const [name, time] of [
        ['release-time', hasSpan ? released : NaN],
        ['boot-time', hasBoot ? booted : NaN],
        ['inventory-time', observed]
    ]) {
        const target = $('#hw-firmware-' + name);
        if (Number.isFinite(time)) target.text(calendar.format(time)).attr('datetime', new Date(time).toISOString());
        else target.text('').removeAttr('datetime');
    }
    $('#hw-firmware-snapshot-date').toggleClass('hidden', !Number.isFinite(observed));
    $('#hw-firmware-age').text(hasSpan ? age.toLocaleString() +
        ' days between reported BIOS release and inventory read.' : '');
}
