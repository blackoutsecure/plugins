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
const script = template.match(/<script>([\s\S]+)<\/script>/)[1];

function openView(reducedMotion = false) {
    const nodes = new Map();
    const requests = new Map();
    const frames = new Map();
    const dialogs = [];
    let frameId = 0;
    const makeNode = (tag) => {
        const node = {
            tag,
            attrs: {},
            props: {},
            value: '',
            children: [],
            handlers: {},
            text(value) {
                if (value === undefined) {
                    return this.value;
                }
                this.value = String(value);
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
            empty() {
                this.children = [];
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
            on(events, handler) {
                this.handlers[events] = handler;
                return this;
            },
            off(events) {
                delete this.handlers[events];
                return this;
            }
        };
        for (const method of [
            'hide', 'show', 'toggle', 'css', 'removeClass', 'toggleClass',
            'addClass', 'each', 'ready'
        ]) {
            node[method] = () => node;
        }
        return node;
    };
    const $ = (selector) => {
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
        document: {
            createElementNS(_namespace, tag) {
                return {
                    tag, children: [], attrs: {},
                    append(...children) { this.children.push(...children); },
                    setAttribute(name, value) { this.attrs[name] = value; }
                };
            }
        },
        window: {matchMedia: () => ({matches: reducedMotion})},
        performance: {now: () => 0},
        setInterval: () => 1,
        clearInterval() {},
        requestAnimationFrame(callback) {
            frames.set(++frameId, callback);
            return frameId;
        },
        cancelAnimationFrame: (id) => frames.delete(id),
        ajaxCall: (url, data, callback) => requests.set(url, {data, callback}),
        BootstrapDialog: {
            TYPE_WARNING: 'warning',
            show(config) {
                dialogs.push(config);
                return config;
            }
        }
    });
    vm.runInContext(script, context);
    return {
        run: (source) => vm.runInContext(source, context),
        text: (selector) => $(selector).text(),
        respond: (url, payload) => requests
            .get('/api/speedtest/service/' + url).callback(payload, 'success'),
        request: (url) => requests.get(url),
        dialog: () => dialogs.at(-1),
        dialogCount: () => dialogs.length,
        frame(time) {
            const scheduled = [...frames.values()];
            frames.clear();
            scheduled.forEach((callback) => callback(time));
        },
        frames
    };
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
    assert.equal(view.frames.size, 0);
});

test('streamed readings animate, but the run response owns the final totals', () => {
    const view = openView();
    view.run(`speedtestProviders = [{enabled: true, available: true}];
        speedtestRun('auto', 'auto');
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
        const groups = speedtestProbeBullets(checks, checks[0], true);
        ({groups, firstRanked:checks[0].server});
    `);
    const [cloudflare, ookla] = result.groups.children;
    const [provider, list] = cloudflare.children;
    assert.equal(provider.children[0].attrs.href, 'https://speed.cloudflare.com/');
    assert.equal(list.tag, 'ul');
    const targetLink = list.children[0].children[0].children[0];
    assert.equal(targetLink.attrs.href, 'https://speed.cloudflare.com/');
    assert.equal(targetLink.attrs.rel, 'noopener noreferrer');
    assert.deepEqual(ookla.children[1].children.map(item => item.children[0].children[0].value), ['Atlanta', 'Zionsville']);
    assert.equal(ookla.children[1].children[0].children[0].children[0].tag, 'span');
    assert.match(ookla.children[1].children[0].children.at(-1).value, /HTTP timeout/);
    assert.equal(result.firstRanked, 'Zionsville');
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
    assert.equal(view.dialog().message.children.length >= 4, true);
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

test('an already accepted provider enables without another disclosure', () => {
    const view = openView();
    view.run(`
        speedtestProviderChange(
            {
                id: 'ndt7',
                label: 'M-Lab NDT7',
                enabled: false,
                requiresConsent: true,
                consented: true,
                profile: {}
            },
            true
        );
    `);
    assert.equal(view.dialogCount(), 0);
    const request = view.request('/api/speedtest/settings/toggle_provider/ndt7/1');
    assert.ok(request);
    assert.equal(request.data.acceptConsent, undefined);
});

test('About lists every provider engine and explains whether it is usable', () => {
    const view = openView();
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
                requiresConsent: false,
                consented: true
            },
            {
                providerId: 'ookla',
                name: 'Speedtest.net (Ookla)',
                version: 'Speedtest by Ookla 1.2.0',
                status: 'available',
                enabled: true,
                activeServers: 11,
                role: 'Native CLI / official / optional package speedtest',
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
                requiresConsent: false,
                consented: true
            }
        ]
    });
    const rendered = view.run(`
        $('#speedtest-about-dependencies').children.map(function(row) {
            return {
                provider: row.children[0].children[0].value,
                use: row.children[2].children[0].children[1].value,
                status: row.children[3].children[0].value
            };
        })
    `);
    assert.equal(rendered.length, 3);
    assert.deepEqual(
        Array.from(rendered, row => row.provider),
        ['Cloudflare', 'Speedtest.net (Ookla)', 'iperf3']
    );
    assert.match(rendered[0].use, /active target/);
    assert.match(rendered[1].use, /active target/);
    assert.match(rendered[2].use, /configure an operator-managed target/);
    assert.ok(Array.from(rendered).every(row => row.status === 'available'));
});
