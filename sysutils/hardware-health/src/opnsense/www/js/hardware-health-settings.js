function initHwSettings(save, onDependencies, temperatureDisplay, onReset) {
    'use strict';
    const field = name => document.getElementById('hardwarehealth.general.' + name);
    const catalog = field('firmware_catalog');
    const units = field('temperature_display_unit');
    const thresholds = ['cpu_warn', 'nvme_warn', 'cpu_critical', 'nvme_critical'].map(name => {
        const input = field(name);
        const label = document.getElementById('control_label_' + input.id)?.querySelector('b');
        input.inputMode = 'decimal';
        $(input).on('input', () => input.setCustomValidity(''));
        return {input, label, title: label?.textContent || input.getAttribute('aria-label')};
    });
    const minCelsius = 0, maxCelsius = 150;
    let displayedUnit = 'celsius', display = temperatureDisplay(displayedUnit);

    function thresholdCelsius(raw) {
        const number = raw.trim().replace(',', '.');
        const celsius = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(number) ? display.toCelsius(Number(number)) : NaN;
        return celsius >= minCelsius && celsius <= maxCelsius ? Math.round(celsius) : null;
    }

    // OPNsense getFormData() calls the field's type_formatter before saving.
    window.hwTemperatureThresholdCelsius = raw => {
        const value = thresholdCelsius(raw);
        return value === null ? '' : String(value);
    };

    function validateThresholds(allowEmpty) {
        for (const {input} of thresholds) {
            if ((allowEmpty && !input.value.trim()) || thresholdCelsius(input.value) !== null) continue;
            input.setCustomValidity('Enter a temperature from ' + display.fromCelsius(minCelsius) +
                ' to ' + display.fromCelsius(maxCelsius) + ' ' + display.symbol + '.');
            input.reportValidity();
            return false;
        }
        return true;
    }

    function updateThresholds(unit) {
        const next = temperatureDisplay(unit);
        for (const {input, label, title} of thresholds) {
            const value = thresholdCelsius(input.value);
            if (value !== null) input.value = String(Number(next.fromCelsius(value).toFixed(1)));
            const readingLabel = title + ' (' + next.symbol + ')';
            if (label) label.textContent = readingLabel;
            input.setAttribute('aria-label', readingLabel);
        }
        displayedUnit = unit;
        display = next;
    }

    for (const [name, help] of Object.entries({
        firmware_catalog: 'hw-catalog-feedback',
        interfaces: 'hw-interface-inventory-status',
        rrd_feed: 'hw-rrd-link',
        syslog_nvme: 'hw-syslog-links'
    })) {
        const cell = field(name).closest('td');
        if (cell) $('#' + help).appendTo(cell);
    }
    const featureCommands = {
        smartctl: 'smartmontools',
        smart_ata: 'smartmontools',
        dmidecode: 'dmidecode'
    };
    const feeds = ['dashboard_feed', 'local_feed', 'rrd_feed'];
    const samplerOptions = ['interval', 'retention', 'syslog_nvme'];
    const packageCells = document.querySelectorAll('#hw-about [data-package]');
    const remembered = {};
    let loaded = false, dependencies = null, dependencyRequest = 0, settingsRequest = 0;
    let resetPending = false, resetDialogOpen = false;

    function updateCatalog() {
        catalog.disabled = !loaded;
        $(catalog).selectpicker('refresh');
    }

    function showCatalogFeedback() {
        $('#hw-catalog-feedback').toggleClass('hidden', !loaded || catalog.value !== 'auto');
    }

    function renderPackages(data, checking = false) {
        $('#hw-about-efi-reader').text(checking ? 'Checking...' : typeof data?.efivar !== 'boolean' ?
            'Availability not checked' : data.efivar ?
                'Available · FreeBSD base-system tool; no separate package version' : 'Not found in the base system');
        for (const cell of packageCells) {
            const name = cell.dataset.package;
            const version = data?.packages?.[name], executable = data?.[name];
            if (checking) {
                cell.textContent = 'Checking...';
            } else if (typeof version === 'string') {
                cell.textContent = 'Installed · ' + version + (executable === false ? ' · Command unavailable' : '');
            } else if (version === null) {
                cell.textContent = executable === true ? 'Command available · No package registered' : 'Not installed';
            } else {
                cell.textContent = executable === true ? 'Package unknown · Command available' :
                    executable === false ? 'Package unknown · Command unavailable' : 'Unknown';
            }
        }
    }

    function update() {
        field('page_refresh_interval').disabled = !loaded || !field('auto_refresh').checked;
        $('#hw-save').prop('disabled', !loaded || !dependencies || resetPending);
        if (!loaded || !dependencies) return;
        for (const [name, pkg] of Object.entries(featureCommands)) {
            const control = field(name);
            control.disabled = !dependencies[pkg];
            if (!dependencies[pkg]) control.checked = false;
        }
        updateCatalog();
        const sampling = field('enabled').checked;
        for (const name of samplerOptions) field(name).disabled = !sampling;
        const sharing = field('share_metrics').checked;
        const feedEnabled = sampling && sharing;
        for (const name of feeds) {
            const control = field(name);
            if (!feedEnabled) {
                control.checked = false;
                control.disabled = true;
            } else {
                control.disabled = false;
                control.checked = remembered[name];
            }
        }
        $('#hw-sampling-prerequisite').toggleClass('hidden', sampling);
        $('#hw-sharing-prerequisite').toggleClass('hidden', feedEnabled);
        $('#hw-setting-prerequisites').toggleClass('hidden', sampling && feedEnabled);
    }

    function dependencyCheckFailed() {
        renderPackages(null);
        $('#hw-dependencies-status').text('Could not check local packages or commands. Try rechecking dependencies.');
        $('#hw-settings-dependency-status').text('Could not check dependencies. Recheck under About before saving.');
        if (onDependencies) onDependencies(null);
    }

    function checkDependencies() {
        const request = ++dependencyRequest;
        dependencies = null;
        $('#hw-save').prop('disabled', true);
        for (const name of [...Object.keys(featureCommands), ...feeds]) field(name).disabled = true;
        updateCatalog();
        renderPackages(null, true);
        $('#hw-dependencies-status').text('Checking local packages and commands...');
        $('#hw-settings-dependency-status').text('Checking dependencies before saving...');
        $.getJSON('/api/hardwarehealth/settings/dependencies').done(data => {
            if (request !== dependencyRequest) return;
            if (!data || !['smartmontools', 'dmidecode', 'curl'].every(key => typeof data[key] === 'boolean')) {
                dependencyCheckFailed();
                return;
            }
            dependencies = data;
            renderPackages(data);
            const missing = data.packages && ['sqlite3', 'smartmontools', 'dmidecode', 'curl', 'x86info']
                .filter(name => data.packages[name] === null);
            $('#hw-dependencies-status').text(!data.packages ?
                'Package versions could not be checked. Feature availability still uses the command checks.' :
                missing.length ? 'Required package(s) not found: ' + missing.join(', ') + '. Check OPNsense Packages.' :
                'Versions are from the local package database. No update check was run.');
            $('#hw-settings-dependency-status').text('');
            if (onDependencies) onDependencies(data);
            update();
        }).fail(() => {
            if (request !== dependencyRequest) return;
            dependencyCheckFailed();
        });
    }

    $('#hw-save').prop('disabled', true);
    for (const name of [...Object.keys(featureCommands), 'firmware_catalog', 'page_refresh_interval', ...feeds, ...samplerOptions]) {
        field(name).disabled = true;
    }
    function loadSettings(message = '') {
        const request = ++settingsRequest;
        loaded = false;
        update();
        $.getJSON('/api/hardwarehealth/settings/get').done(data => {
            if (request !== settingsRequest) return;
            if (!data || !data.hardwarehealth?.general) {
                loadFailed();
                return;
            }
            setFormData('frm_HwSettings', data);
            displayedUnit = 'celsius';
            display = temperatureDisplay(displayedUnit);
            for (const {input} of thresholds) input.setCustomValidity('');
            updateThresholds(units.value);
            const inventoryStatus = data.interface_inventory_message || '';
            $('#hw-interface-inventory-status').text(inventoryStatus).toggleClass('hidden', !inventoryStatus);
            for (const name of feeds) remembered[name] = field(name).checked;
            loaded = true;
            showCatalogFeedback();
            update();
            if (message) $('#hw-settings-result').text(message);
        }).fail(loadFailed);

        function loadFailed() {
            if (request !== settingsRequest) return;
            $('#hw-settings-result').text((message ? message + ' ' : '') +
                'Settings could not be loaded or access is denied. Reload the page before saving.');
        }
    }
    loadSettings();
    $('#hw-reset').on('click', () => {
        if (resetPending || resetDialogOpen) return;
        resetDialogOpen = true;
        BootstrapDialog.show({
            type: BootstrapDialog.TYPE_WARNING,
            title: 'Restore Hardware Health factory defaults?',
            message: 'Reset every Hardware Health setting and discard unsaved edits? This immediately saves and applies ' +
                'the package defaults. Saved readings, existing graphs, installed packages and other firewall settings ' +
                'are preserved. Normal retention cleanup still applies.',
            onhidden: () => { resetDialogOpen = false; },
            buttons: [{
                label: 'Cancel',
                action: dialog => dialog.close()
            }, {
                label: 'Restore factory defaults',
                cssClass: 'btn-danger',
                action: dialog => {
                    if (resetPending) return;
                    resetPending = true;
                    $('#hw-reset').prop('disabled', true);
                    update();
                    dialog.close();
                    $('#hw-settings-result').text('Restoring factory defaults...');
                    ajaxCall('/api/hardwarehealth/settings/reset', {confirm: 'reset'}, response => {
                        resetPending = false;
                        $('#hw-reset').prop('disabled', false);
                        const message = response?.message ||
                            'Could not confirm the reset. Reloading saved settings; verify their values before retrying.';
                        loadSettings(message);
                        if (response?.result === 'saved' && response.status === 'ok' && onReset) onReset();
                    });
                }
            }]
        });
    });
    checkDependencies();
    $('#hw-dependencies-retry').on('click', checkDependencies);
    $(field('enabled')).on('change', update);
    $(field('auto_refresh')).on('change', update);
    $(field('share_metrics')).on('change', update);
    $(units).on('change', () => {
        if (!loaded || units.value === displayedUnit) return;
        if (validateThresholds(true)) {
            updateThresholds(units.value);
        } else {
            units.value = displayedUnit;
            $(units).selectpicker('refresh');
        }
    });
    $(catalog).on('change', showCatalogFeedback);
    for (const name of feeds) {
        $(field(name)).on('change', () => { remembered[name] = field(name).checked; });
    }
    $('#hw-save').on('click', () => {
        if (!loaded || !dependencies || resetPending || !validateThresholds(false)) return;
        updateThresholds(displayedUnit);
        for (const name of feeds) {
            if (field(name).disabled) field(name).checked = remembered[name];
        }
        try {
            save();
        } finally {
            update();
        }
    });
}
