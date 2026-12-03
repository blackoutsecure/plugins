'use strict';
const assert = require('assert');
const {createHash} = require('crypto');
const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync('src/opnsense/mvc/app/views/OPNsense/HardwareHealth/index.volt', 'utf8');
const settingsForm = fs.readFileSync('src/opnsense/mvc/app/controllers/OPNsense/HardwareHealth/forms/general.xml', 'utf8');
const model = fs.readFileSync('src/opnsense/mvc/app/models/OPNsense/HardwareHealth/HardwareHealth.xml', 'utf8');
assert(html.includes("lang._('Hardware Health')") &&
    html.includes('class="hw-brand-mark"') && html.includes('fa fa-microchip'));
assert(!html.includes('Maintained by'));
assert(html.includes("'container'") && html.includes('FreeBSD jail or jail-backed container'),
    'the UI labels jail and VM evidence without presenting it as direct host state');
assert(settingsForm.includes('hardwarehealth.general.device_profile') &&
    model.includes('<cwwk_adln_sfp_n100>CWWK CW-S1/S2/S6/S8') &&
    model.includes('<cwwk_nseries_6port>CWWK N-series 4 x I226-V + 2 x SFP+ active-cooling'),
    'the native form and model expose the CWWK profile');
assert(['reference_manufacturer', 'reference_model', 'reference_revision'].every(name =>
    settingsForm.includes('hardwarehealth.general.' + name) && model.includes(`<${name} type="TextField">`)),
    'manual motherboard references are saved separately from detected identity');
assert(html.includes('hw-overview-grid') && html.includes('class="panel panel-default" aria-labelledby="hw-compute-title"'),
    'overview uses native themed panels');
assert(!html.includes('hw-tab-tables') && !html.includes('hw-open-timeline'),
    'the standalone tables tab and redundant timeline shortcut are removed');
const overviewMarkup = html.split('<div id="hw-overview"')[1].split('<div id="hw-details"')[0];
const detailsMarkup = html.split('<div id="hw-details"')[1].split('<div id="hw-timeline"')[0];
const timelineMarkup = html.split('<div id="hw-timeline"')[1].split('<div id="hw-settings"')[0];
const settingsMarkup = html.split('<div id="hw-settings"')[1].split('<div id="hw-firmware"')[0];
const healthLink = 'href="/ui/diagnostics/systemhealth"';
assert(overviewMarkup.includes(healthLink) && timelineMarkup.includes(healthLink),
    'native performance history is accessible without opening plugin settings');
assert(overviewMarkup.includes('href="/ui/core/dashboard"') &&
    overviewMarkup.includes('Dashboard capacity widgets') &&
    overviewMarkup.includes('Disk and Swap usage'));
assert(overviewMarkup.includes('id="hw-overview-diagnosis"') && !overviewMarkup.includes('id="hw-findings"'),
    'Overview shows a diagnosis rather than listing raw findings');
assert(!/\b(cpu_usage|memory|swap|disk_space)_(warn|critical)\b/.test(settingsForm),
    'plugin Settings do not duplicate system usage thresholds');
const chartLinks = [...overviewMarkup.matchAll(/class="hw-history-link" href="#([^"]+)"/g)].map(match => match[1]);
assert.deepStrictEqual(chartLinks, ['hw-chart-title-cpu', 'hw-chart-title-thermal', 'hw-chart-title-nvme',
    'hw-chart-title-nic', 'hw-chart-title-routing']);
assert(chartLinks.every(id => timelineMarkup.includes(`id="${id}" tabindex="-1"`)), 'chart links target focusable Timeline titles');
const detailLinks = [...overviewMarkup.matchAll(/class="hw-details-link(?: [^"]*)?" href="#([^"]+)"/g)]
    .map(match => match[1]);
assert(detailLinks.length === 5 && detailLinks.every(id => detailsMarkup.includes(`id="${id}"`)),
    'category cards and the overflow finding link target focusable detail sections');
assert(detailsMarkup.includes('id="hw-hardware-tables"') && detailsMarkup.includes('Temperatures & fans'));
assert([...detailsMarkup.matchAll(/class="hw-details-link" href="#([^"]+)"/g)].every(([, id]) =>
    new RegExp(`id="${id}"[^>]+tabindex="-1"`).test(detailsMarkup)),
    'inventory section navigation reaches focusable sections');
assert(!overviewMarkup.includes('id="hw-hardware-tables"') && !overviewMarkup.includes('id="hw-json"'));
assert(timelineMarkup.includes('id="hw-events-table"'));
assert(timelineMarkup.includes('<label for="hw-chart-interface">'),
    'chart interface selector has a native label');
assert(overviewMarkup.includes('Hardware at a glance') &&
    !overviewMarkup.includes('Guest') && !timelineMarkup.includes('Guest'),
    'telemetry titles stay consistent across environments');
assert(overviewMarkup.includes('href="/ui/routing/configuration"') &&
    detailsMarkup.includes('href="/ui/diagnostics/log/core/gateways"'),
    'physical link diagnostics defer to native gateway status and logs');
assert(settingsMarkup.includes('id="hw-json"') && settingsMarkup.includes('id="hw-csv"') &&
    settingsMarkup.includes('id="hw-filter"') && !settingsMarkup.includes('id="hw-refresh"'));
assert(settingsMarkup.includes('type="button" id="hw-reset" aria-describedby="hw-reset-help"') &&
    settingsMarkup.includes("('Restore factory defaults')") &&
    settingsMarkup.includes('Saved readings, existing graphs, installed packages and all other firewall settings are preserved.'),
    'the scoped factory reset is a separate non-submit Settings control with explicit preservation guidance');
const firmwareMarkup = html.split('<div id="hw-firmware"')[1].split('</div>\n  </div>\n</div>')[0];
assert(firmwareMarkup.includes('id="hw-firmware-context"') &&
    !firmwareMarkup.includes('id="hw-firmware-check"') && !firmwareMarkup.includes('id="hw-firmware-message"'),
    'BIOS tab contains local identity instead of catalog check controls');
assert(settingsMarkup.includes('id="hw-firmware-check"') && settingsMarkup.includes("('Check BIOS/UEFI catalog')") &&
    settingsMarkup.includes('id="hw-firmware-message"') && settingsMarkup.includes('<time id="hw-firmware-checked">') &&
    !settingsMarkup.includes('id="hw-firmware-core-status"'), 'Settings owns only the BIOS catalog check and its outcome');
assert(settingsMarkup.includes('<p id="hw-settings-firmware-selection"') &&
    !firmwareMarkup.includes('id="hw-settings-firmware-selection"'), 'the catalog selection has its own line in Settings only');
const draftLink = firmwareMarkup.match(/href="([^"]+)" [^>]*>\{\{ lang\._\('Open GitHub issue draft'\)/)[1];
assert.strictEqual(draftLink,
    'https://github.com/opnsense/plugins/issues/new?title=Hardware%20Health%20BIOS%2FUEFI%20auto-detection%20report',
    'opening GitHub must not transmit diagnostics in the link');
assert(settingsMarkup.includes('id="hw-catalog-diagnostics-link"') &&
    firmwareMarkup.includes('<details class="hw-inventory-disclosure" id="hw-firmware-diagnostics">'),
    'Settings links to the same diagnostic available beside the motherboard details');
assert(firmwareMarkup.includes('id="hw-firmware-dates"') &&
    firmwareMarkup.includes("('Reported firmware')") &&
    !/<details[^>]*\bopen\b/.test(firmwareMarkup),
    'reported firmware is visible on entry without expanding all hardware fields');
const microcodeMarkup = firmwareMarkup.split('<section aria-labelledby="hw-microcode-title">')[1].split('</section>\n      <section')[0];
assert(microcodeMarkup.includes('id="hw-microcode-cpu"') && microcodeMarkup.includes('id="hw-microcode-packages"') &&
    !microcodeMarkup.includes('<details'), 'running revision and package inventory do not require expanding a disclosure');
assert(!microcodeMarkup.includes('id="hw-microcode-updates-link"'),
    'microcode evidence does not show a redundant updates prompt');
assert(firmwareMarkup.includes('id="hw-firmware-source-details"') &&
    firmwareMarkup.includes('id="hw-firmware-error-list"'),
    'routine source notices are collapsible and collection failures are distinct');
const dependencySectionStart = settingsMarkup.indexOf('<section id="hw-about"');
const exportSectionStart = settingsMarkup.indexOf('<section class="hw-detail-section" aria-labelledby="hw-export-title">');
assert(!settingsMarkup.includes('id="hw-save"') &&
    settingsMarkup.includes('Changes are saved and applied automatically.') &&
    settingsMarkup.includes('id="hw-settings-result" role="status" aria-live="polite"') &&
    settingsMarkup.includes('id="hw-settings-retry"'),
    'Settings automatically save with accessible progress and an error retry instead of a Save button');
assert(settingsMarkup.indexOf('id="hw-settings-result"') < dependencySectionStart && dependencySectionStart < exportSectionStart,
    'dependencies have their own section below the settings form');
const dependencySection = settingsMarkup.slice(dependencySectionStart, exportSectionStart);
assert(settingsMarkup.includes('href="#hw-about"') &&
    dependencySection.includes('href="https://github.com/blackoutsecure/plugins/tree/master/sysutils/hardware-health"'),
    'Settings links to About and the source repository');
assert(!html.includes('var(--color_background, #fff)'), 'sticky headers must not force a light theme');
assert(dependencySection.includes('id="hw-dependencies-status" role="status"') &&
    ['os-hardware-health', 'sqlite3', 'curl', 'smartmontools', 'dmidecode', 'x86info', 'os-smart', 'os-dmidecode',
        'os-cpu-microcode-intel', 'os-cpu-microcode-amd'].every(name => dependencySection.includes(`data-package="${name}"`)),
    'About displays status and version for the package and each dependency');
assert(dependencySection.includes('SQLite, smartmontools, dmidecode, curl and x86info are required package dependencies') &&
    dependencySection.includes('id="hw-about-thermal-driver"') &&
    dependencySection.includes('id="hw-about-thermal-readings"') &&
    dependencySection.includes('href="/ui/core/firmware#packages"') &&
    dependencySection.includes('href="/ui/core/firmware#plugins"') &&
    dependencySection.includes('does not install or remove packages'),
    'package actions stay on native, separately authorized pages');
const script = html.match(/<script type="module">([\s\S]*)<\/script>/)[1];
assert(html.includes('{% for script in hardwareScripts %}') &&
    script.includes("from '{{ hardwareTemperatureScript }}'") &&
    script.includes("from '{{ hardwareStatusScript }}'"),
    'report scripts and shared modules use the controller-provided cache keys');
const temperatureScript = fs.readFileSync('src/opnsense/www/js/hardware-health-temperature.js', 'utf8')
    .replace('export function', 'function');
const statusScript = fs.readFileSync('src/opnsense/www/js/hardware-health-status.js', 'utf8')
    .replace('export function', 'function');
const withClientModules = source => temperatureScript + '\n' + statusScript + '\n' +
    source.replace(/^import \{ temperatureDisplay \} from '[^']+';/m, '')
        .replace(/^import \{ hardwareStatus \} from '[^']+';/m, '');
const timelineScript = fs.readFileSync('src/opnsense/www/js/hardware-health-timeline.js', 'utf8');
const overviewScript = fs.readFileSync('src/opnsense/www/js/hardware-health-overview.js', 'utf8');
const inventoryScript = fs.readFileSync('src/opnsense/www/js/hardware-health-inventory.js', 'utf8');
const firmwareEvidenceScript = fs.readFileSync('src/opnsense/www/js/hardware-health-firmware-evidence.js', 'utf8');
function findingsList(scrollHeight, clientHeight, visible = true) {
    const classes = new Set(), attributes = {};
    return {
        scrollHeight, clientHeight, visible, classes, attributes,
        getClientRects() { return this.visible ? [{}] : []; },
        classList: {
            add(name) { classes.add(name); },
            toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); }
        },
        setAttribute(name, value) { attributes[name] = value; },
        removeAttribute(name) { delete attributes[name]; }
    };
}
const syncFindings = list => vm.runInNewContext(overviewScript + '\nsyncHwFindingsOverflow(list);', {list});
const shortFindings = findingsList(20, 20);
syncFindings(shortFindings);
assert(!shortFindings.classes.has('hw-findings-scrollable') && !('tabindex' in shortFindings.attributes),
    'short findings do not create a nested scrollbar or unnecessary keyboard stop');
const roundedFindings = findingsList(21, 20);
syncFindings(roundedFindings);
assert(!roundedFindings.classes.has('hw-findings-scrollable'),
    'a one-pixel rounding difference does not create a scrollbar');
const longFindings = findingsList(400, 180);
syncFindings(longFindings);
assert(longFindings.classes.has('hw-findings-scrollable') && longFindings.attributes.tabindex === '0',
    'overflowing findings remain keyboard-scrollable');
longFindings.scrollHeight = 20;
longFindings.clientHeight = 20;
syncFindings(longFindings);
assert(!longFindings.classes.has('hw-findings-scrollable') && !('tabindex' in longFindings.attributes),
    'scroll controls disappear when the findings shrink');
const hiddenFindings = findingsList(0, 0, false);
syncFindings(hiddenFindings);
assert.strictEqual(hiddenFindings.classes.size, 0, 'hidden findings are measured only after they become visible');
const handlers = {}, texts = {}, blobs = [], officialLinks = [], appended = [], focuses = [], sortStates = [],
    classStates = {}, accessibleNames = [], getRequests = [], renderedText = [], legends = {},
    attrs = {}, values = {}, quickGroups = {}, copied = [], tabShows = [];
let filter = '', hardwareFilter = '', eventsFilter = '';
let reportDependencies, saveSettings, microcodeRequestFails = false, deferMicrocode = false;
let deferSnapshot = false, deferFirmwareIdentity = false;
const delayedMicrocode = [], delayedSnapshots = [], delayedFirmwareIdentity = [];
const intervals = [], documentEvents = {};
const roots = {};
const ajaxRequests = [];
let firmwareResult = {status: 'not_checked', identity: {system_product: 'DEC740', bios_date: '01/02/2025'}, errors: [],
    observation: {inventory_at: '2026-01-02T06:00:00Z', boot_method: 'UEFI', booted_at: '2025-12-24T11:00:00Z'},
    message: 'Not checked', recommended_catalog: 'Deciso DEC700 / DEC2700',
    selected_catalog: 'Deciso DEC700 / DEC2700'};
let microcodeResult = {
    model: 'Intel CPU', vendor: 'Intel', vendor_source: 'boot_identity', environment: 'physical', recommendation: 'Physical CPU guidance',
    plugin: {name: 'os-cpu-microcode-intel', version: null, status: 'not_installed'},
    data_package: {name: 'cpu-microcode-intel', version: null, status: 'not_installed'},
    reader: {name: 'x86info', version: null, status: 'not_installed'},
    revisions: [], revision_status: 'reader_not_installed'
};
const applianceMicrocode = {
    model: 'Intel(R) N150', vendor: 'Intel', vendor_source: 'boot_identity', environment: 'physical', recommendation: 'Matching components are installed.',
    plugin: {name: 'os-cpu-microcode-intel', version: '1.1_1', status: 'installed'},
    data_package: {name: 'cpu-microcode-intel', version: '20261110', status: 'installed'},
    reader: {name: 'x86info', version: '1.31.s03_1', status: 'installed'},
    revisions: ['0x0000000000000021'], revision_status: 'present'
};
const sample = {
    meta: {generated_at: '2026-01-01T00:00:00Z', environment: 'physical',
        page_refresh_interval_seconds: 30, limits: {max_csv: 100}},
    summary: {status: 'unknown', findings: []}, cpu: {cores: []}, acpi: {}, fans: [],
    nvme: [], nic: [{name: 'ix0', status: 'active', media: '10G', counters: {}}],
    sfp: [{interface: 'ix0', vendor: 'Intel', serial_number: '[redacted]',
        temperature_c: '42.50', voltage_v: '3.31', receive_power_dbm: '-4.25'},
        {interface: 'ix1', vendor: 'Untrusted Vendor <script>'}],
    pci: [{interface: 'ix0', location: 'pci0:3:0:0', vendor_id: '8086',
        device_id: '125c', vendor: 'Intel Corporation', device: '10GbE SFP+ controller'}],
    board: [
        {section: 'System Information', field: 'Manufacturer', value: 'Protectli'},
        {section: 'System Information', field: 'Product Name', value: 'FW4B'},
        {section: 'BIOS Information', field: 'Vendor', value: 'American Megatrends'},
        {section: 'Processor Information', field: 'Manufacturer', value: 'GenuineIntel'},
        {section: 'NVMe nvme0', field: 'Model', value: 'Samsung SSD 990'},
        {section: 'NVMe nvme0', field: 'Firmware version', value: '1A'},
        {section: 'NVMe nvme1', field: 'Model', value: 'Untrusted <script>'}
    ], events: [], timeline: [],
    device_profile: {
        id: 'cwwk_nseries_6port', name: 'CWWK Intel N-series 10GbE mini firewall',
        match_status: 'administrator_selected', facts: ['4 x Intel I226-V 2.5GbE'],
        operating_conditions: ['Profile selection does not change thresholds.'], notes: [],
        fan: {physical_fan: true, physical_evidence: 'Owner confirmed the factory fan is installed.',
            tachometer_requirement: 'An attached ncthwm(4) RPM sysctl is required.'},
        links: [{label: 'CWWK product page', url: 'https://cwwk.net/products/example'},
            {label: 'CWWK reference chassis', url: 'https://cwwk.com/products/example'},
            {label: 'Untrusted host', url: 'https://cwwk.com.example.invalid/'}]
    },
    sources: {}, errors: [{source: 'sysctl', code: 'command_not_installed',
        message: 'sysctl is not installed', severity: 'warning'}]
};
function element(selector) {
    let href = '', label = '', id = '';
    const properties = {};
    return {
        selector, children: [], classes: new Set(), attributes: {},
        get(index) { return index === 0 ? this : undefined; },
        get label() { return label; },
        text(value) {
            if (value === undefined) return texts[selector] || '';
            if (value !== undefined) {
                texts[selector] = value;
                label = value;
                renderedText.push(value);
            }
            return this;
        },
        removeAttr(name) { delete attrs[selector + ':' + name]; return this; },
        empty() {
            this.children.length = 0;
            if (selector.startsWith('#hw-legend-')) legends[selector] = [];
            if (selector.startsWith('#hw-quick-')) quickGroups[selector] = [];
            return this;
        },
        append(...items) { this.children.push(...items.filter(item => item?.selector)); return this; },
        find(child) { return element(selector + ' ' + child); },
        appendTo(target) {
            if (selector.startsWith('<a ') && href) officialLinks.push({href, label});
            if (legends[target.selector]) legends[target.selector].push(this);
            if (quickGroups[target.selector]) quickGroups[target.selector].push(this);
            if (target.children) target.children.push(this);
            appended.push({target: typeof target === 'string' ? target : target.selector, label});
            return this;
        },
        removeClass() { return this; },
        addClass(name) {
            this.classes.add(name);
            classStates[selector + ':' + name] = true;
            return this;
        },
        toggleClass(name, enabled) { classStates[selector + ':' + name] = enabled; return this; },
        trigger(name) { if (name === 'focus') focuses.push(selector); return this; },
        prop(name, value) {
            if (value === undefined) return properties[name];
            properties[name] = value;
            attrs[selector + ':' + name] = value;
            return this;
        },
        tab(action) { if (action === 'show') tabShows.push(selector); return this; },
        val(value) {
            if (value !== undefined) {
                values[selector] = value;
                return this;
            }
            return selector === '#hw-filter' ? filter : selector === '#hw-hardware-filter' ? hardwareFilter :
                selector === '#hw-events-filter' ? eventsFilter : values[selector] || '';
        }, data() { return 3600; },
        attr(name, value) {
            this.attributes[name] = value;
            attrs[selector + ':' + name] = value;
            if (name === 'href') href = value;
            if (name === 'id') id = value;
            if (name === 'aria-sort') sortStates.push(value);
            if (name === 'aria-label') accessibleNames.push(value);
            return this;
        },
        on(event, handler) { handlers[(id ? '#' + id : selector) + ':' + event] = handler; return this; }
    };
}
function $(arg) {
    if (typeof arg === 'function') { arg(); return; }
    return typeof arg === 'string' && /^#[\w-]+$/.test(arg) ? (roots[arg] ||= element(arg)) : element(arg);
}
for (const [state, label, icon, color] of [
    ['ok', 'Carrier up', 'fa-check', 'text-success'],
    ['attention', 'Attention', 'fa-exclamation-triangle', 'text-warning'],
    ['warning', 'Warning', 'fa-exclamation-triangle', 'text-warning'],
    ['critical', 'Critical', 'fa-times-circle', 'text-danger'],
    ['neutral', 'Disabled', 'fa-minus', 'text-muted'],
    ['unknown', 'Unknown', 'fa-question-circle', 'text-muted'],
    ['unexpected', 'Unavailable', 'fa-question-circle', 'text-muted'],
    ['__proto__', 'Unavailable', 'fa-question-circle', 'text-muted']
]) {
    const indicator = vm.runInNewContext(statusScript + '\nhardwareStatus(state, label);', {$, state, label});
    assert.strictEqual(indicator.attributes.role, 'img');
    assert.strictEqual(indicator.attributes['aria-label'], label);
    assert.strictEqual(indicator.attributes.title, label);
    assert.strictEqual(indicator.children[0].attributes['aria-hidden'], 'true');
    assert(indicator.children[0].classes.has(icon) && indicator.children[0].classes.has(color),
        `${state} has the correct accessible indicator`);
}
$.getJSON = url => {
    getRequests.push(url);
    return {done(callback) {
    if (url === '/api/hardwarehealth/status/snapshot' && deferSnapshot) {
        delayedSnapshots.push(callback);
        return {fail(failCallback) { callback.fail = failCallback; }};
    }
    if (url === '/api/hardwarehealth/firmware/identity' && deferFirmwareIdentity) {
        delayedFirmwareIdentity.push(callback);
        return {fail() {}};
    }
    if (url === '/api/hardwarehealth/firmware/microcode' && deferMicrocode) {
        const request = {done: callback};
        delayedMicrocode.push(request);
        return {fail(failCallback) { request.fail = failCallback; }};
    }
    if (url === '/api/hardwarehealth/firmware/microcode' && microcodeRequestFails) {
        return {fail(callback) { callback({status: microcodeRequestFails}); }};
    }
    callback(url === '/api/hardwarehealth/firmware/microcode' ? microcodeResult :
        url.includes('/firmware/') ? firmwareResult : JSON.parse(JSON.stringify(sample)));
    return {fail() {}};
    }};
};
$.ajax = request => {
    ajaxRequests.push(request.url);
    request.success(firmwareResult);
    if (request.complete) request.complete();
};
const labelColors = [], axisLabels = [];
const traces = [], traceColors = [];
function drawingContext() {
    let path = [];
    return {
        fillText(value, x) { labelColors.push(this.fillStyle); if (x === 38) axisLabels.push(value); },
        beginPath() { path = []; },
        moveTo() { path.push('move'); },
        lineTo() { path.push('line'); },
        stroke() {
            if (this.lineWidth === 1.8) {
                traces.push(path);
                traceColors.push(this.strokeStyle);
            }
        },
        fillRect() {}, clearRect() {}, drawImage() {}, arc() {}, fill() {}, setTransform() {}, setLineDash() {}
    };
}
let plotBuilds = 0, canvasWidth = 700, themeColor = 'rgb(40, 40, 40)';
let seriesColors = {primary: 'rgb(33, 85, 104)', secondary: 'rgb(92, 63, 130)'};
let themeLoaded;
const uiFindings = findingsList(20, 20, false);
const window = {devicePixelRatio: 2};
const document = {
    addEventListener(event, callback, capture) {
        if (event === 'load' && capture) themeLoaded = callback;
        else documentEvents[event] = callback;
    },
    createElement(tag) {
        if (tag === 'canvas') {
            plotBuilds++;
            return {getContext: drawingContext};
        }
        return {click() {}};
    },
    getElementById(id) {
        if (id === 'hw-all-findings') return uiFindings;
        if ([...chartLinks, ...detailLinks].includes(id)) {
            return {focus() {
                assert.strictEqual(tabShows.at(-1), detailLinks.includes(id) ? '#hw-tab-details' : '#hw-tab-timeline');
                focuses.push(id);
            }};
        }
        return {clientWidth: canvasWidth, getContext: drawingContext};
    }
};
let saveResponse = {result: 'saved'}, saveFailure = null, applyResponse = {status: 'ok'};
const settingsOutcomes = [];
const context = {$, document, window, navigator: {clipboard: {writeText(value) {
    copied.push(value);
    return Promise.resolve();
}}}, Blob, Date, Number, Math, Object, Array, String,
    getComputedStyle(node) { return {color: seriesColors[node?.attributes?.['data-tone']] || themeColor, fontFamily: 'sans-serif'}; },
    URL: {createObjectURL(blob) { blobs.push(blob); return 'blob:test'; }, revokeObjectURL() {}},
    setTimeout() {}, setInterval(callback, delay) {
        const timer = {callback, delay, active: true};
        intervals.push(timer);
        return timer;
    }, clearInterval(timer) { timer.active = false; },
    initHwSettings(save, callback, temperatureDisplay, applied) {
        saveSettings = () => save(result => {
            settingsOutcomes.push(result);
            if (result.status === 'ok') applied();
        });
        reportDependencies = callback;
    },
    saveFormToEndpoint(url, form, callback, disableDialog, failed) {
        assert.strictEqual(disableDialog, true, 'automatic saves show inline validation, not repeated dialogs');
        if (saveFailure) failed(saveFailure);
        else callback(saveResponse);
    }, ajaxCall(url, data, callback) { callback(applyResponse); }};
function runUi() {
    vm.runInNewContext([timelineScript, overviewScript, inventoryScript, firmwareEvidenceScript, withClientModules(script)]
        .join('\n'), {...context});
}
const leaves = element => [element.label, ...element.children.flatMap(leaves)];
const descendants = element => [element, ...element.children.flatMap(descendants)];
const sectionText = selector => leaves(roots[selector]);
const statusIndicator = (selector, label) => descendants(roots[selector])
    .find(node => node.attributes?.['aria-label'] === label);
const inventoryTables = () => roots['#hw-hardware-tables'].children;
const inventoryTable = name => inventoryTables().find(table => table.children[0].label === name);
const platformValue = (name, value) => roots['#hw-platform'].children.some(row =>
    row.children[0].label === name && row.children[1].label === value);
const quickRow = (group, title) => quickGroups['#hw-quick-' + group]
    .find(row => row.children[0].children[0].label === title);
const quickValue = (group, title) => quickRow(group, title).children[0].children[1].label;
const quickNote = (group, title) => quickRow(group, title).children.find(part => part.selector.includes('hw-overview-caption'))?.label;
const quickFlag = (group, title) => quickRow(group, title).children[0].children[0].children[0]
    ?.children[0].attributes['aria-label'];
runUi();
assert.strictEqual(intervals.length, 1);
assert.strictEqual(intervals[0].delay, 30000);
const pollSnapshot = intervals[0].callback;
const initialRequests = getRequests.length;
document.hidden = true;
pollSnapshot();
assert.strictEqual(getRequests.length, initialRequests, 'hidden pages do not poll');
document.hidden = false;
deferSnapshot = true;
documentEvents.visibilitychange();
const pendingRequestCount = getRequests.length;
pollSnapshot();
assert.strictEqual(getRequests.length, pendingRequestCount, 'background requests do not overlap');
deferSnapshot = false;
delayedSnapshots.pop().fail();
const afterPollFailure = getRequests.length;
pollSnapshot();
assert.strictEqual(getRequests.length, afterPollFailure + 1, 'polling recovers after a failed request');
sample.meta.page_refresh_interval_seconds = 120;
saveSettings();
assert.strictEqual(intervals[0].active, false, 'saving a new interval cancels the previous timer');
assert.strictEqual(intervals.at(-1).delay, 120000);
const configuredTimer = intervals.at(-1);
pollSnapshot();
assert.strictEqual(intervals.at(-1), configuredTimer, 'ordinary snapshots do not restart an unchanged timer');
sample.meta.page_refresh_interval_seconds = 0;
saveSettings();
assert.strictEqual(configuredTimer.active, false, 'turning auto-refresh off cancels its timer');
const requestsWithRefreshOff = getRequests.length;
pollSnapshot();
documentEvents.visibilitychange();
assert.strictEqual(getRequests.length, requestsWithRefreshOff, 'disabled refresh also suppresses return-to-tab reloads');
saveSettings();
assert(getRequests.length > requestsWithRefreshOff, 'saving settings still reloads readings when auto-refresh is off');
sample.meta.page_refresh_interval_seconds = 30;
saveSettings();
assert.strictEqual(intervals.at(-1).delay, 30000);
assert.strictEqual(intervals.filter(timer => timer.active).length, 1, 're-enabling refresh starts only one timer');
const requestsBeforeFailedSave = getRequests.length;
saveFailure = {validations: {'hardwarehealth.general.interval': 'Invalid interval'}};
saveSettings();
assert(settingsOutcomes.at(-1).message.includes('highlighted fields'));
saveFailure = {status: 403};
saveSettings();
assert(settingsOutcomes.at(-1).message.includes('access is denied'));
saveFailure = null;
saveResponse = {result: 'failed'};
saveSettings();
assert(settingsOutcomes.at(-1).message.includes('Could not confirm'));
saveResponse = {result: 'saved'};
applyResponse = {status: 'failed'};
saveSettings();
assert(settingsOutcomes.at(-1).message.includes('Settings were saved'));
applyResponse = {};
saveSettings();
assert(settingsOutcomes.at(-1).message.includes('could not be confirmed'));
assert.strictEqual(getRequests.length, requestsBeforeFailedSave, 'failed saves or applies do not refresh as successes');
applyResponse = {status: 'ok'};
uiFindings.visible = true;
uiFindings.scrollHeight = 400;
uiFindings.clientHeight = 180;
handlers['.hw-tabs [role="tab"]:shown.bs.tab'].call({id: 'hw-tab-details'});
assert(uiFindings.classes.has('hw-findings-scrollable') && uiFindings.attributes.tabindex === '0',
    'opening Devices & Inventory measures previously hidden findings');
uiFindings.scrollHeight = 20;
uiFindings.clientHeight = 20;
handlers['[object Object]:resize']();
assert(!uiFindings.classes.has('hw-findings-scrollable') && !('tabindex' in uiFindings.attributes),
    'resizing re-evaluates whether findings need a scrollbar');
uiFindings.visible = false;
assert(texts['#hw-device-profile-status'].includes('Administrator-selected profile'));
assert(texts['#hw-device-profile-fan'].includes('Installed (owner-confirmed)'));
assert(appended.some(item => item.target === '#hw-device-profile-facts' &&
    item.label === '4 x Intel I226-V 2.5GbE'));
assert(officialLinks.some(link => link.label === 'CWWK product page' &&
    link.href.startsWith('https://cwwk.net/')));
assert(officialLinks.some(link => link.label === 'CWWK reference chassis' &&
    link.href.startsWith('https://cwwk.com/')), 'official CWWK profile links are not filtered out');
assert(!officialLinks.some(link => link.label === 'Untrusted host'),
    'a lookalike hostname is not accepted as a CWWK link');
sample.device_profile.match_status = 'detected';
saveSettings();
assert(texts['#hw-device-profile-status'].includes('manufacturer and board revision are not verified'),
    'a topology match is not presented as a verified board');
sample.device_profile.match_status = 'administrator_selected';
saveSettings();

const supportContext = {$};
vm.runInNewContext(firmwareEvidenceScript, supportContext);
const cwwkSupport = {name: 'CWWK', website: 'https://cwwk.com/', support: 'https://cwwk.com/pages/contact',
    firmware: 'https://www.cwwkipc.com/technical-downloads/'};
const protectliSupport = {name: 'Protectli', website: 'https://protectli.com/', support: 'https://kb.protectli.com/',
    firmware: 'https://kb.protectli.com/kb/bios-versions-for-the-vault/'};
const supportProfile = {id: 'cwwk_nseries_6port', match_status: 'detected'};
const supportData = {environment: 'physical', identity: {}, support_vendors: [cwwkSupport, protectliSupport],
    manual_reference: {status: 'not_set'}};
const supportStart = officialLinks.length;
supportContext.renderHwFirmwareSupport(supportData, supportProfile);
assert(sectionText('#hw-firmware-support-links').includes('Possible CWWK reference from hardware topology (not verified): CWWK'));
assert(texts['#hw-firmware-support-message'].includes('CWWK update availability is not checked automatically'));
assert(officialLinks.slice(supportStart).some(link => link.href === cwwkSupport.support) &&
    officialLinks.slice(supportStart).some(link => link.href === cwwkSupport.firmware),
    'a topology match exposes clearly unverified manufacturer support and downloads');
supportData.identity = {system_manufacturer: 'Another OEM'};
supportContext.renderHwFirmwareSupport(supportData, supportProfile);
assert.strictEqual(roots['#hw-firmware-support-links'].children.length, 0,
    'a topology match does not override a reported different manufacturer');
supportData.manual_reference = {status: 'present', manufacturer: 'cwwk', model: 'CW-Example', revision: 'V1.1'};
supportContext.renderHwFirmwareSupport(supportData, supportProfile);
assert(texts['#hw-firmware-manual-reference'].includes('Administrator-provided, not verified:') &&
    texts['#hw-firmware-manual-reference'].includes('CW-Example') &&
    sectionText('#hw-firmware-support-links').includes('Administrator-provided (not verified): CWWK'));
supportData.vendor = protectliSupport;
supportContext.renderHwFirmwareSupport(supportData, supportProfile);
assert(sectionText('#hw-firmware-support-links').includes('Reported manufacturer: Protectli') &&
    sectionText('#hw-firmware-support-links').includes('Administrator-provided (not verified): CWWK'),
    'reported and manually entered manufacturers remain separate');
delete supportData.vendor;
supportData.identity = {};
supportData.manual_reference = {status: 'not_set'};
supportData.environment = 'virtual';
supportContext.renderHwFirmwareSupport(supportData, supportProfile);
assert.strictEqual(roots['#hw-firmware-support-links'].children.length, 0,
    'guest topology cannot identify the host manufacturer');
supportData.environment = 'physical';
supportData.support_vendors = null;
supportContext.renderHwFirmwareSupport(supportData, supportProfile);
assert(texts['#hw-firmware-support-message'].includes('could not be loaded'));
supportData.manual_reference = {status: 'invalid'};
supportContext.renderHwFirmwareSupport(supportData, supportProfile);
assert(texts['#hw-firmware-manual-reference'].includes('invalid'));
delete supportData.manual_reference;
supportContext.renderHwFirmwareSupport(supportData, supportProfile);
assert(texts['#hw-firmware-manual-reference'].includes('could not be read'));
supportData.support_vendors = [cwwkSupport];
supportData.manual_reference = {status: 'present', manufacturer: '<script>', model: 'CW-Example'};
supportContext.renderHwFirmwareSupport(supportData, supportProfile);
assert(texts['#hw-firmware-manual-reference'].includes('<script>') &&
    texts['#hw-firmware-support-message'].includes('No support links'),
    'untrusted manual text remains plain text and cannot create links');
assert(renderedText.includes('42.5 °C') && renderedText.includes('-4.25 dBm'),
    'SFP DOM values are shown with units when the native driver exposes them');
assert.strictEqual(ajaxRequests.length, 0, 'page load must not check online');
for (const id of chartLinks) {
    let prevented = false;
    handlers['.hw-history-link:click'].call({hash: '#' + id, getAttribute: () => null},
        {preventDefault() { prevented = true; }});
    assert(prevented && focuses.at(-1) === id, 'history links open Timeline and focus the selected chart');
}
for (const id of detailLinks) {
    let prevented = false;
    handlers['.hw-details-link:click'].call({hash: '#' + id}, {preventDefault() { prevented = true; }});
    assert(prevented && focuses.at(-1) === id, 'category links open Devices & Inventory and focus the matching section');
}
assert(['Hardware Identity', 'Interface Status', 'PCI Network', 'SFP'].every(name =>
    inventoryTable(name)?.prop('open') === false), 'technical tables are collapsed initially');
assert(appended.some(item => item.target === '#hw-events-table' && item.label === 'Events'));
assert(!inventoryTable('Events'));
hardwareFilter = 'intel corporation';
handlers['#hw-hardware-filter:input']();
assert.deepStrictEqual(inventoryTables().map(table => table.children[0].label), ['PCI Network']);
assert(inventoryTable('PCI Network').prop('open'), 'search exposes only matching evidence, already opened');
assert.strictEqual(texts['#hw-inventory-search-status'], '1 matching row');
hardwareFilter = 'no rows match this';
handlers['#hw-hardware-filter:input']();
assert.strictEqual(texts['#hw-inventory-search-status'], 'No matching inventory rows.');
assert.strictEqual(inventoryTables().length, 0);
hardwareFilter = '';
handlers['#hw-hardware-filter:input']();
assert.strictEqual(inventoryTable('PCI Network').prop('open'), false, 'clearing search returns to compact inventory');
handlers['a[href="#hw-settings"]:shown.bs.tab']();
assert.strictEqual(texts['#hw-microcode-message'], 'Physical CPU guidance');
assert.strictEqual(texts['#hw-about-cpu-source'], 'Intel / CPU boot identity');
assert.strictEqual(texts['#hw-about-intel'], 'Matches CPU');
assert.strictEqual(texts['#hw-about-amd'], 'Not applicable');
assert.strictEqual(texts['#hw-about-revision'], 'Not read: x86info is not installed');
assert.strictEqual(classStates['#hw-microcode-plugins:hidden'], false, 'supported missing plugins point to native Plugins');
handlers['#hw-about-microcode-link:click']({preventDefault() {}});
assert.strictEqual(tabShows.at(-1), '#hw-tab-firmware');
assert.strictEqual(focuses.at(-1), '#hw-microcode-title');
const requestsBeforeReload = getRequests.length;
handlers['#hw-evidence-retry:click']();
assert.deepStrictEqual(getRequests.slice(requestsBeforeReload), [
    '/api/hardwarehealth/status/snapshot', '/api/hardwarehealth/firmware/microcode',
    '/api/hardwarehealth/firmware/identity'
], 'reload uses saved evidence GETs, not an update check');
assert(texts['#hw-settings-firmware-recommendation'].includes('Auto-detected catalog: Deciso DEC700 / DEC2700'));
assert(!texts['#hw-settings-firmware-recommendation'].includes('Catalog selection'));
assert.strictEqual(texts['#hw-settings-firmware-selection'], 'Catalog selection: Deciso DEC700 / DEC2700.');
assert.strictEqual(texts['#hw-catalog-identity'], 'System: DEC740');
assert.strictEqual(texts['#hw-firmware-boot-mode'], 'UEFI');
assert.strictEqual(texts['#hw-firmware-uefi'], 'Not reported', 'booting in UEFI does not populate an unreported capability flag');
assert.strictEqual(texts['#hw-firmware-age'], '365 days between reported BIOS release and inventory read.');
assert.strictEqual(classStates['#hw-firmware-dates:hidden'], false);
assert(attrs['#hw-firmware-boot-mark:x1'] > 6 && attrs['#hw-firmware-boot-mark:x1'] < 194,
    'only a boot within the observed time window is marked on the chart');
assert.strictEqual(texts['#hw-firmware-fields-system'], '1 / 5 reported');
assert.strictEqual(texts['#hw-firmware-fields-board'], '0 / 3 reported');
const recognized = firmwareResult;
firmwareResult = {...recognized, recommended_catalog: null, selected_catalog: 'Auto-detect',
    identity: {bios_vendor: 'PRIVATE-VENDOR', bios_version: 'PRIVATE-VERSION', uefi_supported: true,
        bios_date: '02/30/2025'},
    errors: [{source: 'dmidecode', code: 'collector_failed', message: 'PRIVATE RAW LOG 192.0.2.7'},
        {source: 'PRIVATE-UNKNOWN-SOURCE', code: 'PRIVATE-PAYLOAD'}]};
saveSettings();
assert(texts['#hw-settings-firmware-recommendation'].includes('BIOS vendor alone cannot identify the board'));
assert(texts['#hw-catalog-identity'].includes('PRIVATE-VENDOR'), 'the actual BIOS vendor stays on the local page');
assert.strictEqual(classStates['#hw-firmware-dates:hidden'], true, 'invalid release dates cannot produce a span');
assert.strictEqual(texts['#hw-firmware-date-note'], 'No usable BIOS release date was reported.');
assert.strictEqual(texts['#hw-firmware-fields-bios'], '4 / 16 reported', 'coverage measures reported fields, not validity or health');
const tabsBeforeDiagnostics = tabShows.length;
handlers['#hw-catalog-diagnostics-link:click']({preventDefault() {}});
assert.deepStrictEqual(tabShows.slice(tabsBeforeDiagnostics), ['#hw-tab-firmware']);
assert.strictEqual(attrs['#hw-firmware-diagnostics:open'], true);
assert.strictEqual(focuses.at(-1), '#hw-firmware-diagnostics > summary');
assert(renderedText.includes('Supported'), 'present UEFI capability displays a readable value');
handlers['#hw-catalog-copy:click']();
assert(copied[0].includes('Outcome: System and motherboard model not reported') &&
    copied[0].includes('Motherboard model: Not reported') && copied[0].includes('BIOS version: Reported') &&
    copied[0].includes('UEFI capability (not boot mode): Reported') && copied[0].includes('dmidecode: Collector failed'));
assert(!/PRIVATE|192\.0\.2\.7/.test(copied[0]), 'a copied report includes only allowlisted diagnostic facts');
assert.strictEqual(ajaxRequests.length, 0, 'viewing or copying diagnostic text never starts a check or sends anything');
firmwareResult = {...recognized, identity: {...recognized.identity, smbios_version: '3.6',
    bios_rom_size: '16 MiB', bios_runtime_size: '64 KiB', secure_boot_enabled: false,
    setup_mode: true, firmware_upgradeable: true}};
saveSettings();
assert.strictEqual(texts['#hw-firmware-secure-boot'], 'Disabled');
assert.strictEqual(texts['#hw-firmware-setup-mode'], 'Enabled');
assert.strictEqual(texts['#hw-firmware-smbios-version'], '3.6');
assert.strictEqual(texts['#hw-firmware-rom-size'], '16 MiB');
assert(texts['#hw-firmware-boot-security-note'].includes('no platform key is enrolled'));
firmwareResult = recognized;
saveSettings();
assert.strictEqual(texts['#hw-firmware-secure-boot'], 'Not reported', 'unreadable state is not disabled');
handlers['#hw-firmware-settings-link:click']({preventDefault() {}});
assert.strictEqual(tabShows.at(-1), '#hw-tab-settings');
assert.strictEqual(focuses.at(-1), '#hw-settings-firmware-title');
const originalMicrocode = microcodeResult;
microcodeResult = applianceMicrocode;
const beforeInstalledMicrocode = renderedText.length;
saveSettings();
const installedMicrocodeText = renderedText.slice(beforeInstalledMicrocode);
for (const value of ['Intel(R) N150', '0x21', 'os-cpu-microcode-intel', '1.1_1', 'cpu-microcode-intel', '20261110', 'x86info', '1.31.s03_1']) {
    assert(installedMicrocodeText.includes(value), 'render the physical firewall reading: ' + value);
}
assert.strictEqual(texts['#hw-microcode-message'], '', 'installed package details need no duplicate announcement');
assert.strictEqual(classStates['#hw-microcode-data:hidden'], false);
assert.strictEqual(classStates['#hw-microcode-plugins:hidden'], true);
assert.strictEqual(texts['#hw-about-revision'], '0x21', 'running microcode is displayed separately from package versions');
const { model: cpuModel, vendor: cpuVendor, vendor_source: cpuSource, environment: cpuEnvironment } = applianceMicrocode;
sample.cpu_identity = {model: cpuModel, vendor: cpuVendor, vendor_source: cpuSource, environment: cpuEnvironment};
sample.sources.sampler = 'present';
microcodeResult = null;
saveSettings();
assert.strictEqual(texts['#hw-about-amd'], 'Not applicable', 'a valid saved snapshot still identifies the CPU on a read failure');
assert.strictEqual(texts['#hw-about-revision'], 'Not available', 'the fallback does not claim a freshly read revision');
assert.strictEqual(classStates['#hw-microcode-data:hidden'], true, 'failed refresh does not show stale data');
microcodeRequestFails = 403;
saveSettings();
assert.strictEqual(texts['#hw-about-intel'], 'Access denied', 'a denied read is not replaced with the snapshot fallback');
assert.strictEqual(texts['#hw-settings-microcode-recommendation'], 'This account cannot view CPU microcode evidence.');
microcodeRequestFails = false;
delete sample.cpu_identity;
sample.sources.sampler = 'unavailable';
microcodeResult = {environment: 'physical'};
saveSettings();
assert.strictEqual(texts['#hw-settings-microcode-recommendation'], 'Waiting for a sample using the applied settings.');
assert.strictEqual(texts['#hw-about-amd'], 'CPU vendor not verified');
delete sample.sources.sampler;
microcodeRequestFails = 500;
saveSettings();
assert(texts['#hw-microcode-message'].includes('Reload saved readings to retry'));
microcodeRequestFails = false;
microcodeResult = {...originalMicrocode, environment: 'physical', revision_status: 'reader_unavailable'};
const beforeMissingReader = appended.length;
saveSettings();
assert(appended.slice(beforeMissingReader).some(item =>
    item.label === 'Not read: x86info command unavailable'));
microcodeResult = {...originalMicrocode, model: 'AMD Ryzen 5', vendor: 'AMD', vendor_source: 'processor_model',
    plugin: {name: 'os-cpu-microcode-amd', version: null, status: 'not_installed'}};
saveSettings();
assert.strictEqual(texts['#hw-about-intel'], 'Not applicable');
assert.strictEqual(texts['#hw-about-amd'], 'Matches CPU');
assert.strictEqual(texts['#hw-about-cpu-source'], 'AMD / Processor model');
const amdMicrocode = microcodeResult;
microcodeResult = {...originalMicrocode, vendor: null, vendor_source: 'conflicting', plugin: null};
saveSettings();
assert.strictEqual(texts['#hw-about-intel'], 'CPU vendor not verified');
assert.strictEqual(texts['#hw-about-amd'], 'CPU vendor not verified');
assert(texts['#hw-settings-microcode-recommendation'].includes('CPU identity readings disagree'));
reportDependencies({smartmontools: true, dmidecode: true, curl: true,
    fan_driver: {module_file: true, kernel_release: '15.1-RELEASE-p7'},
    thermal_driver: {module_file: true, kernel_release: '15.1-RELEASE-p7'}});
assert.strictEqual(texts['#hw-about-fan-driver'],
    'Kernel module file found. Running kernel: 15.1-RELEASE-p7; no separate driver package version.');
assert.strictEqual(texts['#hw-about-thermal-driver'],
    'Kernel module file found. Running kernel: 15.1-RELEASE-p7; no separate driver package version.');
sample.sources.platform_thermal = 'not_exposed';
saveSettings();
assert.strictEqual(texts['#hw-about-thermal-readings'], 'No additional platform temperature readings are exposed.');
sample.sources.platform_thermal = 'present';
saveSettings();
assert.strictEqual(texts['#hw-about-thermal-readings'],
    'Additional platform temperature readings are exposed in the saved sample.');
delete sample.sources.platform_thermal;
sample.sources.fan_rpm = 'not_exposed';
saveSettings();
assert(texts['#hw-about-fan-readings'].includes('does not prove a fan is absent'));
sample.sources.fan_rpm = 'present';
saveSettings();
assert.strictEqual(texts['#hw-about-fan-readings'], 'Fan RPM readings are exposed in the saved sample.');
sample.sources.fan_rpm = 'disabled';
saveSettings();
assert.strictEqual(texts['#hw-about-fan-readings'], 'Fan RPM reading is disabled.');
sample.sources.fan_rpm = 'collector_failed';
saveSettings();
assert(texts['#hw-about-fan-readings'].includes('unavailable'));
delete sample.sources.fan_rpm;
reportDependencies({smartmontools: true, dmidecode: true, curl: true,
    fan_driver: {module_file: false, kernel_release: '15.1-RELEASE-p7'}});
assert(texts['#hw-about-fan-driver'].includes('may be built into the kernel'));
deferMicrocode = true;
reportDependencies({smartmontools: true, dmidecode: true, curl: true});
reportDependencies({smartmontools: true, dmidecode: true, curl: true});
deferMicrocode = false;
delayedMicrocode[1].done(originalMicrocode);
delayedMicrocode[0].done(amdMicrocode);
assert.strictEqual(texts['#hw-about-intel'], 'Matches CPU',
    'a dependency recheck refreshes CPU guidance and ignores stale responses');
microcodeResult = originalMicrocode;
handlers['a[href="#hw-firmware"]:shown.bs.tab']();
assert(texts['#hw-firmware-status'].startsWith('Not checked'));
assert.strictEqual(classStates['#hw-firmware-release:hidden'], true, 'no empty release panel before a check');
assert.strictEqual(classStates['#hw-firmware-sources:hidden'], true, 'no empty vendor links section');
assert.strictEqual(ajaxRequests.length, 0, 'viewing identity must remain offline');
firmwareResult = {
    status: 'update_available', message: 'New release listed', checked_at: new Date().toISOString(),
    identity: {system_product: 'FW4B'}, errors: [],
    vendor: {website: 'https://protectli.com/', support: 'javascript:alert(1)', firmware: 'https://kb.protectli.com/'},
    latest: {version: 'TEST020', released_at: '2024-10-03', bios_date: '09/09/2024',
        notes: '<img src=x onerror=alert(1)> Vendor text is not HTML'}
};
handlers['#hw-firmware-check:click']();
assert.deepStrictEqual(ajaxRequests, ['/api/hardwarehealth/firmware/check']);
assert(texts['#hw-firmware-status'].startsWith('New BIOS/UEFI update available'));
assert(texts['#hw-firmware-message'].includes('New release listed'));
assert(!texts['#hw-firmware-message'].includes('dmidecode'));
assert.strictEqual(texts['#hw-firmware-notes'], firmwareResult.latest.notes);
assert.strictEqual(classStates['#hw-firmware-release:hidden'], false);
assert.strictEqual(classStates['#hw-firmware-release-notes:hidden'], false);
assert.strictEqual(classStates['#hw-firmware-sources:hidden'], false);
assert.strictEqual(texts['#hw-firmware-age'], '365 days between reported BIOS release and inventory read.',
    'a manually checked release does not replace the offline date evidence');
firmwareResult = {status: 'manual_review', message: 'Verify the hardware revision', errors: [], check_opnsense: true,
    latest: {version: '2', released_at: '2024-03', bios_date: '', notes: 'A8 v2 only',
        source: 'https://docs.opnsense.org/hardware/bios.html'}};
handlers['#hw-firmware-check:click']();
assert.deepStrictEqual(ajaxRequests, Array(2).fill('/api/hardwarehealth/firmware/check'),
    'even a stale BIOS response must not trigger an OPNsense software check');
assert(!texts['#hw-firmware-notes'].includes('Vendor text'), 'old release notes must be cleared');
assert.strictEqual(texts['#hw-firmware-latest'], 'Catalog version: 2 — released 2024-03');
assert(officialLinks.some(link => link.href === 'https://docs.opnsense.org/hardware/bios.html'));
assert.strictEqual(quickNote('compute', 'Hottest CPU core'), 'Unavailable — see data-source health');
assert.strictEqual(texts['#hw-updated'], 'Last updated: ' + new Date(sample.meta.generated_at).toLocaleString());
assert.strictEqual(texts['#hw-history-note'], 'No samples in selected range.');
assert(officialLinks.some(link => link.href === 'https://kb.protectli.com/' && link.label === 'Protectli official support'));
assert(officialLinks.some(link => link.href === 'https://www.intel.com/content/www/us/en/support.html'));
assert(officialLinks.some(link => link.href === 'https://www.samsung.com/us/support/'));
assert(!officialLinks.some(link => link.href.includes('Untrusted') || link.href.includes('PRIVATE')));
const sortCount = sortStates.length;
inventoryTable('Hardware Identity').prop('open', true);
handlers['#hw-sort-0-section:click']();
assert(sortStates.slice(sortCount).includes('ascending'), 'sorting exposes its direction to assistive technology');
assert.strictEqual(focuses[focuses.length - 1], '#hw-sort-0-section', 'sorting retains keyboard focus');
assert(inventoryTable('Hardware Identity').prop('open'), 'sorting keeps the selected evidence table open');
assert.strictEqual(inventoryTable('SFP').prop('open'), false, 'sorting does not open unrelated tables');
handlers['#hw-sort-0-section:click']();
assert(sortStates.includes('descending'));
firmwareResult = {status: 'not_checked', identity: {}, errors: [
    {source: 'dmidecode', code: 'disabled', severity: 'info', message: 'Extended DMI identity reads are disabled'},
    {source: 'smbios', code: 'collector_failed', severity: 'error', message: 'Actual read failed'}
]};
reportDependencies({smartmontools: false, dmidecode: false, curl: true});
const previous = appended.length;
saveSettings();
assert(appended.slice(previous).some(item => item.target === '<li></li>' &&
    item.label.includes('dmidecode: Disabled')));
assert(appended.slice(previous).some(item => item.target === '<li></li>' &&
    item.label.includes('Extended DMI identity reads are disabled')));
assert(appended.slice(previous).some(item => item.target === '<li></li>' &&
    item.label === 'smbios: Collector failed'));
assert(appended.slice(previous).some(item => item.target === '<li></li>' &&
    item.label.includes('Actual read failed')));
assert.strictEqual(classStates['#hw-firmware-source-details:hidden'], false,
    'non-failure source details are available in a disclosure');
assert.strictEqual(classStates['#hw-firmware-errors:hidden'], false,
    'collection failures remain prominent');
const beforeManualIssues = sectionText('#hw-firmware-error-list');
firmwareResult = {status: 'failed', message: 'Catalog unavailable', errors: [
    {source: 'catalog', code: 'collector_failed', severity: 'error', message: 'Catalog connection timed out'}
]};
handlers['#hw-firmware-check:click']();
assert.deepStrictEqual(sectionText('#hw-firmware-error-list'), beforeManualIssues,
    'a failed manual catalog check does not overwrite local source diagnostics');
assert(sectionText('#hw-catalog-issue-list').includes('Catalog connection timed out'));
assert.strictEqual(classStates['#hw-catalog-issues:hidden'], false);
assert.strictEqual(classStates['#hw-firmware-release:hidden'], true, 'results without a release hide prior notes');
assert.strictEqual(texts['#hw-firmware-notes'], '');
firmwareResult = recognized;
handlers['#hw-json:click']();
handlers['#hw-csv:click']();
filter = 'no rows match this';
handlers['#hw-csv:click']();
filter = '';
sample.meta.generated_at = '2026-01-02T00:00:00Z';
sample.meta.sampling = {enabled: true, interval_seconds: 60, retention_days: 7};
sample.meta.limits.max_json = 4;
const reading = (timestamp, crc0, crc1) => ({
    timestamp, cpu: {cores: [{name: 'dev.cpu.0.temperature', temperature_c: 42}]},
    resources: {default_route_interfaces: ['ix0']},
    acpi: {temperature: 43}, thermal: [{name: 'dev.pchtherm.0.temperature', temperature_c: 52}],
    nvme: [{device: '/dev/nvme0', temperature_c: 38, sensors: {'1': 39}}],
    nic: [{name: 'ix0', status: 'active', counters: {crc_errs: crc0}},
        {name: 'ix1', status: 'no carrier', counters: {crc_errs: crc1}}]
});
sample.timeline = [
    reading('2026-01-01T22:59:50Z', 10, 8),
    reading('2026-01-01T23:00:50Z', 12, 8),
    reading('2026-01-01T23:01:50Z', 1, 11),
    reading(sample.meta.generated_at, 8, 14)
];
sample.events = [
    {timestamp: sample.meta.generated_at, source: 'beep', kind: 'beep', severity: 'info', message: '\tbeep'},
    {timestamp: '2026-01-01T23:30:00Z', source: 'dmesg', kind: 'thermal', severity: 'warning', message: 'Thermal clue'},
    {timestamp: '2026-01-01T22:00:00Z', source: 'beep', kind: 'beep', severity: 'info', message: 'outside range'}
];
sample.routing = {
    status: 'present', default_route_interfaces: ['ix0'],
    interfaces: [
        {interface: 'ix0', assignment: 'wan', current_default_route: true, role: 'active_route',
            gateways: [{name: 'WAN_GW', group: 'WAN_FAILOVER', tier: 1}]},
        {interface: 'igc3', assignment: 'opt1', current_default_route: false, role: 'backup_gateway',
            gateways: [{name: 'HOTSPOT_DHCP', group: 'WAN_FAILOVER', tier: 2}]}
    ]
};
const traceStart = traces.length;
saveSettings();
assert.strictEqual(texts['#hw-history-note'], '3 stored samples in this range');
assert(texts['#hw-history-status'].includes('7-day local retention'));
assert(!texts['#hw-history-status'].includes('sample limit'),
    'a sample outside the window does not mean the display was capped inside it');
assert.deepStrictEqual(traces[traceStart], ['move', 'line', 'move'], 'a missed interval breaks the temperature trace');
const legendValue = (kind, name) => legends['#hw-legend-' + kind]
    .find(entry => entry.children.some(child => child.label === name + ':'))?.children.at(-1).label;
assert.strictEqual(legendValue('cpu', 'Core 0'), '42.0 °C');
assert.strictEqual(legendValue('thermal', 'dev.pchtherm.0.temperature'), '52.0 °C');
assert.strictEqual(legendValue('nvme', 'nvme0 sensor 1'), '39.0 °C');
assert.strictEqual(legendValue('routing', 'WAN / ix0'), 'Current default route');
assert.strictEqual(legendValue('routing', 'OPT1 / igc3'), 'Not default route');
sample.routing.interfaces[1].description = 'Guest uplink';
sample.routing.interfaces[0].description = 'Primary uplink';
pollSnapshot();
assert.strictEqual(legendValue('routing', 'Guest uplink / igc3'), 'Not default route');
assert(appended.some(item => item.target === '#hw-chart-interface' &&
    item.label === 'Primary uplink / ix0 — current default route'),
    'history preserves the configured interface description and its case');
delete sample.routing.interfaces[1].description;
delete sample.routing.interfaces[0].description;
pollSnapshot();
assert(appended.some(item => item.target === '#hw-chart-interface' &&
    item.label === 'WAN / ix0 — current default route'),
    'fault-history interface labels include active-route context');
assert.strictEqual(legendValue('nic', 'CRC errors'), '—', 'do not attribute errors across a sampling gap');
assert(texts['#hw-tooltip'].includes('1 event: Beep'), 'a timestamped event is inspectable without showing raw log text');
eventsFilter = 'no events match this';
const beforeEventFilter = renderedText.length;
const hardwareBeforeEvents = inventoryTables()[0];
handlers['#hw-events-filter:input']();
assert(renderedText.slice(beforeEventFilter).includes('No matching data'), 'event filter narrows the timeline table');
assert.strictEqual(inventoryTables()[0], hardwareBeforeEvents, 'event filter leaves hardware tables untouched');
eventsFilter = '';
handlers['#hw-events-filter:input']();
const countedSnapshot = structuredClone(sample);
const boardRows = countedSnapshot.board;
let inventoryReads = 0;
Object.defineProperty(countedSnapshot, 'board', {
    get() { inventoryReads++; return boardRows; }
});
deferSnapshot = true;
saveSettings();
deferSnapshot = false;
delayedSnapshots.pop()(countedSnapshot);
const readsAfterRefresh = inventoryReads;
handlers['.hw-window:click'].call({});
assert.strictEqual(inventoryReads, readsAfterRefresh, 'changing the History window does not revisit inventory data');
const buildsAfterRefresh = plotBuilds;
const hover = x => handlers['.hw-chart:pointermove'].call({
    getBoundingClientRect() { return {left: 0, width: canvasWidth}; }
}, {clientX: x});
hover(44);
assert.strictEqual(legendValue('nic', 'CRC errors'), '2', 'first visible point uses the immediately preceding sample');
handlers['.hw-chart:pointerleave']();
assert.strictEqual(legendValue('nic', 'CRC errors'), '—', 'leaving a chart restores the pinned reading');
const cursor = value => handlers['#hw-cursor:input'].call({value});
cursor('1');
assert.strictEqual(legendValue('nic', 'CRC errors'), '—', 'a counter reset is missing, not zero');
assert.strictEqual(attrs['#hw-cursor:aria-valuetext'], new Date(sample.timeline[2].timestamp).toLocaleString());
cursor('2');
assert(texts['#hw-tooltip'].includes('No nearby saved sample') && texts['#hw-tooltip'].includes('Thermal'));
assert.strictEqual(legendValue('cpu', 'Core 0'), '—', 'an event in a history gap does not show a distant temperature');
assert.strictEqual(plotBuilds, buildsAfterRefresh, 'hover must not rebuild any base plots');
pollSnapshot();
assert.strictEqual(attrs['#hw-cursor:aria-valuetext'], new Date(sample.events[1].timestamp).toLocaleString(),
    'automatic refresh retains the inspected historical event timestamp');
cursor('3');
const priorGeneratedAt = sample.meta.generated_at;
sample.meta.generated_at = '2026-01-02T00:01:00Z';
sample.timeline.push(reading(sample.meta.generated_at, 9, 14));
pollSnapshot();
assert.strictEqual(attrs['#hw-cursor:aria-valuetext'], new Date(sample.meta.generated_at).toLocaleString(),
    'automatic refresh follows new samples when the latest sample was selected');
sample.timeline.pop();
sample.meta.generated_at = priorGeneratedAt;
saveSettings();
handlers['#hw-chart-interface:change'].call({value: 'ix1'});
cursor('0');
assert.strictEqual(legendValue('nic', 'CRC errors'), '0', 'zero in the selected interface is distinct from missing');
sample.timeline.shift();
saveSettings();
assert.strictEqual(values['#hw-chart-interface'], 'ix1', 'applying settings preserves a still-available interface selection');
sample.meta.limits.max_json = 3;
saveSettings();
assert(texts['#hw-history-status'].includes('Snapshot sample limit reached (3)'));
const buildsBeforeResize = plotBuilds;
canvasWidth = 600;
handlers['a[href="#hw-timeline"]:shown.bs.tab']();
assert.strictEqual(plotBuilds, buildsBeforeResize + 5, 'resize must rebuild plots');
themeColor = 'rgb(235, 235, 235)';
handlers['a[href="#hw-timeline"]:shown.bs.tab']();
assert.strictEqual(plotBuilds, buildsBeforeResize + 10, 'theme color changes must rebuild plots');
assert(labelColors.includes(themeColor), 'chart labels must use the active theme text color');
const priorPaint = traceColors.length;
const beforeStylesheet = plotBuilds;
seriesColors = {primary: 'rgb(124, 191, 212)', secondary: 'rgb(187, 157, 224)'};
themeLoaded({target: {rel: 'stylesheet', href: '/ui/themes/opnsense-dark/build/css/main.css'}});
assert.strictEqual(plotBuilds, beforeStylesheet + 5, 'the native theme stylesheet load repaints cached charts without resizing');
assert(Object.values(seriesColors).every(color => traceColors.slice(priorPaint).includes(color)),
    'the canvas traces use the same computed colors as the legend');
const beforeFahrenheit = axisLabels.length;
sample.meta.temperature_display_unit = 'fahrenheit';
saveSettings();
assert.strictEqual(texts['.hw-temperature-unit'], '°F');
assert.strictEqual(legendValue('cpu', 'Core 0'), '107.6 °F');
assert.strictEqual(legendValue('thermal', 'dev.pchtherm.0.temperature'), '125.6 °F');
assert.strictEqual(legendValue('nvme', 'nvme0 sensor 1'), '102.2 °F');
assert(axisLabels.slice(beforeFahrenheit).includes(new Intl.NumberFormat().format(107)), 'axes scale in the selected unit');
sample.timeline.forEach(point => { point.cpu.cores[0].temperature_c = 43.25; });
saveSettings();
assert.strictEqual(legendValue('cpu', 'Core 0'), '109.9 °F', 'history uses the same Fahrenheit rounding');
sample.timeline.forEach(point => { point.cpu.cores[0].temperature_c = 42; });
saveSettings();
cursor('1');
assert.strictEqual(legendValue('nic', 'CRC errors'), '3', 'the temperature preference does not affect counter plots');
handlers['#hw-json:click']();
handlers['#hw-csv:click']();
delete sample.meta.temperature_display_unit;

sample.meta.environment = 'virtual';
sample.cpu.cores = [];
sample.acpi = {};
sample.nvme = [];
sample.nic = [];
sample.sfp = [];
sample.thermal = [];
sample.board = [
    {section: 'System Information', field: 'Manufacturer', value: 'Protectli'},
    {section: 'System Information', field: 'Product Name', value: 'FW4B'}
];
sample.firmware_identity = {system_manufacturer: 'Protectli', system_product: 'FW4B'};
sample.sources = {virtualization: 'present', sysctl: 'present', cpu_temperature: 'not_exposed',
    acpi: 'not_exposed', platform_thermal: 'not_exposed', nvme: 'not_exposed',
    nic: 'not_exposed', sampler: 'not_exposed'};
sample.errors = [
    {source: 'cpu_temperature', code: 'not_exposed', message: 'Temperature is not exposed', severity: 'info'},
    {source: 'sampler', code: 'not_exposed', message: 'No history', severity: 'info'}
];
microcodeResult = {...originalMicrocode, environment: 'virtual', recommendation: 'Host-managed',
    revision_status: 'host_managed'};
saveSettings();
assert.strictEqual(quickNote('compute', 'Hottest CPU core'), 'Not exposed on this platform');
assert.strictEqual(quickNote('cooling', 'ACPI temperature'), 'Not exposed on this platform');
assert.strictEqual(quickNote('storage', 'Hottest NVMe drive'), 'Not exposed on this platform');
assert.strictEqual(quickNote('network', 'Link health'), 'Not exposed on this platform');
assert.strictEqual(texts['#hw-overview-state'], 'Some hardware status is unknown');
assert(texts['#hw-about-smart-guidance'].includes('No NVMe controller was reported'));
assert(texts['#hw-about-x86info-guidance'].includes('on the host'));
assert.strictEqual(texts['#hw-about-intel'], 'Host managed');
assert.strictEqual(texts['#hw-about-amd'], 'Host managed');
assert.strictEqual(classStates['#hw-microcode-data:hidden'], false, 'guest diagnostic details remain available');
assert.strictEqual(classStates['#hw-microcode-plugins:hidden'], true, 'do not direct guests to install host microcode');
const sourceRows = sectionText('#hw-sources');
assert(sourceRows.includes('cpu_temperature') && sourceRows.includes('Temperature is not exposed'));
assert(sourceRows.includes('sampler') && sourceRows.includes('No history'));
assert(inventoryTable('Hardware Identity') && !inventoryTable('Interface Status'),
    'empty technical tables do not compete with reported inventory');
assert(accessibleNames.includes('Sort Hardware Identity by section'));
assert(accessibleNames.includes('Copy Hardware Identity row: System Information / Manufacturer'));

microcodeResult = originalMicrocode;
reportDependencies({smartmontools: true, dmidecode: true, curl: true});
assert(texts['#hw-settings-microcode-recommendation'].includes('Virtualization readings disagree'),
    'conflicting environment reports cannot recommend host microcode');
assert.strictEqual(classStates['#hw-microcode-plugins:hidden'], true);
microcodeResult = {...applianceMicrocode, environment: 'virtual', recommendation: 'Host-managed'};
const beforeGuestPackages = renderedText.length;
reportDependencies({smartmontools: true, dmidecode: true, curl: true});
const guestPackages = renderedText.slice(beforeGuestPackages);
assert(guestPackages.includes('cpu-microcode-intel') && guestPackages.includes('20261110') &&
    guestPackages.includes('Managed by the underlying host') && !guestPackages.includes('0x21'),
    'local packages in a VM do not establish the host’s running revision');
microcodeResult = {...originalMicrocode, environment: 'virtual', recommendation: 'Host-managed',
    revision_status: 'host_managed'};

sample.sources.sysctl = 'collector_failed';
sample.errors.push({source: 'sysctl', code: 'collector_failed', message: 'Read failed', severity: 'error'});
saveSettings();
assert.strictEqual(quickNote('compute', 'Hottest CPU core'), 'Unavailable — see data-source health',
    'a failed source must not look like a missing guest sensor');

sample.sources.sysctl = 'present';
sample.errors = [];
delete sample.sources.cpu_temperature;
sample.sources.nvme = 'present';
sample.sources['nvme:nvme0'] = 'collector_failed';
saveSettings();
assert.strictEqual(quickNote('compute', 'Hottest CPU core'), 'No data reported — see data-source health',
    'missing source metadata is not proof that a sensor is unexposed');
assert.strictEqual(quickNote('storage', 'Hottest NVMe drive'), 'Unavailable — see data-source health');
assert(texts['#hw-about-smart-guidance'].includes('controller was found, but health readings are unavailable'),
    'a failed health read does not hide a discovered controller');

sample.cpu.cores = [{name: 'cpu0', temperature_c: 58}];
sample.cpu.temperature_limits_c = {'0': 105};
sample.cpu.temperature_headroom_c = {'0': 25};
sample.fans = [{name: 'dev.monitor.0.fan1_rpm', rpm: 1850, activity: 'active'}];
sample.summary = {...sample.summary, status: 'critical', cpu: {status: 'warning', min_c: 58, avg_c: 58}, nvme: {status: 'critical'}};
sample.summary.fan = {status: 'ok'};
sample.acpi = {temperature: 51};
const boardBeforeStorageTest = sample.board;
sample.board = [...sample.board,
    {section: 'NVMe nvme0', field: 'Model', value: 'Samsung SSD 990'},
    {section: 'NVMe nvme0', field: 'Firmware version', value: '1A'}];
sample.nvme = [{device: '/dev/nvme0', temperature_c: 42, critical_warning: 0,
    health_counters: {available_spare_percent: 8, spare_threshold_percent: 10, percentage_used: 108, media_errors: 0}}];
sample.nic = [{name: 'ix0', status: 'active', media: '10G', counters: {crc_errs: 7},
    fault_deltas: {crc_errs: 2}}];
sample.resources = {logical_cpus: 4, default_route_interfaces: ['ix0']};
sample.routing = {
    status: 'present', default_route_interfaces: ['ix0'],
    interfaces: [
        {interface: 'ix0', assignment: 'wan', current_default_route: true, role: 'active_route',
            gateways: [{name: 'WAN_GW', group: 'WAN_FAILOVER', tier: 1}]},
        {interface: 'igc3', assignment: 'opt1', current_default_route: false, role: 'backup_gateway',
            gateways: [{name: 'HOTSPOT_DHCP', group: 'WAN_FAILOVER', tier: 2}]}
    ]
};
Object.assign(sample.sources, {cpu_temperature: 'present', acpi: 'present', nvme: 'present',
    'nvme:nvme0': 'present', nic: 'present'});
saveSettings();
assert(platformValue('Logical CPUs', '4'));
assert(platformValue('Reported Tjmax', '105.0 °C') && platformValue('Minimum thermal headroom', '25.0 °C'));
assert(platformValue('Core temperatures', 'min 58.0 °C · avg 58.0 °C'));
assert(!quickRow('compute', 'Reported Tjmax'), 'low-level CPU readings are in Devices & Inventory');
assert.strictEqual(quickValue('cooling', 'Fan tachometers'), '1 / 1 active');
assert(inventoryTable('Fans'));
for (const title of ['CPU use', 'Memory used', 'Swap used']) {
    assert(!quickRow('compute', title), 'native system performance is not duplicated on Hardware');
}
assert.strictEqual(quickValue('compute', 'Hottest CPU core'), '58.0 °C');
assert.strictEqual(quickValue('cooling', 'ACPI temperature'), '51.0 °C');
assert.strictEqual(quickNote('cooling', 'ACPI temperature'), 'Zone 0 · firmware-reported',
    'ACPI temperature is identified as a firmware-defined source');
assert.strictEqual(statusIndicator('#hw-category-compute', 'Warning')?.attributes['data-state'], 'warning');
assert.strictEqual(statusIndicator('#hw-category-thermal', 'Normal')?.attributes['data-state'], 'ok');
assert.strictEqual(statusIndicator('#hw-category-storage', 'Critical')?.attributes['data-state'], 'critical');
assert.strictEqual(statusIndicator('#hw-category-network', 'Warning')?.attributes['data-state'], 'warning');
assert(texts['#hw-overview-diagnosis'].startsWith('A drive or storage pool needs attention'),
    'the overview prioritizes critical storage evidence over a network warning');
assert(!quickRow('storage', 'Disk space used'));
assert.strictEqual(quickFlag('storage', 'Hottest NVMe drive'), 'Critical');
assert.strictEqual(quickValue('network', 'CRC errors on WAN (ix0)'), '2');
assert.strictEqual(quickValue('network', 'Current default route'), 'WAN (ix0)');
assert.strictEqual(quickValue('network', 'Configured backup link'), 'OPT1 (igc3)');
sample.routing.interfaces[1].description = 'HOTSPOT';
pollSnapshot();
assert.strictEqual(quickValue('network', 'Configured backup link'), 'HOTSPOT (igc3)');
assert(sectionText('#hw-routing-context').includes('HOTSPOT'),
    'inventory uses the same configured interface description as Overview');
delete sample.routing.interfaces[1].description;
pollSnapshot();
assert(sectionText('#hw-routing-context').includes('Current default route'));
assert(sectionText('#hw-routing-context').includes('HOTSPOT_DHCP · tier 2 · WAN_FAILOVER'));
assert(sectionText('#hw-routing-context').includes('Not reported'), 'a route without a NIC read has unknown carrier');
const storage = sectionText('#hw-storage-summary');
assert(['nvme0', 'Critical', 'Available spare', '8%', 'Device threshold: 10%', '108%', '0']
    .every(value => storage.includes(value)), 'a below-threshold spare value is critical and not clamped into a wear gauge');
const storageTable = leaves(inventoryTable('Storage'));
assert(['Samsung SSD 990', 'Firmware: 1A', 'Available spare', '8%', 'Spare threshold', '10%',
    'Endurance used', '108%', 'Media errors', 'Critical'].every(value => storageTable.includes(value)),
    'the controller shows its own identity, readable counters and below-threshold spare warning');
assert(!storageTable.includes('No device warning'),
    'a zero warning flag does not mask a critical spare reading');
hardwareFilter = 'samsung ssd 990';
handlers['#hw-hardware-filter:input']();
assert(inventoryTable('Storage') && leaves(inventoryTable('Storage')).includes('/dev/nvme0'),
    'controller identity is searchable without linking it to a disk by inference');
hardwareFilter = '';
handlers['#hw-hardware-filter:input']();
const criticalSpare = sample.nvme[0].health_counters;
sample.nvme[0].health_counters = {unsafe_shutdowns: 8, power_on_hours: 1745, data_units_written: 1612957};
sample.nvme[0].smart_passed = false;
saveSettings();
const failedSmartTable = leaves(inventoryTable('Storage'));
assert(['Critical', 'Unsafe shutdowns', '8', 'Power-on hours', '1,745',
    'Data units written', '1,612,957'].every(value => failedSmartTable.includes(value)),
    'SMART failures remain critical and cumulative counters use clear labels and grouped values');
sample.nvme[0].health_counters = criticalSpare;
delete sample.nvme[0].smart_passed;
sample.board = boardBeforeStorageTest;
saveSettings();
assert.strictEqual(statusIndicator('#hw-routing-context', 'Not reported')?.attributes['data-state'], 'unknown',
    'missing carrier evidence is never rendered as healthy');
const gaugeWidth = Object.entries(attrs).find(([key]) =>
    key.startsWith('<svg class="hw-inventory-spare"') && key.endsWith('.hw-spare-value:width'));
assert.strictEqual(gaugeWidth?.[1], 8);
const originalNvme = sample.nvme, originalPools = sample.pools;
sample.nvme = [
    {device: '/dev/nvme0', critical_warning: 0},
    {device: '/dev/nvme1', critical_warning: null}
];
sample.pools = [
    {name: 'online', state: 'ONLINE', health: 'ok', read_errors: 0, write_errors: 0,
        checksum_errors: 0, data_errors: 0, scan_state: 'FINISHED'},
    {name: 'degraded', state: 'DEGRADED', health: 'warning', read_errors: 1234, data_errors: 2},
    {name: 'faulted', state: 'FAULTED', health: 'critical'},
    {name: 'unverified', state: 'UNVERIFIED', health: 'unknown'}
];
saveSettings();
assert.strictEqual(statusIndicator('#hw-storage-summary', 'No device warning')?.attributes['data-state'], 'ok');
assert.strictEqual(statusIndicator('#hw-storage-summary', 'ONLINE')?.attributes['data-state'], 'ok');
assert.strictEqual(statusIndicator('#hw-storage-summary', 'DEGRADED')?.attributes['data-state'], 'warning');
assert.strictEqual(statusIndicator('#hw-storage-summary', 'FAULTED')?.attributes['data-state'], 'critical');
assert.strictEqual(statusIndicator('#hw-storage-summary', 'Unknown')?.attributes['data-state'], 'unknown',
    'missing disk warning data is not displayed as healthy');
assert.strictEqual(statusIndicator('#hw-storage-summary', 'UNVERIFIED')?.attributes['data-state'], 'unknown');
const zfsEvidence = leaves(inventoryTable('ZFS'));
assert(['Vdev read errors', 'Vdev write errors', 'Vdev checksum errors', 'Pool data errors',
    '0', '1,234', '2', 'FINISHED', 'Not reported', 'Scan state ↕'].every(value => zfsEvidence.includes(value)),
    'ZFS displays labeled counts, unknown values and reported scan state');
assert.strictEqual(statusIndicator('#hw-hardware-tables', 'Healthy')?.attributes['data-state'], 'ok');
assert.strictEqual(statusIndicator('#hw-hardware-tables', 'Warning')?.attributes['data-state'], 'warning');
assert.strictEqual(statusIndicator('#hw-hardware-tables', 'Critical')?.attributes['data-state'], 'critical');
assert.strictEqual(statusIndicator('#hw-hardware-tables', 'Unknown')?.attributes['data-state'], 'unknown');
hardwareFilter = '1,234';
handlers['#hw-hardware-filter:input']();
assert(inventoryTable('ZFS') && leaves(inventoryTable('ZFS')).includes('degraded'),
    'formatted ZFS counts are searchable');
hardwareFilter = '';
handlers['#hw-hardware-filter:input']();
handlers['#hw-sort-6-scan:click']();
assert.strictEqual(focuses.at(-1), '#hw-sort-6-scan', 'scan-state sorting retains focus');
sample.nvme = originalNvme;
sample.pools = originalPools;
const originalSources = sample.sources, originalCapabilities = sample.capabilities, originalErrors = sample.errors;
sample.sources = {working: 'present', unavailable: 'not_exposed', broken: 'collector_failed'};
sample.capabilities = [
    {provider: 'working', capability: 'supported'},
    {provider: 'optional', capability: 'dependency_missing'},
    {provider: 'unknown', capability: 'unknown'}
];
sample.errors = [];
saveSettings();
assert.strictEqual(statusIndicator('#hw-sources', 'Present')?.attributes['data-state'], 'ok');
assert.strictEqual(statusIndicator('#hw-sources', 'Not exposed on this platform')?.attributes['data-state'], 'neutral');
assert.strictEqual(statusIndicator('#hw-sources', 'Collector failed')?.attributes['data-state'], 'critical');
assert.strictEqual(statusIndicator('#hw-capabilities', 'Supported')?.attributes['data-state'], 'ok');
assert.strictEqual(statusIndicator('#hw-capabilities', 'Dependency missing')?.attributes['data-state'], 'neutral');
assert.strictEqual(statusIndicator('#hw-capabilities', 'Unknown')?.attributes['data-state'], 'unknown');
sample.sources = originalSources;
sample.capabilities = originalCapabilities;
sample.errors = originalErrors;
saveSettings();
const originalFindings = sample.summary.findings;
sample.summary.findings = ['CPU evidence', 'Thermal evidence', 'Storage evidence',
    'Network evidence', 'Routing evidence'];
const findingStart = appended.length;
saveSettings();
assert.strictEqual(texts['#hw-findings-more'], 'View findings (5)');
assert.strictEqual(appended.slice(findingStart).filter(item => item.target === '#hw-all-findings').length, 5);
sample.summary.findings = originalFindings;
const hardwareSnapshot = structuredClone(sample);

sample.summary = {status: 'warning', nic: {status: 'warning'}, findings: ['igc3: crc_errs increased by 2.'],
    link_events_last_hour: 0};
sample.nic = [
    {name: 'ix0', status: 'active', media: 'Ethernet 10Gbase-Twinax <full-duplex>', fault_deltas: {crc_errs: 0}},
    {name: 'igc3', status: 'active', fault_deltas: {crc_errs: 2, rx_errs: 1}},
    {name: 'ix1', status: 'active', fault_deltas: {crc_errs: 0}},
    {name: 'igc1', status: 'no carrier', fault_deltas: {crc_errs: 0}}
];
sample.routing.interfaces.push({interface: 'ix1', assignment: 'lan', role: 'internal'},
    {interface: 'igc1', role: 'link'});
saveSettings();
const oldMedia = sample.nic[0].media;
sample.nic[0].media = 'Ethernet autoselect (10Gbase-Twinax &lt;full-duplex,rxpause,txpause&gt;)';
sample.nic[0].counters = {crc_errs: 0, input_frames: 217248173, local_faults: 7};
sample.nic[1].counters = {crc_errs: 15622, input_frames: 123161, rx_errs: 0};
sample.nic[2].fault_deltas = {};
saveSettings();
const interfaceEvidence = leaves(inventoryTable('Interface Status'));
assert(interfaceEvidence.includes('10Gbase-Twinax · full-duplex · RX pause · TX pause · autoselect'),
    'escaped interface media is rendered as readable plain text');
assert(interfaceEvidence.includes('CRC errors: 15,622\nReceived frames: 123,161\nReceive errors: 0'),
    'cumulative counters have readable labels and grouped values');
assert(interfaceEvidence.includes('Active') && interfaceEvidence.includes('No carrier'),
    'interface status labels are readable');
assert(interfaceEvidence.some(value => value.includes('CRC errors +2') && value.includes('Receive errors +1') &&
    value.includes('Check the cable or transceiver')), 'new fault deltas receive bounded local guidance');
assert(interfaceEvidence.some(value => value.includes('No comparable error counters')),
    'missing deltas are not presented as healthy');
assert(interfaceEvidence.some(value => value.includes('If this port should be connected')),
    'unconnected ports are not assumed to be faults');
sample.nic[0].media = oldMedia;
delete sample.nic[0].counters;
delete sample.nic[1].counters;
sample.nic[2].fault_deltas = {crc_errs: 0};
saveSettings();
assert.strictEqual(quickValue('network', 'Link health'), '3 / 3 up', 'an unassigned spare is not a down production link');
assert(!sectionText('#hw-routing-context').includes('igc1') && sectionText('#hw-inventory-spare-table').includes('igc1'),
    'a known unassigned port with no carrier stays accessible without cluttering routed ports');
assert(sectionText('#hw-routing-context').includes('Carrier up · +2 CRC errors'));
assert.strictEqual(statusIndicator('#hw-routing-context', 'Carrier up · +2 CRC errors')?.attributes['data-state'], 'warning');
assert(statusIndicator('#hw-routing-context', 'Carrier up · +2 CRC errors').children[0].classes.has('fa-exclamation-triangle'),
    'a new network error makes the combined link status a caution, not a simultaneous all-clear');
assert.strictEqual(statusIndicator('#hw-inventory-spare-table', 'No carrier')?.attributes['data-state'], 'neutral',
    'an unassigned inactive port is not shown as a failure');
sample.nic[2].status = 'no carrier';
saveSettings();
assert.strictEqual(statusIndicator('#hw-routing-context', 'No carrier')?.attributes['data-state'], 'warning',
    'an assigned inactive port is shown as needing attention');
sample.nic[2].status = 'active';
saveSettings();
assert.strictEqual(classStates['#hw-inventory-spare-ports:hidden'], false);
assert.strictEqual(texts['#hw-recent-link-events'], 'Logged link changes in the last hour: 0');
assert(renderedText.includes('Ethernet 10Gbase-Twinax <full-duplex>'), 'full media stays plain text in inventory');
assert.strictEqual(statusIndicator('#hw-category-network', 'Warning')?.attributes['data-state'], 'warning');
assert(statusIndicator('#hw-category-network', 'Warning').children[0].classes.has('fa-exclamation-triangle'),
    'overview warnings use the caution triangle');
assert.strictEqual(quickNote('network', 'Configured backup link'), 'Link trouble: igc3');
assert.strictEqual(quickNote('network', 'Current default route'), 'No new errors in comparable counters');
assert(texts['#hw-overview-diagnosis'].includes('OPT1 (igc3): CRC errors +2'));
assert(!/normal|outage/i.test(texts['#hw-overview-diagnosis']),
    'a configured backup warning does not diagnose primary Internet health');

const warningSummary = sample.summary;
sample.summary = {...warningSummary, status: 'critical', nic: {status: 'critical'}, link_events_last_hour: 6};
saveSettings();
assert(texts['#hw-overview-diagnosis'].includes('6 link changes were logged'));
assert(!texts['#hw-overview-diagnosis'].includes('igc3'), 'aggregate link events are not attributed to the backup');
sample.summary = warningSummary;

sample.nic[0].fault_deltas = {};
sample.routing.interfaces[2].current_default_route = true;
sample.sources.routing_ipv6 = 'collector_failed';
saveSettings();
assert.strictEqual(quickValue('network', 'Current default routes'), 'WAN (ix0), LAN (ix1)');
assert(quickNote('network', 'Current default routes').includes('Incomplete link or counter data: ix0'));
assert(quickNote('network', 'Current default routes').includes('IPv6 routing data unavailable'));
assert.strictEqual(texts['#hw-routing-status'], 'IPv6 routing data unavailable.');
assert(!quickNote('network', 'Current default routes').includes('No new errors'));

sample.nic[0].status = 'no carrier';
saveSettings();
assert(texts['#hw-overview-diagnosis'].includes('Default-route link warning: WAN (ix0): no carrier'),
    'observed default-route trouble takes priority over standby errors');

sample.routing.interfaces[2].current_default_route = false;
sample.nic[0].status = 'active';
sample.nic[0].fault_deltas.crc_errs = 0;
const backupReading = (minute, crc, total) => ({
    timestamp: '2026-01-01T23:' + minute + ':00Z', acpi: {temperature: 51},
    nic: [{name: 'ix0', status: 'active', counters: {crc_errs: 9}, fault_deltas: {crc_errs: 0}},
        {name: 'igc3', status: 'active', counters: {crc_errs: total}, fault_deltas: {crc_errs: crc, rx_errs: 30}}]
});
sample.timeline = [backupReading(55, 2, 20), backupReading(56, 5, 25), backupReading(57, null, 25),
    backupReading(58, 4, 29), backupReading(59, 2, 31)];
const beforeFaultCharts = accessibleNames.length;
saveSettings();
assert.strictEqual(quickNote('cooling', 'ACPI temperature'),
    'Zone 0 · firmware-reported · unchanged across 5 saved readings',
    'steady ACPI readings explain the flat mini chart without implying stale collection');
assert(accessibleNames.slice(beforeFaultCharts).includes('Last 30 minutes: CRC errors on OPT1 (igc3), 2 to 5 per sample'),
    'the mini chart does not mix interfaces or other fault counters');
const faultPath = Object.entries(attrs).find(([key]) => key.startsWith('<svg class="hw-overview-trend"') &&
    key.endsWith(' path:d'))[1];
assert.deepStrictEqual(faultPath.match(/[ML]/g), ['M', 'L', 'M', 'L'], 'a missing counter leaves a gap');
const openLinkHistory = () => handlers['.hw-history-link:click'].call({
    hash: '#hw-chart-title-nic', getAttribute: key => attrs['#hw-overview-nic-history:' + key]
}, {preventDefault() {}});
assert.strictEqual(values['#hw-chart-interface'], 'ix0');
openLinkHistory();
assert.strictEqual(values['#hw-chart-interface'], 'igc3', 'drill-down selects the graphed interface');
assert.strictEqual(legendValue('nic', 'CRC errors'), '2');

sample.nic[1].fault_deltas = {crc_errs: 0, rx_errs: 0};
sample.summary.findings = ['igc3: awaiting a second clean sample.'];
saveSettings();
assert.strictEqual(statusIndicator('#hw-category-network', 'Warning')?.attributes['data-state'], 'warning');
assert(texts['#hw-overview-diagnosis'].includes('alert is still active'));
assert.strictEqual(quickValue('network', 'CRC errors on OPT1 (igc3)'), '0',
    'recovery does not erase the interface trend or clear the collector warning early');
sample.summary = {status: 'ok', nic: {status: 'ok'}, findings: []};
saveSettings();
assert.strictEqual(classStates['#hw-overview-diagnosis:hidden'], true, 'a route-source gap alone is not a hardware alert');
assert(quickNote('network', 'Current default route').includes('IPv6 routing data unavailable'));
sample.nic[0].fault_deltas = {};
saveSettings();
assert.strictEqual(statusIndicator('#hw-category-network', 'Unknown')?.attributes['data-state'], 'unknown',
    'quiet counters on other ports cannot establish default-route link health');

sample.sources['ifconfig:ix1'] = 'collector_failed';
sample.nic = sample.nic.filter(nic => nic.name !== 'ix1');
saveSettings();
assert.strictEqual(quickValue('network', 'Link health'), '2 / 3 up');
assert(quickNote('network', 'Link health').includes('Carrier unknown: ix1'));
delete sample.sources['ifconfig:ix1'];
delete sample.routing;
saveSettings();
assert.strictEqual(quickValue('network', 'Link health'), '2 / 3 up');
assert(quickNote('network', 'Link health').includes('Reported ports; assignment scope unavailable'));

sample.meta.sampling.interfaces = ['igc1', 'igc2'];
sample.nic = [sample.nic.find(nic => nic.name === 'igc1')];
sample.resources.default_route_interfaces = [];
saveSettings();
assert.strictEqual(quickValue('network', 'Link health'), '0 / 2 up');
assert(quickNote('network', 'Link health').includes('No carrier: igc1 · Carrier unknown: igc2'));

Object.assign(sample, hardwareSnapshot);
saveSettings();
assert.strictEqual(texts['#hw-overview-state'], 'Critical hardware findings');
assert(classStates['#hw-overview-status:alert-danger']);
assert(!inventoryTable('Disk Space'));
assert(texts['#hw-about-smart-guidance'].includes('available without smartctl'));

sample.meta.temperature_display_unit = 'fahrenheit';
saveSettings();
assert.strictEqual(quickValue('compute', 'Hottest CPU core'), '136.4 °F');
assert(platformValue('Reported Tjmax', '221.0 °F') && platformValue('Minimum thermal headroom', '45.0 °F'));
assert.strictEqual(quickValue('cooling', 'ACPI temperature'), '123.8 °F');
assert.strictEqual(quickValue('storage', 'Hottest NVMe drive'), '107.6 °F');
assert.strictEqual(quickFlag('storage', 'Hottest NVMe drive'), 'Critical');
assert(sectionText('#hw-thermal').includes('CPU core 0') && sectionText('#hw-thermal').includes('136.4 °F'));
const priorProfile = sample.device_profile;
sample.device_profile = {...priorProfile,
    facts: ['105 C junction limit.'],
    operating_conditions: ["Do not use the 2+2 manual's 0 to 60 C range or 2x CPU-FAN pinout.",
        'The manual states -40 to 80 C storage and 80 C warning or 95 C critical.'],
    notes: ['Auto-detection requires four I226-V PCI devices (8086:125c) and two 82599ES devices.']};
let profileRender = appended.length;
saveSettings();
let profileItems = appended.slice(profileRender).filter(item =>
    ['#hw-device-profile-facts', '#hw-device-profile-conditions', '#hw-device-profile-notes'].includes(item.target))
    .map(item => item.label);
assert(profileItems.includes("Do not use the 2+2 manual's 32.0 °F to 140.0 °F range or 2x CPU-FAN pinout."));
assert(profileItems.includes('The manual states -40.0 °F to 176.0 °F storage and 176.0 °F warning or 203.0 °F critical.'));
assert(profileItems.includes('221.0 °F junction limit.'));
assert(profileItems.includes(sample.device_profile.notes[0]), 'hardware identifiers remain unchanged');
sample.meta.temperature_display_unit = 'celsius';
profileRender = appended.length;
saveSettings();
profileItems = appended.slice(profileRender).filter(item => item.target === '#hw-device-profile-conditions')
    .map(item => item.label);
assert(profileItems.includes(sample.device_profile.operating_conditions[0]),
    'Celsius descriptions retain their original source text');
sample.meta.temperature_display_unit = 'fahrenheit';
sample.device_profile = priorProfile;
const priorSfpLayout = sample.sfp;
sample.sfp = [
    {interface: 'ix0', vendor: 'QSFPTEK', part_number: 'QT-SFP-10G-T', serial_number: '[redacted]',
        date_code: '2026-05-26', capability: 'SFP/SFP+/SFP28 Unknown (Copper pigtail)',
        temperature_c: null, voltage_v: null, receive_power_dbm: '', transmit_power_dbm: null, transmit_bias_ma: null},
    {interface: 'ix1', vendor: 'Intel', part_number: 'ABC', temperature_c: 0,
        voltage_v: 0, receive_power_dbm: -4.25}
];
saveSettings();
const sfpLayout = leaves(inventoryTable('SFP'));
assert(sfpLayout.includes('Module ↕') && sfpLayout.includes('Diagnostics ↕') &&
    !sfpLayout.includes('Serial number ↕') && !sfpLayout.includes('Rx power ↕'),
    'SFP uses compact grouped columns instead of a wide table');
assert(sfpLayout.includes('QT-SFP-10G-T') && sfpLayout.includes('[redacted]') &&
    sfpLayout.includes('2026-05-26') && sfpLayout.includes('Not exposed'),
    'module identity and unavailable diagnostics remain visible');
assert(sfpLayout.includes('32.0 °F') && sfpLayout.includes('0.00 V') && sfpLayout.includes('-4.25 dBm'),
    'real zero readings and available diagnostics remain visible');
assert.strictEqual(sfpLayout.filter(value => value === '0.00 V').length, 1,
    'a missing voltage is not converted into a zero reading');
handlers['#hw-sort-3-module:click']();
assert.strictEqual(focuses.at(-1), '#hw-sort-3-module', 'grouped module sorting retains focus');
hardwareFilter = 'qt-sfp-10g-t';
handlers['#hw-hardware-filter:input']();
assert(inventoryTable('SFP') && leaves(inventoryTable('SFP')).includes('QT-SFP-10G-T'),
    'filtering still searches the original module fields');
hardwareFilter = '';
handlers['#hw-hardware-filter:input']();
sample.sfp = priorSfpLayout;
const priorTemperatureEvidence = {sfp: sample.sfp, drives: sample.drives, nvme: sample.nvme, cpu: sample.cpu};
const priorTemperatureSummary = sample.summary.cpu;
const priorTemperatureFindings = sample.summary.findings;
sample.sfp = [
    {interface: 'ix0', temperature_c: '43.00'},
    {interface: 'ix1', temperature_c: null},
    {interface: 'ix2', temperature_c: '0'}
];
sample.drives = [{name: 'ada0', transport: 'ata', temperature_c: 44, health: 'ok'}];
sample.nvme = [{device: '/dev/nvme0', temperature_c: 27.9, critical_warning: 0}];
sample.cpu = {...sample.cpu, cores: [43, 43, 43, 44].map((temperature_c, i) =>
    ({name: 'dev.cpu.' + i + '.temperature', temperature_c}))};
sample.summary.cpu = {...sample.summary.cpu, min_c: 43, avg_c: 43.25, max_c: 44};
sample.summary.findings = ['CPU temperature 80.0 C: warning threshold is active (warning 80 C, critical 95 C).',
    'CPU temperature reached the FreeBSD-reported Tjmax limit of 105.0 C.'];
saveSettings();
assert(platformValue('Core temperatures', 'min 109.4 °F · avg 109.9 °F · max 111.2 °F'));
const sfpEvidence = leaves(inventoryTable('SFP'));
assert(sfpEvidence.includes('109.4 °F') && sfpEvidence.includes('32.0 °F') && sfpEvidence.includes('Not exposed'),
    'SFP readings convert to Fahrenheit without treating missing values as freezing');
const storageEvidence = leaves(inventoryTable('Storage'));
assert(storageEvidence.includes('111.2 °F') && storageEvidence.includes('82.2 °F'),
    'storage evidence uses the selected Fahrenheit units');
assert(sectionText('#hw-all-findings').includes('CPU temperature 176.0 °F: warning threshold is active (warning 176.0 °F, critical 203.0 °F).'));
assert(sectionText('#hw-all-findings').includes('CPU temperature reached the FreeBSD-reported Tjmax limit of 221.0 °F.'));
handlers['#hw-csv:click']();
const temperatureCsvBlob = blobs.pop();
hardwareFilter = '109.4 °f';
handlers['#hw-hardware-filter:input']();
assert(inventoryTable('SFP'), 'filtering can find the displayed Fahrenheit temperature');
hardwareFilter = '';
handlers['#hw-hardware-filter:input']();
Object.assign(sample, priorTemperatureEvidence);
sample.summary.cpu = priorTemperatureSummary;
sample.summary.findings = priorTemperatureFindings;
saveSettings();

const priorThresholdSnapshot = structuredClone(sample);
deferSnapshot = true;
saveSettings();
deferSnapshot = false;
sample.summary.cpu.status = 'critical';
saveSettings();
assert.strictEqual(quickValue('compute', 'Hottest CPU core'), '136.4 °F');
assert.strictEqual(quickFlag('compute', 'Hottest CPU core'), 'Critical',
    'successful save and apply refreshes flags without a manual snapshot refresh');
delayedSnapshots[0](priorThresholdSnapshot);
assert.strictEqual(quickFlag('compute', 'Hottest CPU core'), 'Critical',
    'a pre-save response cannot restore an older flag');

sample.meta.environment = 'virtual';
saveSettings();
firmwareResult = {environment: 'physical', status: 'current', message: 'Matches',
    identity: {system_product: 'FW4B'}, recommended_catalog: 'Protectli AMI', errors: []};
handlers['#hw-firmware-check:click']();
assert(texts['#hw-settings-firmware-recommendation'].includes('Could not confirm'),
    'conflicting environment reports cannot recommend host firmware: ' + texts['#hw-settings-firmware-recommendation']);
assert.strictEqual(classStates['#hw-settings-firmware-selection:hidden'], true,
    'a result without a catalog selection clears the previous selection');
assert(texts['#hw-firmware-status'].startsWith('Manual review required'));
firmwareResult = {...firmwareResult, environment: 'virtual', vendor: {
    website: 'https://protectli.com/', support: 'https://kb.protectli.com/',
    firmware: 'https://kb.protectli.com/'
}};
const linksStart = appended.length;
handlers['#hw-firmware-check:click']();
assert(texts['#hw-settings-firmware-recommendation'].includes('Virtual machine detected'));
assert(texts['#hw-firmware-status'].startsWith('Manual review required'));
assert(texts['#hw-firmware-context'].includes('Virtual machine detected'));
assert(texts['#hw-firmware-message'].includes('Consult the underlying host'));
assert(texts['#hw-catalog-report'].includes('Outcome: Host catalog not evaluated'));
assert(!texts['#hw-firmware-context'].includes('Catalog selection'),
    'the BIOS tab does not repeat the Settings catalog recommendation');
assert(appended.slice(linksStart).some(item => item.target === '#hw-firmware-links' &&
    item.label.includes('do not verify the physical host')));

handlers['#hw-json:click']();
filter = 'hardware identity';
handlers['#hw-csv:click']();
filter = '';

sample.meta.environment = 'unknown';
sample.sources.virtualization = 'collector_failed';
sample.errors.push({source: 'virtualization', code: 'collector_failed', message: 'Read failed', severity: 'error'});
microcodeResult = {...originalMicrocode, environment: 'unknown', recommendation: 'Verify the environment'};
saveSettings();
assert.strictEqual(texts['#hw-about-intel'], 'Host not verified');
assert(texts['#hw-settings-microcode-recommendation'].includes('execution context is not verified'));

sample.meta.environment = 'physical';
sample.sources.virtualization = 'present';
sample.errors = [];
microcodeResult = originalMicrocode;
saveSettings();
assert.strictEqual(texts['#hw-about-intel'], 'Matches CPU');

async function checkDashboardWidget() {
    const widgetPath = 'src/opnsense/www/js/widgets/HardwareHealth.js';
    const widgetSource = fs.readFileSync(widgetPath, 'utf8');
    const temperatureHash = createHash('sha256')
        .update(fs.readFileSync('src/opnsense/www/js/hardware-health-temperature.js')).digest('hex').slice(0, 16);
    assert(widgetSource.includes(`from '/ui/js/hardware-health-temperature.js?v=${temperatureHash}'`),
        'the dashboard imports the current temperature module instead of a stale cached version');
    const statusHash = createHash('sha256')
        .update(fs.readFileSync('src/opnsense/www/js/hardware-health-status.js')).digest('hex').slice(0, 16);
    assert(widgetSource.includes(`from '/ui/js/hardware-health-status.js?v=${statusHash}'`),
        'the dashboard imports the current status module instead of a stale cached version');
    const widget = widgetSource.replace('export default class', 'globalThis.Widget = class');
    let response = {status: 'disabled'};
    const translations = {disabled: 'Disabled', stale: 'Stale', collector_failed: 'Read failed',
        not_exposed: 'No measurements', status: 'Hardware status', warning: 'Drive alerts',
        hottest: 'Hottest drive', links: 'Links up'};
    function widgetNode() {
        return {children: [], value: null, attributes: {}, classes: new Set(), getAttribute() { return this.id; }};
    }
    const mounted = widgetNode(), other = widgetNode();
    const instanceId = 'vitals"][data-widget-instance-id="other';
    const roots = [{id: 'other', content: other, getAttribute() { return this.id; }},
        {id: instanceId, content: mounted, getAttribute() { return this.id; }}];
    function widgetElement(selector) {
        const nodes = Array.isArray(selector) ? selector :
            selector === '[data-widget-instance-id]' ? roots : [widgetNode()];
        return {
            nodes, length: nodes.length,
            filter(callback) { return widgetElement(nodes.filter((node, index) => callback(index, node))); },
            find(selector) {
                assert.strictEqual(selector, '.hw-vitals-content');
                return widgetElement(nodes.map(node => node.content));
            },
            first() { return widgetElement(nodes.slice(0, 1)); },
            appendTo(target) { target.nodes[0].children.push(nodes[0]); return this; },
            empty() { nodes[0].children.length = 0; return this; },
            attr(name, value) { nodes[0].attributes[name] = value; return this; },
            addClass(name) { nodes[0].classes.add(name); return this; },
            text(value) { nodes[0].value = value; return this; }
        };
    }
    const rendered = () => {
        const labels = node => [node.value, ...node.children.flatMap(labels)].filter(value => value !== null);
        return labels(mounted);
    };
    const indicators = () => {
        const nodes = node => [node, ...node.children.flatMap(nodes)];
        return nodes(mounted).filter(node => node.attributes?.['data-state']);
    };
    class BaseWidget {
        constructor() { this.translations = translations; }
        async ajaxCall(url) {
            assert.strictEqual(url, '/api/hardwarehealth/status/dashboard');
            return response;
        }
    }
    const context = {$: widgetElement, BaseWidget};
    vm.runInNewContext(withClientModules(widget), context);
    const instance = new context.Widget({});
    instance.id = instanceId;
    const detached = instance.getMarkup().nodes[0];
    await instance.onMarkupRendered();
    assert.deepStrictEqual(rendered(), ['Disabled']);
    assert.strictEqual(indicators()[0].attributes['data-state'], 'neutral');
    response = {status: 'stale'};
    await instance.onWidgetTick();
    assert.deepStrictEqual(rendered(), ['Stale']);
    assert.strictEqual(indicators()[0].attributes['data-state'], 'warning');
    assert(indicators()[0].children[0].classes.has('fa-exclamation-triangle'),
        'dashboard warnings use the caution triangle');
    response = {status: 'present', nvme: [{device: '/dev/nvme0', temperature_c: null, critical_warning: 0}],
        nic: [{name: 'ix0', link_up: false, counters: {crc_errs: 2}}]};
    await instance.onWidgetTick();
    assert.deepStrictEqual(rendered(), ['Drive alerts', '0', 'Links up', '0 / 1'],
        'reported clear NVMe warning flags show a check while link counts remain neutral');
    assert.strictEqual(indicators()[0].attributes['data-state'], 'ok');
    response.nvme[0].sensors_c = {'1': 47.85, '2': null};
    await instance.onWidgetTick();
    assert.deepStrictEqual(rendered(), ['Drive alerts', '0', 'Hottest drive', 'nvme0: 47.9 °C', 'Links up', '0 / 1']);
    response.temperature_display_unit = 'fahrenheit';
    response.nvme[0].temperature_c = 42;
    response.nvme[0].critical_warning = 2;
    response.nvme.push({device: '/dev/nvme1', temperature_c: 43, critical_warning: null});
    response.nic.push({name: 'ix1', link_up: null, counters: {}});
    await instance.onWidgetTick();
    assert.deepStrictEqual(rendered(), ['Drive alerts', '1', 'Hottest drive', 'nvme0: 118.1 °F', 'Links up', '0 / 1']);
    assert.strictEqual(indicators()[0].attributes['data-state'], 'critical');
    response.nvme[0].temperature_c = 43.25;
    response.nvme[0].sensors_c = {};
    await instance.onWidgetTick();
    assert.deepStrictEqual(rendered(), ['Drive alerts', '1', 'Hottest drive', 'nvme0: 109.9 °F', 'Links up', '0 / 1']);
    response = {status: 'present', nvme: [{device: '/dev/nvme0', critical_warning: null}], nic: []};
    await instance.onWidgetTick();
    assert.deepStrictEqual(rendered(), ['Drive alerts', '—']);
    assert.strictEqual(indicators()[0].attributes['data-state'], 'unknown',
        'missing NVMe warning flags are not shown as healthy');
    response.nvme.push({device: '/dev/nvme1', critical_warning: 0});
    await instance.onWidgetTick();
    assert.strictEqual(indicators()[0].attributes['data-state'], 'unknown',
        'one clear drive does not hide another drive with unknown warning status');
    response = {status: 'not_exposed'};
    await instance.onWidgetTick();
    assert.deepStrictEqual(rendered(), ['No measurements']);
    assert.strictEqual(indicators()[0].attributes['data-state'], 'neutral');
    response = null;
    await instance.onWidgetTick();
    assert.deepStrictEqual(rendered(), ['Read failed'], 'transport failures do not leave stale values visible');
    assert.strictEqual(indicators()[0].attributes['data-state'], 'critical');
    response = {status: 'disabled'};
    await instance.onWidgetTick();
    assert.deepStrictEqual(rendered(), ['Disabled'], 'disabling sharing clears previously displayed metrics');
    assert.deepStrictEqual(detached.children, [], 'serialized markup is never updated instead of the mounted node');
    assert.deepStrictEqual(other.children, [], 'another widget instance is never updated');
}
function checkFreshGuestFirmwareReview() {
    sample.meta.environment = 'virtual';
    firmwareResult = {environment: 'virtual', status: 'not_checked',
        identity: {}, errors: [], message: 'Guest firmware identity requires host verification.'};
    const priorIdentity = firmwareResult;
    const before = ajaxRequests.length;
    runUi();
    deferFirmwareIdentity = true;
    handlers['a[href="#hw-firmware"]:shown.bs.tab']();
    handlers['a[href="#hw-settings"]:shown.bs.tab']();
    deferFirmwareIdentity = false;
    assert.strictEqual(ajaxRequests.length, before, 'opening BIOS or Settings does not run an online check');
    firmwareResult = {...firmwareResult, status: 'manual_review', message: 'Verify the virtualization host.'};
    handlers['#hw-firmware-check:click']();
    assert.deepStrictEqual(ajaxRequests.slice(before), ['/api/hardwarehealth/firmware/check'],
        'a fresh guest review must not require Save/Apply');
    delayedFirmwareIdentity[0](priorIdentity);
    assert(texts['#hw-firmware-status'].startsWith('Manual review required'));
    assert(!texts['#hw-firmware-status'].includes('disabled'));
}
function checkUnavailableFirmwareSample() {
    sample.meta.environment = 'physical';
    const waiting = {status: 'failed', environment: 'unknown', identity: {}, inventory_status: 'unavailable',
        message: 'Waiting for a hardware sample using the current settings.', errors: []};
    firmwareResult = waiting;
    runUi();
    handlers['a[href="#hw-settings"]:shown.bs.tab']();
    assert(texts['#hw-settings-firmware-recommendation'].includes('Waiting for a hardware sample'));
    assert(texts['#hw-catalog-report'].includes('Outcome: Waiting for a current hardware sample'));
    assert(texts['#hw-catalog-report'].includes('Environment: Not evaluated while waiting for sample'));
    assert(texts['#hw-catalog-report'].includes('BIOS version: Waiting for sample'));
    assert(texts['#hw-catalog-report'].includes('smbios: Waiting for sample'));
    assert(texts['#hw-catalog-report'].includes('sampler: Unavailable'));
    assert(!texts['#hw-catalog-report'].includes('No error reported'));
    assert.strictEqual(texts['#hw-firmware-version'], 'Unavailable');
    assert.strictEqual(classStates['#hw-catalog-retry:hidden'], false);

    firmwareResult = {status: 'not_checked', environment: 'physical', inventory_status: 'present',
        identity: {bios_vendor: 'American Megatrends', bios_version: '5.27'}, errors: []};
    handlers['#hw-catalog-retry:click']();
    assert(texts['#hw-catalog-report'].includes('BIOS version: Reported'));
    assert.strictEqual(texts['#hw-firmware-version'], '5.27');
    assert.strictEqual(classStates['#hw-catalog-retry:hidden'], true);

    firmwareResult = waiting;
    saveSettings();
    assert(texts['#hw-settings-firmware-recommendation'].includes('Waiting for a hardware sample'));
    firmwareResult = {...firmwareResult, inventory_status: 'disabled', message: 'Hardware sampling is disabled.'};
    saveSettings();
    assert(texts['#hw-settings-firmware-recommendation'].includes('Hardware sampling is disabled.'),
        'saving retries identity even after a previous unavailable response');
}
function checkFirmwareInventoryRefresh() {
    sample.meta.environment = 'physical';
    sample.meta.page_refresh_interval_seconds = 30;
    sample.meta.inventory_at = '2026-01-02T00:00:00Z';
    firmwareResult = {status: 'not_checked', environment: 'physical', inventory_status: 'present',
        identity: {bios_version: 'OLD'}, observation: {inventory_at: sample.meta.inventory_at}, errors: []};
    runUi();
    handlers['a[href="#hw-firmware"]:shown.bs.tab']();
    assert.strictEqual(texts['#hw-firmware-version'], 'OLD');
    const identityRequests = () => getRequests.filter(url => url === '/api/hardwarehealth/firmware/identity').length;
    const before = identityRequests();
    sample.meta.inventory_at = '2026-01-02T06:00:00Z';
    firmwareResult = {...firmwareResult, identity: {bios_version: 'NEW'},
        observation: {inventory_at: sample.meta.inventory_at}};
    intervals.at(-1).callback();
    assert.strictEqual(texts['#hw-firmware-version'], 'NEW', 'a new saved inventory refreshes an already open BIOS view');
    assert.strictEqual(identityRequests(), before + 1);
    assert.strictEqual(attrs['#hw-firmware-inventory-read:datetime'], '2026-01-02T06:00:00.000Z');
    intervals.at(-1).callback();
    assert.strictEqual(identityRequests(), before + 1, 'ordinary thermal samples do not re-read firmware evidence');
}
function checkFirmwareSampleRecovery() {
    sample.meta.environment = 'physical';
    sample.meta.page_refresh_interval_seconds = 30;
    sample.meta.inventory_at = '2026-01-02T06:00:00Z';
    sample.sources.sampler = 'present';
    const available = {status: 'not_checked', environment: 'physical', inventory_status: 'present',
        identity: {bios_vendor: 'American Megatrends', bios_version: '5.27'}, errors: [],
        observation: {inventory_at: sample.meta.inventory_at}};
    firmwareResult = available;
    runUi();
    handlers['a[href="#hw-firmware"]:shown.bs.tab']();
    firmwareResult = {status: 'failed', environment: 'unknown', inventory_status: 'unavailable',
        identity: {}, errors: [{source: 'sampler', code: 'unavailable',
            message: 'Waiting for a sample using the applied settings'}]};
    saveSettings();
    assert.strictEqual(texts['#hw-firmware-version'], 'Unavailable');

    const identityRequests = () => getRequests.filter(url => url === '/api/hardwarehealth/firmware/identity').length;
    const before = identityRequests(), onlineBefore = ajaxRequests.length;
    firmwareResult = available;
    sample.sources.sampler = 'unavailable';
    intervals.at(-1).callback();
    assert.strictEqual(identityRequests(), before, 'a pending snapshot does not repeatedly request missing inventory');
    sample.sources.sampler = 'present';
    document.hidden = true;
    intervals.at(-1).callback();
    assert.strictEqual(identityRequests(), before, 'hidden pages do not retry pending firmware identity');
    document.hidden = false;
    intervals.at(-1).callback();
    assert.strictEqual(texts['#hw-firmware-version'], '5.27',
        'healthy sampling recovers a failed identity request even when the inventory timestamp is unchanged');
    assert.strictEqual(identityRequests(), before + 1);
    intervals.at(-1).callback();
    assert.strictEqual(identityRequests(), before + 1, 'successful recovery stops further identity retries');
    assert.strictEqual(ajaxRequests.length, onlineBefore, 'recovering local identity never runs an online catalog check');

    sample.meta.page_refresh_interval_seconds = 0;
    firmwareResult = {...available, status: 'failed', inventory_status: 'unavailable', identity: null};
    saveSettings();
    const disabledBefore = identityRequests();
    firmwareResult = available;
    documentEvents.visibilitychange();
    assert.strictEqual(identityRequests(), disabledBefore, 'disabled page refresh does not automatically retry');
    handlers['#hw-catalog-retry:click']();
    assert.strictEqual(texts['#hw-firmware-version'], '5.27', 'manual retry still works with page refresh disabled');
}
Promise.all(blobs.map(blob => blob.text())).then(async ([json, csv, filtered, windowJson, windowCsv, guestJson, guestCsv]) => {
    const temperatureCsv = await temperatureCsvBlob.text();
    const csvRows = temperatureCsv.split('\r\n').map(line => [...line.matchAll(/"((?:[^"]|"")*)"/g)]
        .map(match => match[1].replace(/""/g, '"')));
    const csvHeader = csvRows[4], sfpZero = csvRows.find(row => row[0] === 'SFP' && row[1] === 'ix2');
    const sfpTemp = csvRows.find(row => row[0] === 'SFP' && row[1] === 'ix0');
    const nvmeTemp = csvRows.find(row => row[0] === 'Storage' && row[1] === '/dev/nvme0');
    assert.strictEqual(sfpZero[csvHeader.indexOf('temperature_c')], '0', 'CSV preserves a zero Celsius reading');
    assert.strictEqual(sfpTemp[csvHeader.indexOf('temperature_c')], '43.00', 'SFP CSV retains Celsius');
    assert.strictEqual(nvmeTemp[csvHeader.indexOf('temperature')], '27.9', 'storage CSV retains Celsius');
    assert.strictEqual(JSON.parse(json).errors[0].code, 'command_not_installed');
    assert(csv.includes('window_start'));
    assert(csv.includes('sysctl'));
    assert(!filtered.includes('sysctl'));
    const exported = JSON.parse(windowJson);
    assert.strictEqual(exported.meta.window_end, '2026-01-02T00:00:00.000Z');
    assert.strictEqual(exported.timeline.length, 3);
    assert.strictEqual(exported.timeline[0].cpu.cores[0].temperature_c, 42);
    assert.strictEqual(exported.meta.temperature_display_unit, undefined, 'exports remain independent of the display preference');
    assert.strictEqual(exported.meta.page_refresh_interval_seconds, undefined, 'page refresh preferences are not exported');
    assert.strictEqual(exported.events.length, 2);
    assert(windowCsv.includes(`"'\tbeep"`));
    assert(!windowCsv.includes('outside range'));
    assert.strictEqual(JSON.parse(guestJson).meta.environment, 'virtual');
    assert(guestCsv.includes('"environment","virtual"'));
    assert(guestCsv.includes('"Hardware Identity"'));
    assert(!guestCsv.includes('"Interface Status"'), 'CSV respects the visible table filter');
    await checkDashboardWidget();
    checkFreshGuestFirmwareReview();
    checkUnavailableFirmwareSample();
    checkFirmwareInventoryRefresh();
    checkFirmwareSampleRecovery();
    assert(!getRequests.some(url => url.startsWith('/api/core/firmware/')),
        'microcode reports installed packages without requesting native update status');
    console.log('Missing-source rendering, filtered exports, dashboard and firmware check smoke checks passed.');
}).catch(error => { console.error(error); process.exitCode = 1; });
