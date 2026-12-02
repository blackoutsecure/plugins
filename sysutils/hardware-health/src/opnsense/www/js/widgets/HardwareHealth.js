// OPNsense cache-busts dashboard widgets, but not their imported modules.
import { temperatureDisplay } from '/ui/js/hardware-health-temperature.js?v=c62ee36394c90356';
import { hardwareStatus } from '/ui/js/hardware-health-status.js?v=d06dfaa14bafcea6';

export default class HardwareHealth extends BaseWidget {
    constructor(config) {
        super(config);
        this.tickTimeout = 30;
    }

    getMarkup() {
        return $('<div class="table-responsive hw-vitals-content"></div>');
    }

    async onMarkupRendered() {
        this.content = $('[data-widget-instance-id]').filter((_, node) =>
            node.getAttribute('data-widget-instance-id') === this.id
        ).find('.hw-vitals-content').first();
        if (this.content.length !== 1) {
            throw new Error('Hardware Vitals mounted content was not found');
        }
        await this.onWidgetTick();
    }

    async onWidgetTick() {
        const data = await this.ajaxCall('/api/hardwarehealth/status/dashboard');
        this.content.empty();
        const showMessage = (state, message) => {
            const row = $('<p></p>').appendTo(this.content);
            hardwareStatus(state, message).attr('aria-hidden', 'true').appendTo(row);
            $('<span></span>').text(message).appendTo(row);
        };
        if (!data) {
            showMessage('critical', this.translations.collector_failed);
            return;
        }
        if (data.status !== 'present') {
            const state = ['disabled', 'stale', 'not_exposed'].includes(data.status) ? data.status : 'collector_failed';
            showMessage(state === 'collector_failed' ? 'critical' : state === 'stale' ? 'warning' : 'neutral',
                this.translations[state]);
            return;
        }

        const table = $('<table class="table table-condensed table-striped"></table>').appendTo(this.content);
        const body = $('<tbody></tbody>').appendTo(table);
        const temperature = temperatureDisplay(data.temperature_display_unit);
        const add = (name, value, state) => {
            const row = $('<tr></tr>').appendTo(body);
            $('<th scope="row"></th>').text(name).appendTo(row);
            const cell = $('<td></td>').appendTo(row);
            if (state) hardwareStatus(state, name + ': ' + value).attr('aria-hidden', 'true').appendTo(cell);
            $('<span></span>').text(value).appendTo(cell);
        };
        const disks = data.nvme ?? [];
        const warnings = disks.filter(disk => Number.isInteger(disk.critical_warning) && disk.critical_warning > 0);
        if (warnings.length) {
            add(this.translations.warning, String(warnings.length), 'critical');
        } else if (disks.length) {
            const known = disks.every(disk => disk.critical_warning === 0);
            add(this.translations.warning, known ? '0' : '—', known ? 'ok' : 'unknown');
        }
        const hottest = disks.reduce((top, disk) => {
            const readings = [disk.temperature_c, ...Object.values(disk.sensors_c ?? {})].filter(Number.isFinite);
            if (!readings.length) return top;
            const celsius = Math.max(...readings);
            return !top || celsius > top.celsius ? {device: disk.device.replace(/^\/dev\//, ''), celsius} : top;
        }, null);
        if (hottest) {
            add(this.translations.hottest, `${hottest.device}: ${temperature.format(hottest.celsius)}`);
        }
        const links = (data.nic ?? []).filter(port => typeof port.link_up === 'boolean');
        if (links.length) {
            add(this.translations.links, `${links.filter(port => port.link_up).length} / ${links.length}`);
        }
        if (!disks.length && !hottest && !links.length) {
            add(this.translations.status, this.translations.not_exposed, 'neutral');
        }
        if (data.sampled_at) {
            $('<p class="small"></p>').text(new Date(data.sampled_at).toLocaleString()).appendTo(this.content);
        }
    }
}
