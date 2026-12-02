function renderHwFirmwareRows(target, rows) {
    target.empty();
    for (const [label, value] of rows) {
        const row = $('<tr></tr>').appendTo(target);
        $('<th scope="row"></th>').text(label).appendTo(row);
        $('<td></td>').text(value).appendTo(row);
    }
}

function renderHwFirmwareSupport(data, profile) {
    'use strict';
    const identity = data.identity || {}, manual = data.manual_reference || {};
    const vendors = Array.isArray(data.support_vendors) ? data.support_vendors : null;
    const known = name => vendors?.find(vendor =>
        typeof vendor?.name === 'string' && vendor.name.toLowerCase() === name.toLowerCase());
    const manualName = manual.status === 'present' && typeof manual.manufacturer === 'string' ?
        manual.manufacturer.trim() : '';
    const manualDetails = manual.status === 'present' ? [
        manualName && 'Manufacturer: ' + manualName,
        typeof manual.model === 'string' && manual.model.trim() && 'Model: ' + manual.model.trim(),
        typeof manual.revision === 'string' && manual.revision.trim() && 'Revision: ' + manual.revision.trim()
    ].filter(Boolean) : [];
    $('#hw-firmware-manual-reference').text(manual.status === 'invalid' ?
        'The saved manual reference is invalid. Correct it in Settings.' :
        manual.status === 'not_set' ? 'No manual motherboard reference is saved.' :
        manual.status === 'present' && manualDetails.length ?
            'Administrator-provided, not verified: ' + manualDetails.join(' · ') :
            'The manual motherboard reference could not be read.');

    const links = $('#hw-firmware-support-links').empty();
    const groups = [];
    if (typeof data.vendor?.name === 'string' && data.vendor.name.trim()) {
        groups.push({vendor: data.vendor, label: data.environment === 'physical' ?
            'Reported manufacturer' : 'Reported manufacturer (host unverified)'});
    }
    const selected = manualName && known(manualName);
    if (selected && !groups.some(group => group.vendor.name.toLowerCase() === selected.name.toLowerCase())) {
        groups.push({vendor: selected, label: 'Administrator-provided (not verified)'});
    }

    const profileMatch = ['cwwk_nseries_6port', 'cwwk_adln_sfp_n100'].includes(profile?.id) &&
        ['detected', 'administrator_selected'].includes(profile?.match_status);
    const inferred = !groups.length && !manualName && data.identity && data.environment === 'physical' &&
        !identity.system_manufacturer && !identity.board_manufacturer && !identity.conflicting_fields &&
        profileMatch && known('CWWK');
    if (inferred) groups.push({
        vendor: inferred,
        label: profile.match_status === 'detected' ?
            'Possible CWWK reference from hardware topology (not verified)' :
            'Administrator-selected CWWK profile (not verified)'
    });

    for (const {vendor, label} of groups) {
        const group = $('<div class="hw-firmware-support-group"></div>').appendTo(links);
        $('<strong></strong>').text(label + ': ' + vendor.name).appendTo(group);
        for (const [title, url] of [
            ['Manufacturer', vendor.website], ['Support', vendor.support], ['Firmware / downloads', vendor.firmware]
        ]) {
            if (typeof url === 'string' && /^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(url)) {
                $('<a class="btn btn-default" target="_blank" rel="noopener noreferrer"></a>')
                    .text(title).attr('href', url).appendTo(group);
            }
        }
    }
    const unavailable = !vendors;
    const cwwk = groups.some(group => group.vendor.name.toLowerCase() === 'cwwk');
    $('#hw-firmware-support-message').text(unavailable ? 'Manufacturer support references could not be loaded.' :
        manualName && !selected ? 'No support links are known for the manual manufacturer.' :
        !groups.length ? 'No manufacturer support links were identified.' :
        'Manufacturer links are references only; confirm the exact board and revision before using firmware.' +
            (cwwk ? ' CWWK update availability is not checked automatically.' : ''));
}

function renderHwFirmwareEvidence(data, fields) {
    'use strict';
    const identity = data.identity || {};
    const observation = data.observation || {};
    const day = 86400000;
    const calendar = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeZone: 'UTC'});
    const reported = value => typeof value === 'string' && value.trim() !== '';
    const present = value => typeof value === 'boolean' || reported(value);
    const reading = (value, key) => !data.identity ? 'Unavailable' : typeof value === 'boolean' ?
        ['secure_boot_enabled', 'setup_mode'].includes(key) ? (value ? 'Enabled' : 'Disabled') :
            (value ? 'Supported' : 'Not supported') :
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
        ['uefi', identity.uefi_supported],
        ['smbios-version', identity.smbios_version],
        ['rom-size', identity.bios_rom_size],
        ['secure-boot', identity.secure_boot_enabled, 'secure_boot_enabled'],
        ['setup-mode', identity.setup_mode, 'setup_mode']
    ].forEach(([name, value, key]) => $('#hw-firmware-' + name).text(reading(value, key)));
    const inventoryTime = Date.parse(observation.inventory_at);
    const inventoryRead = $('#hw-firmware-inventory-read');
    if (Number.isFinite(inventoryTime)) {
        inventoryRead.text(new Date(inventoryTime).toLocaleString())
            .attr('datetime', new Date(inventoryTime).toISOString());
    } else {
        inventoryRead.text('Unavailable').removeAttr('datetime');
    }
    $('#hw-firmware-boot-security-note').text(identity.setup_mode === true ?
        'EFI setup mode is enabled: no platform key is enrolled. Review firmware settings and OPNsense boot compatibility before making changes.' :
        identity.secure_boot_enabled === false ?
            'Secure Boot is disabled. A UEFI boot does not imply Secure Boot is enabled.' :
            'EFI state does not establish TPM presence, measured boot, firmware authenticity, or available updates.');
    $('#hw-firmware-extended-note').toggleClass('hidden',
        !(data.errors || []).some(issue => issue.source === 'dmidecode' && issue.code === 'disabled'));

    for (const group of ['system', 'board', 'bios']) {
        const rows = Object.entries(fields).filter(([key]) =>
            group === 'system' ? key.startsWith('system_') : group === 'board' ? key.startsWith('board_') :
                !key.startsWith('system_') && !key.startsWith('board_'));
        const count = rows.filter(([key]) => present(identity[key])).length;
        $('#hw-firmware-fields-' + group).text(data.identity ? count + ' / ' + rows.length + ' reported' : 'Unavailable');
        $('#hw-firmware-meter-' + group).attr('width', 100 * count / rows.length);
        renderHwFirmwareRows($('#hw-firmware-' + group), rows.map(([key, label]) => [label, reading(identity[key], key)]));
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
