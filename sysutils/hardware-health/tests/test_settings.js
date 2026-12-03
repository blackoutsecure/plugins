'use strict';
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const code = fs.readFileSync('src/opnsense/www/js/hardware-health-settings.js', 'utf8');
const form = fs.readFileSync('src/opnsense/mvc/app/controllers/OPNsense/HardwareHealth/forms/general.xml', 'utf8');
assert(!form.includes('hardwarehealth.general.firmware_online'), 'catalog checks have no separate enable control');
const temperature = fs.readFileSync('src/opnsense/www/js/hardware-health-temperature.js', 'utf8').replace('export function', 'function');
const canonical = {cpu_warn: '80', nvme_warn: '70', cpu_critical: '95', nvme_critical: '85'};
const thresholdNames = Object.keys(canonical);
const names = [...form.matchAll(/<id>hardwarehealth.general.([^<]+)<\/id>/g)].map(match => match[1]);
const fields = Object.fromEntries(names.map(name => [name, {
    id: 'hardwarehealth.general.' + name, checked: false, disabled: false, value: '', events: {}, attrs: {},
    setAttribute(attribute, value) { this.attrs[attribute] = value; },
    getAttribute(attribute) { return this.attrs[attribute]; },
    setCustomValidity(message) { this.validationMessage = message; },
    reportValidity() { this.invalidShown = true; }
}]));
const labels = Object.fromEntries(thresholdNames.map(name => [name, {textContent: name}]));
for (const name of ['firmware_catalog', 'temperature_display_unit', 'device_profile', 'interfaces']) {
    fields[name].tagName = 'SELECT';
}
fields.interfaces.multiple = true;
fields.interfaces.selectedOptions = [];
const packageCells = Object.fromEntries(['os-hardware-health', 'sqlite3', 'curl', 'smartmontools',
    'dmidecode', 'x86info', 'os-smart', 'os-dmidecode', 'os-cpu-microcode-intel', 'os-cpu-microcode-amd']
    .map(name => [name, {dataset: {package: name}, textContent: ''}]));
const packageText = name => packageCells[name].textContent;
const catalogCell = {}, interfacesCell = {};
fields.firmware_catalog.closest = selector => selector === 'td' ? catalogCell : null;
fields.interfaces.closest = selector => selector === 'td' ? interfacesCell : null;
fields.rrd_feed.closest = fields.syslog_nvme.closest = () => null;
const ui = {}, requests = {}, resetRequests = [], dialogs = [];
const timers = new Map(), windowEvents = {};
let clock = 0, nextTimer = 0;
function advance(milliseconds = 0) {
    const until = clock + milliseconds;
    while (true) {
        const due = [...timers].filter(([, timer]) => timer.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [id, timer] = due;
        timers.delete(id);
        clock = timer.at;
        timer.callback();
    }
    clock = until;
}
function $(target) {
    if (typeof target === 'string') target = ui[target] ||= {events: {}, classes: {}};
    return {
        prop(name, value) { target[name] = value; return this; },
        text(value) { target.text = value; return this; },
        toggleClass(name, enabled) { target.classes[name] = enabled; return this; },
        appendTo(parent) { target.parent = parent; return this; },
        selectpicker() { return this; },
        on(event, handler) {
            const previous = target.events[event];
            target.events[event] = (...args) => { if (previous) previous(...args); handler(...args); };
            return this;
        }
    };
}
$.getJSON = url => {
    const request = {doneCallback: null, failCallback: null};
    (requests[url] ||= []).push(request);
    return {
        done(callback) { request.doneCallback = callback; return this; },
        fail(callback) { request.failCallback = callback; return this; }
    };
};
const document = {
    getElementById(id) {
        const name = id.split('.').pop();
        return id.startsWith('control_label_') ? {querySelector: () => labels[name]} : fields[name];
    },
    querySelectorAll(selector) {
        if (selector === '#hw-about [data-package]') return Object.values(packageCells);
        assert.strictEqual(selector, '#frm_HwSettings [id^="hardwarehealth.general."]');
        return Object.values(fields);
    }
};
const valueFields = names.filter(name => !new RegExp('<id>hardwarehealth.general.' + name +
    '</id>.*?<type>checkbox</type>').test(form));
const context = {$, document, window: {addEventListener(event, callback) { windowEvents[event] = callback; }},
    setTimeout(callback, delay) {
        const id = ++nextTimer;
        timers.set(id, {callback, at: clock + delay});
        return id;
    },
    clearTimeout(id) { timers.delete(id); },
    ajaxCall(url, data, callback) { resetRequests.push({url, data, callback}); },
    BootstrapDialog: {TYPE_WARNING: 'warning', show(dialog) { dialogs.push(dialog); }},
    setFormData(id, response) {
        assert.strictEqual(id, 'frm_HwSettings');
        const data = response.hardwarehealth.general;
        for (const [key, value] of Object.entries({...canonical, temperature_display_unit: 'celsius',
            auto_refresh: true, page_refresh_interval: '30', ...data})) {
            if (fields[key]) fields[key][valueFields.includes(key) ? 'value' : 'checked'] = value;
        }
        for (const control of Object.values(fields)) {
            if (control.events.change) control.events.change();
        }
}};
vm.runInNewContext(temperature + '\n' + code, context);
const fahrenheit = context.temperatureDisplay('fahrenheit');
for (const [celsius, expected] of [[-40, -40], [0, 32], [27.9, 82.22], [43, 109.4], [100, 212], [105, 221]]) {
    assert(Math.abs(fahrenheit.fromCelsius(celsius) - expected) < 1e-10);
    assert(Math.abs(fahrenheit.toCelsius(expected) - celsius) < 1e-10);
}
assert.strictEqual(fahrenheit.format(43.25), '109.9 °F', 'half-tenths round consistently');
assert.strictEqual(fahrenheit.description('0 to 60 C operating, -40 to 80 C storage; 105 C limit.'),
    '32.0 °F to 140.0 °F operating, -40.0 °F to 176.0 °F storage; 221.0 °F limit.');
assert.strictEqual(context.temperatureDisplay('celsius').description('0 to 60 C range'), '0 to 60 C range');
assert.strictEqual(fahrenheit.description('4 x I226-V, 2x CPU-FAN and 95 percent'),
    '4 x I226-V, 2x CPU-FAN and 95 percent');
assert.strictEqual(fahrenheit.formatValue(fahrenheit.fromCelsius(25) - fahrenheit.fromCelsius(0)), '45.0 °F',
    'temperature differences do not include the Fahrenheit offset');
let saved, reported, savedThresholds, resetApplied = 0, deferSaves = false;
const saveCalls = [];
context.initHwSettings(done => {
    saved = Object.fromEntries(names.map(name => [name, fields[name].checked]));
    savedThresholds = Object.fromEntries(thresholdNames.map(name =>
        [name, context.window.hwTemperatureThresholdCelsius(fields[name].value)]));
    saveCalls.push({done, thresholds: savedThresholds, model: fields.reference_model.value});
    if (!deferSaves) done({status: 'ok'});
}, value => { reported = value; }, context.temperatureDisplay, () => { resetApplied++; });
const settings = requests['/api/hardwarehealth/settings/get'][0];
const dependencies = requests['/api/hardwarehealth/settings/dependencies'];
settings.doneCallback({hardwarehealth: {general: {enabled: false, share_metrics: true, dashboard_feed: true,
    local_feed: false, rrd_feed: true, syslog_nvme: true, smartctl: true, dmidecode: true,
    firmware_catalog: 'auto'}}});
advance(1000);
assert.strictEqual(saveCalls.length, 0, 'loading saved values never writes configuration');
assert.strictEqual(ui['#hw-interface-inventory-status'].parent, interfacesCell);
assert.strictEqual(ui['#hw-interface-inventory-status'].classes.hidden, true);
assert.strictEqual(ui['#hw-catalog-feedback'].parent, catalogCell);
assert.strictEqual(ui['#hw-catalog-feedback'].classes.hidden, false, 'Auto-detect feedback is independent of curl availability');
fields.firmware_catalog.value = 'dec700';
fields.firmware_catalog.events.change();
assert.strictEqual(ui['#hw-catalog-feedback'].classes.hidden, true, 'manual catalog choices hide auto-detection feedback');
fields.firmware_catalog.value = 'auto';
fields.firmware_catalog.events.change();
assert.strictEqual(ui['#hw-catalog-feedback'].classes.hidden, false);
advance();
assert.strictEqual(saveCalls.length, 0, 'automatic saving waits for the dependency check');
assert(fields.cpu_warn.disabled, 'controls wait for the dependency check');
const packages = {'os-hardware-health': '0.3.0', sqlite3: '3.54.1,1', dmidecode: '3.7', curl: null,
    smartmontools: '7.5_3', x86info: '1.31.s03_1', 'os-cpu-microcode-intel': '1.1_1', 'os-cpu-microcode-amd': null};
dependencies[0].doneCallback({smartmontools: false, dmidecode: true, curl: true, x86info: true, efivar: true, packages});
assert(ui['#hw-about-efi-reader'].text.includes('FreeBSD base-system tool'));
assert.strictEqual(reported.smartmontools, false, 'dependency state is available to source notices');
assert.strictEqual(packageText('os-hardware-health'), 'Installed · 0.3.0');
assert.strictEqual(packageText('sqlite3'), 'Installed · 3.54.1,1');
assert.strictEqual(packageText('curl'), 'Command available · No package registered');
assert.strictEqual(packageText('smartmontools'), 'Installed · 7.5_3 · Command unavailable');
assert.strictEqual(packageText('os-cpu-microcode-intel'), 'Installed · 1.1_1');
assert.strictEqual(packageText('os-cpu-microcode-amd'), 'Not installed');
assert(fields.smartctl.disabled && !fields.smartctl.checked);
assert(!fields.dmidecode.disabled && fields.dmidecode.checked);
assert(!fields.firmware_catalog.disabled);
assert(fields.dashboard_feed.disabled && !fields.dashboard_feed.checked);
assert(fields.rrd_feed.disabled && !fields.rrd_feed.checked);
assert(fields.syslog_nvme.disabled && fields.syslog_nvme.checked);
assert(fields.interval.disabled && fields.retention.disabled);
assert(!fields.page_refresh_interval.disabled, 'page refresh does not depend on hardware sampling');
fields.page_refresh_interval.value = '120';
fields.auto_refresh.checked = false;
fields.auto_refresh.events.change();
assert(fields.page_refresh_interval.disabled, 'turning page refresh off disables its interval control');
fields.auto_refresh.checked = true;
fields.auto_refresh.events.change();
assert(!fields.page_refresh_interval.disabled);
assert.strictEqual(fields.page_refresh_interval.value, '120', 'toggling refresh preserves its interval preference');
assert(ui['#hw-dependencies-status'].text.includes('Required package(s) not found: curl'),
    'a usable base-system command does not hide a missing required package registration');
assert.strictEqual(ui['#hw-sampling-prerequisite'].classes.hidden, false);
assert.strictEqual(ui['#hw-sharing-prerequisite'].classes.hidden, false);
const setUnit = value => {
    fields.temperature_display_unit.value = value;
    fields.temperature_display_unit.events.change();
};
const thresholdValues = () => thresholdNames.map(name => fields[name].value);
setUnit('fahrenheit');
assert.deepStrictEqual(thresholdValues(), ['176', '158', '203', '185']);
for (const name of thresholdNames) {
    assert.strictEqual(labels[name].textContent, name + ' (°F)');
    assert.strictEqual(fields[name].attrs['aria-label'], labels[name].textContent);
}
setUnit('celsius');
assert.deepStrictEqual(thresholdValues(), Object.values(canonical), 'changing units back does not change alert limits');
setUnit('fahrenheit');
fields.cpu_warn.value = '177,4';
assert.strictEqual(context.window.hwTemperatureThresholdCelsius('32.9'), '1',
    'a Fahrenheit value halfway between Celsius degrees rounds up');
fields.nvme_warn.value = '31.9';
setUnit('celsius');
assert.strictEqual(fields.temperature_display_unit.value, 'fahrenheit', 'reject a switch that would reinterpret an invalid input');
assert.strictEqual(fields.nvme_warn.value, '31.9');
assert(fields.nvme_warn.invalidShown && fields.nvme_warn.validationMessage.includes('32 to 302 °F'));
advance(1000);
assert.strictEqual(savedThresholds, undefined, 'invalid thresholds are not serialized or saved');
fields.nvme_warn.value = '158';
fields.nvme_warn.events.input();
advance(700);
assert.deepStrictEqual(savedThresholds, {...canonical, cpu_warn: '81'}, 'edited Fahrenheit thresholds save in whole Celsius degrees');
assert.strictEqual(fields.cpu_warn.value, '177.8', 'the form shows the effective rounded value in the selected unit');
assert.strictEqual(fields.cpu_warn.attrs['aria-label'], 'cpu_warn (°F)');
assert(saved.dashboard_feed, 'disabled feed preference remains saved');
assert(saved.rrd_feed, 'disabled Reporting Health preference remains saved');
assert(!saved.smartctl, 'missing package reader is saved unchecked');
assert(!fields.dashboard_feed.checked, 'disabled feed is visibly unchecked after save');
fields.enabled.checked = true;
fields.enabled.events.change();
assert(!fields.interval.disabled && !fields.dashboard_feed.disabled && fields.dashboard_feed.checked);
assert(!fields.rrd_feed.disabled && fields.rrd_feed.checked && !fields.syslog_nvme.disabled);
assert.strictEqual(ui['#hw-setting-prerequisites'].classes.hidden, true);
assert(!fields.local_feed.checked, 'local feed remains opt-in');
fields.local_feed.checked = true;
fields.local_feed.events.change();
fields.share_metrics.checked = false;
fields.share_metrics.events.change();
assert(fields.local_feed.disabled && !fields.local_feed.checked);
fields.share_metrics.checked = true;
fields.share_metrics.events.change();
assert(fields.local_feed.checked, 'restores an explicitly enabled feed');
advance();
const beforeTyping = saveCalls.length;
fields.reference_model.value = 'C';
fields.reference_model.events.input();
advance(600);
fields.reference_model.value = 'CW';
fields.reference_model.events.input();
advance(699);
assert.strictEqual(saveCalls.length, beforeTyping, 'typing is debounced rather than saved per keystroke');
advance(1);
assert.strictEqual(saveCalls.length, beforeTyping + 1);
fields.reference_model.events.change();
advance();
assert.strictEqual(saveCalls.length, beforeTyping + 1, 'blurring an already saved field does not save it twice');
const beforeInterfaces = saveCalls.length;
fields.interfaces.value = 'igc0';
fields.interfaces.selectedOptions = [{value: 'igc0'}, {value: 'ix0'}];
fields.interfaces.events.change();
advance();
fields.interfaces.selectedOptions = [{value: 'igc0'}, {value: 'ix1'}];
fields.interfaces.events.change();
advance();
assert.strictEqual(saveCalls.length, beforeInterfaces + 2,
    'multi-select changes save even when the first selected interface stays the same');
fields.reference_model.value = 'Save on Enter';
fields.reference_model.events.input();
const submit = {preventDefault() { this.prevented = true; }};
ui['#frm_HwSettings'].events.submit(submit);
advance();
assert(submit.prevented && saveCalls.at(-1).model === 'Save on Enter',
    'Enter flushes pending edits without submitting or reloading the page');

deferSaves = true;
fields.reference_model.value = 'Board A';
fields.reference_model.events.change();
advance();
assert(ui['#hw-reset'].disabled, 'factory reset cannot overtake an in-flight save');
ui['#hw-reset'].events.click();
assert.strictEqual(dialogs.length, 0, 'reset also rejects activation while saving');
fields.reference_model.value = 'Board B';
fields.reference_model.events.input();
advance(700);
assert.strictEqual(saveCalls.at(-1).model, 'Board A', 'edits queue behind the save/apply transaction');
saveCalls.at(-1).done({status: 'ok'});
advance();
assert.strictEqual(saveCalls.at(-1).model, 'Board B', 'the next transaction serializes the newest edits');
assert.strictEqual(fields.reference_model.value, 'Board B', 'completion never reloads over newer edits');
saveCalls.at(-1).done({status: 'failed', message: 'Settings saved but apply failed.'});
assert(ui['#hw-settings-result'].text.includes('apply failed'));
assert(!ui['#hw-settings-retry'].classes.hidden, 'apply failures expose an explicit retry');
const failedCount = saveCalls.length;
advance(10000);
assert.strictEqual(saveCalls.length, failedCount, 'failed saves do not loop or pretend success');
const leaving = {preventDefault() { this.prevented = true; }};
windowEvents.beforeunload(leaving);
assert(leaving.prevented, 'navigation warns while changes are pending or failed');
ui['#hw-settings-retry'].events.click();
advance();
assert.strictEqual(saveCalls.length, failedCount + 1);
saveCalls.at(-1).done({status: 'ok'});
assert(ui['#hw-settings-retry'].classes.hidden);
assert(ui['#hw-settings-result'].text.includes('saved and applied'));
setUnit('celsius');
advance();
assert.deepStrictEqual(saveCalls.at(-1).thresholds, {...canonical, cpu_warn: '81'});
setUnit('fahrenheit');
advance();
assert.strictEqual(fields.cpu_warn.value, '177.8');
saveCalls.at(-1).done({status: 'ok'});
advance();
assert.deepStrictEqual(saveCalls.at(-1).thresholds, {...canonical, cpu_warn: '81'},
    'a queued unit switch retains canonical thresholds while the previous unit is being saved');
assert.strictEqual(fields.cpu_warn.value, '177.8', 'an older save cannot reinterpret the newer Fahrenheit display');
saveCalls.at(-1).done({status: 'ok'});
const savedLeaving = {preventDefault() { this.prevented = true; }};
windowEvents.beforeunload(savedLeaving);
assert(!savedLeaving.prevented, 'a successful save clears the navigation warning');
deferSaves = false;
ui['#hw-dependencies-retry'].events.click();
assert.strictEqual(packageText('os-hardware-health'), 'Checking...');
dependencies[1].failCallback();
assert.strictEqual(reported, null, 'failed dependency checks do not claim a package is missing');
assert(fields.cpu_warn.disabled && ui['#hw-dependencies-status'].text.includes('Could not check local packages'));
assert(ui['#hw-settings-dependency-status'].text.includes('Automatic saving is paused'),
    'a dependency check failure explains why automatic saving is paused');
assert.strictEqual(packageText('smartmontools'), 'Unknown', 'failed checks clear stale results');
assert(fields.smartctl.disabled && fields.dmidecode.disabled && fields.local_feed.disabled);
ui['#hw-dependencies-retry'].events.click();
dependencies[2].doneCallback({smartmontools: true, dmidecode: true, curl: false, packages: null});
assert(!fields.smartctl.disabled && !fields.smartctl.checked, 'installing does not opt in automatically');
assert(!fields.firmware_catalog.disabled, 'catalog choice stays editable even when curl is unavailable');
assert.strictEqual(packageText('curl'), 'Package unknown · Command unavailable');
assert.strictEqual(packageText('smartmontools'), 'Package unknown · Command available');
assert(!fields.cpu_warn.disabled, 'failure to list package versions does not block the rest of Settings');
ui['#hw-dependencies-retry'].events.click();
ui['#hw-dependencies-retry'].events.click();
dependencies[4].doneCallback({smartmontools: true, dmidecode: true, curl: true, packages});
dependencies[3].doneCallback({smartmontools: false, dmidecode: false, curl: false});
assert(!fields.dmidecode.disabled && fields.dmidecode.checked, 'stale checks cannot override newer results');
assert.strictEqual(ui['#hw-settings-dependency-status'].text, '', 'the inline status clears after a successful check');
assert.strictEqual(reported.dmidecode, true, 'stale dependency checks cannot override source notices');
assert.strictEqual(packageText('os-hardware-health'), 'Installed · 0.3.0');
ui['#hw-dependencies-retry'].events.click();
dependencies[5].doneCallback({smartmontools: false, dmidecode: false, curl: false,
    packages: {...packages, sqlite3: null, smartmontools: null, dmidecode: null, curl: null, x86info: null}});
assert.strictEqual(packageText('sqlite3'), 'Not installed');
assert(ui['#hw-dependencies-status'].text.includes('Required package(s) not found: sqlite3, smartmontools, dmidecode, curl, x86info'));
ui['#hw-dependencies-retry'].events.click();
dependencies[6].doneCallback({smartmontools: true, dmidecode: 'unknown', curl: true});
assert(fields.cpu_warn.disabled && ui['#hw-dependencies-status'].text.includes('Could not check local packages'));
assert.strictEqual(packageText('dmidecode'), 'Unknown', 'invalid results do not report missing tools');
timers.clear();
for (const control of Object.values(fields)) control.events = {};
for (const control of Object.values(ui)) control.events = {};
resetApplied = 0;
let resetScenarioSaves = 0;
context.initHwSettings(done => { resetScenarioSaves++; done({status: 'ok'}); },
    undefined, context.temperatureDisplay, () => { resetApplied++; });
dependencies[7].doneCallback({smartmontools: false, dmidecode: true, curl: true, packages});
assert.strictEqual(packageText('smartmontools'), 'Installed · 7.5_3 · Command unavailable',
    'About has useful data even if settings have not loaded');
assert(fields.cpu_warn.disabled, 'saving still waits for settings');
requests['/api/hardwarehealth/settings/get'][1].doneCallback({hardwarehealth: {general: {enabled: true, share_metrics: true,
    temperature_display_unit: 'fahrenheit',
}}, interface_inventory_message: 'Could not list interfaces. Saved selections are preserved.'});
assert(!fields.cpu_warn.disabled, 'saving resumes when both requests succeed');
assert.strictEqual(ui['#hw-interface-inventory-status'].classes.hidden, false);
assert(ui['#hw-interface-inventory-status'].text.includes('Saved selections are preserved'));
assert.deepStrictEqual(thresholdNames.map(name => fields[name].value), ['176', '158', '203', '185'],
    'a saved Fahrenheit preference converts the canonical Celsius values on load');

const resetClick = () => ui['#hw-reset'].events.click();
const closeDialog = dialog => ({close() { dialog.onhidden(); }});
resetClick();
resetClick();
assert.strictEqual(dialogs.length, 1, 'only one confirmation can be open');
dialogs[0].buttons[0].action(closeDialog(dialogs[0]));
assert.strictEqual(resetRequests.length, 0, 'cancelling never sends a reset request');
resetClick();
dialogs[1].buttons[1].action(closeDialog(dialogs[1]));
assert.strictEqual(resetRequests[0].url, '/api/hardwarehealth/settings/reset');
assert.strictEqual(resetRequests[0].data.confirm, 'reset');
assert(ui['#hw-reset'].disabled && fields.cpu_warn.disabled, 'reset disables concurrent reset and editing');
resetClick();
assert.strictEqual(resetRequests.length, 1, 'duplicate clicks cannot submit twice');
resetRequests[0].callback({result: 'saved', status: 'failed', message: 'Defaults saved but apply failed.'});
assert.strictEqual(resetApplied, 0, 'failed apply does not refresh telemetry as if it succeeded');
assert(fields.cpu_warn.disabled, 'save waits for actual saved defaults to reload');
const defaults = {hardwarehealth: {general: {enabled: true, share_metrics: true, dashboard_feed: true,
    local_feed: false, rrd_feed: true, firmware_catalog: 'auto', temperature_display_unit: 'celsius'}}};
fields.cpu_warn.setCustomValidity('Old invalid threshold');
requests['/api/hardwarehealth/settings/get'][2].doneCallback(defaults);
assert.deepStrictEqual(thresholdValues(), Object.values(canonical),
    'reset from Fahrenheit reloads canonical Celsius thresholds without converting them twice');
assert(!fields.local_feed.checked, 'reset discards remembered nondefault sharing choices');
assert.strictEqual(fields.cpu_warn.validationMessage, '', 'reset clears obsolete threshold validation errors');
requests['/api/hardwarehealth/settings/get'][1].doneCallback({
    hardwarehealth: {general: {temperature_display_unit: 'fahrenheit'}}
});
assert.strictEqual(fields.temperature_display_unit.value, 'celsius', 'a pre-reset settings response cannot override defaults');
assert.strictEqual(ui['#hw-settings-result'].text, 'Defaults saved but apply failed.');
assert(!ui['#hw-settings-retry'].disabled && !ui['#hw-settings-retry'].classes.hidden,
    'applying the reloaded defaults can be retried without a Save button');
fields.reference_model.value = 'Discard this pending edit';
fields.reference_model.events.input();
resetClick();
advance(1000);
assert.strictEqual(resetScenarioSaves, 0, 'opening reset suspends pending automatic saves');
dialogs[2].buttons[1].action(closeDialog(dialogs[2]));
resetRequests[1].callback({result: 'saved', status: 'ok', message: 'Defaults restored.'});
requests['/api/hardwarehealth/settings/get'][3].doneCallback(defaults);
assert.strictEqual(resetApplied, 1, 'successful reset refreshes telemetry and firmware evidence');
assert.strictEqual(ui['#hw-settings-result'].text, 'Defaults restored.');
advance(1000);
assert.strictEqual(resetScenarioSaves, 0, 'a confirmed reset discards the queued pre-reset save');
fields.reference_model.value = 'Keep this edit';
fields.reference_model.events.input();
resetClick();
advance(1000);
assert.strictEqual(resetScenarioSaves, 0, 'pending edits remain suspended while the dialog is open');
dialogs[3].buttons[0].action(closeDialog(dialogs[3]));
advance();
assert.strictEqual(resetScenarioSaves, 1, 'cancelling reset resumes automatic saving');
resetClick();
dialogs[4].buttons[1].action(closeDialog(dialogs[4]));
resetRequests[2].callback({});
requests['/api/hardwarehealth/settings/get'][4].failCallback();
assert(fields.cpu_warn.disabled && ui['#hw-settings-result'].text.includes('Could not confirm the reset')
    && ui['#hw-settings-result'].text.includes('Reload the page to enable automatic saving'),
    'an unknown reset outcome and reload failure cannot leave stale settings saveable');
console.log('Automatic settings saving, queued edits, retry, threshold units, dependencies and factory reset checks passed.');
