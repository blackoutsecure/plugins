function initHwSettings(save, onDependencies, temperatureDisplay, onApplied) {
    'use strict';
    const field = name => document.getElementById('hardwarehealth.general.' + name);
    const controls = document.querySelectorAll('#frm_HwSettings [id^="hardwarehealth.general."]');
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
    let saveTimer = null, saving = false, dirty = false, revision = 0;
    let savedValues = null;

    function formValues() {
        return JSON.stringify(Array.from(controls, control => [
            control.value, control.checked,
            control.multiple ? Array.from(control.selectedOptions, option => option.value) : null
        ]));
    }

    function saveStatus(message, retry = false) {
        $('#hw-settings-result').text(message);
        $('#hw-settings-retry').toggleClass('hidden', !retry);
    }

    function deferSave(delay) {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(saveChanges, delay);
    }

    function changed(delay) {
        if (!loaded || resetPending) return;
        if (!dirty && !saving && savedValues === formValues()) return;
        dirty = true;
        revision++;
        saveStatus('Changes pending...');
        if (!resetDialogOpen) deferSave(delay);
    }

    function saveChanges() {
        saveTimer = null;
        if (!dirty || saving || resetPending || resetDialogOpen || !loaded) return;
        if (!dependencies) {
            saveStatus('Changes are not saved. Recheck dependencies under About.');
            return;
        }
        if (!validateThresholds(false)) {
            saveStatus('Changes are not saved. Correct the invalid temperature thresholds.');
            return;
        }
        updateThresholds(displayedUnit);
        dirty = false;
        saving = true;
        const request = revision;
        saveStatus('Saving and applying settings...');
        update();
        const submittedValues = formValues();
        for (const name of feeds) {
            if (field(name).disabled) field(name).checked = remembered[name];
        }
        try {
            save(result => {
                saving = false;
                if (result?.status === 'ok') savedValues = submittedValues;
                if (request !== revision) {
                    saveStatus('Changes pending...');
                    if (dirty && saveTimer === null) deferSave(0);
                } else if (result?.status === 'ok') {
                    saveStatus('All changes saved and applied.');
                } else {
                    dirty = true;
                    saveStatus(result?.message || 'Could not save settings. Retry saving your changes.', true);
                }
                update();
                if (result?.status === 'ok' && onApplied) onApplied();
            });
        } finally {
            update();
        }
    }

    function updateCatalog() {
        catalog.disabled = !loaded || !dependencies || resetPending;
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
        const blocked = !loaded || !dependencies || resetPending;
        for (const control of controls) {
            control.disabled = blocked;
            if (control.tagName === 'SELECT') $(control).selectpicker('refresh');
        }
        $('#hw-reset').prop('disabled', !loaded || saving || resetPending);
        $('#hw-settings-retry').prop('disabled', blocked || saving);
        if (blocked) return;
        field('page_refresh_interval').disabled = !field('auto_refresh').checked;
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
        $('#hw-settings-dependency-status').text('Automatic saving is paused. Recheck dependencies under About.');
        if (onDependencies) onDependencies(null);
    }

    function checkDependencies() {
        const request = ++dependencyRequest;
        dependencies = null;
        update();
        renderPackages(null, true);
        $('#hw-dependencies-status').text('Checking local packages and commands...');
        $('#hw-settings-dependency-status').text('Checking dependencies before enabling automatic saving...');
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
            if (dirty && saveTimer === null && !saving && !resetDialogOpen) deferSave(0);
        }).fail(() => {
            if (request !== dependencyRequest) return;
            dependencyCheckFailed();
        });
    }

    function loadSettings(message = '', retry = false) {
        const request = ++settingsRequest;
        clearTimeout(saveTimer);
        saveTimer = null;
        dirty = false;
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
            dirty = retry;
            showCatalogFeedback();
            update();
            savedValues = retry ? null : formValues();
            saveStatus(message || 'Settings save automatically.', retry);
        }).fail(loadFailed);

        function loadFailed() {
            if (request !== settingsRequest) return;
            saveStatus((message ? message + ' ' : '') +
                'Settings could not be loaded or access is denied. Reload the page to enable automatic saving.');
        }
    }
    loadSettings();
    $('#hw-reset').on('click', () => {
        if (!loaded || saving || resetPending || resetDialogOpen) return;
        clearTimeout(saveTimer);
        saveTimer = null;
        resetDialogOpen = true;
        BootstrapDialog.show({
            type: BootstrapDialog.TYPE_WARNING,
            title: 'Restore Hardware Health factory defaults?',
            message: 'Reset every Hardware Health setting and discard unsaved edits? This immediately saves and applies ' +
                'the package defaults. Saved readings, existing graphs, installed packages and other firewall settings ' +
                'are preserved. Normal retention cleanup still applies.',
            onhidden: () => {
                resetDialogOpen = false;
                if (dirty && !resetPending) deferSave(0);
            },
            buttons: [{
                label: 'Cancel',
                action: dialog => dialog.close()
            }, {
                label: 'Restore factory defaults',
                cssClass: 'btn-danger',
                action: dialog => {
                    if (resetPending) return;
                    resetPending = true;
                    dirty = false;
                    revision++;
                    clearTimeout(saveTimer);
                    saveTimer = null;
                    update();
                    dialog.close();
                    saveStatus('Restoring factory defaults...');
                    ajaxCall('/api/hardwarehealth/settings/reset', {confirm: 'reset'}, response => {
                        resetPending = false;
                        const message = response?.message ||
                            'Could not confirm the reset. Reloading saved settings; verify their values before retrying.';
                        const applied = response?.result === 'saved' && response.status === 'ok';
                        loadSettings(message, !applied);
                        if (applied && onApplied) onApplied();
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
    for (const control of controls) {
        $(control).on('input', () => changed(700)).on('change', () => changed(0));
    }
    $('#hw-settings-retry').on('click', () => changed(0));
    $('#frm_HwSettings').on('submit', event => {
        event.preventDefault();
        if (dirty) deferSave(0);
    });
    window.addEventListener('beforeunload', event => {
        if (dirty || saving || resetPending) {
            event.preventDefault();
            event.returnValue = '';
        }
    });
}
