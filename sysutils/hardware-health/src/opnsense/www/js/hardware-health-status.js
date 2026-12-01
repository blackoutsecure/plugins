export function hardwareStatus(state, description) {
    const variants = {
        ok: ['fa-check', 'text-success', 'Healthy'],
        attention: ['fa-exclamation-triangle', 'text-warning', 'Attention'],
        warning: ['fa-exclamation-triangle', 'text-warning', 'Warning'],
        critical: ['fa-times-circle', 'text-danger', 'Critical'],
        neutral: ['fa-minus', 'text-muted', 'Not applicable'],
        unknown: ['fa-question-circle', 'text-muted', 'Unknown']
    };
    const kind = Object.hasOwn(variants, state) ? state : 'unknown';
    const [icon, color, fallback] = variants[kind];
    const label = typeof description === 'string' && description.trim() ? description : fallback;
    const indicator = $('<span class="hw-status-icon"></span>')
        .attr('role', 'img').attr('data-state', kind).attr('aria-label', label).attr('title', label);
    $('<i class="fa fa-fw"></i>').attr('aria-hidden', 'true').addClass(icon).addClass(color).appendTo(indicator);
    return indicator;
}
