// Copyright (C) 2026 Bill Mcilhargey
// SPDX-License-Identifier: BSD-2-Clause

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const template = fs.readFileSync(path.join(
    __dirname, '../src/opnsense/mvc/app/views/OPNsense/Speedtest/index.volt'
), 'utf8');
const model = fs.readFileSync(path.join(
    __dirname, '../src/opnsense/mvc/app/models/OPNsense/Speedtest/Speedtest.xml'
), 'utf8');
const integerGroups = Object.fromEntries(Object.entries({
    behavior: 'general',
    schedule: 'schedule',
    shaper: 'shaper',
    server: 'dialogServer'
}).map(([group, filename]) => {
    const form = fs.readFileSync(path.join(
        __dirname, '../src/opnsense/mvc/app/controllers/OPNsense/Speedtest/forms', filename + '.xml'
    ), 'utf8');
    const fields = [...form.matchAll(/<field>([\s\S]*?)<\/field>/g)].flatMap(([, entry]) => {
        const id = entry.match(/<id>([^<]+)<\/id>/)?.[1];
        const name = id?.split('.').at(-1);
        const field = name && model.match(new RegExp(
            '<' + name + ' type="IntegerField">([\\s\\S]*?)</' + name + '>'
        ))?.[1];
        if (!field || !/<type>text<\/type>/.test(entry)) {
            return [];
        }
        return [{
            id,
            min: Number(field.match(/<MinimumValue>(\d+)<\/MinimumValue>/)[1]),
            max: Number(field.match(/<MaximumValue>(\d+)<\/MaximumValue>/)[1]),
            required: /<Required>Y<\/Required>/.test(field)
        }];
    });
    return [group, fields];
}));
const script = template.match(/<script>([\s\S]+)<\/script>/)[1].replace(
    /\{\{\s*integerLimitsJson\s*\}\}/g,
    JSON.stringify(integerGroups)
);

function openView(reducedMotion = false) {
    const nodes = new Map();
    const requests = new Map();
    const requestHistory = [];
    const formSaves = [];
    const frames = new Map();
    const timeouts = new Map();
    const dialogs = [];
    let frameId = 0;
    let timeoutId = 0;
    let reloads = 0;
    const removedEvents = [];
    const makeNode = (tag) => {
        const node = {
            tag,
            attrs: {},
            props: {},
            value: '',
            selectedValue: '',
            children: [],
            handlers: {},
            triggered: [],
            text(value) {
                if (value === undefined) {
                    return this.value;
                }
                this.value = String(value);
                return this;
            },
            val(value) {
                if (value === undefined) {
                    return this.selectedValue;
                }
                this.selectedValue = value;
                return this;
            },
            append(...children) {
                this.children.push(...children);
                return this;
            },
            appendTo(parent) {
                parent.append(this);
                return this;
            },
            attr(name, value) {
                if (typeof name === 'object') {
                    Object.assign(this.attrs, name);
                } else if (value === undefined) {
                    return this.attrs[name];
                } else {
                    this.attrs[name] = value;
                }
                return this;
            },
            removeAttr(name) {
                delete this.attrs[name];
                return this;
            },
            empty() {
                this.children = [];
                this.value = '';
                return this;
            },
            show() {
                this.visible = true;
                return this;
            },
            hide() {
                this.visible = false;
                return this;
            },
            toggle(value) {
                this.visible = value === undefined ? !this.visible : Boolean(value);
                return this;
            },
            hasClass: () => false,
            prop(name, value) {
                if (value === undefined) {
                    return this.props[name];
                }
                this.props[name] = value;
                return this;
            },
            is(selector) {
                return selector === ':checked' && Boolean(this.props.checked);
            },
            on(events, handler) {
                this.handlers[events] = handler;
                return this;
            },
            off(events) {
                delete this.handlers[events];
                return this;
            },
            trigger(event) {
                this.triggered.push(event);
                return this;
            },
            find() {
                return makeNode();
            },
            closest() {
                if (!this.closestNode) {
                    this.closestNode = makeNode('tr');
                }
                return this.closestNode;
            },
            remove() {
                return this;
            },
            next() {
                if (!this.nextNode) {
                    this.nextNode = makeNode('span');
                }
                return this.nextNode;
            }
        };
        for (const method of [
            'css', 'removeClass', 'toggleClass',
            'addClass', 'each', 'ready', 'tab', 'bootgrid', 'selectpicker'
        ]) {
            node[method] = () => node;
        }
        return node;
    };
    const $ = (selector) => {
        if (selector && typeof selector === 'object' && selector.tag) {
            return selector;
        }
        if (typeof selector === 'string' && selector.startsWith('<')) {
            return makeNode(selector.slice(1, -1));
        }
        if (!nodes.has(selector)) {
            nodes.set(selector, makeNode());
        }
        return nodes.get(selector);
    };
    const context = vm.createContext({
        $,
        URL,
        TextEncoder,
        document: {
            createElementNS(_namespace, tag) {
                return {
                    tag, children: [], attrs: {},
                    append(...children) { this.children.push(...children); },
                    setAttribute(name, value) { this.attrs[name] = value; }
                };
            }
        },
        window: {
            matchMedia: () => ({matches: reducedMotion}),
            removeEventListener(event) { removedEvents.push(event); },
            location: {reload() { ++reloads; }}
        },
        performance: {now: () => 0},
        setTimeout(callback, delay) {
            const id = ++timeoutId;
            if (delay === 150000) {
                timeouts.set(id, callback);
            } else {
                callback();
            }
            return id;
        },
        clearTimeout: id => timeouts.delete(id),
        setInterval: () => 1,
        clearInterval() {},
        requestAnimationFrame(callback) {
            frames.set(++frameId, callback);
            return frameId;
        },
        cancelAnimationFrame: (id) => frames.delete(id),
        ajaxCall: (url, data, callback) => {
            const request = {url, data, callback, abort: reason => callback(undefined, reason)};
            requestHistory.push(request);
            requests.set(url, request);
            return request;
        },
        ajaxGet: (url, data, callback) => {
            const request = {url, data, callback};
            requestHistory.push(request);
            requests.set(url, request);
        },
        saveFormToEndpoint: (url, form, success, disableDialog, failure) => {
            formSaves.push({url, form, success, disableDialog, failure});
        },
        BootstrapDialog: {
            TYPE_WARNING: 'warning',
            TYPE_DANGER: 'danger',
            TYPE_INFO: 'info',
            confirm(config) {
                dialogs.push(config);
                return config;
            },
            show(config) {
                config.close = () => {
                    if (!config.closed) {
                        config.closed = true;
                        if (config.onhidden) config.onhidden(config);
                    }
                };
                dialogs.push(config);
                return config;
            }
        }
    });
    vm.runInContext(script, context);
    vm.runInContext('speedtestSettingsReady = true;', context);
    return {
        run: (source) => vm.runInContext(source, context),
        text: (selector) => $(selector).text(),
        visible: (selector) => $(selector).visible,
        respond: (url, payload, status = 'success') => requests
            .get('/api/speedtest/service/' + url).callback(payload, status),
        request: (url) => requests.get(url),
        requestCount: (url) => requestHistory.filter((item) => item.url === url).length,
        requestsFor: (url) => requestHistory.filter((item) => item.url === url),
        timeout() {
            const [id, callback] = timeouts.entries().next().value;
            timeouts.delete(id);
            callback();
        },
        formSaves,
        dialog: () => dialogs.at(-1),
        dialogCount: () => dialogs.length,
        reloadCount: () => reloads,
        removedEvents,
        frame(time) {
            const scheduled = [...frames.values()];
            frames.clear();
            scheduled.forEach((callback) => callback(time));
        },
        frames
    };
}

function registerAutosave(view, id, group, options = {}) {
    const config = {
        id, group,
        endpoint: ['schedule', 'shaper'].includes(group)
            ? '/api/speedtest/shaper/autosave'
            : '/api/speedtest/settings/set',
        type: options.type || 'text',
        value: options.value ?? '',
        checked: options.checked ?? false,
        provider: options.provider || null
    };
    view.run(`(() => {
        const config = ${JSON.stringify(config)};
        const control = $('[id="' + config.id + '"]');
        control.length = 1;
        if (!control[0]) {
            control[0] = {
                validity:{badInput:false},
                setCustomValidity(message) { this.validationMessage = message; },
                focus() { this.focused = true; }
            };
        }
        control.prop('type', config.type).prop('checked', config.checked).val(config.value);
        const integer = speedtestIntegerGroups[config.group]?.find(field => field.id === config.id) || null;
        const url = config.provider ? speedtestProviderUrlFields[config.provider] : null;
        speedtestRegisterAutosaveField(config.id, config.group, config.endpoint, integer, url);
        const state = speedtestAutosaveFields.get(config.id);
        state.saved = speedtestAutosaveValue(state);
    })()`);
    return view.run(`$('[id="${id}"]')`);
}

function changeAutosave(control, value) {
    if (control.prop('type') === 'checkbox') {
        control.prop('checked', value);
    } else {
        control.val(value);
    }
    control.handlers['input.speedtestAutosave']();
    control.handlers['change.speedtestAutosave']();
}

function setReadyTargets(view, providers, servers) {
    view.run(`speedtestProviders = ${JSON.stringify(providers)};
        speedtestServers = ${JSON.stringify(servers)};
        speedtestProviderLoadState = 'ready';
        speedtestServerLoadState = 'ready';`);
}

function historyNetworkDetails(view) {
    const fields = view.run(`$('#speedtest-result-fields').children[0]`);
    const index = fields.findIndex(field => field.tag === 'dt' && /Network details/.test(field.value));
    return index < 0 ? null : fields[index + 1].children[0];
}

function historyNetworkValue(list, label) {
    const index = list.children.findIndex(field => field.tag === 'dt' && label.test(field.value));
    return index < 0 ? undefined : list.children[index + 1].value;
}

test('waiting and invalid samples do not move a meter or show a zero reading', () => {
    const view = openView();
    view.run(`speedtestResetGauges('Waiting');
        speedtestRenderProgress({
            active: true, phase: 'measuring-download', latency: null,
            samples: [{direction: 'download', mbps: null}]
        });`);
    assert.equal(view.text('#dlspeed'), '\u2014');
    assert.equal(view.text('#latency'), '\u2014');
    assert.equal(view.text('#jitter'), '\u2014');
    assert.equal(view.frames.size, 0);
});

test('jitter meter distinguishes provider results from selected target checks', () => {
    const view = openView(true);
    const selection = {
        provider:'ndt7', serverId:'one', server:'M-Lab NDT7',
        probes:[
            {provider:'ndt7', serverId:'one', server:'M-Lab NDT7', jitter:70.64, sampleCount:3},
            {provider:'ndt7', serverId:'two', server:'M-Lab NDT7, Chicago', jitter:1.2, sampleCount:3}
        ]
    };
    const render = extra => view.run(`speedtestRenderResult(Object.assign({
        provider:'ndt7', download:10, upload:5, latency:3,
        selection:${JSON.stringify(selection)}
    }, ${JSON.stringify(extra)}), 1);`);
    assert.match(template, /\['kind':'jitter', 'valueId':'jitter'/);
    render({jitter:2.5, jitterMethod:'http-probe-variation'});
    assert.equal(view.text('#jitter'), '2.50');
    assert.match(view.text('#jitter-gauge-name'), /^.*Jitter/);
    assert.match(view.text('#jitter-gauge-detail'), /HTTP probe variation/);
    assert.match(view.text('#latency-gauge-detail'), /Final result/);

    render({jitter:null, jitterMethod:'not-supplied'});
    assert.equal(view.text('#jitter'), '70.64');
    assert.match(view.text('#jitter-gauge-name'), /Target-check jitter/);
    assert.match(view.text('#jitter-gauge-detail'), /not provider-reported/);
    assert.equal(view.text('#jitter-gauge-reading'), '70.64 ms');

    render({jitter:0, jitterMethod:'provider'});
    assert.equal(view.text('#jitter'), '0.00');
    assert.match(view.text('#jitter-gauge-detail'), /Provider result/);
    view.run(`speedtestResetGauges('Waiting');`);
    assert.equal(view.text('#jitter'), '\u2014');
    assert.doesNotMatch(view.text('#jitter-gauge-name'), /Target-check/);
});

test('jitter meter does not invent a reading for incomplete or unrelated target checks', () => {
    const view = openView(true);
    for (const probe of [
        {provider:'ndt7', serverId:'one', jitter:0, sampleCount:1},
        {provider:'ndt7', serverId:'one', jitter:4, sampleCount:3, error:'unavailable'},
        {provider:'ndt7', serverId:'other', jitter:4, sampleCount:3},
        {provider:'ndt7', serverId:'one', jitter:null, sampleCount:3}
    ]) {
        view.run(`speedtestRenderResult({
            provider:'ndt7', download:10, upload:5, latency:3, jitter:null,
            selection:{provider:'ndt7', serverId:'one', probes:[${JSON.stringify(probe)}]}
        }, 1);`);
        assert.equal(view.text('#jitter'), '\u2014');
        assert.match(view.text('#jitter-gauge-detail'), /Not reported/);
    }
    const groups = view.run(`speedtestProbeGroups([
        {provider:'ndt7', serverId:'one', server:'Example', latency:5, jitter:0, sampleCount:1}
    ], null, false);`);
    const metrics = groups.children[0].children[1].children[0].children[1].children;
    assert.ok(!metrics.some(metric => /Jitter/.test(metric.children[0].value)));
    assert.equal(view.run(`speedtestProbeJitter({jitter:2, latencySamples:[4, 6]})`), 2);
    assert.equal(view.run(`speedtestProbeJitter({jitter:2, latencySamples:[4, null]})`), null);
});

test('live jitter clears when a retry has no jitter reading', () => {
    const view = openView(true);
    view.run(`speedtestResetGauges('Waiting');
        speedtestRenderProgress({active:true, phase:'measuring-latency',
            provider:'ookla', target:'First', jitter:2.345, samples:[]});`);
    assert.equal(view.text('#jitter'), '2.35');
    assert.match(view.text('#jitter-gauge-detail'), /Measuring live/);
    view.run(`speedtestRenderProgress({active:true, phase:'preparing-transfer',
        provider:'ndt7', target:'Retry', samples:[]});`);
    assert.equal(view.text('#jitter'), '\u2014');
    assert.match(view.text('#jitter-gauge-detail'), /Waiting/);
});

test('an enabled iperf3 client requires at least one selectable server to start', () => {
    const view = openView();
    const provider = {id:'iperf3', enabled:true, available:true};
    setReadyTargets(view, [provider], []);
    view.run('speedtestSyncRunControls(); speedtestRun("auto", "auto");');
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    assert.equal(view.run(`$('#reportSpecificAct').prop('disabled')`), true);
    assert.match(view.text('#speedtest-error'), /No selectable servers or endpoints/);
    assert.equal(view.visible('#speedtest-error'), true);
    assert.equal(view.visible('#speedtest-specific-readiness'), false);
    assert.equal(view.request('/api/speedtest/service/run/auto/auto'), undefined);
    assert.doesNotMatch(template, /id="speedtest-provider-loading"|id="speedtest-target-load-error"/);

    for (const server of [
        {provider:'iperf3', uuid:'server-1', enabled:false, available:true},
        {provider:'iperf3', uuid:'server-1', enabled:true, available:false},
        {provider:'iperf3', uuid:'server-1', enabled:true}
    ]) {
        setReadyTargets(view, [provider], [server]);
        view.run('speedtestSyncRunControls();');
        assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    }

    for (const unavailable of [
        {id:'iperf3', enabled:false, available:true},
        {id:'iperf3', enabled:true, available:false}
    ]) {
        setReadyTargets(view, [unavailable], [
            {provider:'iperf3', uuid:'server-1', enabled:true, available:true}
        ]);
        view.run('speedtestSyncRunControls();');
        assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
        assert.match(view.text('#speedtest-error'), /No enabled provider is available/);
    }

    setReadyTargets(view, [provider], [
        {provider:'iperf3', uuid:'server-1', enabled:true, available:true}
    ]);
    view.run('speedtestSyncRunControls();');
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), false);
    assert.equal(view.run(`$('#reportSpecificAct').prop('disabled')`), false);
    assert.equal(view.visible('#speedtest-error'), false);
    view.run('speedtestRun("auto", "auto");');
    assert.ok(view.request('/api/speedtest/service/run/auto/auto'));
});

test('M-Lab readiness asks for a catalog refresh when no saved targets are selectable', () => {
    const view = openView();
    const mlab = {id:'ndt7', enabled:true, available:true};
    setReadyTargets(view, [mlab], []);
    view.run('speedtestSyncRunControls();');
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    assert.match(view.text('#speedtest-error'), /Refresh the M-Lab catalog/);
    assert.equal(view.request('/api/speedtest/service/run/auto/auto'), undefined);

    setReadyTargets(view, [mlab, {id:'cloudflare', enabled:true, available:true}], [
        {provider:'cloudflare', serverId:'edge', enabled:true, available:true}
    ]);
    view.run(`$('#speedtest-provider').val('ndt7'); speedtestSyncRunControls();`);
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), false);
    assert.equal(view.run(`$('#reportSpecificAct').prop('disabled')`), true);
    assert.match(view.text('#speedtest-specific-readiness'), /Refresh its catalog/);
});

test('specific runs require a target for the selected provider', () => {
    const view = openView();
    setReadyTargets(view, [
        {id:'cloudflare', enabled:true, available:true},
        {id:'iperf3', enabled:true, available:true}
    ], [{provider:'cloudflare', serverId:'edge', enabled:true, available:true}]);
    view.run(`$('#speedtest-provider').val('iperf3'); speedtestSyncRunControls();
        speedtestRun('iperf3', 'auto');`);
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), false);
    assert.equal(view.run(`$('#reportSpecificAct').prop('disabled')`), true);
    assert.match(view.text('#speedtest-specific-readiness'), /No selectable servers for this provider/);
    assert.equal(view.visible('#speedtest-error'), false);
    assert.equal(view.request('/api/speedtest/service/run/iperf3/auto'), undefined);

    view.run(`$('#speedtest-provider').val('cloudflare'); speedtestSyncRunControls();`);
    assert.equal(view.run(`$('#reportSpecificAct').prop('disabled')`), false);
    assert.equal(view.visible('#speedtest-specific-readiness'), false);
    view.run(`$('#speedtest-server').find = () => ({
        val:() => 'missing-target', attr:() => 'cloudflare'
    }); speedtestSyncRunControls(); speedtestRun('cloudflare', 'missing-target');`);
    assert.equal(view.run(`$('#reportSpecificAct').prop('disabled')`), true);
    assert.match(view.text('#speedtest-specific-readiness'), /no longer selectable/);
    assert.equal(view.request('/api/speedtest/service/run/cloudflare/missing-target'), undefined);
});

test('initial readiness loads silently while preserving errors and later reload status', () => {
    assert.match(template, /id="speedtest-error"[^>]*style="display: none;"/);
    for (const first of ['provider', 'server']) {
        const view = openView();
        view.run('speedtestReloadProviders(); speedtestServerlistReload();');
        assert.equal(view.visible('#speedtest-error'), false);
        assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
        assert.equal(view.run(`$('#reportSpecificAct').prop('disabled')`), true);
        const provider = () => view.respond('providerlist', {
            providers:[{id:'iperf3', label:'iperf3', enabled:true, available:true}]
        });
        const server = () => view.respond('serverlist/all', [
            {provider:'iperf3', uuid:'server-1', enabled:true, available:true}
        ]);
        (first === 'provider' ? provider : server)();
        assert.equal(view.visible('#speedtest-error'), false);
        assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
        (first === 'provider' ? server : provider)();
        assert.equal(view.visible('#speedtest-error'), false);
        assert.equal(view.run(`$('#reportAct').prop('disabled')`), false);
        view.run('speedtestServerlistReload();');
        assert.equal(view.visible('#speedtest-error'), true);
        assert.match(view.text('#speedtest-error'), /Loading measurement providers and targets/);
    }

    for (const endpoint of ['providerlist', 'serverlist/all']) {
        const view = openView();
        view.run('speedtestReloadProviders(); speedtestServerlistReload();');
        view.respond(endpoint, {error:'Unable to load.'}, 'error');
        assert.equal(view.visible('#speedtest-error'), true);
        assert.equal(view.text('#speedtest-error'), 'Unable to load.');
        assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    }
});

test('target loading failures and stale responses cannot enable a run', () => {
    const view = openView();
    const provider = {id:'iperf3', enabled:true, available:true};
    const target = {provider:'iperf3', uuid:'server-1', enabled:true, available:true};
    setReadyTargets(view, [provider], [target]);
    view.run('speedtestServerlistReload(); speedtestServerlistReload();');
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    const requests = view.requestsFor('/api/speedtest/service/serverlist/all');
    requests[1].callback([], 'success');
    requests[0].callback([target], 'success');
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    assert.match(view.text('#speedtest-error'), /No selectable servers/);

    view.run('speedtestServerlistReload();');
    view.request('/api/speedtest/service/serverlist/all').callback([target], 'success');
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), false);
    view.run('speedtestServerlistReload();');
    view.request('/api/speedtest/service/serverlist/all').callback({error:'Target list unavailable.'}, 'error');
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    assert.equal(view.text('#speedtest-error'), 'Target list unavailable.');
    assert.equal(view.visible('#speedtest-specific-readiness'), false);

    view.run('speedtestReloadProviders();');
    view.request('/api/speedtest/service/providerlist').callback({error:'Provider list unavailable.'}, 'error');
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    assert.equal(view.text('#speedtest-error'), 'Provider list unavailable.');
    assert.equal(view.visible('#speedtest-specific-readiness'), false);
});

test('target changes pause start until the updated list has loaded', () => {
    const view = openView();
    const provider = {id:'iperf3', enabled:true, available:true};
    const target = {provider:'iperf3', uuid:'server-1', enabled:true, available:true};
    setReadyTargets(view, [provider], [target]);
    assert.equal(view.run(`speedtestIsTargetMutation({
        type:'POST', url:'/api/speedtest/settings/toggle_target/server-1'
    })`), true);
    assert.equal(view.run(`speedtestIsTargetMutation({
        type:'POST', url:'/api/speedtest/settings/set'
    })`), false);
    view.run('speedtestTargetMutationStarted(); speedtestTargetMutationStarted();');
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    view.run('speedtestRun("auto", "auto"); speedtestTargetMutationFinished();');
    assert.equal(view.request('/api/speedtest/service/run/auto/auto'), undefined);
    assert.equal(view.request('/api/speedtest/service/serverlist/all'), undefined);
    view.run('speedtestTargetMutationFinished();');
    assert.ok(view.request('/api/speedtest/service/serverlist/all'));
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    view.request('/api/speedtest/service/serverlist/all').callback([], 'success');
    view.respond('providerlist', {providers:[{...provider, label:'iperf3'}]});
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    assert.match(view.text('#speedtest-error'), /No selectable servers/);
});

test('provider updates and failed tests use a single readiness message', () => {
    const view = openView();
    setReadyTargets(view, [{id:'iperf3', enabled:true, available:true}], [
        {provider:'iperf3', uuid:'server-1', enabled:true, available:true}
    ]);
    view.run(`speedtestSetProviderBusy('iperf3', true);`);
    assert.equal(view.run(`$('#reportAct').prop('disabled')`), true);
    view.run(`speedtestSetProviderBusy('iperf3', false); speedtestRun('auto', 'auto');`);
    view.respond('run/auto/auto', {error:'Measurement target became unavailable.'});
    assert.equal(view.text('#speedtest-error'), 'Measurement target became unavailable.');
    assert.equal(view.visible('#speedtest-error'), true);
    assert.equal(view.visible('#speedtest-specific-readiness'), false);
});

test('streamed readings animate, but the run response owns the final totals', () => {
    const view = openView();
    setReadyTargets(view, [{id:'cloudflare', enabled:true, available:true}], [
        {provider:'cloudflare', serverId:'edge', enabled:true, available:true}
    ]);
    view.run(`speedtestRun('auto', 'auto');
        speedtestRenderProgress({
            active: true, phase: 'measuring-download',
            samples: [{direction: 'download', mbps: 100}]
        });
        speedtestPollProgress();`);
    const data = {
        active: true,
        phase: 'measuring-download',
        samples: [{direction: 'download', mbps: 250}]
    };
    view.respond('progress', data);
    view.frame(200);
    assert.ok(Number(view.text('#dlspeed')) > 100 && Number(view.text('#dlspeed')) < 250);
    view.run('speedtestPollProgress();');

    view.respond('run/auto/auto', {
        provider: 'cloudflare', download: 215.32, upload: 48.21, latency: 8.9, samples: data.samples
    });
    view.respond('progress', data);
    view.frame(450);
    assert.equal(view.text('#dlspeed'), '215.32');
    assert.equal(view.text('#ulspeed'), '48.21');
    assert.equal(view.text('#latency'), '8.90');
    assert.equal(view.frames.size, 0);
});

test('measurement details open immediately with placeholders and update during a run', () => {
    const view = openView();
    setReadyTargets(view, [
        {id:'librespeed', label:'LibreSpeed', enabled:true, available:true},
        {id:'cloudflare', label:'Cloudflare', enabled:true, available:true}
    ], [{provider:'librespeed', uuid:'target-1', enabled:true, available:true}]);
    view.run(`speedtestRun('auto', 'auto');`);
    assert.equal(view.visible('#speedtest-run-details'), true);
    assert.equal(view.visible('#speedtest-run-details-fields'), true);
    assert.equal(view.run(`$('#speedtest-run-details').prop('open')`), true);
    assert.equal(view.visible('#speedtest-live-chart'), true);
    assert.equal(view.visible('#opn-live-chart-placeholder'), true);
    assert.equal(view.visible('#speedtest-run-evidence-container'), true);
    assert.equal(view.visible('#result_link_label'), false);
    assert.equal(view.visible('#result'), false);
    for (const id of ['result_provider', 'result_server', 'result_packet_loss', 'result_selection', 'result_route', 'client']) {
        assert.equal(view.text('#' + id), '\u2014', id);
    }

    view.run(`speedtestRenderProgress({
        active:true, phase:'selecting-target', checked:1, total:4, samples:[]
    });`);
    assert.match(view.text('#speedtest-run-evidence-status'), /1 of 4/);
    assert.equal(view.visible('#speedtest-run-details'), true);
    assert.equal(view.run(`$('#speedtest-run-details').prop('open')`), true);

    view.run(`speedtestRenderProgress({
        active:true, phase:'preparing-transfer', provider:'librespeed', target:'Example target',
        route:{interface:'wan', localAddress:'192.0.2.1'}, samples:[]
    });`);
    assert.equal(view.text('#result_provider'), 'LibreSpeed');
    assert.equal(
        view.run(`$('#result_server').children[0].children[0].children[0].value`),
        'Example target'
    );
    const routeFields = view.run(`$('#result_route').children[0].children`);
    assert.match(routeFields[0].value, /Interface/);
    assert.equal(routeFields[1].value, 'wan');
    assert.match(routeFields[2].value, /Source address/);
    assert.equal(routeFields[3].value, '192.0.2.1');
    assert.equal(view.text('#client'), '\u2014');
    assert.match(view.text('#speedtest-run-evidence-status'), /available when the test finishes/);

    view.run(`speedtestRenderProgress({
        active:true, phase:'preparing-transfer', provider:'cloudflare', target:'Fallback target',
        route:{}, samples:[]
    });`);
    assert.equal(view.text('#result_provider'), 'Cloudflare');
    assert.equal(
        view.run(`$('#result_server').children[0].children[0].children[0].value`),
        'Fallback target'
    );
    assert.equal(view.text('#result_route'), '\u2014');
    assert.equal(view.run(`$('#result_route').children.length`), 0);

    view.run(`$('#speedtest-run-details').prop('open', false);
        speedtestRenderProgress({
            active:true, phase:'measuring-download', provider:'librespeed', target:'Example target',
            samples:[{direction:'download', time:1, mbps:120}]
        });`);
    assert.equal(view.run(`$('#speedtest-run-details').prop('open')`), false);
    assert.equal(view.visible('#speedtest-run-details'), true);
    assert.equal(view.visible('#opn-live-chart-placeholder'), false);
    view.respond('run/auto/auto', {
        provider:'librespeed', servername:'Example target', download:100, upload:20,
        latency:10, packetLossMeasured:false, selection:{probes:[]}, samples:[]
    });
    assert.equal(view.run(`$('#speedtest-run-details').prop('open')`), false);
    assert.equal(view.visible('#result_link_label'), false);
    assert.equal(view.visible('#result'), false);
    assert.match(view.text('#opn-live-chart-placeholder'), /No transfer activity was reported/);
    assert.match(view.text('#speedtest-run-evidence-status'), /No target checks were recorded/);
});

test('manual runs omit target-check placeholders and failures clear the running view', () => {
    const view = openView();
    setReadyTargets(view, [{id:'librespeed', label:'LibreSpeed', enabled:true, available:true}], [
        {provider:'librespeed', uuid:'target-1', enabled:true, available:true}
    ]);
    view.run(`speedtestRun('librespeed', 'target-1');`);
    assert.equal(view.visible('#speedtest-run-evidence-container'), false);
    assert.equal(view.visible('#speedtest-run-details'), true);
    assert.equal(view.text('#result_provider'), 'LibreSpeed');
    view.respond('run/librespeed/target-1', {error:'Measurement failed.'});
    assert.equal(view.visible('#speedtest-run-details'), false);
    assert.equal(view.visible('#speedtest-run-summary'), false);
    assert.equal(view.text('#speedtest-error'), 'Measurement failed.');
});

test('completed target checks replace the running placeholder', () => {
    const view = openView();
    setReadyTargets(view, [{id:'librespeed', label:'LibreSpeed', enabled:true, available:true}], [
        {provider:'librespeed', uuid:'target-1', enabled:true, available:true}
    ]);
    view.run(`speedtestRun('auto', 'auto');`);
    view.respond('run/auto/auto', {
        provider:'librespeed', servername:'Example', download:100, upload:20, latency:5,
        selection:{
            method:'adaptive-provider-ranking', provider:'librespeed', serverId:'1', server:'Example',
            probes:[{provider:'librespeed', serverId:'1', server:'Example',
                latency:5, jitter:1, sampleCount:3, selectionScore:0.1, latencySamples:[4,5,6]}]
        }
    });
    assert.equal(view.visible('#speedtest-run-evidence-container'), true);
    assert.equal(view.visible('#speedtest-run-evidence-pending'), false);
    assert.equal(view.visible('#speedtest-run-evidence'), true);
});

test('shareable results appear only for a valid provider-supplied link', () => {
    const view = openView();
    const invalid = ['', '-', 'javascript:alert(1)', 'ftp://example.test/a',
        'https://user:pass@example.test/', 'https://@example.test/', 'https://example.test/with space'];
    for (const value of invalid) {
        assert.equal(view.run(`speedtestShareUrl(${JSON.stringify(value)})`), '', value);
    }
    const share = 'https://example.test/result/123?source=cli#details';
    assert.equal(view.run(`speedtestShareUrl(${JSON.stringify(share)})`), share);
    view.run(`speedtestRenderResult({
        provider:'ookla', servername:'Example', download:10, upload:5, latency:3,
        link:${JSON.stringify(share)}
    }, 1);`);
    assert.equal(view.visible('#result_link_label'), true);
    assert.equal(view.visible('#result'), true);
    assert.equal(view.run(`$('#result').children[0].attrs.href`), share);
    assert.equal(view.run(`$('#result').children[0].attrs.rel`), 'noopener noreferrer');
    view.run(`speedtestRenderResult({
        provider:'librespeed', servername:'Example', download:10, upload:5, latency:3
    }, 1);`);
    assert.equal(view.visible('#result_link_label'), false);
    assert.equal(view.visible('#result'), false);
    assert.equal(view.run(`$('#result').children.length`), 0);
});

test('selected targets emphasize the name and separate available metadata', () => {
    const view = openView();
    const render = extra => view.run(`speedtestRenderResult(Object.assign({
        provider:'ndt7', download:10, upload:5, latency:3
    }, ${JSON.stringify(extra)}), 1);`);
    render({
        servername:'M-Lab NDT7, New York', serverid:'mlab1.example.test',
        location:'New York', country:'US',
        serverDetails:{
            name:'M-Lab NDT7, New York', id:'mlab1.example.test',
            location:'New York', country:'US', baseUrl:'https://example.test/'
        }
    });
    let target = view.run(`$('#result_server').children[0]`);
    const name = target.children[0].children[0];
    assert.equal(name.tag, 'a');
    assert.equal(name.value, 'M-Lab NDT7');
    assert.equal(name.attrs.href, 'https://example.test/');
    assert.equal(name.attrs.rel, 'noopener noreferrer');
    const metadata = target.children[1].children;
    assert.match(metadata[0].value, /Target ID/);
    assert.equal(metadata[1].children[0].value, 'mlab1.example.test');
    assert.equal(metadata.length, 2);
    assert.equal(view.text('#server_location'), 'New York, US');

    render({servername:'Example server', serverid:42, location:'Paris', country:'France'});
    target = view.run(`$('#result_server').children[0]`);
    assert.deepEqual(
        target.children[1].children.filter(field => field.tag === 'dd')
            .map(field => field.children[0].value),
        ['42']
    );
    assert.equal(view.text('#server_location'), 'Paris, France');

    render({
        provider:'cloudflare', servername:'Automatic global edge', serverid:'edge',
        serverDetails:{id:'edge', baseUrl:'https://example.test/'}
    });
    target = view.run(`$('#result_server').children[0]`);
    assert.equal(target.children.length, 1);
    assert.equal(target.children[0].children[0].value, 'Automatic global edge');

    render({
        servername:'<img src=x onerror=alert(1)>', serverid:'<script>bad</script>',
        serverDetails:{baseUrl:'javascript:alert(1)'}
    });
    target = view.run(`$('#result_server').children[0]`);
    assert.equal(target.children[0].children[0].tag, 'span');
    assert.equal(target.children[0].children[0].value, '<img src=x onerror=alert(1)>');
    assert.equal(target.children[1].children[1].children[0].value, '<script>bad</script>');
    assert.equal(target.children[1].children[1].children[0].children.length, 0);

    render({});
    assert.equal(view.text('#result_server'), '\u2014');
    assert.equal(view.run(`$('#result_server').children.length`), 0);
    render({servername:'Previous target', serverid:'1'});
    view.run(`speedtestPrepareRunDetails('auto', 'auto');`);
    assert.equal(view.text('#result_server'), '\u2014');
    assert.equal(view.run(`$('#result_server').children.length`), 0);
});

test('provider-supplied client location and network details appear beside the external IP', () => {
    const view = openView();
    const render = extra => view.run(`speedtestRenderResult(Object.assign({
        provider:'librespeed', servername:'Example', download:10, upload:5, latency:3
    }, ${JSON.stringify(extra)}), 1);`);
    render({client:{
        ip:'203.0.113.8', city:'Atlanta', region:'Georgia', country:'US',
        loc:'33.7490,-84.3880', isp:'Example ISP', org:'AS64500 Example ISP',
        asn:{asn:'AS64500', name:'Example ISP'}, timezone:'America/New_York'
    }});
    assert.equal(view.text('#client'), '203.0.113.8');
    assert.equal(view.visible('#client_location_label'), true);
    assert.equal(view.text('#client_location'), 'Atlanta, Georgia, US, 33.7490, -84.3880');
    assert.equal(view.text('#client_network'), 'AS64500 Example ISP');
    assert.equal(view.text('#client_timezone'), 'America/New_York');

    render({provider:'cloudflare', client:{ip:'198.51.100.4', loc:'US', colo:'ATL'}});
    assert.equal(view.text('#client_location'), 'US');
    assert.equal(view.visible('#client_network_label'), false);
    assert.equal(view.visible('#client_timezone_label'), false);
    assert.equal(view.text('#client_network'), '');

    render({
        provider:'ookla', client:{ip:'192.0.2.15', isp:'Example ISP'},
        serverDetails:{location:'London', country:'GB'}
    });
    assert.equal(view.text('#client_network'), 'Example ISP');
    assert.equal(view.text('#server_location'), 'London, GB');
    assert.equal(view.visible('#client_location_label'), false);

    render({
        provider:'ndt7', servername:'M-Lab NDT7, Washington', location:'Washington', country:'US',
        client:{ip:'192.0.2.10'},
        serverDetails:{location:'Washington', country:'US'}
    });
    assert.equal(view.text('#server_location'), 'Washington, US');
    assert.equal(view.visible('#server_location_label'), true);
    assert.equal(view.visible('#client_location_label'), false);
    assert.equal(view.visible('#client_network_label'), false);

    render({
        provider:'ndt7', client:{latitude:0, longitude:10, locationSource:'mlab-locate',
            locationMethod:'appengine-country'},
        network:{retransmissionPercent:{download:0}}
    });
    assert.match(view.text('#client_location'), /^0, 10 .*country-level estimate/);
    assert.equal(view.text('#result_retransmission'), '0.00%');
    assert.equal(view.visible('#result_retransmission_label'), true);

    render({provider:'iperf3', client:{}, network:{}});
    for (const id of [
        'server_location', 'client_location', 'client_network', 'client_timezone',
        'result_retransmission', 'result_upload_method'
    ]) {
        assert.equal(view.visible('#' + id + '_label'), false, id);
        assert.equal(view.visible('#' + id), false, id);
        assert.equal(view.text('#' + id), '', id);
    }
});

test('client metadata handles structured ASN, formatted network descriptions, and unsafe text', () => {
    const view = openView();
    const values = view.run(`({
        nested: speedtestClientNetwork({asn:{asn:'AS64500', name:'Example ISP'}}),
        formatted: speedtestClientNetwork({
            ip:'203.0.113.8', processedString:'203.0.113.8 - Example ISP, United States'
        }),
        mismatch: speedtestClientNetwork({
            ip:'203.0.113.8', processedString:'198.51.100.1 - Different network'
        }),
        invalid: speedtestClientLocation({loc:'not a country or coordinates', latitude:'NaN', longitude:5}),
        zeros: speedtestClientLocation({latitude:0, longitude:0}),
        nestedLocation: speedtestClientLocation({location:{city:'Paris', country:'FR'}}),
        combinedLocation: speedtestClientLocation({
            city:'Paris', location:'Paris, France', loc:'48.8,2.3'
        })
    })`);
    assert.equal(values.nested, 'Example ISP / AS64500');
    assert.equal(values.formatted, 'Example ISP, United States');
    assert.equal(values.mismatch, '');
    assert.equal(values.invalid, '');
    assert.equal(values.zeros, '0, 0');
    assert.equal(values.nestedLocation, 'Paris, FR');
    assert.equal(values.combinedLocation, 'Paris, France, 48.8, 2.3');

    view.run(`speedtestRenderResult({
        provider:'librespeed', download:10, upload:5, latency:3,
        client:{city:'<img src=x onerror=alert(1)>', isp:'<script>bad</script>'}
    }, 1);`);
    assert.equal(view.text('#client_location'), '<img src=x onerror=alert(1)>');
    assert.equal(view.text('#client_network'), '<script>bad</script>');
    assert.equal(view.run(`$('#client_location').children.length`), 0);
    assert.equal(view.run(`$('#client_network').children.length`), 0);
});

test('saved results retain client metadata and show download retransmission separately', () => {
    const view = openView();
    const makeRow = details => [
        '2026-01-01T00:00:00Z', '203.0.113.8', '', 'Example', '', '100', '20', '5',
        '', 'librespeed', '', '', '', JSON.stringify(details), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow({
        client:{city:'Atlanta', country:'US', processedString:'203.0.113.8 - Example ISP, US',
            timezone:'America/New_York'},
        network:{protocol:'NDT7', retransmissionPercent:{download:0.001, upload:1.5}}
    }))});`);
    let fields = view.run(`$('#speedtest-result-fields').children[0]`);
    const valueFor = label => {
        const index = fields.findIndex(field => field.tag === 'dt' && label.test(field.value));
        return index < 0 ? undefined : fields[index + 1].children[0].value;
    };
    assert.equal(valueFor(/External IP/), '203.0.113.8');
    assert.equal(valueFor(/Client location/), 'Atlanta, US');
    assert.equal(valueFor(/ISP \/ network/), 'Example ISP, US');
    assert.equal(valueFor(/Client time zone/), 'America/New_York');
    assert.equal(valueFor(/Download TCP retransmission/), '<0.01%');
    const network = historyNetworkDetails(view).children[0];
    assert.equal(historyNetworkValue(network, /Protocol/), 'NDT7');
    assert.equal(historyNetworkValue(network, /Upload TCP retransmission/), '1.50%');
    assert.equal(historyNetworkValue(network, /Download TCP retransmission/), undefined);

    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow({client:{}, network:{}}))});`);
    fields = view.run(`$('#speedtest-result-fields').children[0]`);
    for (const label of [/Client location/, /ISP \/ network/, /Client time zone/, /Download TCP retransmission/]) {
        assert.equal(valueFor(label), undefined);
    }
});

test('history formats Ookla transfer data, duration, and result ID without duplicate loss', () => {
    const view = openView();
    const network = {
        protocol:'native-cli', packetLoss:0, downloadBytes:1234567890, downloadElapsed:8246,
        uploadBytes:0, uploadElapsed:10504, resultId:'example-result-id'
    };
    const row = [
        '2026-01-01T00:00:00Z', '', '1', 'Example', '', '100', '20', '5',
        '', 'ookla', '0', '', '', JSON.stringify({network}), '0', 'provider'
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const details = historyNetworkDetails(view);
    const facts = details.children[0];
    assert.equal(historyNetworkValue(facts, /Measurement engine/), "{{ lang._('Native CLI') }}");
    assert.equal(historyNetworkValue(facts, /Download transferred/), '1.23 GB (1,234,567,890 B)');
    assert.equal(historyNetworkValue(facts, /Download duration/), '8.246 s');
    assert.equal(historyNetworkValue(facts, /Upload transferred/), '0 B');
    assert.equal(historyNetworkValue(facts, /Upload duration/), '10.504 s');
    assert.equal(historyNetworkValue(facts, /Result ID/), 'example-result-id');
    assert.equal(historyNetworkValue(facts, /packet loss/i), undefined);
    assert.equal(details.children.length, 1);
    const raw = JSON.parse(view.text('#speedtest-result-raw'));
    assert.deepEqual(raw.details.network, network);
});

test('history formats legacy transfer counters and recovers provider packet loss', () => {
    const view = openView();
    const row = [
        '2026-01-01T00:00:00Z', '', '1', 'Example', '', '100', '20', '5',
        '', 'ookla', '', '', '', JSON.stringify({
            network:{protocol:'native-cli', bytesReceived:12500, bytesSent:500, packetLoss:0.005}
        }), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const facts = historyNetworkDetails(view).children[0];
    assert.equal(historyNetworkValue(facts, /Download transferred/), '12.5 kB (12,500 B)');
    assert.equal(historyNetworkValue(facts, /Upload transferred/), '500 B');
    assert.equal(historyNetworkValue(facts, /duration/i), undefined);
    assert.equal(historyNetworkValue(facts, /packet loss/i), undefined);
    const fields = view.run(`$('#speedtest-result-fields').children[0]`);
    const index = fields.findIndex(field => field.tag === 'dt' && /Packet loss/.test(field.value));
    assert.equal(fields[index + 1].children[0].value, '<0.01%');
});

test('history presents iperf directional metrics and retains unknown data safely', () => {
    const view = openView();
    const network = {
        protocol:'UDP', streams:1, durationSeconds:8, offeredBandwidthMbps:100,
        download:{retransmits:null, jitterMs:0, lostPercent:0},
        upload:{retransmits:0, jitterMs:3.75, lostPercent:0.1},
        customData:{
            featureEnabled:false, note:'<img src=x onerror=alert(1)>',
            '<script>bad</script>':'literal value'
        }
    };
    const row = [
        '2026-01-01T00:00:00Z', '', '1', 'Example', '', '100', '20', '5',
        '', 'iperf3', '', '', '', JSON.stringify({network}), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const details = historyNetworkDetails(view);
    const facts = details.children[0];
    assert.equal(historyNetworkValue(facts, /Protocol/), 'UDP');
    assert.equal(historyNetworkValue(facts, /Streams/), '1');
    assert.equal(historyNetworkValue(facts, /Configured duration per direction/), '8 s');
    assert.equal(historyNetworkValue(facts, /Offered bandwidth/), '100 Mbps');
    assert.equal(historyNetworkValue(facts, /Download jitter/), '0.00 ms');
    assert.equal(historyNetworkValue(facts, /Download packet loss/), '0.00%');
    assert.equal(historyNetworkValue(facts, /Upload retransmissions/), '0');
    assert.equal(historyNetworkValue(facts, /Upload jitter/), '3.75 ms');
    assert.equal(historyNetworkValue(facts, /Upload packet loss/), '0.10%');
    const extra = details.children[1];
    assert.equal(extra.tag, 'details');
    assert.match(extra.children[0].value, /Additional recorded network data/);
    assert.equal(historyNetworkValue(extra.children[1], /Custom Data \/ Feature Enabled/), "{{ lang._('No') }}");
    assert.equal(historyNetworkValue(extra.children[1], /Custom Data \/ Note/), network.customData.note);
    const note = extra.children[1].children.find(field => field.value === network.customData.note);
    assert.equal(note.children.length, 0);
    const unsafeLabel = extra.children[1].children.find(field => field.value.includes('<script>bad</script>'));
    assert.equal(unsafeLabel.tag, 'dt');
    assert.equal(unsafeLabel.children.length, 0);
    assert.deepEqual(JSON.parse(view.text('#speedtest-result-raw')).details.network, network);
});

test('LibreSpeed history formats the recorded HTTP protocol and transfer engine', () => {
    const view = openView();
    const network = {protocol:'HTTP', transferEngine:'standard-library'};
    const row = [
        '2026-01-01T00:00:00Z', '', '1', 'Example', '', '100', '20', '5',
        '', 'librespeed', '', '', '', JSON.stringify({network}), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const details = historyNetworkDetails(view);
    const facts = details.children[0];
    assert.equal(historyNetworkValue(facts, /Protocol/), 'HTTP');
    assert.match(historyNetworkValue(facts, /Transfer engine/), /Built-in HTTP client/);
    assert.equal(details.children.length, 1);
    assert.deepEqual(JSON.parse(view.text('#speedtest-result-raw')).details.network, network);
});

test('history parses Cloudflare trace fields without repeating client information', () => {
    const view = openView();
    const client = {ip:'192.0.2.10', loc:'US'};
    const network = {
        protocol:'HTTP', transferEngine:'standard-library',
        edge:{
            ip:'192.0.2.10', loc:'US', colo:'EXM', h:'speed.example.test',
            http:'http/1.1', tls:'TLSv1.3', kex:'example-kex', sni:'plaintext',
            visit_scheme:'https', warp:'off', gateway:'off', rbi:'off',
            ts:'1767225600.125', uag:'Example-Speedtest/1.0',
            fl:'example-trace', sliver:'example-slice'
        }
    };
    const row = [
        '2026-01-01T00:00:00Z', '192.0.2.10', 'edge', 'Example', '', '100', '20', '5',
        '', 'cloudflare', '', '', '', JSON.stringify({client, network}), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const details = historyNetworkDetails(view);
    const facts = details.children[0];
    assert.equal(historyNetworkValue(facts, /Protocol/), 'HTTP');
    assert.match(historyNetworkValue(facts, /Transfer engine/), /Built-in HTTP client/);
    const trace = details.children[1];
    assert.equal(trace.tag, 'section');
    assert.match(trace.children[0].value, /Cloudflare edge trace/);
    assert.match(trace.children[1].value, /separate trace request/);
    const traceFacts = trace.children[2];
    assert.equal(historyNetworkValue(traceFacts, /Data center/), 'EXM');
    assert.equal(historyNetworkValue(traceFacts, /Requested host/), 'speed.example.test');
    assert.equal(historyNetworkValue(traceFacts, /HTTP version/), 'http/1.1');
    assert.equal(historyNetworkValue(traceFacts, /TLS version/), 'TLSv1.3');
    assert.equal(historyNetworkValue(traceFacts, /TLS key exchange/), 'example-kex');
    assert.equal(historyNetworkValue(traceFacts, /SNI/), 'plaintext');
    assert.equal(historyNetworkValue(traceFacts, /Request scheme/), 'HTTPS');
    assert.match(historyNetworkValue(traceFacts, /WARP/), /Off/);
    assert.match(historyNetworkValue(traceFacts, /Cloudflare Gateway/), /Off/);
    assert.match(historyNetworkValue(traceFacts, /Browser isolation/), /Off/);
    assert.equal(historyNetworkValue(traceFacts, /Trace time/), new Date(1767225600125).toLocaleString());
    assert.equal(historyNetworkValue(traceFacts, /User agent/), 'Example-Speedtest/1.0');
    assert.equal(historyNetworkValue(traceFacts, /Client IP|Client country/), undefined);
    const extra = details.children[2].children[1];
    assert.equal(historyNetworkValue(extra, /Edge \/ Fl/), 'example-trace');
    assert.equal(historyNetworkValue(extra, /Edge \/ Sliver/), 'example-slice');
    assert.equal(historyNetworkValue(extra, /Edge \/ Ip|Edge \/ Loc/), undefined);
    assert.deepEqual(JSON.parse(view.text('#speedtest-result-raw')).details.network, network);
});

test('Cloudflare trace preserves distinct addresses and unrecognized values', () => {
    const view = openView();
    const network = {
        edge:{
            ip:'198.51.100.10', loc:'CA', ts:'not-a-timestamp', warp:'future-mode',
            gateway:'unknown', rbi:'on', sni:'<img src=x onerror=alert(1)>', kex:['unrecognized']
        }
    };
    const row = [
        '2026-01-01T00:00:00Z', '192.0.2.10', 'edge', 'Example', '', '100', '20', '5',
        '', 'cloudflare', '', '', '', JSON.stringify({
            client:{ip:'192.0.2.10', loc:'US'}, network
        }), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const details = historyNetworkDetails(view);
    const trace = details.children[0].children[2];
    assert.equal(historyNetworkValue(trace, /Client IP/), '198.51.100.10');
    assert.equal(historyNetworkValue(trace, /Client country/), 'CA');
    assert.equal(historyNetworkValue(trace, /WARP/), 'future-mode');
    assert.equal(historyNetworkValue(trace, /Cloudflare Gateway/), 'unknown');
    assert.match(historyNetworkValue(trace, /Browser isolation/), /On/);
    assert.equal(historyNetworkValue(trace, /Trace time/), undefined);
    assert.equal(historyNetworkValue(trace, /SNI/), network.edge.sni);
    const sni = trace.children.find(field => field.value === network.edge.sni);
    assert.equal(sni.children.length, 0);
    const extra = details.children[1].children[1];
    assert.equal(historyNetworkValue(extra, /Edge \/ Ts/), 'not-a-timestamp');
    assert.equal(historyNetworkValue(extra, /Edge \/ Kex \/ 0/), 'unrecognized');
    assert.deepEqual(JSON.parse(view.text('#speedtest-result-raw')).details.network, network);
});

test('history shows M-Lab measurement identifiers and clears details on the next record', () => {
    const view = openView();
    const network = {
        protocol:'NDT7 over TLS WebSocket / TCP', streams:1,
        downloadUuid:'example-download', uploadUuid:'example-upload',
        retransmissionPercent:{download:1.5, upload:null}, publication:'M-Lab CC0'
    };
    const row = [
        '2026-01-01T00:00:00Z', '', '1', 'Example', '', '100', '20', '5',
        '', 'ndt7', '', '', '', JSON.stringify({network}), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const details = historyNetworkDetails(view);
    const facts = details.children[0];
    assert.equal(historyNetworkValue(facts, /Protocol/), 'NDT7 over TLS WebSocket / TCP');
    assert.equal(historyNetworkValue(facts, /Streams/), '1');
    assert.equal(historyNetworkValue(facts, /Download measurement ID/), 'example-download');
    assert.equal(historyNetworkValue(facts, /Upload measurement ID/), 'example-upload');
    assert.equal(historyNetworkValue(facts, /Publication/), 'M-Lab CC0');
    assert.equal(historyNetworkValue(facts, /retransmission/i), undefined);
    assert.equal(details.children.length, 1);
    const fields = view.run(`$('#speedtest-result-fields').children[0]`);
    const index = fields.findIndex(field => field.tag === 'dt' && /Download TCP retransmission/.test(field.value));
    assert.equal(fields[index + 1].children[0].value, '1.50%');
    assert.deepEqual(JSON.parse(view.text('#speedtest-result-raw')).details.network, network);
    row[13] = JSON.stringify({network:{}});
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    assert.equal(historyNetworkDetails(view), null);
});

test('history handles invalid and long unknown network data without inventing measurements', () => {
    const view = openView();
    const network = {downloadBytes:-1, uploadBytes:'not a number', extra:'x'.repeat(600)};
    const row = [
        '2026-01-01T00:00:00Z', '', '1', 'Example', '', '100', '20', '5',
        '', 'ookla', '', '', '', JSON.stringify({network}), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    let details = historyNetworkDetails(view);
    const extra = details.children[0];
    assert.equal(extra.tag, 'details');
    assert.equal(historyNetworkValue(extra.children[1], /Download Bytes/), '-1');
    assert.equal(historyNetworkValue(extra.children[1], /Upload Bytes/), 'not a number');
    assert.equal(historyNetworkValue(extra.children[1], /^Extra$/).length, 501);
    assert.match(extra.children[2].value, /Raw saved data/);
    assert.deepEqual(JSON.parse(view.text('#speedtest-result-raw')).details.network, network);

    row[13] = JSON.stringify({network:['unexpected']});
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    details = historyNetworkDetails(view);
    assert.match(details.value, /Unrecognized network details/);
    assert.deepEqual(JSON.parse(view.text('#speedtest-result-raw')).details.network, ['unexpected']);
});

test('additional history fields are bounded while raw data stays complete', () => {
    const view = openView();
    const network = {extra:Object.fromEntries(Array.from({length:60}, (_, index) =>
        ['field' + index, index]))};
    const row = [
        '2026-01-01T00:00:00Z', '', '1', 'Example', '', '100', '20', '5',
        '', 'ookla', '', '', '', JSON.stringify({network}), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const extra = historyNetworkDetails(view).children[0];
    assert.equal(extra.children[1].children.length, 100);
    assert.match(extra.children[2].value, /Raw saved data/);
    assert.equal(Object.keys(JSON.parse(view.text('#speedtest-result-raw')).details.network.extra).length, 60);
});

test('NDT7 upload measurement source is displayed and reset safely', () => {
    const view = openView();
    view.run(`speedtestRenderResult({
        provider:'ndt7', download:100, upload:20, latency:3,
        network:{uploadMeasurementSource:'server-application'}
    }, 1);`);
    assert.match(view.text('#result_upload_method'), /Server application goodput/);
    assert.equal(view.visible('#result_upload_method'), true);
    const row = [
        '2026-01-01T00:00:00Z', '', 'one', 'M-Lab', '', '100', '20', '3',
        '', 'ndt7', '', '', '', JSON.stringify({
            network:{uploadMeasurementSource:'server-tcp', protocol:'NDT7'}
        }), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const fields = view.run(`$('#speedtest-result-fields').children[0]`);
    const index = fields.findIndex(field => field.tag === 'dt' && /Upload measurement/.test(field.value));
    assert.match(fields[index + 1].children[0].value, /Server TCP byte estimate/);
    view.run(`speedtestPrepareRunDetails('auto', 'auto');`);
    assert.equal(view.visible('#result_upload_method'), false);
    assert.equal(view.text('#result_upload_method'), '');
});

test('history charts align throughput and latency with their recorded dates', () => {
    const view = openView();
    const rows = [
        ['2026-01-02T00:00:00Z', '', '', '', '', '200', '40', '10'],
        ['2026-01-01T00:00:00Z', '', '', '', '', '100', '20', '5']
    ];
    view.run(`speedtestRenderHistory(${JSON.stringify(rows)});`);
    assert.equal(view.visible('#speedtest-history-chart'), true);
    assert.equal(view.visible('#speedtest-latency-history-chart'), true);
    assert.equal(view.run(`$('#opn-history-download').attrs.points.split(' ').length`), 2);
    assert.equal(view.run(`$('#opn-history-latency').attrs.points.split(' ').length`), 2);
    assert.equal(view.text('#opn-history-latency-first'), view.run(`speedtestLocalTimestamp(${JSON.stringify(rows[1][0])})`));
    assert.equal(view.text('#opn-history-latency-last'), view.run(`speedtestLocalTimestamp(${JSON.stringify(rows[0][0])})`));
    view.run(`speedtestRenderHistory([]);`);
    assert.equal(view.visible('#speedtest-history-chart'), false);
    assert.equal(view.visible('#speedtest-latency-history-chart'), false);
    assert.equal(view.text('#opn-history-latency-first'), '');
});

test('empty statistics use placeholders and failed overview loads remain visible', () => {
    const view = openView();
    const metric = {avg:0, min:0, max:0};
    view.run('speedtestStatReload(); speedtestLogReload();');
    view.respond('showstat', {samples:0, latency:metric, download:metric, upload:metric});
    assert.equal(view.text('#stat_samples'), '0');
    assert.equal(view.text('#stat_upload'), '\u2014');
    assert.match(view.text('#stat_upload_range'), /No saved measurements/);
    view.respond('showlog', {error:'History read failed'}, 'error');
    assert.equal(view.text('#speedtest-chart-error'), 'History read failed');
    assert.equal(view.visible('#speedtest-chart-error'), true);
    view.run('speedtestStatReload();');
    view.respond('showstat', {error:'Statistics unavailable'}, 'error');
    assert.equal(view.visible('#speedtest-stat-error'), true);
    assert.equal(view.text('#stat_upload'), '\u2014');
});

test('measurements search all saved fields, filter providers, paginate, and keep column choices', () => {
    const view = openView();
    const rows = Array.from({length: 105}, (_, index) => [
        '2026-01-01T00:00:00Z', '', String(index), `Target ${index}`, '', '100', '20', '5',
        '', index % 2 ? 'ookla' : 'ndt7', index === 104 ? '' : '1.5', '', '',
        JSON.stringify({network:{diagnostic:index === 104 ? 'unique-diagnostic' : 'ordinary'}}), '', ''
    ]);
    view.run(`speedtestResults = ${JSON.stringify(rows)};
        speedtestUpdateResultsProviders();
        speedtestRenderResults('');`);
    assert.equal(view.run(`$('#speedtest-results-body').children.length`), 50);
    assert.match(view.text('#speedtest-results-count'), /1 to 50 of 105/);
    assert.equal(view.run(`$('#speedtest-results-previous').prop('disabled')`), true);
    assert.equal(view.run(`$('#speedtest-results-next').prop('disabled')`), false);

    view.run(`speedtestResultsPage = 2; speedtestRenderResults('');`);
    assert.equal(view.run(`$('#speedtest-results-body').children.length`), 5);
    assert.match(view.text('#speedtest-results-count'), /101 to 105 of 105/);
    assert.equal(view.run(`$('#speedtest-results-next').prop('disabled')`), true);
    view.run(`speedtestSetResultsColumn('upload', false);
        speedtestResultsPage = 0;
        speedtestRenderResults('unique-diagnostic');`);
    assert.equal(view.run(`$('#speedtest-results-body').children.length`), 1);
    assert.equal(view.run(`$('#speedtest-results-body').children[0].children[5].visible`), false);
    assert.equal(view.run(`$('#speedtest-results-body').children[0].children[7].value`), '\u2014');
    view.run(`$('#speedtest-results-provider').val('ookla'); speedtestRenderResults('unique-diagnostic');`);
    assert.equal(view.run(`$('#speedtest-results-body').children.length`), 0);
    assert.match(view.text('#speedtest-results-empty'), /match the current filters/);
});

test('raw saved measurement data is preserved as text, including malformed legacy details', () => {
    const view = openView();
    const malicious = '<img src=x onerror=alert(1)>';
    const row = [
        '2026-01-01T00:00:00Z', '203.0.113.8', 'one', 'Example', '', '100', '20', '5',
        '', 'ndt7', '', '', '', JSON.stringify({warnings:[malicious]}), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const raw = JSON.parse(view.text('#speedtest-result-raw'));
    assert.deepEqual(raw.details.warnings, [malicious]);
    assert.equal(view.run(`$('#speedtest-result-raw').children.length`), 0);
    row[13] = '{not-valid-json';
    const legacy = JSON.parse(view.run(`speedtestRawResult(${JSON.stringify(row)})`));
    assert.equal(legacy.details, '{not-valid-json');
    view.run(`speedtestShowResultDetail(${JSON.stringify(row)});`);
    const fields = view.run(`$('#speedtest-result-fields').children[0]`);
    const index = fields.findIndex(field => field.tag === 'dt' && /Saved details/.test(field.value));
    assert.match(fields[index + 1].children[0].value, /Could not decode saved details/);
});

test('failed and stale history reloads do not erase or replace saved measurements', () => {
    const view = openView();
    const row = ['2026-01-01T00:00:00Z', '', 'one', 'Example', '', '100', '20', '5',
        '', 'ndt7', '', '', '', '{}', '', ''];
    const endpoint = '/api/speedtest/service/results/5000';
    view.run(`speedtestResults = [${JSON.stringify(row)}]; speedtestResultsReload();`);
    view.request(endpoint).callback({error:'History unavailable'}, 'error');
    assert.equal(view.run('speedtestResults.length'), 1);
    assert.equal(view.text('#speedtest-results-error'), 'History unavailable');
    assert.equal(view.visible('#speedtest-results-error'), true);
    view.run('speedtestResultsReload(); speedtestResultsReload();');
    const requests = view.requestsFor(endpoint);
    requests.at(-1).callback([row], 'success');
    requests.at(-2).callback([], 'success');
    assert.equal(view.run('speedtestResults.length'), 1);
    assert.equal(view.visible('#speedtest-results-error'), false);
});

test('clearing history preserves errors and ignores stale in-flight reloads', () => {
    const view = openView();
    const row = ['2026-01-01T00:00:00Z', '', 'one', 'Example', '', '100', '20', '5',
        '', 'ndt7', '', '', '', '{}', '', ''];
    const resultsEndpoint = '/api/speedtest/service/results/5000';
    const clearEndpoint = '/api/speedtest/service/deletelog';
    view.run(`speedtestResults = [${JSON.stringify(row)}]; speedtestClearHistory();`);
    view.request(clearEndpoint).callback({error:'Clear failed'}, 'error');
    assert.equal(view.run('speedtestResults.length'), 1);
    assert.equal(view.text('#speedtest-results-error'), 'Clear failed');
    assert.equal(view.run(`$('#deletelogAct').prop('disabled')`), false);

    view.run('speedtestClearHistory(); speedtestResultsReload();');
    const pendingResults = view.request(resultsEndpoint);
    view.request(clearEndpoint).callback({status:'ok'}, 'success');
    pendingResults.callback([row], 'success');
    assert.equal(view.run('speedtestResults.length'), 0);
    assert.equal(view.visible('#speedtest-results-error'), false);
});

test('measurement routes display labeled fields safely and clear unavailable details', () => {
    const view = openView();
    const route = {
        interface:'<img src=x onerror=alert(1)>',
        localAddress:'2001:db8::23',
        gateway:'fe80::1%em0',
        destination:'2001:db8::80',
        family:'IPv6'
    };
    const render = extra => view.run(`speedtestRenderResult(Object.assign({
        provider:'ndt7', servername:'Example', download:10, upload:5, latency:3
    }, ${JSON.stringify(extra)}), 1);`);
    render({network:{route}});
    let details = view.run(`$('#result_route').children[0]`);
    assert.equal(details.tag, 'dl');
    assert.deepEqual(details.children.map(field => field.tag),
        ['dt', 'dd', 'dt', 'dd', 'dt', 'dd', 'dt', 'dd', 'dt', 'dd']);
    assert.deepEqual(details.children.filter(field => field.tag === 'dd').map(field => field.value),
        [route.interface, route.localAddress, route.gateway, route.destination, route.family]);
    assert.equal(details.children[1].children.length, 0);

    render({network:{route:{}}, selection:{route:{interface:'igb1', destination:'192.0.2.9'}}});
    details = view.run(`$('#result_route').children[0]`);
    assert.deepEqual(details.children.filter(field => field.tag === 'dd').map(field => field.value),
        ['igb1', '192.0.2.9']);

    render({network:{}});
    assert.match(view.text('#result_route'), /Route details unavailable/);
    assert.equal(view.run(`$('#result_route').children.length`), 0);
    render({network:{route}});
    view.run(`speedtestPrepareRunDetails('auto', 'auto');`);
    assert.equal(view.text('#result_route'), '\u2014');
    assert.equal(view.run(`$('#result_route').children.length`), 0);
});

test('measurement warnings remain separate, ordered, and safely rendered as text', () => {
    const view = openView();
    const warnings = [
        'NDT7 uses one TCP stream and may under-measure multi-gigabit links.',
        'M-Lab publishes NDT7 measurement results and the client IP under CC0.',
        'Transfer warning: <img src=x onerror=alert(1)> & details\n' + 'x'.repeat(240)
    ];
    view.run(`speedtestRenderResult({
        provider:'ndt7', servername:'Example', download:10, upload:5, latency:3,
        warnings:${JSON.stringify(warnings)}
    }, 1);`);
    const list = view.run(`$('#result_warnings').children[0]`);
    assert.equal(view.visible('#result_warnings_row'), true);
    assert.equal(view.visible('#result_warnings'), true);
    assert.equal(list.tag, 'ul');
    assert.deepEqual(list.children.map(item => item.tag), ['li', 'li', 'li']);
    assert.deepEqual(list.children.map(item => item.value), warnings);
    assert.equal(list.children[2].children.length, 0);
});

test('measurement warnings clear for empty results and when a new run starts', () => {
    const view = openView();
    const render = warnings => view.run(`speedtestRenderResult({
        provider:'ndt7', servername:'Example', download:10, upload:5, latency:3,
        warnings:${JSON.stringify(warnings)}
    }, 1);`);
    render(['First warning']);
    for (const empty of [[], null, '', ['  ', '\n']]) {
        render(empty);
        assert.equal(view.visible('#result_warnings_row'), false);
        assert.equal(view.visible('#result_warnings'), false);
        assert.equal(view.run(`$('#result_warnings').children.length`), 0);
    }
    render('A single warning');
    assert.equal(view.run(`$('#result_warnings').children[0].children[0].value`), 'A single warning');
    view.run(`speedtestPrepareRunDetails('auto', 'auto');`);
    assert.equal(view.visible('#result_warnings_row'), false);
    assert.equal(view.visible('#result_warnings'), false);
    assert.equal(view.run(`$('#result_warnings').children.length`), 0);
});

test('a new run clears prior result, chart, and share-link data', () => {
    const view = openView();
    setReadyTargets(view, [{id:'ookla', enabled:true, available:true}], [
        {provider:'ookla', serverId:'123', enabled:true, available:true}
    ]);
    view.run(`speedtestRenderResult({
            provider:'ookla', servername:'Old target', clientip:'192.0.2.1',
            download:10, upload:5, latency:3, link:'https://example.test/result/1',
            samples:[{direction:'download', time:1, mbps:10}]
        }, 1);
        speedtestRun('auto', 'auto');`);
    assert.equal(view.text('#result_provider'), '\u2014');
    assert.equal(view.text('#result_server'), '\u2014');
    assert.equal(view.text('#client'), '\u2014');
    assert.equal(view.run(`$('#opn-live-download').attrs.points`), '');
    assert.equal(view.visible('#result_link_label'), false);
    assert.equal(view.run(`$('#result').children.length`), 0);
    assert.equal(view.run(`$('#speedtest-run-details').prop('open')`), true);
});

test('history hides missing or unsafe share links and links valid ones', () => {
    const view = openView();
    const makeRow = link => [
        '2026-01-01T00:00:00Z', '', '', '', '', '100', '20', '5',
        link, 'ookla', '', '', '', '{}', '', ''
    ];
    for (const value of ['', '-', 'javascript:alert(1)']) {
        view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow(value))});`);
        const fields = view.run(`$('#speedtest-result-fields').children[0]`);
        assert.ok(!fields.some(field => field.tag === 'dt' && /Shareable result/.test(field.value)), value);
    }
    const share = 'https://example.test/result/1?view=full';
    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow(share))});`);
    const fields = view.run(`$('#speedtest-result-fields').children[0]`);
    const index = fields.findIndex(field => field.tag === 'dt' && /Shareable result/.test(field.value));
    assert.ok(index >= 0);
    assert.equal(fields[index + 1].children[0].attrs.href, share);
});

test('history displays each saved warning and removes it when another result has none', () => {
    const view = openView();
    const makeRow = warnings => [
        '2026-01-01T00:00:00Z', '', '', '', '', '100', '20', '5',
        '', 'ndt7', '', '', '', JSON.stringify({warnings}), '', ''
    ];
    const warnings = ['First warning', 'Second <warning>\nwith details'];
    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow(warnings))});`);
    let fields = view.run(`$('#speedtest-result-fields').children[0]`);
    let index = fields.findIndex(field => field.tag === 'dt' && /Warnings/.test(field.value));
    assert.ok(index >= 0);
    const list = fields[index + 1].children[0];
    assert.equal(list.tag, 'ul');
    assert.deepEqual(list.children.map(item => item.value), warnings);
    assert.equal(list.children[1].children.length, 0);

    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow([]))});`);
    fields = view.run(`$('#speedtest-result-fields').children[0]`);
    index = fields.findIndex(field => field.tag === 'dt' && /Warnings/.test(field.value));
    assert.equal(index, -1);

    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow('Legacy warning'))});`);
    fields = view.run(`$('#speedtest-result-fields').children[0]`);
    index = fields.findIndex(field => field.tag === 'dt' && /Warnings/.test(field.value));
    assert.equal(fields[index + 1].children[0].children[0].value, 'Legacy warning');
});

test('history keeps the selected target name, metadata, and recorded endpoint', () => {
    const view = openView();
    const makeRow = details => [
        '2026-01-01T00:00:00Z', '', '123', 'Example ISP, New York', 'US', '100', '20', '5',
        '', 'ookla', '', '', '', JSON.stringify(details), '', ''
    ];
    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow({
        server:{id:123, name:'New York', location:'New York', country:'US', baseUrl:'https://example.test/'},
        selection:{provider:'ookla', serverId:'123'}
    }))});`);
    let fields = view.run(`$('#speedtest-result-fields').children[0]`);
    let index = fields.findIndex(field => field.tag === 'dt' && /Selected target/.test(field.value));
    const target = fields[index + 1].children[0];
    assert.equal(target.children[0].children[0].value, 'Example ISP');
    assert.equal(target.children[0].children[0].attrs.href, 'https://example.test/');
    assert.equal(target.children[1].children[1].children[0].value, '123');
    const locationIndex = fields.findIndex(field => field.tag === 'dt' && /Test server location/.test(field.value));
    assert.equal(fields[locationIndex + 1].children[0].value, 'New York, US');
    const endpointIndex = fields.findIndex(field => field.tag === 'dt' && /Endpoint/.test(field.value));
    assert.equal(fields[endpointIndex + 1].children[0].attrs.href, 'https://example.test/');

    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow({
        server:{name:'Different reported server'}
    }))});`);
    fields = view.run(`$('#speedtest-result-fields').children[0]`);
    index = fields.findIndex(field => field.tag === 'dt' && /Selected target/.test(field.value));
    const metadata = fields[index + 1].children[0].children[1].children;
    assert.ok(metadata.some(field => field.tag === 'dd' &&
        field.children[0].value === 'Different reported server'));

    const noName = makeRow({server:{name:'Legacy server'}});
    noName[3] = '';
    view.run(`speedtestShowResultDetail(${JSON.stringify(noName)});`);
    fields = view.run(`$('#speedtest-result-fields').children[0]`);
    index = fields.findIndex(field => field.tag === 'dt' && /Selected target/.test(field.value));
    assert.equal(fields[index + 1].children[0].children[0].children[0].value, 'Legacy server');

    const empty = makeRow({});
    empty[2] = empty[3] = empty[4] = '';
    view.run(`speedtestShowResultDetail(${JSON.stringify(empty)});`);
    fields = view.run(`$('#speedtest-result-fields').children[0]`);
    index = fields.findIndex(field => field.tag === 'dt' && /Selected target/.test(field.value));
    assert.equal(fields[index + 1].value, '\u2014');
    assert.equal(fields[index + 1].children.length, 0);
});

test('history formats recorded routes without duplicating them in network details', () => {
    const view = openView();
    const makeRow = details => [
        '2026-01-01T00:00:00Z', '', '', '', '', '100', '20', '5',
        '', 'librespeed', '', '', '', JSON.stringify(details), '', ''
    ];
    const route = {
        interface:'ix0', localAddress:'192.0.2.50', gateway:'192.0.2.1',
        destination:'198.51.100.20', family:'IPv4', lookup:'additional detail'
    };
    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow({
        network:{protocol:'HTTP', route}
    }))});`);
    let fields = view.run(`$('#speedtest-result-fields').children[0]`);
    let routeIndex = fields.findIndex(field => field.tag === 'dt' && /Measurement route/.test(field.value));
    const routeDetails = fields[routeIndex + 1].children[0];
    assert.equal(routeDetails.tag, 'dl');
    assert.deepEqual(routeDetails.children.filter(field => field.tag === 'dd').map(field => field.value),
        [route.interface, route.localAddress, route.gateway, route.destination, route.family]);
    const networkIndex = fields.findIndex(field => field.tag === 'dt' && /Network details/.test(field.value));
    const network = fields[networkIndex + 1].children[0];
    assert.equal(historyNetworkValue(network.children[0], /Protocol/), 'HTTP');
    const extra = network.children[1].children[1];
    assert.equal(historyNetworkValue(extra, /Route \/ Lookup/), 'additional detail');
    assert.equal(historyNetworkValue(extra, /interface|local address|gateway|destination|family/i), undefined);

    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow({
        network:{route:{}}, selection:{route:{destination:'198.51.100.21'}}
    }))});`);
    fields = view.run(`$('#speedtest-result-fields').children[0]`);
    routeIndex = fields.findIndex(field => field.tag === 'dt' && /Measurement route/.test(field.value));
    assert.equal(fields[routeIndex + 1].children[0].children[1].value, '198.51.100.21');
    assert.ok(!fields.some(field => field.tag === 'dt' && /Network details/.test(field.value)));

    view.run(`speedtestShowResultDetail(${JSON.stringify(makeRow({}))});`);
    fields = view.run(`$('#speedtest-result-fields').children[0]`);
    routeIndex = fields.findIndex(field => field.tag === 'dt' && /Measurement route/.test(field.value));
    assert.match(fields[routeIndex + 1].value, /Route details unavailable/);
    assert.equal(fields[routeIndex + 1].children.length, 0);
});

test('reduced motion presents the latest reading without scheduling an animation', () => {
    const view = openView(true);
    view.run(`speedtestSetGauge('latency', 8, true);
        speedtestSetGauge('latency', 16, true);`);
    assert.equal(view.text('#latency'), '16.00');
    assert.equal(view.frames.size, 0);
});

test('stored UTC timestamps render in browser-local time without breaking invalid input', () => {
    const view = openView();
    const result = view.run(`({
        valid: speedtestLocalTimestamp('2026-11-30T20:00:00+00:00'),
        invalid: speedtestLocalTimestamp('not a timestamp')
    })`);
    assert.notEqual(result.valid, '2026-11-30T20:00:00+00:00');
    assert.equal(result.invalid, 'not a timestamp');
});

test('traffic shaper history renders changed and unchanged pipe rates', () => {
    const view = openView();
    const result = view.run(`[
        speedtestShaperFormatPipe({
            'download before (Mbit/s)':'100',
            'download after (Mbit/s)':'90',
            download:'lowered'
        }, 'download'),
        speedtestShaperFormatPipe({
            'upload before (Mbit/s)':'0.75',
            'upload after (Mbit/s)':'0.75',
            upload:'kept'
        }, 'upload')
    ]`);
    assert.deepEqual(Array.from(result), [
        '100 \u2192 90 Mbit/s (lowered)',
        '0.75 Mbit/s (kept)'
    ]);
});

test('Adaptive history from before sample capture does not draw a trace', () => {
    const view = openView();
    const result = view.run(`speedtestProbePlot({provider: 'librespeed', latency: 21.3}, []);`);
    assert.equal(result, null);
});

test('the latency chart plots the selected target and one recorded comparison', () => {
    const view = openView();
    const plot = view.run(`speedtestProbePlot(
        {provider:'librespeed', latencySamples:[20, 40, 20]},
        [
            {provider:'cloudflare', latencySamples:null},
            {provider:'ookla', latencySamples:[40]}
        ]
    );`);
    const [line] = plot.children[1].children.filter(element => element.tag === 'polyline');
    const [point] = plot.children[1].children.filter(element => element.tag === 'circle');
    const coordinates = line.attrs.points.split(' ').map(value => value.split(',').map(Number));
    assert.equal(coordinates.length, 3);
    assert.equal(coordinates[0][1], coordinates[2][1]);
    assert.ok(coordinates[1][1] < coordinates[0][1]);
    assert.equal(point.attrs.cy, coordinates[1][1]);
});

test('target checks are grouped by provider and sorted by name without changing the rank order', () => {
    const view = openView();
    const result = view.run(`
        speedtestProviders = [
            {id:'ookla', label:'Speedtest.net', website:'https://www.speedtest.net/'},
            {id:'cloudflare', label:'Cloudflare', website:'https://speed.cloudflare.com/'}
        ];
        const checks = [
            {provider:'ookla', server:'Zionsville', serverId:'123', selectionScore:0.1},
            {provider:'cloudflare', server:'Automatic edge', serverUrl:'https://speed.cloudflare.com'},
            {provider:'ookla', server:'Atlanta', serverId:'456', error:'HTTP timeout'}
        ];
        const groups = speedtestProbeGroups(checks, checks[0], true);
        ({groups, firstRanked:checks[0].server});
    `);
    const [cloudflare, ookla] = result.groups.children;
    const [provider, list] = cloudflare.children;
    assert.equal(provider.children[0].attrs.href, 'https://speed.cloudflare.com/');
    assert.equal(list.tag, 'ul');
    const targetLink = list.children[0].children[0].children[0].children[0];
    assert.equal(targetLink.attrs.href, 'https://speed.cloudflare.com/');
    assert.equal(targetLink.attrs.rel, 'noopener noreferrer');
    assert.deepEqual(
        ookla.children[1].children.map(item => item.children[0].children[0].children[0].value),
        ['Atlanta', 'Zionsville']
    );
    assert.equal(ookla.children[1].children[0].children[0].children[0].children[0].tag, 'span');
    assert.match(ookla.children[1].children[0].children[1].children[1].value, /HTTP timeout/);
    assert.equal(result.firstRanked, 'Zionsville');
});

test('target checks separate endpoints, measurements, errors, and unavailable data', () => {
    const view = openView();
    const groups = view.run(`
        speedtestProviders = [{id:'ndt7', label:'M-Lab NDT7', website:'https://measurement.example.test/'}];
        const checks = [
            {provider:'ndt7', server:'M-Lab NDT7', serverId:'one',
                serverEndpoint:'https://one.example.test/', latency:5.26, jitter:70.64, sampleCount:3,
                selectionScore:0.1234, selectionFactors:{historyRuns:2, historyThroughputMbps:123.45}},
            {provider:'ndt7', server:'M-Lab NDT7, Chicago', serverId:'two',
                serverEndpoint:'host.example.test:5201', error:'<b>timeout</b>\\nretry'},
            {provider:'ndt7', server:'M-Lab NDT7, Columbus', serverId:'three',
                serverEndpoint:'https://three.example.test/', latency:null, jitter:-1, sampleCount:0}
        ];
        speedtestProbeGroups(checks, checks[0], true);
    `);
    const [used, failed, empty] = groups.children[0].children[1].children;
    assert.match(used.children[0].children[0].children[0].value, /Target/);
    assert.match(used.children[0].children[1].value, /Used/);
    assert.match(used.children[2].children[0].value, /Endpoint/);
    assert.equal(used.children[2].children[1].value, 'https://one.example.test/');
    const metrics = used.children[1].children;
    assert.deepEqual(metrics.map(metric => metric.children[1].value), [
        '5.26 ms', '70.64 ms', '3', '123.45 Mbps (2 {{ lang._(\'runs\') }})', '0.1234'
    ]);
    assert.match(metrics[3].children[0].value, /Recent throughput \(composite\)/);
    assert.equal(failed.children[0].children[0].children[0].value, 'Chicago');
    assert.equal(failed.children[2].children[1].value, 'host.example.test:5201');
    assert.equal(failed.children[1].children[1].value, '<b>timeout</b>\nretry');
    assert.equal(failed.children[1].children[1].children.length, 0);
    assert.match(empty.children[1].value, /No probe measurements available/);
});

test('adaptive evidence distinguishes download, upload, and historical source', () => {
    const view = openView();
    const result = view.run(`
        const probe = {
            provider:'ndt7', server:'M-Lab', serverId:'one', latency:5, jitter:1,
            sampleCount:3, selectionScore:0.2,
            selectionFactors:{
                historyRuns:2, historyDownloadMbps:1800, historyDownloadRuns:2,
                historyUploadMbps:15.2, historyUploadRuns:2, historySource:'provider',
                weights:{latency:0.6, jitter:0.15, history:0.25}
            }
        };
        const groups = speedtestProbeGroups([probe], probe, true);
        speedtestRenderSelectionEvidence('#speedtest-run-evidence', {
            mode:'adaptive', provider:'ndt7', serverId:'one', probes:[probe]
        });
        ({groups, evidence:$('#speedtest-run-evidence').children});
    `);
    const metrics = result.groups.children[0].children[1].children[0].children[1].children;
    assert.ok(metrics.some(metric => /Recent download/.test(metric.children[0].value) &&
        /1800.00 Mbps/.test(metric.children[1].value)));
    assert.ok(metrics.some(metric => /Recent upload/.test(metric.children[0].value) &&
        /15.20 Mbps/.test(metric.children[1].value)));
    assert.ok(metrics.some(metric => /History source/.test(metric.children[0].value) &&
        /Provider history/.test(metric.children[1].value)));
    assert.ok(result.evidence.some(node => /12\.5%.*recent upload/.test(node.value)));
    assert.ok(result.evidence.some(node => /missing history is not penalized/.test(node.value)));
});

test('provider and target summaries remove repetition but preserve distinct names and links', () => {
    const view = openView();
    const labels = view.run(`[
        speedtestProviderTargetSummary('M-Lab NDT7', 'M-Lab NDT7'),
        speedtestProviderTargetSummary('M-Lab NDT7', 'M-Lab NDT7, Chicago'),
        speedtestProviderTargetSummary('Cloudflare', 'CloudflareNet'),
        speedtestProviderTargetSummary('Cloudflare', 'London')
    ]`);
    assert.deepEqual(Array.from(labels), [
        'M-Lab NDT7', 'M-Lab NDT7, Chicago',
        'Cloudflare \u2014 CloudflareNet', 'Cloudflare \u2014 London'
    ]);
    view.run(`
        speedtestProviders = [{id:'ndt7', label:'M-Lab NDT7', website:'https://provider.example.test/'}];
        speedtestRenderLiveDetails({phase:'measuring-download', provider:'ndt7', target:'M-Lab NDT7'});
    `);
    assert.equal(view.text('#speedtest-run-summary'), 'M-Lab NDT7');
    view.run(`speedtestRenderResult({
        provider:'ndt7', providerLabel:'M-Lab NDT7', servername:'M-Lab NDT7',
        download:10, upload:5, latency:3,
        selection:{provider:'ndt7', server:'M-Lab NDT7', serverId:'one',
            probes:[{provider:'ndt7', server:'M-Lab NDT7', serverId:'one',
                serverUrl:'https://target.example.test/', latency:3, sampleCount:1}]}
    }, 1);`);
    assert.equal(view.text('#speedtest-run-summary'), 'M-Lab NDT7');
    let used = view.run(`$('#speedtest-run-evidence').children[1]`);
    assert.equal(used.children.length, 2);
    assert.equal(used.children[1].value, 'M-Lab NDT7');
    assert.equal(used.children[1].attrs.href, 'https://target.example.test/');

    view.run(`speedtestRenderSelectionEvidence('#speedtest-run-evidence', {
        provider:'ndt7', server:'Another target', serverId:'two',
        probes:[{provider:'ndt7', server:'Another target', serverId:'two'}]
    });`);
    used = view.run(`$('#speedtest-run-evidence').children[1]`);
    assert.equal(used.children[1].value, 'M-Lab NDT7');
    assert.equal(used.children[2], ' \u2014 ');
    assert.equal(used.children[3].value, 'Another target');
});

test('target checks identify endpoints supplied only by the current catalog', () => {
    const view = openView();
    const groups = view.run(`
        speedtestProviders = [{id:'ookla', label:'Speedtest.net'}];
        speedtestServers = [
            {provider:'ookla', uuid:'one', serverId:'1', selectionName:'Example',
                host:'current.example.test', port:8080},
            {provider:'ookla', uuid:'two', serverId:'2', selectionName:'Recorded',
                baseUrl:'https://current.example.test/'}
        ];
        const checks = [
            {provider:'ookla', server:'Example', serverId:'1', serverUuid:'one'},
            {provider:'ookla', server:'Recorded', serverId:'2', serverUuid:'two',
                serverUrl:'https://recorded.example.test/'}
        ];
        speedtestProbeGroups(checks, null, false);
    `);
    const [current, recorded] = groups.children[0].children[1].children;
    const currentEndpoint = current.children[2].children[1];
    assert.equal(currentEndpoint.value, 'current.example.test:8080');
    assert.match(currentEndpoint.children[1].value, /current catalog/);
    const recordedEndpoint = recorded.children[2].children[1];
    assert.equal(recordedEndpoint.value, 'https://recorded.example.test/');
    assert.equal(recordedEndpoint.children.length, 0);
});

test('archive links prefer the recorded endpoint and reject unsafe destinations', () => {
    const view = openView();
    const result = view.run(`
        speedtestServers = [{
            provider:'librespeed', uuid:'one', serverId:'14', selectionName:'Example',
            baseUrl:'https://current.example.test/backend'
        }];
        const saved = {provider:'librespeed', serverUuid:'one', serverId:'14', server:'Example'};
        ({
            original: speedtestTargetLink({...saved, serverUrl:'https://original.example.test/backend'}),
            current: speedtestTargetLink(saved),
            mismatch: speedtestTargetLink({...saved, serverUuid:'other'}).url,
            rejected: [
                'javascript:alert(1)', 'https://user:pass@example.test/',
                'https://example.test/?access_token=token', '//example.test/', 'speed.example.test:8080'
            ].map(speedtestWebUrl)
        });
    `);
    assert.equal(result.original.url, 'https://original.example.test/backend');
    assert.equal(result.original.current, false);
    assert.equal(result.current.url, 'https://current.example.test/backend');
    assert.equal(result.current.current, true);
    assert.equal(result.mismatch, '');
    assert.ok(Array.from(result.rejected).every(value => value === ''));
});

test('native provider endpoints remain visible when they are not web URLs', () => {
    const view = openView();
    const result = view.run(`({
        recorded: speedtestRecordedTargetEndpoint({
            provider:'ookla',
            serverId:'63762',
            serverEndpoint:'speedtest.example.test:8080'
        }),
        measured: speedtestRecordedTargetEndpoint({}, {
            host:'2001:db8::10',
            port:5201
        })
    })`);
    assert.equal(result.recorded, 'speedtest.example.test:8080');
    assert.equal(result.measured, '[2001:db8::10]:5201');
});

test('provider acknowledgement blocks enabling until the operator agrees', () => {
    const view = openView();
    view.run(`
        speedtestConsentDeclined = false;
        speedtestProviderChange(
            {
                id: 'ookla',
                label: 'Speedtest.net (Ookla)',
                enabled: false,
                requiresConsent: true,
                consented: false,
                profile: {
                    terms: 'https://www.speedtest.net/about/eula',
                    privacy: 'https://www.speedtest.net/about/privacy',
                    data: 'Ookla receives the measurement data and public IP.',
                    license: 'Personal-use EULA'
                }
            },
            true,
            {onDisagree: function() { speedtestConsentDeclined = true; }}
        );
    `);
    assert.equal(view.dialogCount(), 1);
    assert.match(view.dialog().title, /Required agreement/);
    assert.equal(view.dialog().cssClass, 'opn-provider-consent-dialog');
    assert.equal(view.dialog().message.children.length >= 4, true);
    assert.match(view.dialog().message.children[0].value, /prohibits use on routers/);
    const guide = view.dialog().message.children
        .flatMap((node) => node.children || [])
        .find((node) => node.attrs?.href?.includes('/README.md#'));
    assert.equal(new URL(guide.attrs.href).hash, '#speedtestnet-ookla');
    view.dialog().buttons[0].action({close() {}});
    assert.equal(view.run('speedtestConsentDeclined'), true);
    assert.equal(
        view.request('/api/speedtest/settings/toggle_provider/ookla/1'),
        undefined
    );

    view.run(`
        speedtestProviderChange(
            {
                id: 'ookla',
                label: 'Speedtest.net (Ookla)',
                enabled: false,
                requiresConsent: true,
                consented: false,
                profile: {
                    terms: 'https://www.speedtest.net/about/eula',
                    privacy: 'https://www.speedtest.net/about/privacy'
                }
            },
            true
        );
    `);
    view.dialog().buttons[1].action({close() {}});
    const request = view.request('/api/speedtest/settings/toggle_provider/ookla/1');
    assert.ok(request);
    assert.equal(request.data.acceptConsent, '1');
});

test('provider disclosure excludes unsafe reference links', () => {
    const view = openView();
    view.run(`speedtestProviderConsentDialog({
        id:'cloudflare', label:'Cloudflare',
        profile:{website:'https://example.test/', terms:'javascript:alert(1)'}
    });`);
    const links = view.dialog().message.children.flatMap(node => node.children || []);
    assert.ok(links.some(link => link.attrs?.href === 'https://example.test/'));
    assert.ok(!links.some(link => String(link.attrs?.href || '').startsWith('javascript:')));
});

test('provider and run feedback colors maintain readable contrast', () => {
    const styles = template.match(/<style>([\s\S]*?)<\/style>/)[1];
    function color(selector, property) {
        const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const rule = styles.match(new RegExp(escaped + '\\s*\\{([^}]*)\\}'));
        assert.ok(rule, `Missing style for ${selector}`);
        const value = rule[1].match(new RegExp(
            '(?:^|;)\\s*' + property + '\\s*:\\s*(#[0-9a-f]{3,6})', 'i'
        ));
        assert.ok(value, `Missing ${property} for ${selector}`);
        const hex = value[1].slice(1);
        const expanded = hex.length === 3 ? [...hex].map(char => char + char).join('') : hex;
        return [0, 2, 4].map(index => parseInt(expanded.slice(index, index + 2), 16) / 255);
    }
    function contrast(first, second) {
        const luminance = (rgb) => rgb.map(value =>
            value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
        ).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
        const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
        return (values[0] + 0.05) / (values[1] + 0.05);
    }
    const title = '.bootstrap-dialog.opn-provider-consent-dialog .bootstrap-dialog-title';
    const header = '.bootstrap-dialog.opn-provider-consent-dialog .modal-header';
    const warning = '.opn-provider-consent .alert-warning';
    const button = '.bootstrap-dialog.opn-provider-consent-dialog .modal-footer .btn-primary';
    const pairs = [
        [color(title, 'color'), color(header, 'background-color')],
        [color(warning, 'color'), color(warning, 'background-color')],
        [color(button, 'color'), color(button, 'background-color')],
        [color(button + ':active', 'color'), color(button + ':active', 'background-color')],
        [color('#speedtest-error.alert-danger', 'color'), color('#speedtest-error.alert-danger', 'background-color')]
    ];
    for (const kind of ['info', 'success', 'warning', 'danger']) {
        const selector = '.opn-provider-feedback.alert-' + kind;
        pairs.push([color(selector, 'color'), color(selector, 'background-color')]);
    }
    pairs.forEach(([foreground, background]) => assert.ok(contrast(foreground, background) >= 4.5));
});

test('every provider requires a new disclosure when re-enabled', () => {
    for (const id of ['cloudflare', 'librespeed', 'ookla', 'ndt7', 'iperf3']) {
        const view = openView();
        view.run(`
            const control = $('[id="speedtest.${id}Enabled"]').prop('checked', true);
            const provider = {
                id: '${id}', label: '${id}', enabled: false,
                requiresConsent: ${['ookla', 'ndt7'].includes(id)}, consented: true, profile: {}
            };
            speedtestProviderChange(provider, true, {control});
        `);
        assert.equal(view.dialogCount(), 1, id);
        assert.equal(view.request(`/api/speedtest/settings/toggle_provider/${id}/1`), undefined);
        view.dialog().buttons[0].action({close() {}});
        assert.equal(view.run(`$('[id="speedtest.${id}Enabled"]').prop('checked')`), false);

        view.run(`speedtestProviderChange(provider, true, {control});`);
        view.dialog().buttons[1].action({close() {}});
        assert.equal(
            view.request(`/api/speedtest/settings/toggle_provider/${id}/1`).data.acceptConsent,
            '1'
        );
    }
});

test('About lists clients and capabilities without a status column', () => {
    const view = openView();
    view.run(`speedtestProviderLoadState = 'ready'; speedtestProviders = [
        {id:'cloudflare', enabled:true, available:true, activeServers:1},
        {id:'ookla', enabled:false, available:true, activeServers:0},
        {id:'iperf3', enabled:true, available:true, activeServers:0}
    ];`);
    view.run('speedtestAboutReload();');
    view.respond('about', {
        package: {
            product_version: '1.0_56',
            product_hash: 'abc123',
            product_abi: '26.7',
            product_arch: 'amd64'
        },
        runtime: {architecture: 'amd64'},
        dependencies: [
            {name: 'Python standard library', status: 'available'},
            {
                providerId: 'cloudflare',
                name: 'Cloudflare',
                version: 'OPNsense standard-library edge HTTP engine',
                status: 'available',
                enabled: true,
                activeServers: 1,
                role: 'Edge HTTP / edge-http',
                capabilities: ['download', 'upload', 'latency', 'jitter'],
                requiresConsent: false,
                consented: true
            },
            {
                providerId: 'ookla',
                name: 'Speedtest.net (Ookla)',
                version: 'Speedtest by Ookla 1.2.0',
                status: 'available',
                enabled: false,
                activeServers: 0,
                role: 'Native CLI / official / optional package speedtest',
                capabilities: ['download', 'packet-loss'],
                requiresConsent: true,
                consented: true
            },
            {
                providerId: 'iperf3',
                name: 'iperf3',
                version: 'iperf3 3.22',
                status: 'available',
                enabled: true,
                activeServers: 0,
                role: 'TCP / UDP / native-cli / optional package iperf3',
                capabilities: ['download', 'latency', 'jitter', 'packet-loss'],
                requiresConsent: false,
                consented: true
            }
        ]
    });
    const rendered = view.run(`
        $('#speedtest-about-dependencies').children.map(function(row) {
            return {
                provider: row.children[0].children[0].value,
                client: row.children[1].value,
                capabilities: row.children[2].children[0].children.map(badge => badge.value),
                note: row.children[2].children[1]?.value || '',
                columns: row.children.length
            };
        })
    `);
    assert.equal(rendered.length, 3);
    assert.deepEqual(
        Array.from(rendered, row => row.provider),
        ['Cloudflare', 'Speedtest.net (Ookla)', 'iperf3']
    );
    assert.equal(rendered[1].client, 'Speedtest by Ookla 1.2.0');
    assert.equal(rendered[1].note, '');
    assert.match(rendered[0].capabilities[2], /Latency \(HTTP\)/);
    assert.match(rendered[1].capabilities[1], /Packet loss \(if reported\)/);
    assert.match(rendered[2].capabilities[1], /Latency \(TCP\)/);
    assert.match(rendered[2].capabilities[3], /Packet loss \(UDP\)/);
    assert.match(rendered[2].note, /Add an operator-managed target/);
    assert.ok(Array.from(rendered).every(row => row.columns === 3));
});

test('About tracks refreshed provider counts instead of its older catalog snapshot', () => {
    const view = openView();
    const provider = {id:'cloudflare', label:'Cloudflare', enabled:true, available:true, activeServers:0};
    const component = {providerId:'cloudflare', name:'Cloudflare', version:'HTTP engine',
        enabled:true, status:'available', activeServers:0, capabilities:[]};
    const note = () => view.run(`$('#speedtest-about-dependencies').children[0]
        .children[2].children[1]?.value || ''`);
    view.run('speedtestReloadProviders(); speedtestAboutReload();');
    view.respond('about', {dependencies:[component]});
    assert.equal(note(), '');
    view.respond('providerlist', {providers:[provider]});
    assert.match(note(), /No target is currently selectable/);

    view.run('speedtestRefreshServers(true);');
    assert.equal(note(), '');
    view.request('/api/speedtest/settings/refresh_servers/all/1')
        .callback({result:'saved', discovered:1}, 'success');
    view.respond('providerlist', {providers:[{...provider, activeServers:1, configuredServers:1}]});
    assert.equal(note(), '');

    view.run('speedtestAboutReload(); speedtestAboutReload();');
    const requests = view.requestsFor('/api/speedtest/service/about');
    requests[2].callback({dependencies:[{...component, version:'Latest'}]}, 'success');
    requests[1].callback({dependencies:[{...component, version:'Stale'}]}, 'success');
    assert.equal(view.run(`$('#speedtest-about-dependencies').children[0].children[1].value`), 'Latest');
    assert.equal(note(), '');
    view.run('speedtestTargetMutationStarted(); speedtestTargetMutationFinished();');
    view.respond('providerlist', {providers:[provider]});
    assert.match(note(), /No target is currently selectable/);

    view.run('speedtestReloadProviders();');
    view.respond('providerlist', {error:'Provider list unavailable.'}, 'error');
    assert.match(note(), /Unable to verify network and target status/);
    view.run('speedtestAboutReload();');
    view.respond('about', {error:'About unavailable.'}, 'error');
    assert.equal(view.visible('#speedtest-about-loading'), true);
    assert.equal(view.text('#speedtest-about-loading'), 'About unavailable.');
});

test('provider overview omits status but keeps actionable client errors', () => {
    const view = openView();
    const result = view.run(`
        speedtestRenderProviderOverview({
            providers: [{
                id:'iperf3', label:'iperf3', enabled:true, available:false,
                message:'The iperf3 package is unavailable',
                dependency:{package:'iperf3'}, capabilities:['latency', 'packet-loss'],
                supportsPublicDiscovery:false
            }],
            catalogUpdatedAt:1700000000
        });
        ({
            row:$('#speedtest-provider-overview-body').children[0],
            capabilities:$('#speedtest-provider-capabilities-iperf3').children[0]
        });
    `);
    assert.equal(result.row.children.length, 3);
    assert.match(result.row.children[0].children[1].value, /iperf3 package is unavailable/);
    assert.match(result.capabilities.children[1].value, /Packet loss \(UDP\)/);
    assert.doesNotMatch(result.row.children[2].value, /Catalog/);
});

test('provider and catalog summaries distinguish saved recommendations from iperf setup', () => {
    const view = openView();
    const result = view.run(`
        speedtestProviders = [
            {id:'ndt7', label:'M-Lab NDT7', enabled:true, available:true,
                configuredServers:8, publicServers:8, activeServers:4, supportsPublicDiscovery:true},
            {id:'iperf3', label:'iperf3', enabled:true, available:true,
                configuredServers:0, publicServers:0, activeServers:0, supportsCustomServers:true}
        ];
        speedtestRenderProviderOverview({providers:speedtestProviders});
        speedtestRenderTargetProviderSummary();
        ({
            rows:$('#speedtest-provider-overview-body').children,
            cards:$('#speedtest-target-provider-summary').children
        });
    `);
    assert.match(result.rows[0].children[2].value, /4 of 8 saved targets selectable/);
    assert.match(result.rows[0].children[2].children[0].value, /last catalog check/);
    assert.match(result.rows[1].children[2].value, /No server configured/);
    assert.match(result.rows[1].children[2].children[0].value, /custom iperf3 server/);
    assert.match(result.cards[0].children[1].value, /4 selectable of 8 saved targets/);
    assert.doesNotMatch(result.cards[0].children[1].value, /public|custom/);
    assert.match(result.cards[0].children[2].value, /up to four recommendations/);
    assert.match(result.cards[0].children[2].value, /does not mean offline/);
    assert.match(result.cards[1].children[2].value, /operator-managed server/);
    assert.match(view.run(`speedtestSavedTargetCount({activeServers:1, configuredServers:1})`),
        /1 of 1 saved target selectable/);
    assert.match(view.run(`speedtestTargetSummaryCount({enabled:true, available:true,
        activeServers:23, configuredServers:23})`), /23 selectable targets/);
    assert.match(result.cards[1].children[1].value, /No saved targets/);
    assert.match(view.run(`speedtestTargetSummaryCount({enabled:false, available:true,
        activeServers:0, configuredServers:8})`), /8 saved targets/);
    view.run(`speedtestProviders[0].activeServers = 0; speedtestRenderTargetProviderSummary();`);
    const empty = view.run(`$('#speedtest-target-provider-summary').children[0]`);
    assert.match(empty.children[2].value, /Check inclusion or refresh the catalog/);
});

test('catalog states describe provider enablement and last discovery without claiming reachability', () => {
    const view = openView();
    const values = view.run(`({
        on: speedtestCatalogProviderState(null, {providerEnabled:'1'}),
        off: speedtestCatalogProviderState(null, {providerEnabled:'0'}),
        present: speedtestCatalogState(null, {source:'public', available:'1'}),
        absent: speedtestCatalogState(null, {source:'public', available:'0'}),
        custom: speedtestCatalogState(null, {source:'custom', available:'1'}),
        unavailable: speedtestCatalogState(null, {source:'custom', available:'0'})
    })`);
    for (const [key, word] of Object.entries({
        on:'On', off:'Off', present:'Present', absent:'Not returned',
        custom:'Configured', unavailable:'Unavailable'
    })) {
        assert.match(values[key], new RegExp(word));
    }
    const form = fs.readFileSync(path.join(
        __dirname, '../src/opnsense/mvc/app/controllers/OPNsense/Speedtest/forms/allServer.xml'
    ), 'utf8');
    assert.match(form, /<formatter>providerState<\/formatter>/);
    assert.match(form, /<formatter>catalogState<\/formatter>/);
    assert.match(template, /providerState: speedtestCatalogProviderState/);
    assert.match(template, /catalogState: speedtestCatalogState/);
});

test('provider names lead to settings with capabilities and reference links', () => {
    const view = openView();
    const links = view.run(`
        speedtestRenderProviderOverview({
            providers: ['cloudflare', 'librespeed', 'ookla', 'ndt7', 'iperf3']
                .map(id => ({
                    id, label:id, enabled:false, available:true,
                    profile:{
                        operator:id + ' operator',
                        website:'https://' + id + '.example/',
                        source:'https://' + id + '.example/source',
                        privacy:'https://' + id + '.example/privacy',
                        terms:'https://' + id + '.example/terms'
                    },
                    capabilities:['download'], dependency:id === 'iperf3' ? {package:'iperf3'} : {}
                }))
        });
        $('#speedtest-provider-overview-body').children.map(row => {
            const name = row.children[0].children[0];
            const id = name.value;
            const settingLinks = $('#speedtest-provider-links-' + id).children;
            return {
                id, nav:name.attrs, guide:settingLinks.at(-1).attrs,
                site:settingLinks.length > 1 ? settingLinks[0].attrs : null,
                references:settingLinks.map(link => link.attrs.href),
                capabilities:$('#speedtest-provider-capabilities-' + id).children[0].children[0].value,
                description:$('#speedtest-provider-description-' + id).value
            };
        });
    `);
    const sections = {
        cloudflare: 'cloudflare',
        librespeed: 'librespeed',
        ookla: 'speedtestnet-ookla',
        ndt7: 'm-lab-ndt7',
        iperf3: 'iperf3'
    };
    const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
    const headings = [...readme.matchAll(/^#{2,3} (.+)$/gm)].map((match) =>
        match[1].toLowerCase().replace(/[^\w -]/g, '').replace(/ /g, '-')
    );
    for (const link of links) {
        assert.equal(link.nav.href, '#speedtest-provider-settings-' + link.id);
        assert.equal(link.nav['data-speedtest-settings-provider'], link.id);
        const url = new URL(link.guide.href);
        assert.equal(url.hash, '#' + sections[link.id]);
        assert.ok(headings.includes(url.hash.slice(1)));
        assert.equal(link.guide.target, '_blank');
        assert.equal(link.guide.rel, 'noopener noreferrer');
        assert.match(link.capabilities, /Download/);
        assert.match(link.description, new RegExp(link.id + ' operator'));
        assert.match(link.description, link.id === 'iperf3' ? /Native client/ : /Built-in engine/);
        assert.equal(link.site.href, 'https://' + link.id + '.example/');
        assert.equal(link.site.target, '_blank');
        assert.equal(link.site.rel, 'noopener noreferrer');
        assert.ok(link.references.includes('https://' + link.id + '.example/privacy'));
        assert.ok(link.references.includes('https://' + link.id + '.example/terms'));
        assert.ok(link.references.includes('https://' + link.id + '.example/source'));
        const section = template.match(new RegExp(
            '<section id="speedtest-provider-settings-' + link.id + '"[\\s\\S]*?<\\/section>'
        ))[0];
        assert.match(section, /<summary class="btn btn-default btn-xs">.*View capabilities/);
        assert.ok(section.includes('id="speedtest-provider-capabilities-' + link.id + '"'));
    }
});

test('M-Lab links to its speed test while retaining documentation and privacy', () => {
    const view = openView();
    const provider = {
        id:'ndt7', label:'M-Lab NDT7', requiresConsent:true,
        profile:{
            website:'https://speed.measurementlab.net/',
            documentation:'https://www.measurementlab.net/tests/ndt/',
            privacy:'https://www.measurementlab.net/privacy/',
            terms:'https://www.measurementlab.net/aup/'
        }
    };
    view.run(`
        speedtestProviders = [${JSON.stringify(provider)}];
        speedtestRenderProviderProfile(speedtestProviders[0]);
        speedtestProviderConsentDialog(speedtestProviders[0]);
    `);
    const links = view.run(`$('#speedtest-provider-links-ndt7').children`);
    const site = links.find(link => /Official site/.test(link.value));
    const docs = links.find(link => /Documentation/.test(link.value));
    assert.equal(site.attrs.href, 'https://speed.measurementlab.net/');
    assert.equal(docs.attrs.href, 'https://www.measurementlab.net/tests/ndt/');
    assert.equal(site.attrs.target, '_blank');
    assert.equal(site.attrs.rel, 'noopener noreferrer');
    assert.ok(links.some(link => link.attrs.href === 'https://www.measurementlab.net/privacy/'));

    const consentLinks = view.dialog().message.children.flatMap(node => node.children || []);
    assert.ok(consentLinks.some(link => link.attrs?.href === site.attrs.href));
    assert.ok(consentLinks.some(link => link.attrs?.href === docs.attrs.href));
    assert.ok(consentLinks.some(link => link.attrs?.href === 'https://www.measurementlab.net/privacy/'));
    assert.equal(view.run(`speedtestProviderSite('ndt7')`), site.attrs.href);
    const groups = view.run(`speedtestProbeGroups([
        {provider:'ndt7', server:'M-Lab NDT7, Chicago', serverId:'one'}
    ], null, false);`);
    assert.equal(groups.children[0].children[0].children[0].attrs.href, site.attrs.href);
});

test('each configurable provider can restore only its official URL', () => {
    const cases = [
        ['cloudflare', 'cloudflareBaseUrl', 'https://speed.cloudflare.com'],
        ['librespeed', 'librespeedListUrl', 'https://librespeed.org/backend-servers/servers.json'],
        ['ndt7', 'ndt7LocateUrl', 'https://locate.measurementlab.net/v2/nearest/ndt/ndt7']
    ];
    for (const [provider, field, official] of cases) {
        const view = openView();
        registerAutosave(view, 'speedtest.' + field, 'provider-' + provider, {
            value:'https://custom.example/', provider
        });
        view.run(`
            speedtestProviders = [{id:${JSON.stringify(provider)}}];
            $('[id="speedtest.otherUrl"]').val('unsaved value');
            $('[id="speedtest.' + ${JSON.stringify(provider)} + 'Enabled"]').prop('checked', false);
            speedtestResetProviderUrl(
                ${JSON.stringify(provider)}, ${JSON.stringify(field)}, $('#reset-feedback')
            );
        `);
        assert.equal(view.run('speedtestProviderBusy.size'), 1);
        const request = view.request('/api/speedtest/settings/reset_provider_url/' + provider);
        assert.ok(request);
        request.callback({result:'saved', field, value:official}, 'success');
        assert.equal(view.run(`$('[id="speedtest.${field}"]').val()`), official);
        assert.equal(view.run(`$('[id="speedtest.otherUrl"]').val()`), 'unsaved value');
        assert.equal(view.run(`$('[id="speedtest.${provider}Enabled"]').prop('checked')`), false);
        assert.equal(view.run('speedtestProviderBusy.size'), 0);
        assert.match(view.text('#reset-feedback'), /restored and saved.*Refresh/);
        assert.equal(view.request('/api/speedtest/settings/refresh_servers/' + provider + '/0'), undefined);
        const section = template.match(new RegExp(
            '<section id="speedtest-provider-settings-' + provider + '"[\\s\\S]*?<\\/section>'
        ))[0];
        assert.match(section, new RegExp(
            'speedtest-provider-reset"[\\s\\S]*?data-provider="' + provider +
            '" data-field="' + field + '"'
        ));
    }
});

test('URL resets report failures and preserve edits made while saving', () => {
    const failed = openView();
    registerAutosave(failed, 'speedtest.cloudflareBaseUrl', 'provider-cloudflare', {
        value:'https://custom.example/', provider:'cloudflare'
    });
    failed.run(`
        speedtestResetProviderUrl('cloudflare', 'cloudflareBaseUrl', $('#reset-feedback'));
    `);
    failed.request('/api/speedtest/settings/reset_provider_url/cloudflare')
        .callback({result:'failed', error:'Configuration is read-only.'}, 'success');
    assert.equal(failed.run(`$('[id="speedtest.cloudflareBaseUrl"]').val()`), 'https://custom.example/');
    assert.equal(failed.text('#reset-feedback'), 'Configuration is read-only.');
    assert.equal(failed.run('speedtestProviderBusy.size'), 0);

    const edited = openView();
    registerAutosave(edited, 'speedtest.cloudflareBaseUrl', 'provider-cloudflare', {
        value:'https://old.example/', provider:'cloudflare'
    });
    edited.run(`
        const input = $('[id="speedtest.cloudflareBaseUrl"]');
        speedtestResetProviderUrl('cloudflare', 'cloudflareBaseUrl', $('#reset-feedback'));
        input.val('https://new.example/');
    `);
    edited.request('/api/speedtest/settings/reset_provider_url/cloudflare')
        .callback({result:'saved', field:'cloudflareBaseUrl', value:'https://speed.cloudflare.com'}, 'success');
    assert.equal(edited.run(`$('[id="speedtest.cloudflareBaseUrl"]').val()`), 'https://new.example/');
    assert.match(edited.text('#reset-feedback'), /newer edit will be saved/);
    assert.equal(
        edited.request('/api/speedtest/settings/set').data.speedtest.cloudflareBaseUrl,
        'https://new.example/'
    );

    const invalid = openView();
    registerAutosave(invalid, 'speedtest.cloudflareBaseUrl', 'provider-cloudflare', {
        value:'https://custom.example/', provider:'cloudflare'
    });
    invalid.run(`
        speedtestResetProviderUrl('cloudflare', 'cloudflareBaseUrl', $('#reset-feedback'));
    `);
    invalid.request('/api/speedtest/settings/reset_provider_url/cloudflare')
        .callback({result:'saved', field:'ndt7LocateUrl', value:'https://wrong.example/'}, 'success');
    assert.equal(invalid.run(`$('[id="speedtest.cloudflareBaseUrl"]').val()`), 'https://custom.example/');
    assert.match(invalid.text('#reset-feedback'), /Unable to restore/);

    const concurrent = openView();
    registerAutosave(concurrent, 'speedtest.cloudflareBaseUrl', 'provider-cloudflare', {provider:'cloudflare'});
    registerAutosave(concurrent, 'speedtest.librespeedListUrl', 'provider-librespeed', {provider:'librespeed'});
    concurrent.run(`
        speedtestResetProviderUrl('cloudflare', 'cloudflareBaseUrl', $('#first-feedback'));
        speedtestResetProviderUrl('librespeed', 'librespeedListUrl', $('#second-feedback'));
    `);
    assert.ok(concurrent.request('/api/speedtest/settings/reset_provider_url/cloudflare'));
    assert.equal(concurrent.request('/api/speedtest/settings/reset_provider_url/librespeed'), undefined);
    assert.match(concurrent.text('#second-feedback'), /Wait for the current provider update/);
});

test('empty and failed provider views span the simplified table', () => {
    const view = openView();
    assert.doesNotMatch(template, /Trust, source, and data/);
    const providerHeader = template.match(/<table class="table table-condensed opn-provider-table">([\s\S]*?)<\/thead>/)[1];
    assert.doesNotMatch(providerHeader, /Capabilities/);
    view.run('speedtestRenderProviderOverview({providers:[]});');
    assert.equal(view.run(`$('#speedtest-provider-overview-body').children[0].children[0].attrs.colspan`), 3);
    view.run('speedtestReloadProviders();');
    view.respond('providerlist', {error:'Unavailable'}, 'error');
    assert.equal(view.run(`$('#speedtest-provider-overview-body').children[0].children[0].attrs.colspan`), 3);
});

test('provider navigation scrolls to and focuses the requested settings', () => {
    const view = openView(true);
    const result = view.run(`
        let navigation = {};
        const section = $('[data-provider-settings="iperf3"]');
        section.length = 1;
        section[0] = {
            scrollIntoView: options => navigation.scroll = options,
            focus: options => navigation.focus = options
        };
        speedtestShowProviderSettings('iperf3');
        ({navigation, tabindex:section.attrs.tabindex});
    `);
    assert.equal(result.tabindex, '-1');
    assert.equal(result.navigation.scroll.behavior, 'auto');
    assert.equal(result.navigation.scroll.block, 'start');
    assert.equal(result.navigation.focus.preventScroll, true);
});

test('catalog time is shared and reloads after a successful provider refresh', () => {
    const view = openView();
    view.run('speedtestRenderCatalogUpdated(0);');
    assert.match(view.text('#speedtest-catalog-last-updated'), /No catalog update recorded/);
    view.run(`speedtestRefreshServers(false, 'librespeed');`);
    assert.match(view.text('#speedtest-provider-refresh-status'), /Checking the server catalog/);
    view.request('/api/speedtest/settings/refresh_servers/librespeed/0')
        .callback({result:'saved', discovered:1, warnings:[]}, 'success');
    assert.match(view.text('#speedtest-provider-refresh-status'), /catalog updated.*1/);
    assert.ok(view.request('/api/speedtest/service/providerlist'));
    view.respond('providerlist', {providers:[], catalogUpdatedAt:1700000000});
    assert.match(view.text('#speedtest-catalog-last-updated'), /Last catalog update \(any provider\)/);

    const failed = openView();
    failed.run(`speedtestRefreshServers(false, 'librespeed');`);
    failed.request('/api/speedtest/settings/refresh_servers/librespeed/0')
        .callback(undefined, 'error');
    assert.match(failed.text('#speedtest-provider-refresh-status'), /Unable to refresh/);
    assert.ok(failed.request('/api/speedtest/service/providerlist'));

    const invalid = openView();
    invalid.run(`speedtestRefreshServers(false, 'librespeed');`);
    invalid.request('/api/speedtest/settings/refresh_servers/librespeed/0')
        .callback({}, 'success');
    assert.match(invalid.text('#speedtest-provider-refresh-status'), /Unable to refresh/);
    assert.ok(invalid.request('/api/speedtest/service/providerlist'));
});

function initializeIntegerInputs(view, group) {
    view.run(`
        speedtestIntegerGroups[${JSON.stringify(group)}].forEach(function(field) {
            const control = $('[id="' + field.id + '"]');
            control.length = 1;
            control[0] = {
                validity:{badInput:false},
                validationMessage:'',
                focused:false,
                setCustomValidity(message) { this.validationMessage = message; },
                focus() { this.focused = true; }
            };
            control.val(String(field.min));
        });
        speedtestInitIntegerFields(speedtestIntegerGroups[${JSON.stringify(group)}]);
    `);
}

function initializeScheduleInputs(view) {
    initializeIntegerInputs(view, 'schedule');
}

test('schedule controls validate whole numbers and model bounds as they are entered', () => {
    const view = openView();
    initializeScheduleInputs(view);
    const cases = [
        {name:'frequency', min:1, max:6, valid:['1','6'], invalid:['0','7','-1','1.5','1e0','']},
        {name:'offset', min:0, max:59, valid:['0','59'], invalid:['-1','60','2.5','']},
        {name:'multiple', min:1, max:5, valid:['1','5'], invalid:['0','6','-1','2.5','']}
    ];
    for (const item of cases) {
        const id = 'speedtest.shaper.' + item.name;
        const control = view.run(`$('[id="${id}"]')`);
        assert.equal(control.attrs.type, 'number');
        assert.equal(control.attrs.min, item.min);
        assert.equal(control.attrs.max, item.max);
        assert.equal(control.attrs.step, '1');
        assert.equal(control.props.required, true);
        assert.match(control.attrs['aria-describedby'], new RegExp('help_block_speedtest\\.shaper\\.' + item.name));
        const onInput = control.handlers['input.speedtestInteger change.speedtestInteger'];
        assert.ok(onInput);
        for (const value of item.valid) {
            control.val(value);
            onInput();
            assert.equal(control[0].validationMessage, '', `${item.name}: ${value}`);
            assert.equal(control.attrs['aria-invalid'], 'false');
        }
        for (const value of item.invalid) {
            control.val(value);
            onInput();
            assert.equal(control.val(), value);
            assert.match(control[0].validationMessage, new RegExp(
                'whole number from ' + item.min + ' to ' + item.max
            ));
            assert.equal(control.attrs['aria-invalid'], 'true');
        }
        control.val('');
        control[0].validity.badInput = true;
        onInput();
        assert.notEqual(control[0].validationMessage, '');
    }
});

test('schedule autosave validates and retries a failed save or cron update', () => {
    const view = openView();
    initializeScheduleInputs(view);
    const frequency = registerAutosave(view, 'speedtest.shaper.frequency', 'schedule', {value:'3'});
    changeAutosave(frequency, '0');
    assert.equal(view.request('/api/speedtest/shaper/autosave'), undefined);
    assert.match(frequency[0].validationMessage, /whole number from 1 to 6/);

    changeAutosave(frequency, '006');
    assert.equal(frequency.val(), '6');
    assert.equal(view.request('/api/speedtest/shaper/autosave').data.speedtest.shaper.frequency, '6');
    view.request('/api/speedtest/shaper/autosave')
        .callback({result:'error', message:'Settings saved, but schedule update failed.'}, 'success');
    assert.equal(view.request('/api/speedtest/shaper/schedule'), undefined);
    assert.match(view.text('#speedtest-autosave-schedule'), /saved.*schedule update failed/);
    view.run(`speedtestRetryAutosave('schedule');`);
    assert.equal(view.requestCount('/api/speedtest/shaper/autosave'), 2);
    view.request('/api/speedtest/shaper/autosave').callback({result:'saved'}, 'success');
    assert.match(view.text('#speedtest-autosave-schedule'), /All changes saved/);
});

test('disabling a schedule autosaves even when another schedule field is invalid', () => {
    const view = openView();
    const frequency = registerAutosave(view, 'speedtest.shaper.frequency', 'schedule', {value:'3'});
    const toggle = registerAutosave(view, 'speedtest.shaper.schedule', 'schedule', {
        type:'checkbox', checked:true
    });
    changeAutosave(frequency, '0');
    changeAutosave(toggle, false);
    assert.equal(view.request('/api/speedtest/shaper/autosave').data.speedtest.shaper.schedule, '0');
    view.request('/api/speedtest/shaper/autosave').callback({result:'saved'}, 'success');
    assert.match(view.text('#speedtest-autosave-schedule'), /Correct the highlighted field/);
});

test('all behavior, scheduling, shaping, and provider URL fields are wired for autosave', () => {
    const view = openView();
    const files = {
        frm_speedtest_settings:'general',
        frm_speedtest_schedule:'schedule',
        frm_speedtest_shaper:'shaper'
    };
    const idsByForm = Object.fromEntries(Object.entries(files).map(([form, file]) => {
        const xml = fs.readFileSync(path.join(
            __dirname, '../src/opnsense/mvc/app/controllers/OPNsense/Speedtest/forms', file + '.xml'
        ), 'utf8');
        return [form, [...xml.matchAll(/<id>(speedtest\.[^<]+)<\/id>/g)].map(match => match[1])];
    }));
    const providerIds = Object.values({
        cloudflare:'speedtest.cloudflareBaseUrl',
        librespeed:'speedtest.librespeedListUrl',
        ndt7:'speedtest.ndt7LocateUrl'
    });
    view.run(`(() => {
        const forms = ${JSON.stringify(idsByForm)};
        const providerIds = ${JSON.stringify(providerIds)};
        const ids = Object.values(forms).flat().concat(providerIds);
        ids.forEach(id => {
            const control = $('[id="' + id + '"]');
            control[0] = {id, validity:{badInput:false}, setCustomValidity() {}};
        });
        Object.entries(forms).forEach(([form, fields]) => {
            $('#' + form).find = () => ({
                each(callback) {
                    fields.forEach(id => callback.call($('[id="' + id + '"]')[0]));
                }
            });
        });
        speedtestInitAutosaveFields();
    })()`);
    const registered = Array.from(view.run('Array.from(speedtestAutosaveFields.keys())')).sort();
    const expected = [...Object.values(idsByForm).flat(), ...providerIds].sort();
    assert.deepEqual(registered, expected);
    for (const id of expected) {
        const control = view.run(`$('[id="${id}"]')`);
        assert.ok(control.handlers['change.speedtestAutosave'], id);
    }
});

test('autosave fails closed when controls or loaded settings are missing', () => {
    const missingControls = openView();
    assert.equal(missingControls.run('speedtestInitAutosaveFields()'), false);
    assert.match(missingControls.text('#speedtest-shaper-status'), /Unable to initialize automatic saving/);

    const missingData = openView();
    registerAutosave(missingData, 'speedtest.selectionMode', 'behavior', {value:'adaptive'});
    missingData.run('speedtestSettingsReady = false; speedtestLoadSettingsForms();');
    missingData.request('/api/speedtest/settings/get').callback({speedtest:{}}, 'success');
    assert.equal(missingData.run('speedtestSettingsReady'), false);
    assert.match(missingData.text('#speedtest-shaper-status'), /Unable to load settings/);
    assert.equal(missingData.request('/api/speedtest/settings/set'), undefined);
});

test('autosave serializes partial updates and keeps newer edits after an older failure', () => {
    const view = openView();
    view.run(`speedtestProviderLoadState = 'ready'; speedtestProviders = [
        {id:'cloudflare', enabled:true}, {id:'librespeed', enabled:true}
    ];`);
    const network = registerAutosave(view, 'speedtest.defaultProvider', 'behavior', {value:'ookla'});
    const mode = registerAutosave(view, 'speedtest.selectionMode', 'behavior', {value:'preferred'});
    changeAutosave(network, 'cloudflare');
    changeAutosave(network, 'librespeed');
    changeAutosave(mode, 'adaptive');
    assert.equal(view.requestCount('/api/speedtest/settings/set'), 1);
    assert.equal(view.request('/api/speedtest/settings/set').data.speedtest.defaultProvider, 'cloudflare');
    view.request('/api/speedtest/settings/set').callback({result:'failed', message:'Old failure'}, 'success');
    assert.notEqual(view.text('#speedtest-autosave-behavior'), 'Old failure');
    assert.equal(view.request('/api/speedtest/settings/set').data.speedtest.defaultProvider, 'librespeed');
    view.request('/api/speedtest/settings/set').callback({result:'saved'}, 'success');
    assert.equal(view.request('/api/speedtest/settings/set').data.speedtest.selectionMode, 'adaptive');
    view.request('/api/speedtest/settings/set').callback({result:'saved'}, 'success');
    assert.equal(view.run(`speedtestAutosaveFields.get('speedtest.defaultProvider').saved`), 'librespeed');
    assert.equal(view.run(`speedtestAutosaveFields.get('speedtest.selectionMode').saved`), 'adaptive');
    assert.match(view.text('#speedtest-autosave-behavior'), /All changes saved/);
    assert.equal(view.request('/api/speedtest/settings/get'), undefined);
});

test('retry reasserts a reverted value after a partially successful schedule save', () => {
    const view = openView();
    const frequency = registerAutosave(view, 'speedtest.shaper.frequency', 'schedule', {value:'3'});
    changeAutosave(frequency, '4');
    changeAutosave(frequency, '3');
    view.request('/api/speedtest/shaper/autosave')
        .callback({result:'error', message:'Saved, but cron failed.'}, 'success');
    assert.equal(view.request('/api/speedtest/shaper/autosave').data.speedtest.shaper.frequency, '3');
    view.request('/api/speedtest/shaper/autosave')
        .callback({result:'error', message:'Saved, but cron failed.'}, 'success');
    view.run(`speedtestRetryAutosave('schedule');`);
    assert.equal(view.requestCount('/api/speedtest/shaper/autosave'), 3);
    view.request('/api/speedtest/shaper/autosave').callback({result:'saved'}, 'success');
    assert.equal(view.run(`speedtestAutosaveFields.get('speedtest.shaper.frequency').uncertain`), false);
    assert.match(view.text('#speedtest-autosave-schedule'), /All changes saved/);
});

test('a timed-out save pauses newer changes until the operator retries', () => {
    const view = openView();
    view.run(`speedtestProviderLoadState = 'ready'; speedtestProviders = [
        {id:'cloudflare', enabled:true}, {id:'librespeed', enabled:true}
    ];`);
    const network = registerAutosave(view, 'speedtest.defaultProvider', 'behavior', {value:'ookla'});
    changeAutosave(network, 'cloudflare');
    changeAutosave(network, 'librespeed');
    view.timeout();
    assert.equal(view.requestCount('/api/speedtest/settings/set'), 1);
    assert.match(view.text('#speedtest-autosave-behavior'), /Unable to confirm.*Retry/);
    view.run(`speedtestRetryAutosave('behavior');`);
    assert.equal(view.request('/api/speedtest/settings/set').data.speedtest.defaultProvider, 'librespeed');
    view.request('/api/speedtest/settings/set').callback({result:'saved'}, 'success');
    assert.match(view.text('#speedtest-autosave-behavior'), /All changes saved/);
});

test('server validation on a selection clears when the selection is edited', () => {
    const view = openView();
    view.run(`speedtestProviderLoadState = 'ready'; speedtestProviders = [
        {id:'ookla', enabled:true}, {id:'librespeed', enabled:true}
    ];`);
    const network = registerAutosave(view, 'speedtest.defaultProvider', 'behavior', {value:'cloudflare'});
    changeAutosave(network, 'ookla');
    view.request('/api/speedtest/settings/set').callback({
        result:'failed', validations:{'speedtest.defaultProvider':'Selection denied.'}
    }, 'success');
    assert.equal(network[0].validationMessage, 'Selection denied.');
    changeAutosave(network, 'librespeed');
    assert.equal(network[0].validationMessage, '');
    assert.equal(view.request('/api/speedtest/settings/set').data.speedtest.defaultProvider, 'librespeed');
});

test('default network offers enabled providers and preserves an existing disabled preference', () => {
    const view = openView();
    const network = registerAutosave(view, 'speedtest.defaultProvider', 'behavior', {value:'ookla'});
    view.run(`(() => {
        const control = $('[id="speedtest.defaultProvider"]');
        control.options = ['ookla', 'cloudflare', 'librespeed', 'ndt7', 'iperf3'].map(id =>
            $('<option>').val(id));
        control.find = () => ({each(callback) {
            control.options.forEach(option => callback.call(option));
        }});
        speedtestSettingsReady = false;
        speedtestSyncDefaultNetwork();
        speedtestSettingsReady = true;
        speedtestProviderLoadState = 'ready';
        speedtestProviders = [
            {id:'ookla', enabled:false}, {id:'cloudflare', enabled:'1'},
            {id:'librespeed', enabled:true}, {id:'ndt7', enabled:'0'},
            {id:'iperf3', enabled:true}
        ];
        speedtestSyncDefaultNetwork();
    })()`);
    assert.deepEqual(Array.from(network.options, option => option.prop('disabled')), [false, false, false, true, false]);
    assert.match(view.text('#speedtest-default-network-note'), /selected default network is disabled/);
    assert.equal(view.run(`speedtestAutosaveFields.get('speedtest.defaultProvider').saved`), 'ookla');
    assert.equal(view.request('/api/speedtest/settings/set'), undefined);
    changeAutosave(network, 'ndt7');
    assert.equal(view.request('/api/speedtest/settings/set'), undefined);
    assert.match(network[0].validationMessage, /Choose an enabled network/);
    changeAutosave(network, 'cloudflare');
    view.run('speedtestSyncDefaultNetwork();');
    assert.deepEqual(Array.from(network.options, option => option.prop('disabled')), [true, false, false, true, false]);
    assert.equal(view.text('#speedtest-default-network-note'), '');
    assert.equal(view.request('/api/speedtest/settings/set').data.speedtest.defaultProvider, 'cloudflare');
    view.run(`speedtestProviders.find(provider => provider.id === 'cloudflare').enabled = false;
        speedtestSyncDefaultNetwork();`);
    assert.match(view.text('#speedtest-default-network-note'), /selected default network is disabled/);
    view.run(`speedtestProviders.find(provider => provider.id === 'cloudflare').enabled = true;
        speedtestProviderBusy.add('cloudflare'); speedtestSyncDefaultNetwork();`);
    assert.equal(network.prop('disabled'), true);
    view.run(`speedtestProviderBusy.clear(); speedtestSyncDefaultNetwork();`);
    assert.equal(network.prop('disabled'), false);
    view.run(`speedtestProviderLoadState = 'error'; speedtestSyncDefaultNetwork();`);
    assert.equal(network.prop('disabled'), true);
    assert.match(view.text('#speedtest-default-network-note'), /Unable to verify/);
    view.run(`speedtestProviderLoadState = 'ready'; speedtestProviders = [];
        speedtestSyncDefaultNetwork();`);
    assert.equal(network.prop('disabled'), true);
    assert.match(view.text('#speedtest-default-network-note'), /Enable a network/);
});

test('reverting an edit clears its dirty state and blur commits without a change event', () => {
    const view = openView();
    const duration = registerAutosave(view, 'speedtest.testDuration', 'behavior', {value:'8'});
    duration.val('9');
    duration.handlers['input.speedtestAutosave']();
    assert.equal(view.run(`speedtestAutosaveFields.get('speedtest.testDuration').dirty`), true);
    duration.val('8');
    duration.handlers['input.speedtestAutosave']();
    assert.equal(view.run(`speedtestAutosaveFields.get('speedtest.testDuration').dirty`), false);
    assert.equal(view.request('/api/speedtest/settings/set'), undefined);
    duration.val('10');
    duration.handlers['input.speedtestAutosave']();
    duration.handlers['blur.speedtestAutosave']();
    assert.equal(view.request('/api/speedtest/settings/set').data.speedtest.testDuration, '10');
});

test('number-step changes wait until editing finishes before autosaving', () => {
    const view = openView();
    const frequency = registerAutosave(view, 'speedtest.shaper.frequency', 'schedule', {
        type:'number', value:'3'
    });
    view.run(`document.activeElement = $('[id="speedtest.shaper.frequency"]')[0];`);
    for (const value of ['4', '5']) {
        frequency.val(value);
        frequency.handlers['input.speedtestAutosave']();
        frequency.handlers['change.speedtestAutosave'].call(frequency[0]);
    }
    assert.equal(view.request('/api/speedtest/shaper/autosave'), undefined);
    frequency.handlers['blur.speedtestAutosave']();
    assert.equal(view.requestCount('/api/speedtest/shaper/autosave'), 1);
    assert.equal(view.request('/api/speedtest/shaper/autosave').data.speedtest.shaper.frequency, '5');
});

test('programmatic settings mapping never autosaves or toggles providers', () => {
    const view = openView();
    const mode = registerAutosave(view, 'speedtest.selectionMode', 'behavior', {value:'adaptive'});
    view.run(`speedtestSettingsMapping = true;`);
    changeAutosave(mode, 'preferred');
    view.run(`
        speedtestProviders = [{id:'cloudflare', enabled:true}];
        speedtestBindProviderFormToggles();
        $('[id="speedtest.cloudflareEnabled"]').handlers['change.speedtestProvider']();
        speedtestSettingsMapping = false;
    `);
    assert.equal(view.request('/api/speedtest/settings/set'), undefined);
    assert.equal(view.request('/api/speedtest/settings/toggle_provider/cloudflare/0'), undefined);
    assert.equal(view.run(`speedtestAutosaveFields.get('speedtest.selectionMode').dirty`), false);
});

test('older provider refresh responses cannot overwrite newer provider state', () => {
    const view = openView();
    view.run('speedtestReloadProviders(); speedtestReloadProviders();');
    const requests = view.requestsFor('/api/speedtest/service/providerlist');
    requests[1].callback({providers:[], selectionMode:'adaptive'}, 'success');
    requests[0].callback({providers:[{id:'cloudflare', enabled:false}], selectionMode:'preferred'}, 'success');
    assert.equal(view.run('speedtestProviders.length'), 0);
});

test('a provider reset waits behind an in-flight URL save and wins over queued edits', () => {
    const view = openView();
    const input = registerAutosave(view, 'speedtest.cloudflareBaseUrl', 'provider-cloudflare', {
        value:'https://old.example/', provider:'cloudflare'
    });
    changeAutosave(input, 'https://first.example/');
    changeAutosave(input, 'https://second.example/');
    view.run(`speedtestResetProviderUrl('cloudflare', 'cloudflareBaseUrl', $('#reset-feedback'));`);
    assert.equal(view.request('/api/speedtest/settings/reset_provider_url/cloudflare'), undefined);
    view.request('/api/speedtest/settings/set').callback({result:'saved'}, 'success');
    assert.equal(view.requestCount('/api/speedtest/settings/set'), 1);
    const reset = view.request('/api/speedtest/settings/reset_provider_url/cloudflare');
    assert.ok(reset);
    reset.callback({result:'saved', field:'cloudflareBaseUrl', value:'https://speed.cloudflare.com'}, 'success');
    assert.equal(input.val(), 'https://speed.cloudflare.com');
    assert.equal(view.run(`speedtestAutosaveFields.get('speedtest.cloudflareBaseUrl').saved`),
        'https://speed.cloudflare.com');
});

test('a timed-out URL save releases a queued reset and allows retrying it', () => {
    const view = openView();
    const input = registerAutosave(view, 'speedtest.cloudflareBaseUrl', 'provider-cloudflare', {
        value:'https://old.example/', provider:'cloudflare'
    });
    changeAutosave(input, 'https://new.example/');
    view.run(`speedtestResetProviderUrl('cloudflare', 'cloudflareBaseUrl', $('#reset-feedback'));`);
    view.timeout();
    assert.equal(view.request('/api/speedtest/settings/reset_provider_url/cloudflare'), undefined);
    assert.equal(input.prop('disabled'), false);
    assert.equal(view.run('speedtestProviderBusy.size'), 0);
    assert.match(view.text('#reset-feedback'), /Unable to confirm.*Retry/);
    view.run(`speedtestRetryAutosave('provider-cloudflare');`);
    view.request('/api/speedtest/settings/reset_provider_url/cloudflare')
        .callback({result:'saved', field:'cloudflareBaseUrl', value:'https://speed.cloudflare.com'}, 'success');
    assert.equal(input.val(), 'https://speed.cloudflare.com');
});

test('shaper, behavior, and custom-server numbers use model bounds and optionality', () => {
    const groups = {
        shaper: [
            ['speedtest.shaper.threshold_down', 50, 100, true],
            ['speedtest.shaper.threshold_up', 50, 100, true],
            ['speedtest.shaper.days', 1, 30, true],
            ['speedtest.shaper.minchange', 0, 100, true]
        ],
        behavior: [
            ['speedtest.refreshInterval', 60, 525600, true],
            ['speedtest.maxCandidates', 1, 100, true],
            ['speedtest.pingSamples', 1, 10, true],
            ['speedtest.probeTimeout', 1, 20, true],
            ['speedtest.probeWorkers', 1, 32, true],
            ['speedtest.testDuration', 2, 30, true],
            ['speedtest.transferStreams', 1, 8, true]
        ],
        server: [
            ['server.bandwidth', 0, 1000000, false],
            ['server.port', 1, 65535, false]
        ]
    };
    const view = openView();
    for (const [group, fields] of Object.entries(groups)) {
        initializeIntegerInputs(view, group);
        assert.deepEqual(integerGroups[group].map(({id, min, max, required}) => [id, min, max, required]), fields);
        for (const [id, min, max, required] of fields) {
            const control = view.run(`$('[id="${id}"]')`);
            const onInput = control.handlers['input.speedtestInteger change.speedtestInteger'];
            assert.equal(control.attrs.type, 'number');
            assert.equal(control.attrs.min, min);
            assert.equal(control.attrs.max, max);
            assert.equal(control.props.required, required);
            for (const value of [String(min), String(max), ...(!required ? [''] : [])]) {
                control.val(value);
                onInput();
                assert.equal(control[0].validationMessage, '', `${id}: ${value}`);
            }
            for (const value of [String(min - 1), String(max + 1), '1.5', '1e0', ...(required ? [''] : [])]) {
                control.val(value);
                onInput();
                assert.match(control[0].validationMessage, /whole number/, `${id}: ${value}`);
            }
            control.val('');
            control[0].validity.badInput = true;
            onInput();
            assert.match(control[0].validationMessage, /whole number/, `${id}: browser bad input`);
        }
    }
});

test('shaper and behavior autosave reject invalid numbers and block unsafe actions', () => {
    const view = openView();
    initializeIntegerInputs(view, 'shaper');
    initializeIntegerInputs(view, 'behavior');
    const days = registerAutosave(view, 'speedtest.shaper.days', 'shaper', {value:'1'});
    const timeout = registerAutosave(view, 'speedtest.probeTimeout', 'behavior', {value:'1'});
    registerAutosave(view, 'speedtest.shaper.enabled', 'shaper', {type:'checkbox', checked:true});
    changeAutosave(days, '31');
    changeAutosave(timeout, '-1');
    view.run(`speedtestShaperRun('applyShaperAct', '/api/speedtest/shaper/apply');`);
    assert.equal(view.request('/api/speedtest/shaper/autosave'), undefined);
    assert.equal(view.request('/api/speedtest/settings/set'), undefined);
    assert.equal(view.request('/api/speedtest/shaper/apply'), undefined);

    changeAutosave(days, '02');
    changeAutosave(timeout, '03');
    assert.equal(days.val(), '2');
    assert.equal(timeout.val(), '3');
    view.request('/api/speedtest/shaper/autosave')
        .callback({result:'error', message:'Shaper save failed.'}, 'success');
    assert.equal(view.request('/api/speedtest/shaper/apply'), undefined);
    assert.equal(view.text('#speedtest-autosave-shaper'), 'Shaper save failed.');
    view.request('/api/speedtest/settings/set').callback({result:'saved'}, 'success');
    view.run(`speedtestShaperRun('applyShaperAct', '/api/speedtest/shaper/apply');`);
    assert.equal(view.request('/api/speedtest/shaper/apply'), undefined);
    view.run(`speedtestRetryAutosave('shaper');`);
    view.request('/api/speedtest/shaper/autosave').callback({result:'saved'}, 'success');
    view.run(`speedtestShaperRun('createShaperAct', '/api/speedtest/shaper/create');`);
    assert.ok(view.request('/api/speedtest/shaper/create'));
});

test('custom-server save guard prevents bad number input and preserves blank optional fields', () => {
    const view = openView();
    initializeIntegerInputs(view, 'server');
    const port = view.run(`$('[id="server.port"]')`);
    const bandwidth = view.run(`$('[id="server.bandwidth"]')`);
    port.val('');
    port[0].validity.badInput = true;
    bandwidth.val('');
    const blocked = view.run(`(() => {
        const event = {
            target:{closest: () => ({id:"btn_{{serverGrid['edit_dialog_id']}}_save"})},
            preventDefault() { this.prevented = true; },
            stopImmediatePropagation() { this.stopped = true; }
        };
        speedtestGuardServerSave(event);
        return event;
    })()`);
    assert.equal(blocked.prevented, true);
    assert.equal(blocked.stopped, true);
    assert.equal(port[0].focused, true);
    assert.equal(bandwidth.val(), '');

    port[0].validity.badInput = false;
    port.val('005201');
    const allowed = view.run(`(() => {
        const event = {
            target:{closest: () => ({id:"btn_{{serverGrid['edit_dialog_id']}}_save"})},
            preventDefault() { this.prevented = true; },
            stopImmediatePropagation() { this.stopped = true; }
        };
        speedtestGuardServerSave(event);
        return event;
    })()`);
    assert.equal(allowed.prevented, undefined);
    assert.equal(port.val(), '5201');
    assert.equal(bandwidth.val(), '');
});

test('provider URL validation matches each provider and autosaves only valid URLs', () => {
    const view = openView();
    const urlPrefix = 'https://locate.example.com/';
    const cases = [
        ['cloudflare', '', true],
        ['cloudflare', 'https://speed.example.com/path', true],
        ['cloudflare', 'https://speed.example.com/?0', false],
        ['librespeed', 'https://catalog.example.com/list?region=us', true],
        ['ndt7', 'https://locate.example.com/v2?policy=geo', true],
        ['ndt7', 'http://localhost:3000/api?policy=geo', true],
        ['ndt7', 'https://[::1]:8443/path', true],
        ['ndt7', 'ftp://locate.example.com/', false],
        ['ndt7', 'https://user:pass@locate.example.com/', false],
        ['ndt7', 'https://@locate.example.com/', false],
        ['ndt7', 'https://locate.example.com/#fragment', false],
        ['ndt7', 'https://locate.example.com/white space', false],
        ['ndt7', 'https://locate.example.com/\\path', false],
        ['ndt7', 'https://locate.example.com:65536/', false],
        ['ndt7', urlPrefix + 'a'.repeat(2048 - urlPrefix.length), true],
        ['ndt7', urlPrefix + 'a'.repeat(2049 - urlPrefix.length), false]
    ];
    for (const [provider, value, valid] of cases) {
        const message = view.run(`speedtestProviderUrlMessage(
            speedtestProviderUrlFields[${JSON.stringify(provider)}], ${JSON.stringify(value)})`);
        assert.equal(message === '', valid, `${provider}: ${value}`);
    }

    const url = registerAutosave(view, 'speedtest.cloudflareBaseUrl', 'provider-cloudflare', {
        value:'https://speed.cloudflare.com', provider:'cloudflare'
    });
    changeAutosave(url, 'ftp://invalid.example.com');
    assert.equal(view.request('/api/speedtest/settings/set'), undefined);
    assert.match(view.text('#speedtest-autosave-provider-cloudflare'), /Correct the highlighted field/);
    changeAutosave(url, 'https://speed.example.com');
    assert.equal(view.request('/api/speedtest/settings/set').data.speedtest.cloudflareBaseUrl, 'https://speed.example.com');
    view.request('/api/speedtest/settings/set')
        .callback({result:'failed', message:'Provider save failed.'}, 'success');
    assert.equal(view.text('#speedtest-autosave-provider-cloudflare'), 'Provider save failed.');
    view.run(`speedtestRetryAutosave('provider-cloudflare');`);
    view.request('/api/speedtest/settings/set').callback({result:'saved'}, 'success');
    assert.match(view.text('#speedtest-autosave-provider-cloudflare'), /All changes saved/);
});

test('selection-policy explanation does not alter the saved default network', () => {
    const view = openView();
    view.run(`
        $('[id="speedtest.defaultProvider"]').val('cloudflare');
        $('[id="speedtest.selectionMode"]').val('adaptive');
        speedtestUpdateSelectionPolicyNote();
    `);
    assert.match(view.text('#speedtest-selection-policy-note'), /saved default network is not preferred/);
    assert.equal(view.run(`$('[id="speedtest.defaultProvider"]').val()`), 'cloudflare');
    view.run(`$('[id="speedtest.selectionMode"]').val('preferred'); speedtestUpdateSelectionPolicyNote();`);
    assert.match(view.text('#speedtest-selection-policy-note'), /default network is preferred/);
});

test('reconciliation verifies an installation and retains the backend message', () => {
    const view = openView();
    view.run(`let outcome = null; speedtestReconcileProviderDependency('iperf3', value => outcome = value);`);
    view.respond('providerlist', {providers: [{
        id: 'iperf3', enabled: true, available: false,
        dependency: {installRequired: true, installProvider: 'other'}
    }]});
    assert.ok(view.request('/api/speedtest/service/installprovider/iperf3'));
    assert.equal(view.request('/api/speedtest/service/installprovider/other'), undefined);
    view.respond('installprovider/iperf3', {result: 'ok', message: 'Client installed.'});
    assert.equal(view.run('outcome'), null);
    view.respond('providerlist', {providers: [{
        id: 'iperf3', enabled: true, available: true, dependency: {}
    }]});
    assert.equal(view.run('outcome'), true);
    assert.equal(view.text('#speedtest-provider-install-status'), 'Client installed.');
});

test('reconciliation reports failed, incomplete, and missing-client outcomes', () => {
    const missing = openView();
    missing.run(`let outcome = null; speedtestReconcileProviderDependency('iperf3', value => outcome = value);`);
    missing.respond('providerlist', {providers: []});
    assert.equal(missing.run('outcome'), false);
    assert.match(missing.text('#speedtest-provider-install-status'), /Provider not found/);

    const failed = openView();
    failed.run(`let outcome = null; speedtestReconcileProviderDependency('iperf3', value => outcome = value);`);
    failed.respond('providerlist', {providers: [{
        id:'iperf3', enabled:true, available:false, dependency:{installRequired:true}
    }]});
    failed.respond('installprovider/iperf3', {result:'failed', message:'Package repository is unavailable.'});
    assert.equal(failed.run('outcome'), false);
    assert.equal(failed.text('#speedtest-provider-install-status'), 'Package repository is unavailable.');

    const incomplete = openView();
    incomplete.run(`let outcome = null; speedtestReconcileProviderDependency('iperf3', value => outcome = value);`);
    const unavailable = {providers: [{
        id:'iperf3', enabled:true, available:false, message:'Client cannot start.',
        dependency:{installRequired:true}
    }]};
    incomplete.respond('providerlist', unavailable);
    incomplete.respond('installprovider/iperf3', {result:'ok', message:'Package installed.'});
    incomplete.respond('providerlist', unavailable);
    assert.equal(incomplete.run('outcome'), false);
    assert.match(incomplete.text('#speedtest-provider-install-status'), /still unavailable.*Client cannot start/);
    assert.equal(incomplete.requestCount('/api/speedtest/service/installprovider/iperf3'), 1);
});

test('reconciliation preserves existing or shared clients and reports retained dependencies', () => {
    const existing = openView();
    existing.run(`let outcome = null; speedtestReconcileProviderDependency('iperf3', value => outcome = value);`);
    existing.respond('providerlist', {providers: [{
        id:'iperf3', enabled:false, available:true, dependency:{removeAllowed:false}
    }]});
    assert.equal(existing.run('outcome'), true);
    assert.equal(existing.request('/api/speedtest/service/removeprovider/iperf3'), undefined);

    const shared = openView();
    shared.run(`let outcome = null; speedtestReconcileProviderDependency('iperf3', value => outcome = value);`);
    const disabled = {providers: [{
        id:'iperf3', enabled:false, available:true, dependency:{removeAllowed:true}
    }]};
    shared.respond('providerlist', disabled);
    shared.respond('removeprovider/iperf3', {
        result:'ok', message:'iperf3 is still required by 1 installed package(s); leaving it in place.'
    });
    shared.respond('providerlist', disabled);
    assert.equal(shared.run('outcome'), false);
    assert.match(shared.text('#speedtest-provider-install-status'), /remains installed.*still required/);
    assert.equal(shared.requestCount('/api/speedtest/service/removeprovider/iperf3'), 1);
});

test('provider changes are serialized while consent or reconciliation is pending', () => {
    const view = openView();
    view.run(`
        speedtestProviderChange({
            id:'ookla', label:'Ookla', enabled:false, requiresConsent:true,
            consented:false, profile:{}
        }, true);
        speedtestProviderChange({id:'iperf3', enabled:true}, false);
    `);
    assert.equal(view.request('/api/speedtest/settings/toggle_provider/iperf3/0'), undefined);
    view.dialog().buttons[0].action({close() {}});
    view.run(`speedtestProviderChange({id:'iperf3', enabled:true}, false);`);
    assert.ok(view.request('/api/speedtest/settings/toggle_provider/iperf3/0'));
});

test('a provider toggle synchronizes both controls without resetting other unsaved settings', () => {
    const view = openView();
    view.run(`
        speedtestProviders = [{
            id:'iperf3', label:'iperf3', enabled:true, available:true,
            dependency:{removeAllowed:false}, capabilities:[]
        }];
        $('[id="speedtest.cloudflareBaseUrl"]').val('unsaved value');
        speedtestProviderChange(speedtestProviders[0], false);
    `);
    view.request('/api/speedtest/settings/toggle_provider/iperf3/0')
        .callback({result:'saved'}, 'success');
    const disabled = {providers:[{
        id:'iperf3', label:'iperf3', enabled:false, available:true,
        dependency:{removeAllowed:false}, capabilities:[]
    }], selectionMode:'preferred'};
    view.respond('providerlist', disabled);
    assert.equal(view.run('speedtestProviderBusy.size'), 1);
    view.respond('providerlist', disabled);
    assert.equal(view.run('speedtestProviderBusy.size'), 0);
    assert.equal(view.run(`$('[id="speedtest.iperf3Enabled"]').prop('checked')`), false);
    assert.equal(view.run(`$('[data-speedtest-provider-toggle="iperf3"]').prop('checked')`), false);
    assert.equal(view.run(`$('[id="speedtest.cloudflareBaseUrl"]').val()`), 'unsaved value');
});

test('factory reset requires confirmation and reloads only after success', () => {
    const view = openView();
    const endpoint = '/api/speedtest/settings/factory_reset';
    view.run('speedtestFactoryReset(); speedtestFactoryReset();');
    assert.equal(view.dialogCount(), 1);
    const confirmation = view.dialog();
    assert.match(confirmation.message, /agreements.*targets.*schedules/);
    assert.match(confirmation.message, /history.*rules.*MSS.*clients/);
    assert.match(confirmation.message, /Defaults enable Cloudflare, LibreSpeed, and iperf3/);
    assert.match(confirmation.message, /catalog checks may contact Cloudflare and LibreSpeed/);
    assert.equal(confirmation.buttons[1].cssClass, 'btn-danger');
    assert.equal(view.request(endpoint), undefined);
    confirmation.buttons[0].action(confirmation);
    assert.equal(view.request(endpoint), undefined);

    view.run('speedtestFactoryReset();');
    view.dialog().buttons[1].action(view.dialog());
    assert.equal(view.request(endpoint).data.confirm, '1');
    assert.equal(view.run('speedtestFactoryResetActive'), true);
    view.run('speedtestFactoryReset();');
    assert.equal(view.requestCount(endpoint), 1);
    view.request(endpoint).callback({result:'saved'}, 'success');
    assert.equal(view.reloadCount(), 1);
    assert.deepEqual(view.removedEvents, ['beforeunload']);
});

test('factory reset waits for pending operations and rechecks after confirmation', () => {
    for (const busy of [
        'speedtestRunRequestActive = true',
        'speedtestCatalogRefreshes = 1',
        'speedtestShaperMutations = 1',
        'speedtestTargetMutations = 1',
        'speedtestProviderBusy.add("ookla")',
        'speedtestAutosaveActive = {}',
        'speedtestAutosaveQueue.set("field", {})',
        'speedtestAutosaveFields.set("field", {uncertain:true})'
    ]) {
        const view = openView();
        view.run(busy + '; speedtestFactoryReset();');
        assert.equal(view.dialogCount(), 0, busy);
        assert.match(view.text('#speedtest-factory-reset-status'), /Wait for tests/);
    }

    const view = openView();
    view.run('speedtestFactoryReset();');
    const confirmation = view.dialog();
    view.run('speedtestProviderBusy.add("ndt7");');
    confirmation.buttons[1].action(confirmation);
    assert.equal(view.request('/api/speedtest/settings/factory_reset'), undefined);
    assert.match(view.text('#speedtest-factory-reset-status'), /changed while confirming/);
});

test('catalog checks and shaper mutations block a factory reset while pending', () => {
    const view = openView();
    assert.equal(view.run(`speedtestIsShaperMutation({
        type:'POST', url:'/api/speedtest/shaper/create'
    })`), true);
    assert.equal(view.run(`speedtestIsShaperMutation({
        type:'GET', url:'/api/speedtest/shaper/history'
    })`), false);
    view.run('speedtestRefreshServers(false); speedtestFactoryReset();');
    assert.equal(view.run('speedtestCatalogRefreshes'), 1);
    assert.equal(view.dialogCount(), 0);
    view.request('/api/speedtest/settings/refresh_servers/all/0')
        .callback({status:'unchanged'}, 'success');
    assert.equal(view.run('speedtestCatalogRefreshes'), 0);
    view.run('speedtestFactoryReset();');
    assert.equal(view.dialogCount(), 1);
});

test('factory reset reports unchanged errors and requires reload for uncertain outcomes', () => {
    const endpoint = '/api/speedtest/settings/factory_reset';
    const denied = openView();
    denied.run('speedtestFactoryReset();');
    denied.dialog().buttons[1].action(denied.dialog());
    denied.request(endpoint).callback({
        result:'error', state:'unchanged', message:'Traffic shaper privilege required.'
    }, 'success');
    assert.match(denied.text('#speedtest-factory-reset-status'), /privilege required/);
    assert.equal(denied.run(`$('#speedtest-factory-reset').prop('disabled')`), false);
    assert.equal(denied.reloadCount(), 0);

    for (const response of [
        {payload:{result:'partial'}, status:'success', message:/cron could not be restarted/},
        {payload:undefined, status:'timeout', message:/could not be confirmed/}
    ]) {
        const view = openView();
        view.run('speedtestFactoryReset();');
        view.dialog().buttons[1].action(view.dialog());
        view.request(endpoint).callback(response.payload, response.status);
        assert.equal(view.run('speedtestFactoryResetNeedsReload'), true);
        assert.equal(view.run('speedtestSettingsReady'), false);
        assert.match(view.dialog().message.value, response.message);
        assert.equal(view.reloadCount(), 0);
        view.dialog().buttons[0].action();
        assert.equal(view.reloadCount(), 1);
    }
});
