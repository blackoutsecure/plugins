<style>
  .hw-content {
    --hw-divider: color-mix(in srgb, currentColor 22%, transparent);
    --hw-wash: color-mix(in srgb, currentColor 6%, transparent);
    --hw-link: color-mix(in srgb, currentColor 72%, #c03e14);
    --hw-info: #187b9c;
    --hw-success: #278055;
    --hw-warning: #b4771b;
    --hw-danger: #c44949;
    --hw-plot-primary: color-mix(in srgb, currentColor 55%, var(--hw-info));
    --hw-plot-secondary: color-mix(in srgb, currentColor 55%, #7862a6);
    border-color: var(--hw-divider);
    padding: 24px;
  }
  html:has(link[rel="stylesheet"][href*="/ui/themes/opnsense-dark/build/css/main.css"]) .hw-content {
    color-scheme: dark;
  }
  .hw-content :is(a:not(.btn, [role="tab"], .showhelp), .btn-link) {
    color: var(--hw-link);
    text-decoration: underline;
    text-underline-offset: .15em;
  }
  .hw-content :is(a:not(.btn), .btn-link):is(:hover, :focus-visible) { color: inherit; }
  .hw-content :is(a, button, input, select, summary, [tabindex]):focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
  }
  .hw-content :where(.form-control) {
    color: inherit;
    background-color: var(--hw-wash);
    border-color: color-mix(in srgb, currentColor 62%, transparent);
  }
  .hw-content .form-control::placeholder { color: color-mix(in srgb, currentColor 82%, transparent); opacity: 1; }
  .hw-content :is(.form-control:disabled, .form-control[readonly]) { background-color: var(--hw-wash); }
  .hw-content :where(select.form-control option) { color: CanvasText; background-color: Canvas; }
  .hw-content code { color: inherit; background-color: var(--hw-wash); }
  .hw-content .alert-info { --hw-state-tone: var(--hw-info); }
  .hw-content :is(.label-success, [data-state="ok"]) { --hw-state-tone: var(--hw-success); }
  .hw-content :is(.alert-warning, .label-warning, .text-warning, [data-state="warning"], [data-state="attention"]) {
    --hw-state-tone: var(--hw-warning);
  }
  .hw-content :is(.alert-danger, .label-danger, .text-danger, [data-state="critical"]) {
    --hw-state-tone: var(--hw-danger);
  }
  .hw-content .alert {
    color: inherit;
    background-color: color-mix(in srgb, var(--hw-state-tone, currentColor) 10%, transparent);
    border-color: color-mix(in srgb, var(--hw-state-tone, transparent) 55%, currentColor);
  }
  /* The native light theme forces white text on danger alerts. */
  .hw-content .alert.alert-danger { color: inherit !important; }
  .hw-content :is(.text-warning, .text-danger, .has-error .help-block, .has-error .control-label) {
    color: color-mix(in srgb, currentColor 78%, var(--hw-state-tone, var(--hw-danger)));
  }
  .hw-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px 24px; margin-bottom: 24px; }
  .hw-header > p { margin: 0; }
  .hw-brand { display: flex; align-items: center; gap: 12px; }
  .hw-brand-mark { display: flex; align-items: center; justify-content: center; flex: 0 0 60px; width: 60px; height: 60px; font-size: 2.5em; }
  .hw-brand h2 { font-size: 1.35em; margin: 0 0 0.2em; }
  .hw-brand p { margin: 0; }
  .hw-tabs { display: flex; flex-wrap: wrap; border-color: var(--hw-divider); }
  .hw-tabs > li { float: none; }
  .hw-content .hw-tabs > li > a {
    color: var(--hw-link);
    background-color: var(--hw-wash);
    border-color: var(--hw-divider);
  }
  .hw-content .hw-tabs > li > a:is(:hover, :focus-visible) { color: inherit; }
  .hw-content .hw-tabs > li.active > a { color: inherit; font-weight: 600; border-top-color: var(--hw-link); }
  .hw-content .tab-content { padding-top: 24px; }
  .hw-content :is(.panel-default, .panel-default > .panel-heading, .panel-footer) { border-color: var(--hw-divider); }
  .hw-table-wrap { max-height: 28em; overflow: auto; }
  .hw-table-wrap table, .hw-table-wrap thead, .hw-table-wrap thead tr,
  .hw-table-wrap thead th { background-color: inherit; }
  .hw-table-wrap thead th { position: sticky; top: 0; z-index: 1; }
  .hw-sort { border: 0; background: transparent; color: inherit; font: inherit; font-weight: bold; text-align: left; min-height: 32px; padding: 4px; }
  .hw-copy { min-width: 44px; min-height: 32px; }
  .hw-actions, .hw-range, #hw-firmware-links { display: flex; flex-wrap: wrap; gap: 8px; }
  .hw-actions { margin: 16px 0; }
  .hw-actions .btn, .hw-range .btn, #hw-firmware-check { min-height: 44px; }
  .hw-range { margin: 8px 0 0; }
  .hw-timeline-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px 32px; align-items: flex-end; }
  .hw-timeline-coverage p { margin: 4px 0 0; }
  .hw-cursor { margin: 20px 0 16px; }
  .hw-cursor input { max-width: 30em; accent-color: var(--hw-link); }
  .hw-cursor p { margin: 6px 0 0; }
  .hw-chart-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  .hw-chart-grid .panel { margin: 0; min-width: 0; }
  .hw-chart-grid .panel-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; min-height: 48px; padding-block: 8px; }
  .hw-chart-interface { display: flex; align-items: center; gap: 6px; }
  .hw-chart-interface label { margin: 0; font-weight: normal; }
  .hw-chart-interface select { width: auto; max-width: 100%; }
  .hw-chart { display: block; width: 100%; height: 176px; cursor: crosshair; touch-action: pan-y; }
  .hw-chart-legend { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 6px 0 0; }
  .hw-chart-legend li { display: inline-flex; align-items: baseline; gap: 6px; overflow-wrap: anywhere; }
  .hw-chart-key { align-self: center; flex: 0 0 20px; width: 20px; height: 4px; }
  .hw-chart-key[data-tone="primary"] { color: var(--hw-plot-primary); }
  .hw-chart-key[data-tone="secondary"] { color: var(--hw-plot-secondary); }
  .hw-chart-legend strong { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .hw-chart-caption { margin: 12px 0 0; }
  .hw-overview-heading { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 16px; margin-bottom: 12px; }
  .hw-overview-heading h2 { font-size: 1.3em; margin: 0; }
  .hw-overview-heading p { margin: 0; }
  .hw-overview-status { margin: 0 0 16px; padding: 10px 12px; overflow-wrap: anywhere; }
  .hw-overview-state-line { display: flex; align-items: center; gap: 6px; }
  #hw-overview-diagnosis { margin: 4px 0 0; max-width: 75ch; }
  .hw-overview-status > a { display: inline-block; margin-top: 6px; }
  .hw-overview-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 16px; }
  .hw-overview-grid .panel { display: flex; flex-direction: column; margin: 0; min-width: 0; }
  .hw-overview-grid .panel-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .hw-overview-grid .panel-body { flex: 1; }
  .hw-overview-grid .panel-footer { display: flex; flex-wrap: wrap; gap: 6px 16px; line-height: 1.6; }
  .hw-category-state { flex: 0 0 auto; }
  .hw-status-icon { display: inline-flex; align-items: center; justify-content: center; line-height: 1; }
  .hw-status-icon > .fa { font-size: 1.1em; }
  .hw-content .hw-status-icon[data-state="ok"] > .fa { color: color-mix(in srgb, currentColor 35%, var(--hw-success)); }
  .hw-content .hw-status-icon:is([data-state="attention"], [data-state="warning"]) > .fa {
    color: color-mix(in srgb, currentColor 35%, var(--hw-warning));
  }
  .hw-content .hw-status-icon[data-state="critical"] > .fa { color: color-mix(in srgb, currentColor 35%, var(--hw-danger)); }
  .hw-content .hw-status-icon:is([data-state="neutral"], [data-state="unknown"]) > .fa {
    color: color-mix(in srgb, currentColor 65%, transparent);
  }
  .hw-overview-metric + .hw-overview-metric { border-top: 1px solid var(--hw-divider); padding-top: 10px; margin-top: 10px; }
  .hw-overview-metric { overflow-wrap: anywhere; }
  .hw-overview-line { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; }
  .hw-overview-reading { font-size: 1.28em; font-weight: bold; font-variant-numeric: tabular-nums; }
  .hw-overview-caption { margin: 2px 0 0; }
  .hw-overview-flag { font-weight: bold; white-space: nowrap; margin-left: 8px; }
  .hw-overview-flag .fa { margin-right: 3px; }
  .hw-overview-trend { width: 100%; height: 30px; display: block; margin-top: 4px; color: var(--hw-plot-primary); }
  .hw-overview-note { margin: 12px 0 0; }
  .hw-inventory { overflow-wrap: anywhere; }
  .hw-inventory h2 { font-size: 1.35em; margin: 0 0 4px; }
  .hw-inventory h3 { font-size: 1.18em; margin: 0; }
  .hw-inventory h4 { font-size: 1em; margin: 0; }
  .hw-inventory p { max-width: 75ch; }
  .hw-inventory section[tabindex="-1"] { scroll-margin-top: 16px; }
  .hw-inventory-symbols { position: absolute; width: 0; height: 0; }
  .hw-inventory-icon { display: block; flex: 0 0 22px; width: 22px; height: 22px; }
  .hw-inventory-nav, .hw-inventory-links { display: flex; flex-wrap: wrap; gap: 4px 16px; }
  .hw-inventory-nav { padding: 6px 0; margin: 12px 0 16px; border-block: 1px solid var(--hw-divider); }
  .hw-inventory-nav a, .hw-inventory-links a { display: inline-flex; align-items: center; min-height: 36px; }
  .hw-inventory-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr)); gap: 24px; }
  .hw-inventory > section, .hw-inventory-grid { margin-top: 24px; }
  .hw-inventory-grid > section { min-width: 0; }
  .hw-inventory-heading { display: flex; align-items: center; gap: 8px; padding: 0 0 8px; border-bottom: 1px solid var(--hw-divider); }
  .hw-inventory-brief {
    padding: 12px 16px; background-color: var(--hw-wash);
    border: 1px solid var(--hw-divider); border-radius: 4px;
  }
  #hw-detail-findings:focus-visible, #hw-all-findings:focus-visible { outline-color: var(--hw-info); }
  .hw-inventory-brief .hw-inventory-heading { border: 0; padding: 0; }
  #hw-all-findings { margin: 8px 0 0; padding-left: 1.35em; }
  #hw-all-findings.hw-findings-scrollable {
    max-height: 13em; overflow-y: auto; padding-right: 8px;
    scrollbar-width: thin; scrollbar-color: var(--hw-info) transparent;
  }
  #hw-all-findings.hw-findings-scrollable::-webkit-scrollbar { width: 8px; }
  #hw-all-findings.hw-findings-scrollable::-webkit-scrollbar-track { background: transparent; }
  #hw-all-findings.hw-findings-scrollable::-webkit-scrollbar-thumb {
    background: var(--hw-info); border: 0; border-radius: 4px;
  }
  #hw-all-findings.hw-findings-scrollable::-webkit-scrollbar-button { height: 0; }
  #hw-all-findings li + li { margin-top: 4px; }
  .hw-inventory-note { margin: 8px 0; }
  .hw-inventory-facts {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 16px; margin: 12px 0;
  }
  .hw-inventory-facts:empty { display: none; }
  .hw-inventory-fact dt { font-weight: normal; }
  .hw-inventory-fact dd { font-weight: 600; font-variant-numeric: tabular-nums; }
  .hw-inventory-subtle { display: block; font-size: .92em; font-weight: normal; }
  .hw-inventory-unit { padding: 12px 0; border-bottom: 1px solid var(--hw-divider); }
  .hw-inventory-unit .hw-inventory-facts { margin-bottom: 0; }
  .hw-inventory-unit-heading { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; }
  .hw-inventory-state { display: inline-flex; align-items: center; gap: 4px; font-size: .92em; font-weight: 600; line-height: 1.3; }
  .hw-link-status { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
  .hw-inventory-spare { display: block; width: 100%; max-width: 200px; height: 10px; margin-top: 3px; overflow: visible; }
  .hw-inventory-spare .hw-spare-track { fill: currentColor; opacity: .14; }
  .hw-inventory-spare .hw-spare-value { fill: var(--hw-plot-primary); }
  .hw-inventory-matrix { margin: 8px 0; width: 100%; table-layout: fixed; }
  .hw-inventory-matrix th, .hw-inventory-matrix td { padding: 8px 6px; vertical-align: top; }
  .hw-inventory-matrix thead th:last-child { width: 40%; }
  .hw-inventory-matrix thead { border-bottom: 1px solid var(--hw-divider); }
  .hw-inventory-matrix tbody tr + tr { border-top: 1px solid var(--hw-divider); }
  .hw-inventory-port { display: flex; align-items: flex-start; gap: 6px; }
  .hw-inventory-port .hw-inventory-icon { width: 18px; height: 18px; flex-basis: 18px; }
  .hw-inventory-port[data-carrier="active"] .hw-inventory-icon { color: var(--hw-plot-primary); }
  .hw-inventory-disclosure { border-bottom: 1px solid var(--hw-divider); }
  .hw-inventory-disclosure > summary {
    display: list-item; list-style-position: inside; cursor: pointer; min-height: 44px; padding: 11px 6px; font-weight: 600;
  }
  .hw-inventory-disclosure > summary:hover { background-color: var(--hw-wash); }
  .hw-inventory-count { margin-inline-start: 8px; font-weight: normal; }
  .hw-inventory-disclosure > .hw-table-wrap { margin: 0 0 8px; }
  .hw-inventory-disclosure .table { margin: 0; }
  .hw-inventory-disclosure .table-condensed :is(td, th) { padding: 6px 8px; }
  .hw-inventory-disclosure .table-condensed td { min-width: 7em; }
  .hw-inventory-disclosure .table-condensed td:last-child { min-width: 0; }
  .hw-interface-table { min-width: 1050px; }
  .hw-interface-table .hw-sort { white-space: nowrap; }
  .hw-interface-table .hw-interface-counters { white-space: pre-line; font-variant-numeric: tabular-nums; }
  .hw-interface-table .hw-interface-observation { min-width: 17em; }
  .hw-interface-table .hw-interface-name { white-space: nowrap; }
  .hw-sfp-table { min-width: 740px; table-layout: auto; }
  .hw-sfp-table .hw-sort { white-space: nowrap; }
  .hw-inventory-disclosure .hw-sfp-table td { min-width: 0; }
  .hw-inventory-disclosure .hw-sfp-table td.hw-sfp-module { min-width: 13em; }
  .hw-inventory-disclosure .hw-sfp-table td.hw-sfp-diagnostics { min-width: 13em; font-variant-numeric: tabular-nums; }
  .hw-sfp-detail + .hw-sfp-detail { margin-top: 3px; }
  .hw-sfp-label { font-weight: 600; margin-inline-end: 4px; }
  .hw-sfp-reference { display: inline-block; margin-top: 6px; }
  .hw-storage-table { min-width: 860px; table-layout: auto; }
  .hw-storage-table .hw-sort { white-space: nowrap; }
  .hw-inventory-disclosure .hw-storage-table td { min-width: 0; }
  .hw-storage-device { min-width: 13em; }
  .hw-storage-meta { display: block; margin-top: 3px; font-weight: normal; }
  .hw-storage-health { display: inline-flex; align-items: center; gap: 5px; }
  .hw-storage-counter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(10em, 1fr)); gap: 6px 16px; }
  .hw-inventory-disclosure .hw-storage-table td.hw-storage-counters { min-width: 22em; }
  .hw-storage-counter { font-variant-numeric: tabular-nums; }
  .hw-storage-counter-label { display: block; font-size: .9em; }
  .hw-storage-counter-value { font-weight: 600; }
  .hw-zfs-table { min-width: 760px; table-layout: auto; }
  .hw-zfs-table .hw-sort { white-space: nowrap; }
  .hw-inventory-disclosure .hw-zfs-table td { min-width: 0; }
  .hw-inventory-disclosure .hw-zfs-table td.hw-zfs-counters { min-width: 22em; }
  #hw-thermal { max-height: 20em; overflow-y: auto; }
  #hw-detail-tables .hw-filter { margin: 12px 0 4px; }
  .hw-filter { max-width: 32em; margin: 16px 0 24px; }
  .hw-detail-section { margin: 24px 0; }
  .hw-detail-section > summary { cursor: pointer; min-height: 44px; padding: 10px 0; font-weight: bold; }
  .hw-native-settings { margin: 0 0 12px; }
  .hw-native-settings > summary { display: list-item; list-style-position: inside; }
  .hw-native-settings li + li { margin-top: 6px; }
  #select-options_hardwarehealth\.general\.interfaces { display: none; }
  button.bs-placeholder[data-id="hardwarehealth.general.interfaces"]:not(:disabled) { color: inherit; }
  button.bs-placeholder[data-id="hardwarehealth.general.interfaces"] .filter-option-inner-inner { white-space: normal; overflow-wrap: anywhere; }
  #hw-firmware-check { padding-inline-start: 0; }
  .hw-firmware-result p { max-width: 75ch; margin: 4px 0; }
  .hw-firmware-result { margin: 24px 0; }
  .hw-firmware-result h3 { margin: 0 0 8px; }
  .hw-firmware-result time { display: block; margin-top: 8px; }
  .hw-firmware-source-details { margin: 12px 0; }
  .hw-firmware-source-details summary { cursor: pointer; min-height: 44px; padding: 8px 0; }
  .hw-firmware-source-details > summary { display: list-item; list-style-position: inside; }
  .hw-firmware-source-details li + li { margin-top: 12px; }
  .hw-firmware-source-details p { margin: 4px 0; }
  .hw-firmware-support-group { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 8px 0; }
  .hw-firmware-notes { max-height: 24em; overflow-y: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
  .hw-firmware-fields tbody th { width: 45%; }
  .hw-firmware-dates { margin: 12px 0 0; }
  .hw-firmware-date-labels { display: flex; justify-content: space-between; gap: 8px; }
  .hw-firmware-date-labels > div + div { text-align: end; }
  #hw-firmware-release-date.hidden + #hw-firmware-snapshot-date { text-align: start; }
  .hw-firmware-date-labels time { display: block; font-weight: 600; }
  #hw-firmware-age { font-weight: 600; }
  .hw-firmware-timeline { display: block; width: 100%; height: 24px; color: var(--hw-plot-primary); }
  .hw-firmware-coverage { display: inline-block; width: min(96px, 30%); height: 7px; margin-inline-start: 8px; color: var(--hw-plot-primary); }
  .hw-firmware-coverage rect:first-child { opacity: .18; }
  .hw-microcode-grid { margin-top: 12px; }
  .hw-microcode-packages thead th:first-child { width: 46%; }
  .hw-microcode-packages thead th:last-child { width: 30%; }
  .hw-microcode-note { margin: 12px 0 0; }
  #hw-microcode-message:empty { display: none; }
  .hw-catalog-feedback { margin: 8px 0; max-width: 75ch; overflow-wrap: anywhere; }
  .hw-catalog-feedback p { margin: 4px 0; }
  .hw-setting-prerequisites ul { padding-left: 1.4em; }
  #hw-about { scroll-margin-top: 16px; overflow-wrap: anywhere; }
  .hw-about-header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px 24px; }
  .hw-about-header h2 { margin: 0; }
  .hw-about h3 { font-size: 1.18em; margin: 20px 0 8px; }
  .hw-about p { max-width: 75ch; }
  .hw-about-version { margin: 8px 0 16px; }
  .hw-about-version dd { font-variant-numeric: tabular-nums; }
  .hw-about-table { table-layout: fixed; margin-bottom: 12px; }
  .hw-about-table code { white-space: normal; }
  .hw-about-table th:last-child { width: 40%; }
  .hw-about-package-kind { display: block; font-size: .92em; font-weight: normal; }
  .hw-about-context { display: block; margin-top: 4px; }
  .hw-about-microcode { margin-top: 24px; border-top: 1px solid var(--hw-divider); }
  .hw-about-microcode .hw-inventory-facts {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 12em), 1fr));
    padding: 10px 12px; background-color: var(--hw-wash);
  }
  .hw-about-microcode dd.hw-about-context { font-weight: normal; }
  .hw-about-context:empty { display: none; }
  .hw-about-microcode-table th:first-child { width: 42%; }
  .hw-about-microcode-table th:last-child { width: 29%; }
  .hw-about-details { border-bottom: 1px solid var(--hw-divider); }
  .hw-about-details > summary { display: list-item; list-style-position: inside; }
  @media (max-width: 1199px) {
    .hw-chart-grid { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 767px) {
    .hw-content { padding: 16px; }
    .hw-header { align-items: flex-start; flex-direction: column; }
    .hw-overview-grid { grid-template-columns: minmax(0, 1fr); }
    .hw-about-table { table-layout: auto; }
    .hw-about-table code { overflow-wrap: normal; }
  }
  @media (max-width: 359px) {
    .hw-inventory-facts { grid-template-columns: minmax(0, 1fr); }
  }
</style>

<div class="content-box hw-content">
  <div class="hw-header">
    <div class="hw-brand">
      <div class="hw-brand-mark" aria-hidden="true"><i class="fa fa-microchip"></i></div>
      <div>
        <h2>{{ lang._('Hardware Health') }}</h2>
        <p>{{ lang._('Physical condition, evidence, and hardware diagnostics') }}</p>
      </div>
    </div>
    <p id="hw-updated" role="status">{{ lang._('Loading') }}...</p>
  </div>
  <div id="hw-error" class="alert alert-warning hidden" role="alert"></div>
  <svg class="hw-inventory-symbols" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <symbol id="hw-symbol-pulse" viewBox="0 0 24 24">
      <path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M2 12h5l3-7 4 14 3-7h5"/>
    </symbol>
    <symbol id="hw-symbol-cpu" viewBox="0 0 24 24">
      <path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M6 6h12v12H6z M9 9h6v6H9z M9 3v3 M15 3v3 M9 18v3 M15 18v3 M3 9h3 M3 15h3 M18 9h3 M18 15h3"/>
    </symbol>
    <symbol id="hw-symbol-table" viewBox="0 0 24 24">
      <path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M3 5h18v14H3z M3 10h18 M3 14.5h18 M10 10v9"/>
    </symbol>
  </svg>
  <ul class="nav nav-tabs hw-tabs" role="tablist" aria-label="{{ lang._('Hardware sections') }}">
    <li class="active" role="presentation"><a id="hw-tab-overview" href="#hw-overview" data-toggle="tab" role="tab" aria-controls="hw-overview" aria-selected="true">{{ lang._('Overview') }}</a></li>
    <li role="presentation"><a id="hw-tab-timeline" href="#hw-timeline" data-toggle="tab" role="tab" aria-controls="hw-timeline" aria-selected="false" tabindex="-1">{{ lang._('History') }}</a></li>
    <li role="presentation"><a id="hw-tab-details" href="#hw-details" data-toggle="tab" role="tab" aria-controls="hw-details" aria-selected="false" tabindex="-1">{{ lang._('Devices & Inventory') }}</a></li>
    <li role="presentation"><a id="hw-tab-firmware" href="#hw-firmware" data-toggle="tab" role="tab" aria-controls="hw-firmware" aria-selected="false" tabindex="-1">{{ lang._('BIOS & UEFI') }}</a></li>
    <li role="presentation"><a id="hw-tab-settings" href="#hw-settings" data-toggle="tab" role="tab" aria-controls="hw-settings" aria-selected="false" tabindex="-1">{{ lang._('Settings') }}</a></li>
  </ul>
  <div class="tab-content">
    <div id="hw-overview" class="tab-pane active" role="tabpanel" aria-labelledby="hw-tab-overview" tabindex="0">
      <div class="hw-overview-heading">
        <h2>{{ lang._('Hardware at a glance') }}</h2>
        <p id="hw-overview-uptime"></p>
      </div>
      <div class="hw-overview-status alert alert-info" id="hw-overview-status">
        <div role="status">
          <div class="hw-overview-state-line">
            <span id="hw-overview-indicator"></span>
            <strong id="hw-overview-state">{{ lang._('Loading hardware readings') }}...</strong>
          </div>
          <p id="hw-overview-diagnosis" class="hidden"></p>
        </div>
        <a id="hw-findings-more" class="hw-details-link hidden" href="#hw-detail-findings"></a>
      </div>
      <div class="hw-overview-grid">
        <section class="panel panel-default" aria-labelledby="hw-compute-title">
          <div class="panel-heading">
            <h3 class="panel-title" id="hw-compute-title">{{ lang._('CPU') }}</h3>
            <span class="hw-category-state" id="hw-category-compute"></span>
          </div>
          <div class="panel-body" id="hw-quick-compute"></div>
          <div class="panel-footer">
            <a class="hw-details-link" href="#hw-detail-cpu">{{ lang._('CPU details') }}</a>
            <a class="hw-history-link" href="#hw-chart-title-cpu">{{ lang._('CPU temperature history') }}</a>
          </div>
        </section>
        <section class="panel panel-default" aria-labelledby="hw-cooling-title">
          <div class="panel-heading">
            <h3 class="panel-title" id="hw-cooling-title">{{ lang._('Thermal & Cooling') }}</h3>
            <span class="hw-category-state" id="hw-category-thermal"></span>
          </div>
          <div class="panel-body" id="hw-quick-cooling"></div>
          <div class="panel-footer">
            <a class="hw-details-link" href="#hw-detail-thermal">{{ lang._('Sensor details') }}</a>
            <a class="hw-history-link" href="#hw-chart-title-thermal">{{ lang._('System temperature history') }}</a>
          </div>
        </section>
        <section class="panel panel-default" aria-labelledby="hw-storage-title">
          <div class="panel-heading">
            <h3 class="panel-title" id="hw-storage-title">{{ lang._('Storage') }}</h3>
            <span class="hw-category-state" id="hw-category-storage"></span>
          </div>
          <div class="panel-body" id="hw-quick-storage"></div>
          <div class="panel-footer">
            <a class="hw-details-link" href="#hw-detail-storage">{{ lang._('Disk & pool details') }}</a>
            <a class="hw-history-link" href="#hw-chart-title-nvme">{{ lang._('NVMe temperature history') }}</a>
          </div>
        </section>
        <section class="panel panel-default" aria-labelledby="hw-network-title">
          <div class="panel-heading">
            <h3 class="panel-title" id="hw-network-title">{{ lang._('Network') }}</h3>
            <span class="hw-category-state" id="hw-category-network"></span>
          </div>
          <div class="panel-body" id="hw-quick-network"></div>
          <div class="panel-footer">
            <a class="hw-details-link" href="#hw-detail-network">{{ lang._('Network details') }}</a>
            <a class="hw-history-link" href="#hw-chart-title-nic" id="hw-overview-nic-history">{{ lang._('Link error history') }}</a>
            <a class="hw-history-link" href="#hw-chart-title-routing">{{ lang._('Default-route history') }}</a>
            <a href="/ui/routing/configuration">{{ lang._('Open Gateway Status') }}</a>
          </div>
        </section>
      </div>
      <p class="hw-overview-note">{{ lang._('Mini charts show up to 30 minutes of saved readings. Firmware-reported ACPI zones may stay steady while CPU temperatures change.') }}</p>
      <p class="hw-overview-note">
        {{ lang._('For utilization and gateway-quality history:') }} <a href="/ui/diagnostics/systemhealth">{{ lang._('OPNsense System Health') }}</a>.
        {{ lang._('For Disk and Swap usage:') }} <a href="/ui/core/dashboard">{{ lang._('Dashboard capacity widgets') }}</a>.
      </p>
    </div>
    <div id="hw-details" class="tab-pane hw-inventory" role="tabpanel" aria-labelledby="hw-tab-details" tabindex="0">
      <svg class="hw-inventory-symbols" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
        <symbol id="hw-symbol-port" viewBox="0 0 24 24">
          <path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M4 5h16v10h-4v4H8v-4H4z M8 8v4 M12 8v4 M16 8v4"/>
        </symbol>
        <symbol id="hw-symbol-disk" viewBox="0 0 24 24">
          <rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/>
          <circle cx="10" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/>
          <path d="M15 15h3" stroke="currentColor" stroke-width="1.5"/>
        </symbol>
        <symbol id="hw-symbol-thermal" viewBox="0 0 24 24">
          <path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z M12 10v7 M17 6h3 M17 10h3"/>
        </symbol>
      </svg>
      <h2>{{ lang._('Device inventory') }}</h2>
      <p>{{ lang._('Inspect the latest component readings, then open the underlying evidence when you need it.') }}</p>
      <nav class="hw-inventory-nav" aria-label="{{ lang._('Jump to an inventory section') }}">
        <a class="hw-details-link" href="#hw-detail-findings">{{ lang._('Findings') }}</a>
        <a class="hw-details-link" href="#hw-detail-network">{{ lang._('Network') }}</a>
        <a class="hw-details-link" href="#hw-detail-storage">{{ lang._('Storage') }}</a>
        <a class="hw-details-link" href="#hw-detail-cpu">{{ lang._('Platform') }}</a>
        <a class="hw-details-link" href="#hw-detail-thermal">{{ lang._('Cooling') }}</a>
        <a class="hw-details-link" href="#hw-detail-tables">{{ lang._('Inventory tables') }}</a>
        <a class="hw-details-link" href="#hw-detail-diagnostics">{{ lang._('Collection diagnostics') }}</a>
      </nav>
      <section id="hw-detail-findings" class="hw-inventory-brief" aria-labelledby="hw-findings-title" tabindex="-1">
        <div class="hw-inventory-heading">
          <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-pulse"/></svg>
          <h3 id="hw-findings-title">{{ lang._('Latest findings') }}</h3>
        </div>
        <ul id="hw-all-findings" aria-labelledby="hw-findings-title"></ul>
      </section>
      <div class="hw-inventory-grid">
        <section id="hw-detail-network" aria-labelledby="hw-routing-context-title" tabindex="-1">
          <div class="hw-inventory-heading">
            <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-port"/></svg>
            <h3 id="hw-routing-context-title">{{ lang._('Network ports') }}</h3>
          </div>
          <p class="hw-inventory-note" id="hw-routing-status"></p>
          <div id="hw-routing-context"></div>
          <details id="hw-inventory-spare-ports" class="hw-inventory-disclosure hidden">
            <summary>{{ lang._('Unassigned ports without carrier') }} <span id="hw-inventory-spare-count" class="hw-inventory-count"></span></summary>
            <div id="hw-inventory-spare-table"></div>
          </details>
          <p id="hw-recent-link-events" class="hw-inventory-note hidden"></p>
          <p class="hw-inventory-note">{{ lang._('Carrier and interface errors do not measure Internet reachability. Use Gateway Status for loss and latency.') }}</p>
          <div class="hw-inventory-links">
            <a href="/ui/routing/configuration">{{ lang._('Gateway Status') }}</a>
            <a href="/ui/routing/gateway_groups">{{ lang._('Gateway Groups') }}</a>
            <a href="/ui/diagnostics/systemhealth">{{ lang._('Gateway quality graphs') }}</a>
            <a href="/ui/diagnostics/log/core/gateways">{{ lang._('Gateway logs') }}</a>
          </div>
        </section>
        <section id="hw-detail-storage" aria-labelledby="hw-storage-health-title" tabindex="-1">
          <div class="hw-inventory-heading">
            <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-disk"/></svg>
            <h3 id="hw-storage-health-title">{{ lang._('Drives & pools') }}</h3>
          </div>
          <div id="hw-storage-summary"></div>
          <div class="hw-inventory-links">
            <a class="hw-history-link" href="#hw-chart-title-nvme">{{ lang._('NVMe temperature history') }}</a>
          </div>
        </section>
      </div>
      <div class="hw-inventory-grid">
        <section id="hw-detail-cpu" aria-labelledby="hw-platform-title" tabindex="-1">
          <div class="hw-inventory-heading">
            <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-cpu"/></svg>
            <h3 id="hw-platform-title">{{ lang._('Platform & processor') }}</h3>
          </div>
          <dl id="hw-platform" class="hw-inventory-facts"></dl>
          <details class="hw-inventory-disclosure">
            <summary>{{ lang._('System identifiers') }}</summary>
            <dl id="hw-platform-identifiers" class="hw-inventory-facts"></dl>
            <p id="hw-platform-no-identifiers" class="hw-inventory-note hidden">{{ lang._('System identifiers were not reported.') }}</p>
          </details>
          <details class="hw-inventory-disclosure">
            <summary>{{ lang._('Device profile') }}</summary>
            <p id="hw-device-profile-status" role="status"></p>
            <p id="hw-device-profile-fan"></p>
            <div id="hw-device-profile-evidence">
              <strong>{{ lang._('Profile facts') }}</strong>
              <ul id="hw-device-profile-facts"></ul>
              <strong>{{ lang._('Operating conditions and interpretation') }}</strong>
              <ul id="hw-device-profile-conditions"></ul>
              <div id="hw-device-profile-links" class="hw-actions"></div>
              <ul id="hw-device-profile-notes"></ul>
            </div>
          </details>
          <div class="hw-inventory-links">
            <a href="/ui/diagnostics/system/memory">{{ lang._('Native memory statistics') }}</a>
          </div>
        </section>
        <section id="hw-detail-thermal" aria-labelledby="hw-inventory-thermal-title" tabindex="-1">
          <div class="hw-inventory-heading">
            <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-thermal"/></svg>
            <h3 id="hw-inventory-thermal-title">{{ lang._('Temperatures & fans') }}</h3>
          </div>
          <p id="hw-inventory-fans" class="hw-inventory-note"></p>
          <div id="hw-thermal" tabindex="0" role="region" aria-label="{{ lang._('Temperature readings') }}"></div>
          <p class="hw-inventory-note">{{ lang._('Firmware-reported ACPI zones can stay steady while CPU core temperatures change.') }}</p>
          <div class="hw-inventory-links">
            <a class="hw-history-link" href="#hw-chart-title-thermal">{{ lang._('System temperature history') }}</a>
          </div>
        </section>
      </div>
      <section id="hw-detail-tables" aria-labelledby="hw-inventory-tables-title" tabindex="-1">
        <div class="hw-inventory-heading">
          <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-table"/></svg>
          <h3 id="hw-inventory-tables-title">{{ lang._('Inventory tables') }}</h3>
        </div>
        <p class="hw-inventory-note">{{ lang._('Open a table for device IDs, driver media, cumulative counters, or transceiver measurements.') }}</p>
        <div class="hw-filter"><label for="hw-hardware-filter">{{ lang._('Search inventory tables') }}</label>
          <input id="hw-hardware-filter" class="form-control" type="search" aria-controls="hw-hardware-tables"></div>
        <p id="hw-inventory-search-status" class="hw-inventory-note" role="status"></p>
        <div id="hw-hardware-tables"></div>
      </section>
      <section id="hw-detail-diagnostics" aria-labelledby="hw-inventory-diagnostics-title" tabindex="-1">
        <div class="hw-inventory-heading">
          <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-pulse"/></svg>
          <h3 id="hw-inventory-diagnostics-title">{{ lang._('Collection diagnostics') }}</h3>
        </div>
        <p class="hw-inventory-note">{{ lang._('Check why a reading is missing, disabled, or unavailable. Missing evidence is not a clean result.') }}</p>
        <details class="hw-inventory-disclosure">
          <summary>{{ lang._('Data-source health') }} <span id="hw-inventory-source-count" class="hw-inventory-count"></span></summary>
          <div id="hw-sources"></div>
        </details>
        <details class="hw-inventory-disclosure">
          <summary>{{ lang._('Provider capabilities') }}</summary>
          <div id="hw-capabilities"></div>
        </details>
      </section>
    </div>
    <div id="hw-timeline" class="tab-pane" role="tabpanel" aria-labelledby="hw-tab-timeline" tabindex="0">
      <p>{{ lang._('Hardware history connects sensor readings with logged events.') }}
        <a href="/ui/diagnostics/systemhealth">{{ lang._('Open Reporting Health for system performance graphs') }}</a>.
      </p>
      <div class="hw-timeline-toolbar">
        <div>
          <strong id="hw-range-label">{{ lang._('Time range') }}</strong>
          <div class="hw-range" role="group" aria-labelledby="hw-range-label">
            <button type="button" class="btn btn-default hw-window" data-seconds="900" aria-pressed="false">15m</button>
            <button type="button" class="btn btn-default hw-window active" data-seconds="3600" aria-pressed="true">1h</button>
            <button type="button" class="btn btn-default hw-window" data-seconds="21600" aria-pressed="false">6h</button>
            <button type="button" class="btn btn-default hw-window" data-seconds="86400" aria-pressed="false">24h</button>
            <button type="button" class="btn btn-default hw-window" data-seconds="604800" aria-pressed="false">7d</button>
          </div>
        </div>
        <div class="hw-timeline-coverage">
          <strong id="hw-history-note" role="status">{{ lang._('Loading stored history') }}...</strong>
          <p id="hw-history-status"></p>
        </div>
      </div>
      <div class="hw-cursor">
        <label for="hw-cursor">{{ lang._('Inspect a reading or event') }}</label>
        <input id="hw-cursor" type="range" min="0" max="1" value="0" disabled aria-describedby="hw-cursor-help">
        <p id="hw-cursor-help">{{ lang._('Use the slider or arrow keys to step through history. Hover to inspect, or select a chart position to keep it.') }}</p>
        <p id="hw-tooltip" role="status"></p>
      </div>
      <div class="hw-chart-grid">
        <section class="panel panel-default" aria-labelledby="hw-chart-title-cpu">
          <div class="panel-heading"><h3 class="panel-title" id="hw-chart-title-cpu" tabindex="-1">{{ lang._('CPU core temperatures') }} (<span class="hw-temperature-unit">°C</span>)</h3></div>
          <div class="panel-body">
            <canvas class="hw-chart" id="hw-chart-cpu" aria-hidden="true"></canvas>
            <ul class="hw-chart-legend list-unstyled" id="hw-legend-cpu"></ul>
          </div>
        </section>
        <section class="panel panel-default" aria-labelledby="hw-chart-title-thermal">
          <div class="panel-heading"><h3 class="panel-title" id="hw-chart-title-thermal" tabindex="-1">{{ lang._('System temperatures') }} (<span class="hw-temperature-unit">°C</span>)</h3></div>
          <div class="panel-body">
            <canvas class="hw-chart" id="hw-chart-thermal" aria-hidden="true"></canvas>
            <ul class="hw-chart-legend list-unstyled" id="hw-legend-thermal"></ul>
            <p class="hw-chart-caption">{{ lang._('ACPI zone 0 is read from hw.acpi.thermal.tz0.temperature. It is firmware-defined, can remain unchanged, and is not a substitute for CPU core temperature.') }}</p>
          </div>
        </section>
        <section class="panel panel-default" aria-labelledby="hw-chart-title-nvme">
          <div class="panel-heading"><h3 class="panel-title" id="hw-chart-title-nvme" tabindex="-1">{{ lang._('NVMe temperatures') }} (<span class="hw-temperature-unit">°C</span>)</h3></div>
          <div class="panel-body">
            <canvas class="hw-chart" id="hw-chart-nvme" aria-hidden="true"></canvas>
            <ul class="hw-chart-legend list-unstyled" id="hw-legend-nvme"></ul>
          </div>
        </section>
        <section class="panel panel-default" aria-labelledby="hw-chart-title-nic">
          <div class="panel-heading">
            <h3 class="panel-title" id="hw-chart-title-nic" tabindex="-1">{{ lang._('NIC errors per sample') }}</h3>
            <div class="hw-chart-interface">
              <label for="hw-chart-interface">{{ lang._('Interface') }}</label>
              <select class="form-control input-sm" id="hw-chart-interface" disabled></select>
            </div>
          </div>
          <div class="panel-body">
            <canvas class="hw-chart" id="hw-chart-nic" aria-hidden="true"></canvas>
            <ul class="hw-chart-legend list-unstyled" id="hw-legend-nic"></ul>
          </div>
        </section>
        <section class="panel panel-default" aria-labelledby="hw-chart-title-routing">
          <div class="panel-heading"><h3 class="panel-title" id="hw-chart-title-routing" tabindex="-1">{{ lang._('Current default route & failover') }}</h3></div>
          <div class="panel-body">
            <canvas class="hw-chart" id="hw-chart-routing" aria-hidden="true"></canvas>
            <ul class="hw-chart-legend list-unstyled" id="hw-legend-routing"></ul>
            <p class="hw-chart-caption">{{ lang._('This plot records which interface carried the FreeBSD default route. Gateway loss, latency and failover policy remain in OPNsense Gateway Status.') }}</p>
          </div>
        </section>
      </div>
      <p class="hw-chart-caption">{{ lang._('Ticks above the plots mark logged events. Gaps mean there were no comparable readings; NIC counters that reset are not plotted as zero.') }}</p>
      <section class="hw-detail-section" aria-label="{{ lang._('Events') }}">
        <h2>{{ lang._('Hardware events') }}</h2>
        <div class="hw-filter"><label for="hw-events-filter">{{ lang._('Filter events') }}</label>
          <input id="hw-events-filter" class="form-control" type="search"></div>
        <div id="hw-events-table"></div>
      </section>
    </div>
    <div id="hw-settings" class="tab-pane" role="tabpanel" aria-labelledby="hw-tab-settings" tabindex="0">
      <p>{{ lang._('Hardware reads are read-only. Serial numbers, asset tags and raw log messages are not exposed.') }}
        <a href="#hw-about">{{ lang._('About and dependencies') }}</a>.
      </p>
      <p>{{ lang._('Changes are saved and applied automatically. Text fields save after a short pause or when you leave the field.') }}</p>
      <details class="hw-detail-section hw-native-settings">
        <summary>{{ lang._('Settings managed by OPNsense') }}</summary>
        <ul>
          <li><a href="/system_advanced_misc.php#help_for_thermal_hardware">{{ lang._('Thermal sensor hardware') }}</a> — {{ lang._('Choose the system sensor driver. This plugin only reads sensors that FreeBSD exposes.') }}</li>
          <li><a href="/ui/interfaces/assignment">{{ lang._('Interface assignments') }}</a> — {{ lang._('Assign network ports. The monitored interfaces below only filter this plugin’s readings.') }}</li>
          <li><a href="/ui/diagnostics/systemhealth">{{ lang._('Reporting Health') }}</a> — {{ lang._('Manage native performance graphs. Hardware alerts do not cover CPU usage, memory, swap or filesystem capacity.') }}</li>
          <li><a href="/ui/core/firmware#updates">{{ lang._('OPNsense updates') }}</a> — {{ lang._('Check for software and package updates. The BIOS/UEFI catalog check below is separate.') }}</li>
        </ul>
      </details>
      <div id="hw-setting-prerequisites" class="alert alert-info hw-setting-prerequisites hidden" role="status">
        <ul>
          <li id="hw-sampling-prerequisite" class="hidden">{{ lang._('Sample interval, retention and NVMe fault logging require the sampler.') }}</li>
          <li id="hw-sharing-prerequisite" class="hidden">{{ lang._('Dashboard, local and Reporting Health feeds require the sampler and metrics sharing. Feed choices are remembered.') }}</li>
        </ul>
      </div>
      {{ partial("layout_partials/base_form", ['fields': generalForm, 'id': 'frm_HwSettings']) }}
      <p id="hw-interface-inventory-status" class="hidden" role="status"></p>
      <p id="hw-rrd-link"><a href="/ui/diagnostics/systemhealth">{{ lang._('Open Reporting Health') }}</a> — {{ lang._('Use its Settings tab to enable native graphing.') }}</p>
      <p id="hw-syslog-links">
        <a href="/ui/diagnostics/log/core/system#search=hardware-health">{{ lang._('View plugin log messages') }}</a>
        · <a href="/ui/syslog">{{ lang._('System logging settings') }}</a>
      </p>
      <div id="hw-catalog-feedback" class="hw-catalog-feedback hidden">
        <p id="hw-settings-firmware-recommendation" role="status">{{ lang._('Reading local hardware identity...') }}</p>
        <p id="hw-catalog-identity" class="hidden"></p>
        <a id="hw-catalog-diagnostics-link" href="#hw-firmware-diagnostics">{{ lang._('View detection diagnostics or report an issue') }}</a>
        <button type="button" class="btn btn-link hidden" id="hw-catalog-retry">{{ lang._('Reload saved readings') }}</button>
      </div>
      <p id="hw-settings-dependency-status" role="status" aria-live="polite"></p>
      <p id="hw-settings-result" role="status" aria-live="polite"></p>
      <button class="btn btn-default hidden" type="button" id="hw-settings-retry">{{ lang._('Retry saving settings') }}</button>
      <section class="hw-detail-section" aria-labelledby="hw-reset-title">
        <h2 id="hw-reset-title">{{ lang._('Factory defaults') }}</h2>
        <p id="hw-reset-help">{{ lang._('Restore every Hardware Health setting to the package defaults, including display units, sampling, retention, alert thresholds, optional readers, sharing and firmware references. Unsaved edits are discarded. Saved readings, existing graphs, installed packages and all other firewall settings are preserved. Normal retention cleanup still applies.') }}</p>
        <button class="btn btn-danger" type="button" id="hw-reset" aria-describedby="hw-reset-help">{{ lang._('Restore factory defaults') }}</button>
      </section>
      <section class="hw-detail-section" aria-labelledby="hw-settings-firmware-title">
        <h2 id="hw-settings-firmware-title" tabindex="-1">{{ lang._('Firmware checks') }}</h2>
        <p id="hw-settings-firmware-selection" class="hidden"></p>
        <p id="hw-firmware-check-help">{{ lang._('Wait for your catalog choice to finish saving before checking. The official catalog sees your public IP; no hardware identifiers are sent, and no firmware is downloaded or installed.') }}</p>
        <button class="btn btn-link" type="button" id="hw-firmware-check" aria-describedby="hw-firmware-check-help">{{ lang._('Check BIOS/UEFI catalog') }}</button>
        <div class="hw-firmware-result" aria-live="polite">
          <h3 id="hw-firmware-status">{{ lang._('Not checked') }}</h3>
          <p id="hw-firmware-message"></p>
          <time id="hw-firmware-checked"></time>
        </div>
        <div id="hw-firmware-release" class="hidden">
          <p id="hw-firmware-latest"></p>
          <details id="hw-firmware-release-notes" class="hw-firmware-source-details hidden">
            <summary>{{ lang._('Release notes') }}</summary>
            <pre id="hw-firmware-notes" class="hw-firmware-notes" tabindex="0"></pre>
          </details>
        </div>
        <details id="hw-firmware-sources" class="hw-firmware-source-details hidden">
          <summary>{{ lang._('Official sources') }}</summary>
          <div id="hw-firmware-links"></div>
        </details>
        <details id="hw-catalog-issues" class="hw-firmware-source-details hidden">
          <summary>{{ lang._('Catalog check diagnostics') }}</summary>
          <ul id="hw-catalog-issue-list"></ul>
        </details>
      </section>
      <section id="hw-about" class="hw-detail-section hw-about" aria-labelledby="hw-about-title" tabindex="-1">
        <div class="hw-about-header">
          <h2 id="hw-about-title">{{ lang._('About Hardware Health') }}</h2>
          <a href="https://github.com/blackoutsecure/plugins/tree/master/sysutils/hardware-health" target="_blank" rel="noopener noreferrer">{{ lang._('Source on GitHub') }}</a>
        </div>
        <dl class="hw-about-version">
          <dt>{{ lang._('Hardware Health package') }}</dt>
          <dd id="hw-package-os-hardware-health" data-package="os-hardware-health">{{ lang._('Checking...') }}</dd>
        </dl>
        <section class="hw-about-microcode" aria-labelledby="hw-about-microcode-title">
          <h3 id="hw-about-microcode-title">{{ lang._('CPU microcode') }}</h3>
          <dl class="hw-inventory-facts">
            <div class="hw-inventory-fact"><dt>{{ lang._('Reported processor') }}</dt><dd id="hw-about-cpu">{{ lang._('Waiting for evidence') }}</dd>
              <dd id="hw-about-cpu-source" class="hw-about-context"></dd></div>
            <div class="hw-inventory-fact"><dt>{{ lang._('Execution context') }}</dt><dd id="hw-about-runtime">{{ lang._('Not verified') }}</dd></div>
            <div class="hw-inventory-fact"><dt>{{ lang._('Running revision') }}</dt><dd id="hw-about-revision">{{ lang._('Waiting for evidence') }}</dd></div>
          </dl>
          <p id="hw-settings-microcode-recommendation" role="status"></p>
          <table class="table table-condensed table-striped hw-about-table hw-about-microcode-table">
            <caption class="sr-only">{{ lang._('CPU microcode plugin applicability and installed versions') }}</caption>
            <thead>
              <tr><th scope="col">{{ lang._('Plugin') }}</th><th scope="col">{{ lang._('Applies here') }}</th><th scope="col">{{ lang._('Local package') }}</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row"><code>os-cpu-microcode-intel</code></th>
                <td id="hw-about-intel">{{ lang._('Checking...') }}</td><td data-package="os-cpu-microcode-intel">{{ lang._('Checking...') }}</td></tr>
              <tr><th scope="row"><code>os-cpu-microcode-amd</code></th>
                <td id="hw-about-amd">{{ lang._('Checking...') }}</td><td data-package="os-cpu-microcode-amd">{{ lang._('Checking...') }}</td></tr>
            </tbody>
          </table>
          <p>{{ lang._('Microcode plugins can apply updates at boot on a matching physical host. An installed package does not prove that its revision is running.') }}</p>
          <div class="hw-actions">
            <button type="button" class="btn btn-default" id="hw-evidence-retry">{{ lang._('Reload saved readings') }}</button>
            <a class="btn btn-link" id="hw-about-microcode-link" href="#hw-microcode-title">{{ lang._('View CPU evidence') }}</a>
          </div>
        </section>
        <h3 id="hw-dependency-title">{{ lang._('Dependencies') }}</h3>
        <p>{{ lang._('SQLite, smartmontools, dmidecode, curl and x86info are required package dependencies. Repository installs resolve them automatically; local package installs need the dependencies installed or their package archives alongside the plugin. SMART and extended DMI readings remain optional in Settings. Changing these settings does not install or remove packages.') }}</p>
        <p id="hw-dependencies-status" role="status">{{ lang._('Checking local packages and commands...') }}</p>
        <table class="table table-condensed table-striped hw-about-table" aria-labelledby="hw-dependency-title">
          <thead>
            <tr>
              <th scope="col">{{ lang._('Package or driver') }}</th>
              <th scope="col">{{ lang._('Status and version') }}</th>
              <th scope="col">{{ lang._('Used for') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row"><code>sqlite3</code><span class="hw-about-package-kind">{{ lang._('Required') }}</span></th>
              <td data-package="sqlite3">{{ lang._('Checking...') }}</td>
              <td>{{ lang._('Local sample history') }}</td>
            </tr>
            <tr>
              <th scope="row"><code>smartmontools</code><span class="hw-about-package-kind">{{ lang._('Required') }}</span></th>
              <td data-package="smartmontools">{{ lang._('Checking...') }}</td>
              <td>{{ lang._('NVMe model and firmware; optional ATA SMART') }}
                <span id="hw-about-smart-guidance" class="hw-about-context"></span></td>
            </tr>
            <tr>
              <th scope="row"><code>dmidecode</code><span class="hw-about-package-kind">{{ lang._('Required') }}</span></th>
              <td data-package="dmidecode">{{ lang._('Checking...') }}</td>
              <td>{{ lang._('Extended system, board and BIOS identity') }}
                <span id="hw-about-dmi-guidance" class="hw-about-context"></span></td>
            </tr>
            <tr>
              <th scope="row"><code>curl</code><span class="hw-about-package-kind">{{ lang._('Required') }}</span></th>
              <td data-package="curl">{{ lang._('Checking...') }}</td>
              <td>{{ lang._('Manual BIOS/UEFI catalog checks') }}</td>
            </tr>
            <tr>
              <th scope="row"><code>x86info</code><span class="hw-about-package-kind">{{ lang._('Required') }}</span></th>
              <td data-package="x86info">{{ lang._('Checking...') }}</td>
              <td>{{ lang._('Reads the running microcode revision; does not apply updates') }}
                <span id="hw-about-x86info-guidance" class="hw-about-context"></span></td>
            </tr>
            <tr>
                <th scope="row"><code>efivar(8)</code><span class="hw-about-package-kind">{{ lang._('FreeBSD base-system tool') }}</span></th>
                <td id="hw-about-efi-reader">{{ lang._('Checking...') }}</td>
                <td>{{ lang._('Read-only Secure Boot and EFI setup-mode state. Only these two variables are queried; keys and boot entries are never read or changed.') }}</td>
            </tr>
            <tr>
              <th scope="row"><code>ncthwm(4)</code><span class="hw-about-package-kind">{{ lang._('Optional FreeBSD kernel driver') }}</span></th>
              <td id="hw-about-fan-driver">{{ lang._('Checking...') }}</td>
              <td>{{ lang._('Fan RPM on supported Nuvoton controllers; a module file does not establish that the driver is loaded or attached.') }}
                <span id="hw-about-fan-readings" class="hw-about-context"></span></td>
            </tr>
            <tr>
              <th scope="row"><code>pchtherm(4)</code><span class="hw-about-package-kind">{{ lang._('FreeBSD kernel driver') }}</span></th>
              <td id="hw-about-thermal-driver">{{ lang._('Checking...') }}</td>
              <td>{{ lang._('Chipset temperature on supported hardware. Supplied by FreeBSD, not installed or loaded by this plugin; a module file does not establish attachment or compatibility.') }}
                <span id="hw-about-thermal-readings" class="hw-about-context"></span></td>
            </tr>
          </tbody>
        </table>
        <div class="hw-actions">
          <button class="btn btn-default" type="button" id="hw-dependencies-retry">{{ lang._('Recheck dependencies') }}</button>
          <a class="btn btn-link" href="/ui/core/firmware#packages">{{ lang._('Open OPNsense Packages') }}</a>
          <a class="btn btn-link" href="/ui/core/firmware#plugins">{{ lang._('Open OPNsense Plugins') }}</a>
          <a class="hw-details-link btn btn-link" href="#hw-detail-diagnostics">{{ lang._('View collection diagnostics') }}</a>
        </div>
        <details class="hw-detail-section hw-about-details">
          <summary>{{ lang._('Optional companion plugins') }}</summary>
          <table class="table table-condensed table-striped hw-about-table">
            <caption class="sr-only">{{ lang._('Optional companion plugins') }}</caption>
            <thead>
              <tr>
                <th scope="col">{{ lang._('Plugin') }}</th>
                <th scope="col">{{ lang._('Status and version') }}</th>
                <th scope="col">{{ lang._('Used for') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr><th scope="row"><code>os-smart</code></th><td data-package="os-smart">{{ lang._('Checking...') }}</td><td>{{ lang._('Provides smartmontools and its own SMART tools') }}</td></tr>
              <tr><th scope="row"><code>os-dmidecode</code></th><td data-package="os-dmidecode">{{ lang._('Checking...') }}</td><td>{{ lang._('Provides dmidecode and its own dashboard widget') }}</td></tr>
            </tbody>
          </table>
        </details>
      </section>
      <section class="hw-detail-section" aria-labelledby="hw-export-title">
        <h2 id="hw-export-title">{{ lang._('Export diagnostics') }}</h2>
        <p>{{ lang._('Exports use the snapshot loaded on this page. The Timeline time range limits samples and events. The filter below applies only to CSV.') }}</p>
        <div class="hw-filter"><label for="hw-filter">{{ lang._('Filter CSV rows') }}</label>
          <input id="hw-filter" class="form-control" type="search"></div>
        <div class="hw-actions" role="group" aria-label="{{ lang._('Diagnostic exports') }}">
          <button class="btn btn-default" id="hw-json" type="button">{{ lang._('Export JSON') }}</button>
          <button class="btn btn-default" id="hw-csv" type="button">{{ lang._('Export filtered CSV') }}</button>
        </div>
      </section>
    </div>
    <div id="hw-firmware" class="tab-pane hw-inventory" role="tabpanel" aria-labelledby="hw-tab-firmware" tabindex="0">
      <svg class="hw-inventory-symbols" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
        <symbol id="hw-symbol-bios" viewBox="0 0 24 24">
          <path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M6 4h12v16H6z M6 8H3m3 4H3m3 4H3m15-8h3m-3 4h3m-3 4h3m-12-5h6m-6 4h4"/>
        </symbol>
        <symbol id="hw-symbol-firmware-dates" viewBox="0 0 24 24">
          <path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M3 12h18M5 8v8m7-11v8m7-5v8"/>
        </symbol>
      </svg>
      <h2>{{ lang._('BIOS & UEFI') }}</h2>
      <p>{{ lang._('Inspect the last saved firmware, boot method, and CPU microcode readings.') }}
        <a id="hw-firmware-settings-link" href="#hw-settings-firmware-title">{{ lang._('Open firmware checks in Settings') }}</a>.
      </p>
      <p id="hw-firmware-context" role="status"></p>
      <p id="hw-firmware-extended-note" class="hw-inventory-note hidden">{{ lang._('Extended DMI reading is disabled. Enable dmidecode in Settings for reported firmware sizes and capability flags. This cannot recover identifiers that the firmware leaves blank or fills with placeholders.') }}</p>
      <p class="hw-inventory-note">{{ lang._('Saved firmware inventory') }}: <time id="hw-firmware-inventory-read">—</time>.
        {{ lang._('Static inventory refreshes periodically and after reader settings change. Page refresh reloads saved evidence; it does not scan or flash firmware.') }}</p>
      <div id="hw-firmware-errors" class="alert alert-warning hidden" role="alert">
        <strong>{{ lang._('Some firmware sources could not be read') }}</strong>
        <ul id="hw-firmware-error-list"></ul>
      </div>
      <div class="hw-inventory-grid">
        <section aria-labelledby="hw-firmware-reported-title">
          <div class="hw-inventory-heading">
            <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-bios"/></svg>
            <h3 id="hw-firmware-reported-title">{{ lang._('Reported firmware') }}</h3>
          </div>
          <dl class="hw-inventory-facts">
            <div class="hw-inventory-fact"><dt>{{ lang._('BIOS version') }}</dt><dd id="hw-firmware-version">—</dd></div>
            <div class="hw-inventory-fact"><dt>{{ lang._('BIOS vendor') }}</dt><dd id="hw-firmware-vendor">—</dd></div>
            <div class="hw-inventory-fact"><dt>{{ lang._('Boot method') }}</dt><dd id="hw-firmware-boot-mode">—</dd></div>
            <div class="hw-inventory-fact"><dt>{{ lang._('UEFI capability') }}</dt><dd id="hw-firmware-uefi">—</dd></div>
            <div class="hw-inventory-fact"><dt>{{ lang._('SMBIOS version') }}</dt><dd id="hw-firmware-smbios-version">—</dd></div>
            <div class="hw-inventory-fact"><dt>{{ lang._('Firmware ROM size') }}</dt><dd id="hw-firmware-rom-size">—</dd></div>
            <div class="hw-inventory-fact"><dt>{{ lang._('Secure Boot') }}</dt><dd id="hw-firmware-secure-boot">—</dd></div>
            <div class="hw-inventory-fact"><dt>{{ lang._('EFI setup mode') }}</dt><dd id="hw-firmware-setup-mode">—</dd></div>
          </dl>
          <p class="hw-inventory-note">{{ lang._('Boot method describes how the system started. UEFI capability describes what firmware supports. Neither reports Secure Boot status.') }}</p>
          <p id="hw-firmware-boot-security-note" class="hw-inventory-note"></p>
          <p class="hw-inventory-note">{{ lang._('Secure Boot and setup mode are separate read-only EFI-variable observations. Missing or unreadable values are unknown, not disabled. Firmware capability flags are vendor-reported, not compatibility or health tests.') }}</p>
        </section>
        <section aria-labelledby="hw-firmware-dates-title">
          <div class="hw-inventory-heading">
            <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-firmware-dates"/></svg>
            <h3 id="hw-firmware-dates-title">{{ lang._('Firmware dates') }}</h3>
          </div>
          <figure class="hw-firmware-dates">
            <div class="hw-firmware-date-labels">
              <div id="hw-firmware-release-date" class="hidden">{{ lang._('Reported BIOS release') }} <time id="hw-firmware-release-time"></time></div>
              <div id="hw-firmware-snapshot-date" class="hidden">{{ lang._('Inventory read') }} <time id="hw-firmware-inventory-time"></time></div>
            </div>
            <div id="hw-firmware-dates" class="hidden">
              <svg class="hw-firmware-timeline" viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true">
                <path d="M6 12H194" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>
                <path d="M6 7V17 M194 7V17" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>
                <line id="hw-firmware-boot-mark" x1="0" x2="0" y1="2" y2="12" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>
              </svg>
              <p id="hw-firmware-boot-date" class="hw-inventory-note">{{ lang._('Boot marker') }}: <time id="hw-firmware-boot-time"></time></p>
            </div>
            <p id="hw-firmware-date-note" class="hw-inventory-note">{{ lang._('Waiting for firmware identity.') }}</p>
            <figcaption>
              <p id="hw-firmware-age" class="hw-inventory-note"></p>
              <p class="hw-inventory-note">{{ lang._('These dates do not show when firmware was installed or whether an update is available.') }}</p>
            </figcaption>
          </figure>
        </section>
      </div>
      <section aria-labelledby="hw-firmware-support-title">
        <div class="hw-inventory-heading">
          <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-bios"/></svg>
          <h3 id="hw-firmware-support-title">{{ lang._('Motherboard support') }}</h3>
        </div>
        <p id="hw-firmware-support-message" role="status">{{ lang._('Reading manufacturer references...') }}</p>
        <p id="hw-firmware-manual-reference" class="hw-inventory-note"></p>
        <div id="hw-firmware-support-links"></div>
        <a id="hw-firmware-reference-settings" href="#hw-settings-firmware-title">{{ lang._('Edit manual motherboard reference in Settings') }}</a>
      </section>
      <section aria-labelledby="hw-microcode-title">
        <div class="hw-inventory-heading">
          <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-cpu"/></svg>
          <h3 id="hw-microcode-title" tabindex="-1">{{ lang._('CPU microcode') }}</h3>
        </div>
        <p id="hw-microcode-message" role="status">{{ lang._('Reading CPU microcode status...') }}</p>
        <div id="hw-microcode-data" class="hw-inventory-grid hw-microcode-grid hidden">
          <section aria-labelledby="hw-microcode-cpu-title">
            <h4 id="hw-microcode-cpu-title">{{ lang._('Running CPU') }}</h4>
            <table class="hw-inventory-matrix hw-firmware-fields" aria-labelledby="hw-microcode-cpu-title"><tbody id="hw-microcode-cpu"></tbody></table>
          </section>
          <section aria-labelledby="hw-microcode-packages-title">
            <h4 id="hw-microcode-packages-title">{{ lang._('Local packages') }}</h4>
            <table class="hw-inventory-matrix hw-microcode-packages" aria-labelledby="hw-microcode-packages-title">
              <thead><tr><th scope="col">{{ lang._('Component') }}</th><th scope="col">{{ lang._('Version') }}</th><th scope="col">{{ lang._('Status') }}</th></tr></thead>
              <tbody id="hw-microcode-packages"></tbody>
            </table>
          </section>
        </div>
        <p id="hw-microcode-plugins" class="hw-microcode-note hidden">
          <a href="/ui/core/firmware#plugins">{{ lang._('Open OPNsense Plugins') }}</a>
        </p>
      </section>
      <section aria-labelledby="hw-firmware-identity-title">
        <div class="hw-inventory-heading">
          <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-table"/></svg>
          <h3 id="hw-firmware-identity-title">{{ lang._('System, motherboard and BIOS details') }}</h3>
        </div>
        <p class="hw-inventory-note">{{ lang._('Counts show which fields were reported, not whether firmware is healthy. A BIOS vendor alone does not identify the motherboard.') }}</p>
        {% for group, label in ['system': 'System', 'board': 'Motherboard', 'bios': 'BIOS and UEFI'] %}
        <details class="hw-inventory-disclosure">
          <summary>{{ lang._(label) }} <span id="hw-firmware-fields-{{ group }}" class="hw-inventory-count"></span>
            <svg class="hw-firmware-coverage" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
              <rect width="100" height="8" fill="currentColor"/>
              <rect id="hw-firmware-meter-{{ group }}" width="0" height="8" fill="currentColor"/>
            </svg>
          </summary>
          <table class="hw-inventory-matrix hw-firmware-fields">
            <caption class="sr-only">{{ lang._(label) }}</caption>
            <tbody id="hw-firmware-{{ group }}"></tbody>
          </table>
        </details>
        {% endfor %}
      </section>
      <section aria-labelledby="hw-firmware-diagnostics-title">
        <div class="hw-inventory-heading">
          <svg class="hw-inventory-icon" aria-hidden="true"><use href="#hw-symbol-pulse"/></svg>
          <h3 id="hw-firmware-diagnostics-title">{{ lang._('Detection diagnostics') }}</h3>
        </div>
        <details id="hw-firmware-source-details" class="hw-inventory-disclosure hidden">
          <summary>{{ lang._('Data source details') }}</summary>
          <ul id="hw-firmware-notices"></ul>
        </details>
        <details class="hw-inventory-disclosure" id="hw-firmware-diagnostics">
          <summary>{{ lang._('Get detection diagnostics or report an issue') }}</summary>
          <p>{{ lang._('Review and copy this diagnostic, then paste it into a GitHub issue. It includes detection and field status, not raw logs or hardware identifiers.') }}</p>
          <p>{{ lang._('Describe what you expected and, if safe to share, add the public model and BIOS version. Do not paste serial numbers, IP addresses, configuration, or full logs.') }}</p>
          <pre id="hw-catalog-report" class="hw-firmware-notes" tabindex="0">{{ lang._('Reading hardware detection diagnostics...') }}</pre>
          <button class="btn btn-link" type="button" id="hw-catalog-copy" disabled>{{ lang._('Copy diagnostic') }}</button>
          <a href="https://github.com/opnsense/plugins/issues/new?title=Hardware%20Health%20BIOS%2FUEFI%20auto-detection%20report" target="_blank" rel="noopener noreferrer">{{ lang._('Open GitHub issue draft') }}</a>
          <p id="hw-catalog-copy-status" role="status"></p>
        </details>
      </section>
    </div>
  </div>
</div>
{% for script in hardwareScripts %}
<script src="{{ script }}"></script>
{% endfor %}
<script type="module">
import { temperatureDisplay } from '{{ hardwareTemperatureScript }}';
import { hardwareStatus } from '{{ hardwareStatusScript }}';

$(function () {
    'use strict';
    let snapshot = null, snapshotFailed = false, seconds = 3600, windowEnd, range, dependencies = null;
    let inventoryRows = [], eventRows = [], sourceRows = [], inventorySearching = false, snapshotRequest = 0;
    let snapshotPending = false;
    let refreshTimer = null, refreshInterval = null;
    const tableSorts = new Map(), inventoryDisclosures = new Map();
    const timeline = initHwTimeline();
    const findingsList = document.getElementById('hw-all-findings');
    const syncFindings = () => syncHwFindingsOverflow(findingsList);
    if (window.ResizeObserver) {
        const observer = new window.ResizeObserver(syncFindings);
        observer.observe(document.getElementById('hw-detail-findings'));
    } else $(window).on('resize', syncFindings);
    const text = value => value === null || value === undefined ? 'Not exposed' : String(value);
    const snapshotEnvironment = () => ['physical', 'virtual', 'container'].includes((snapshot?.meta || {}).environment) ?
        snapshot.meta.environment : 'unknown';
    function reportEnvironment(reported) {
        const values = ['physical', 'virtual', 'container', 'unknown'];
        const current = (snapshot?.meta || {}).environment;
        if (values.includes(reported) && values.includes(current) && reported !== current) return 'unknown';
        return values.includes(reported) ? reported : snapshotEnvironment();
    }
    const columns = ['table', 'name', 'value', 'section', 'field', 'interface', 'status', 'media',
        'counters', 'vendor', 'part_number', 'serial_number', 'date_code', 'capability',
        'temperature_c', 'voltage_v', 'receive_power_dbm', 'transmit_power_dbm', 'transmit_bias_ma',
        'location', 'vendor_id', 'device_id', 'rpm', 'activity',
        'timestamp', 'source', 'severity', 'message', 'reference', 'device', 'protocol', 'size', 'temperature', 'health'];
    const inventoryTypes = ['Hardware Identity', 'Interface Status', 'PCI Network', 'SFP', 'Fans', 'Storage', 'ZFS'];
    const tableColumns = {
        'Hardware Identity': ['section', 'field', 'value', 'reference'],
        'Interface Status': ['interface', 'status', 'media', 'counters', 'observation', 'reference'],
        'PCI Network': ['interface', 'location', 'vendor_id', 'device_id', 'vendor', 'device'],
        'SFP': ['interface', 'module', 'capability', 'diagnostics'],
        'Fans': ['name', 'rpm', 'activity'],
        'Storage': ['device', 'protocol', 'size', 'temperature', 'health', 'counters'],
        'ZFS': ['name', 'status', 'health', 'counters', 'scan'],
        'Events': ['timestamp', 'source', 'severity', 'message'],
        'Data-source availability': ['name', 'value']
    };
    const officialReferences = [
        {match: /^cwwk(?: technology)?$/i, name: 'CWWK', url: 'https://doc.x86pi.cn/#/docs/fs/VXCQuW3XQSosL8RRJL2ixp/161'},
        {match: /^(protectli)$/i, name: 'Protectli', url: 'https://kb.protectli.com/'},
        {match: /^(intel|genuineintel|intel corporation)$/i, name: 'Intel', url: 'https://www.intel.com/content/www/us/en/support.html'},
        {match: /^(amd|authenticamd|advanced micro devices(?:, inc\.)?)$/i, name: 'AMD', url: 'https://www.amd.com/en/support'},
        {match: /^(dell(?: inc\.)?)$/i, name: 'Dell', url: 'https://www.dell.com/support/home/'},
        {match: /^(lenovo)$/i, name: 'Lenovo', url: 'https://support.lenovo.com/'},
        {match: /^(supermicro(?: computer, inc\.)?)$/i, name: 'Supermicro', url: 'https://www.supermicro.com/en/support'},
        {match: /^(asustek computer inc\.|asus)$/i, name: 'ASUS', url: 'https://www.asus.com/support/'},
        {match: /^(asrock(?: inc\.)?)$/i, name: 'ASRock', url: 'https://www.asrock.com/support/'},
        {match: /^(gigabyte technology co\., ltd\.|gigabyte)$/i, name: 'GIGABYTE', url: 'https://www.gigabyte.com/Support'},
        {match: /^(hp|hewlett-packard)$/i, name: 'HP', url: 'https://support.hp.com/'},
        {match: /^(hewlett packard enterprise|hpe)$/i, name: 'HPE', url: 'https://support.hpe.com/'},
        {match: /^(samsung(?: electronics co\., ltd\.)?)$/i, name: 'Samsung', url: 'https://www.samsung.com/us/support/'},
        {match: /^(western digital|wdc|sandisk)$/i, name: 'Western Digital', url: 'https://support-en.wd.com/'},
        {match: /^(seagate technology(?: llc)?|seagate)$/i, name: 'Seagate', url: 'https://www.seagate.com/support/'},
        {match: /^(kingston(?: technology)?(?: company, inc\.)?)$/i, name: 'Kingston', url: 'https://www.kingston.com/en/support'},
        {match: /^(crucial|micron(?: technology, inc\.)?)$/i, name: 'Crucial', url: 'https://www.crucial.com/support'},
        {match: /^(solidigm)$/i, name: 'Solidigm', url: 'https://www.solidigm.com/support-page.html'},
        {match: /^(lite-on technology corporation|lite-on)$/i, name: 'Lite-On', url: 'https://www.liteon.com/en/support'}
    ];
    function officialReference(value) {
        if (typeof value !== 'string' || value.length > 128 || /[\u0000-\u001f]/.test(value)) return '';
        const found = officialReferences.find(item => item.match.test(value.trim()));
        return found ? found.url : '';
    }
    function showError(message) { $('#hw-error').text(message).removeClass('hidden'); }
    const sourceLabels = {
        present: 'Present', disabled: 'Disabled', not_exposed: 'Not exposed on this platform',
        command_not_installed: 'Command not installed', collector_failed: 'Collector failed',
        unavailable: 'Unavailable', permission_denied: 'Permission denied'
    };
    const hardwareStates = {ok: 'Healthy', attention: 'Attention', warning: 'Warning', critical: 'Critical', unknown: 'Unknown'};
    const capabilityStates = {
        supported: 'Supported', unavailable: 'Unavailable', dependency_missing: 'Dependency missing',
        permission_denied: 'Permission denied', disabled: 'Disabled', unsupported: 'Unsupported',
        degraded: 'Degraded', unknown: 'Unknown'
    };
    const inventory = initHwInventory(hardwareStates, capabilityStates, hardwareStatus);
    function sourceLabel(code) {
        return sourceLabels[code] || text(code);
    }
    function sourceDetail(issue) {
        let detail = issue.message || '';
        const packages = {dmidecode: 'dmidecode', smartctl: 'smartmontools'};
        const pkg = packages[issue.source];
        if (issue.code === 'disabled' && pkg && dependencies && dependencies[pkg] === false) {
            detail += ' The optional ' + issue.source + ' command is unavailable. Install or restore the ' + pkg +
                ' package from the OPNsense repository and enable the reader in Settings to use it.';
        }
        return detail;
    }
    function sourceRecords(sources, issues) {
        const records = Object.create(null);
        Object.entries(sources || {}).forEach(([name, code]) => { records[name] = {code, details: []}; });
        (issues || []).forEach(issue => {
            if (!records[issue.source]) records[issue.source] = {code: issue.code, details: []};
            const detail = sourceDetail(issue);
            if (detail) records[issue.source].details.push(detail);
        });
        return Object.entries(records).map(([name, record]) => {
            const status = sourceLabel(record.code), detail = record.details.join(' ');
            return {name, code: record.code, status, detail, value: status + (detail ? ' — ' + detail : '')};
        });
    }
    const evidenceRow = (table, name, value, fields) => ({table, name: text(name), value: text(value), ...fields});
    function renderSources() {
        const records = sourceRecords(snapshot.sources, snapshot.errors);
        sourceRows = records.map(item => evidenceRow('Data-source availability', item.name, item.value));
        inventory.renderDiagnostics(records, snapshot.capabilities || []);
    }
    let firmwareLoaded = false, firmwareIdentityRequest = 0, microcodeRequest = 0, catalogRequest = 0;
    let firmwareData = null, catalogData = null, catalogPending = false;
    let microcodeData = null, microcodeState = 'waiting';
    const microcodeEnvironments = {
        virtual: 'Virtual machine',
        container: 'FreeBSD jail or jail-backed container',
        physical: 'Direct OS context; no hypervisor detected',
        unknown: 'Not verified'
    };
    const hasCpuContext = data => Object.hasOwn(microcodeEnvironments, data?.environment);
    function validMicrocode(data) {
        return hasCpuContext(data) &&
            typeof data.recommendation === 'string' && data.recommendation.trim() !== '';
    }
    function microcodeVendor(data) {
        return data?.vendor_source !== 'conflicting' && ['Intel', 'AMD'].includes(data?.vendor) ? data.vendor : null;
    }
    function microcodeContext(data) {
        const reported = data?.environment;
        const sampled = snapshotFailed ? 'unknown' : snapshotEnvironment();
        const inconsistent = reported && reported !== 'unknown' && sampled !== 'unknown' && reported !== sampled;
        const environment = inconsistent ? 'unknown' : reported || sampled;
        return {environment, inconsistent, hostManaged: ['virtual', 'container'].includes(environment)};
    }
    function microcodeRevision(data, context) {
        if (context.hostManaged) return 'Managed by the underlying host';
        if (context.environment === 'unknown') return 'Not verified';
        const revisions = new Set((Array.isArray(data.revisions) ? data.revisions : [])
            .filter(value => typeof value === 'string' && /^0x[0-9a-f]{1,16}$/i.test(value))
            .map(value => value.toLowerCase().replace(/^0x0+(?=[0-9a-f])/, '0x')));
        const labels = {
            host_managed: 'Managed by the underlying host',
            reader_not_installed: 'Not read: x86info is not installed',
            reader_unavailable: 'Not read: x86info command unavailable',
            not_exposed: 'Not exposed by this platform'
        };
        return data.revision_status === 'present' && revisions.size ? [...revisions].join(', ') :
            labels[data.revision_status] || 'Could not read the revision';
    }
    function loadMicrocode() {
        const request = ++microcodeRequest;
        microcodeData = null;
        microcodeState = 'checking';
        renderReaderGuidance();
        $('#hw-microcode-message').text('Reading saved CPU microcode evidence...');
        for (const part of ['data', 'plugins']) $('#hw-microcode-' + part).toggleClass('hidden', true);
        const unavailable = (state, message) => {
            if (request !== microcodeRequest) return;
            microcodeState = state;
            $('#hw-microcode-message').text(message);
            renderReaderGuidance();
        };
        $.getJSON('/api/hardwarehealth/firmware/microcode').done(data => {
            if (request !== microcodeRequest) return;
            if (!validMicrocode(data)) {
                unavailable('unavailable', 'No saved CPU microcode evidence is available. Check local sampling and reload saved readings.');
                return;
            }
            microcodeData = data;
            microcodeState = 'ready';
            const context = microcodeContext(data);
            const physical = context.environment === 'physical';
            const pluginInstalled = data.plugin?.status === 'installed';
            const dataInstalled = data.data_package?.status === 'installed';
            const suggestPlugin = physical && microcodeVendor(data) && data.plugin?.status === 'not_installed' && !!data.plugin.name;
            const guidance = context.inconsistent ?
                'Virtualization readings disagree. Reload the page and verify where this system is running.' :
                data.recommendation;
            $('#hw-microcode-message').text(physical && pluginInstalled && dataInstalled ? '' : guidance);
            renderHwFirmwareRows($('#hw-microcode-cpu'), [
                ['Processor', data.model || 'Not reported'],
                ['CPU vendor', data.vendor || 'Not verified'],
                ['Execution context', microcodeEnvironments[context.environment]],
                ['Running revision', microcodeRevision(data, context)]
            ]);
            const packages = $('#hw-microcode-packages').empty();
            const packageStates = {installed: 'Installed', not_installed: 'Not installed', not_applicable: 'Not identified'};
            [
                ['OPNsense plugin', data.plugin], ['Microcode data', data.data_package], ['Revision reader', data.reader]
            ].forEach(([name, value]) => {
                const row = $('<tr></tr>').appendTo(packages), label = $('<th scope="row"></th>').text(name).appendTo(row);
                if (value?.name) $('<span class="hw-inventory-subtle"></span>').text(value.name).appendTo(label);
                $('<td></td>').text(value?.status === 'installed' ? (value.version || 'Not reported') : '—').appendTo(row);
                $('<td></td>').text(packageStates[value?.status] || 'Status unavailable').appendTo(row);
            });
            $('#hw-microcode-data').toggleClass('hidden', false);
            $('#hw-microcode-plugins').toggleClass('hidden', !suggestPlugin);
            renderReaderGuidance();
        }).fail(response => {
            if ([401, 403].includes(response?.status)) {
                unavailable('denied', 'This account cannot view CPU microcode evidence.');
            } else {
                unavailable('unavailable', 'Could not load CPU microcode evidence. Reload saved readings to retry.');
            }
        });
    }
    $('#hw-evidence-retry').on('click', () => { refresh(); firmwareLoaded = false; loadFirmware(); });
    $('#hw-about-microcode-link').on('click', event => {
        event.preventDefault();
        $('#hw-tab-firmware').tab('show');
        $('#hw-microcode-title').trigger('focus');
    });
    const firmwareFields = {
        system_manufacturer: 'System manufacturer', system_product: 'System model', system_version: 'System revision',
        system_sku: 'System SKU', system_family: 'System family', board_manufacturer: 'Motherboard manufacturer',
        board_product: 'Motherboard model', board_revision: 'Motherboard revision', bios_vendor: 'BIOS vendor',
        bios_version: 'BIOS version', bios_date: 'BIOS date', bios_revision: 'Platform firmware revision',
        firmware_revision: 'Embedded controller firmware revision', uefi_supported: 'UEFI capability (not boot mode)',
        smbios_version: 'SMBIOS version', smbios_entry_point: 'SMBIOS entry-point format',
        bios_rom_size: 'Firmware ROM size', bios_runtime_size: 'Firmware runtime size',
        firmware_upgradeable: 'Firmware upgrade capability', acpi_supported: 'ACPI capability',
        usb_legacy_supported: 'Legacy USB capability', bios_boot_specification_supported: 'BIOS boot specification capability',
        secure_boot_enabled: 'Secure Boot (EFI variable)', setup_mode: 'EFI setup mode (EFI variable)'
    };
    function catalogDetection(data, environment) {
        const identity = data.identity;
        const reported = key => typeof identity?.[key] === 'string' && identity[key].trim() !== '';
        const hasModel = reported('system_product') || reported('board_product');
        const matched = environment === 'physical' && hasModel && !identity.conflicting_fields &&
            typeof data.recommended_catalog === 'string' && !!data.recommended_catalog;
        return {reported, hasModel, matched};
    }
    function renderCatalogFeedback(data, environment, context) {
        const identity = data.identity;
        const {reported, hasModel, matched} = catalogDetection(data, environment);
        const fields = {
            System: ['system_manufacturer', 'system_product'],
            Motherboard: ['board_manufacturer', 'board_product'],
            BIOS: ['bios_vendor', 'bios_version']
        };
        const names = Object.entries(fields).flatMap(([label, keys]) => {
            const values = keys.filter(reported).map(key => identity[key]);
            return values.length ? [label + ': ' + values.join(' ')] : [];
        });
        const result = !identity ? (data.message || 'Hardware identity could not be read. Reload saved readings to retry.') :
            context || (identity.conflicting_fields ? 'No catalog recommended: the reported identity fields conflict.' :
                matched ? 'Auto-detected catalog: ' + data.recommended_catalog + '.' :
                hasModel ? 'No supported catalog matches the reported hardware.' :
                'No usable system or motherboard model was reported. The BIOS vendor alone cannot identify the board.');
        $('#hw-settings-firmware-recommendation').text(result);
        $('#hw-catalog-identity').text(names.join(' · ')).toggleClass('hidden', !names.length);
        $('#hw-catalog-retry').toggleClass('hidden', Boolean(identity));
    }
    function renderDetectionReport(data, environment) {
        const identity = data.identity;
        const pending = !identity && ['unavailable', 'not_exposed'].includes(data.inventory_status);
        const {reported, hasModel, matched} = catalogDetection(data, environment);
        const systems = {
            physical: 'Direct OS context; no hypervisor detected',
            virtual: 'Virtual machine',
            container: 'FreeBSD jail or jail-backed container',
            unknown: 'Unknown'
        };
        const outcome = pending ? 'Waiting for a current hardware sample' :
            !identity ? 'Identity unavailable' : environment !== 'physical' ? 'Host catalog not evaluated' :
            identity.conflicting_fields ? 'Conflicting identity' : matched ? 'Supported catalog matched' :
                hasModel ? 'No supported catalog matched' : 'System and motherboard model not reported';
        const issues = Array.isArray(data.errors) ? data.errors : [];
        const sources = ['sampler', 'virtualization', 'smbios', 'dmidecode', 'efi_secure_boot', 'efi_setup_mode'].map(name => {
            const issue = issues.find(item => item && item.source === name);
            const code = issue?.code || (name === 'sampler' ? data.inventory_status : null);
            const state = code && Object.hasOwn(sourceLabels, code) ? sourceLabels[code] :
                pending ? 'Waiting for sample' : identity && !issue ? 'No error reported' : 'Unknown';
            return name + ': ' + state;
        });
        const presence = Object.entries(firmwareFields).map(([key, label]) => {
            const available = typeof identity?.[key] === 'boolean' || reported(key);
            return label + ': ' + (pending ? 'Waiting for sample' : !identity ? 'Unknown' : available ? 'Reported' : 'Not reported');
        });
        $('#hw-catalog-report').text(['BIOS/UEFI auto-detection',
            'Environment: ' + (pending ? 'Not evaluated while waiting for sample' : systems[environment]),
            'Outcome: ' + outcome, '', 'Field availability:', ...presence, '', 'Data sources:', ...sources].join('\n'));
        $('#hw-catalog-copy').prop('disabled', false);
        $('#hw-catalog-copy-status').text('');
    }
    $('#hw-catalog-copy').on('click', () => {
        const status = $('#hw-catalog-copy-status');
        const fallback = 'Could not use the clipboard. Select and copy the diagnostic text above.';
        if (!navigator.clipboard?.writeText) { status.text(fallback); return; }
        navigator.clipboard.writeText($('#hw-catalog-report').text()).then(
            () => status.text('Diagnostic copied. Review it before posting.'), () => status.text(fallback));
    });
    $('#hw-catalog-diagnostics-link').on('click', event => {
        event.preventDefault();
        $('#hw-tab-firmware').tab('show');
        $('#hw-firmware-diagnostics').prop('open', true);
        $('#hw-firmware-diagnostics > summary').trigger('focus');
    });
    function openFirmwareSettings(event) {
        event.preventDefault();
        $('#hw-tab-settings').tab('show');
        $('#hw-settings-firmware-title').trigger('focus');
    }
    $('#hw-firmware-settings-link').on('click', openFirmwareSettings);
    $('#hw-firmware-reference-settings').on('click', openFirmwareSettings);
    function firmwareContext(environment) {
        return environment === 'container' ? 'FreeBSD jail detected. Visible identity can be inherited from the host.' :
            environment === 'virtual' ? 'Virtual machine detected. This is guest-reported identity.' :
            environment === 'unknown' ? 'Could not confirm this is a physical system. Verify before using identity to select host firmware.' : '';
    }
    function appendFirmwareIssue(issue, target) {
        const item = $('<li></li>').appendTo(target);
        $('<strong></strong>').text(issue.source + ': ' + sourceLabel(issue.code)).appendTo(item);
        if (issue.message) $('<p></p>').text(issue.message).appendTo(item);
    }
    function renderLocalFirmware(data) {
        const environment = data.identity ? reportEnvironment(data.environment) : 'unknown';
        const conflict = data.identity?.conflicting_fields ? 'Some identity fields disagree and cannot be verified.' : '';
        const unidentified = data.observation && environment === 'physical' && !catalogDetection(data, environment).hasModel ?
            'No usable system or motherboard model was reported. Verify the exact board before using firmware guidance.' : '';
        $('#hw-firmware-context').text(data.identity ? [firmwareContext(environment), conflict || unidentified].filter(Boolean).join(' ') :
            (data.message || 'Could not read hardware identity or access is denied.'));
        renderHwFirmwareEvidence(data, firmwareFields);
        renderHwFirmwareSupport(data, snapshot?.device_profile);
        renderDetectionReport(data, environment);
        const errors = $('#hw-firmware-error-list').empty(), notices = $('#hw-firmware-notices').empty();
        let hasFailure = false, hasNotice = false;
        (data.errors || []).forEach(issue => {
            const failed = issue.code === 'collector_failed' || issue.severity === 'error';
            hasFailure ||= failed;
            hasNotice ||= !failed;
            appendFirmwareIssue(issue, failed ? errors : notices);
        });
        $('#hw-firmware-errors').toggleClass('hidden', !hasFailure);
        $('#hw-firmware-source-details').toggleClass('hidden', !hasNotice);
    }
    function renderFirmwareCheck(data, manual) {
        const environment = data.identity ? reportEnvironment(data.environment) : 'unknown';
        const states = {
            not_checked: 'Not checked', identity_required: 'Identity required',
            manual_review: 'Manual review required', unsupported: 'Automated check unsupported',
            current: 'Matches latest official catalog', update_available: 'New BIOS/UEFI update available', failed: 'Check failed'
        };
        renderCatalogFeedback(data, environment, firmwareContext(environment));
        const selected = data.selected_catalog ? 'Catalog selection: ' + data.selected_catalog + '.' : '';
        $('#hw-settings-firmware-selection').text(selected).toggleClass('hidden', !selected);
        const unverifiedMatch = environment !== 'physical' && ['current', 'update_available'].includes(data.status);
        $('#hw-firmware-status').text(unverifiedMatch ? 'Manual review required' : (states[data.status] || 'Unknown result'));
        $('#hw-firmware-message').text(unverifiedMatch ?
            'Isolated or virtual runtime identity cannot establish the host update status. Consult the underlying host.' :
            (data.message || ''));
        const checkedAt = data.checked_at ? new Date(data.checked_at) : null;
        const checked = checkedAt && Number.isFinite(checkedAt.getTime());
        $('#hw-firmware-checked').text(checked ? 'Checked ' + checkedAt.toLocaleString() : '');
        if (checked) $('#hw-firmware-checked').attr('datetime', checkedAt.toISOString());
        else $('#hw-firmware-checked').removeAttr('datetime');
        const links = $('#hw-firmware-links').empty();
        let hasLinks = false;
        if (data.vendor) {
            [['Manufacturer', data.vendor.website], ['Support', data.vendor.support], ['Firmware / downloads', data.vendor.firmware]].forEach(([label, url]) => {
                if (typeof url === 'string' && /^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(url)) {
                    if (!hasLinks && environment !== 'physical') {
                        $('<p></p>').text('Manufacturer links use the reported identity and do not verify the physical host.').appendTo(links);
                    }
                    hasLinks = true;
                    $('<a class="btn btn-default" target="_blank" rel="noopener noreferrer"></a>').text(label)
                        .attr('href', url).appendTo(links);
                }
            });
        }
        const latest = data.latest;
        $('#hw-firmware-latest').text(latest ? 'Catalog version: ' + latest.version + ' — released ' + latest.released_at +
            (latest.bios_date ? ' — BIOS date ' + latest.bios_date : '') : '');
        if (latest && latest.source === 'https://docs.opnsense.org/hardware/bios.html' &&
            (!data.vendor || data.vendor.firmware !== latest.source)) {
            hasLinks = true;
            $('<a class="btn btn-default" target="_blank" rel="noopener noreferrer"></a>')
                .text('Deciso BIOS/UEFI releases').attr('href', latest.source).appendTo(links);
        }
        $('#hw-firmware-sources').toggleClass('hidden', !hasLinks);
        $('#hw-firmware-release').toggleClass('hidden', !latest);
        $('#hw-firmware-release-notes').toggleClass('hidden', !latest?.notes);
        $('#hw-firmware-notes').text(latest?.notes || '');
        const issues = manual ? data.errors || [] : [];
        const target = $('#hw-catalog-issue-list').empty();
        issues.forEach(issue => appendFirmwareIssue(issue, target));
        $('#hw-catalog-issues').toggleClass('hidden', !issues.length);
    }
    function renderFirmwareViews() {
        // A manual catalog check must not replace the cached identity or its source diagnostics.
        if (firmwareData) renderLocalFirmware(firmwareData);
        if (!catalogPending && (catalogData || firmwareData)) renderFirmwareCheck(catalogData || firmwareData, Boolean(catalogData));
    }
    function loadFirmware() {
        if (firmwareLoaded) return;
        firmwareLoaded = true;
        const request = ++firmwareIdentityRequest;
        loadMicrocode();
        const identityFailed = () => {
            if (request !== firmwareIdentityRequest) return;
            firmwareLoaded = false;
            firmwareData = {status: 'failed', message: 'Could not read hardware identity or access is denied.'};
            renderFirmwareViews();
        };
        $.getJSON('/api/hardwarehealth/firmware/identity').done(data => {
            if (request !== firmwareIdentityRequest) return;
            if (!data || typeof data.status !== 'string') { identityFailed(); return; }
            if (data.inventory_status && data.inventory_status !== 'present') {
                data = {...data, identity: null, environment: 'unknown', vendor: null,
                    recommended_catalog: null, observation: null};
            }
            if (data.status === 'failed' && !data.identity) firmwareLoaded = false;
            firmwareData = data;
            renderFirmwareViews();
        }).fail(identityFailed);
    }
    $('#hw-catalog-retry').on('click', () => { refresh(); firmwareLoaded = false; loadFirmware(); });
    $('a[href="#hw-firmware"]').on('shown.bs.tab', loadFirmware);
    $('a[href="#hw-settings"]').on('shown.bs.tab', loadFirmware);
    $('#hw-firmware-check').on('click', () => {
        if (catalogPending) return;
        const request = ++catalogRequest;
        catalogPending = true;
        const failed = {status: 'failed', message: 'Firmware check failed or access is denied. No update status could be established.'};
        $('#hw-firmware-check').prop('disabled', true);
        $('#hw-firmware-status').text('Checking official firmware catalog...');
        $('#hw-firmware-message').text('');
        $('#hw-firmware-checked').text('').removeAttr('datetime');
        $('#hw-firmware-release').toggleClass('hidden', true);
        $('#hw-catalog-issues').toggleClass('hidden', true);
        $.ajax({
            url: '/api/hardwarehealth/firmware/check', type: 'POST', dataType: 'json',
            contentType: 'application/json', data: '{}', timeout: 45000,
            success(data) { if (request === catalogRequest) catalogData = data?.status ? data : failed; },
            error() { if (request === catalogRequest) catalogData = failed; },
            complete() {
                if (request !== catalogRequest) return;
                catalogPending = false;
                renderFirmwareCheck(catalogData, true);
                $('#hw-firmware-check').prop('disabled', false);
            }
        });
    });
    function selectRange() {
        const end = windowEnd, start = end - seconds * 1000;
        const includes = time => time >= start && time <= end;
        const samples = [], times = [];
        let previous;
        (snapshot.timeline || []).forEach(sample => {
            const time = Date.parse(sample.timestamp);
            if (time < start && (!previous || time > previous.time)) previous = {sample, time};
            if (includes(time)) {
                samples.push(sample);
                times.push(time);
            }
        });
        const events = (snapshot.events || []).filter(item => !item.timestamp || includes(Date.parse(item.timestamp)));
        const markers = events.filter(item => item.timestamp)
            .map(event => ({time: Date.parse(event.timestamp), event})).sort((a, b) => a.time - b.time);
        range = {start, end, samples, events, markers, times, previous};
    }
    function download(name, content, type) {
        const url = URL.createObjectURL(new Blob([content], {type: type}));
        const link = document.createElement('a');
        link.href = url; link.download = name; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    const networkCounterLabels = {
        crc_errs: 'CRC errors', input_frames: 'Received frames', rx_errs: 'Receive errors',
        local_faults: 'Local faults', remote_faults: 'Remote faults',
        input_errors: 'Input errors', output_errors: 'Output errors'
    };
    const networkFaultKeys = ['crc_errs', 'rx_errs', 'local_faults', 'remote_faults', 'input_errors', 'output_errors'];
    function networkMedia(value) {
        const media = text(value).replace(/&lt;|&gt;/g, entity => entity === '&lt;' ? '<' : '>');
        const match = /^Ethernet autoselect \(([^<>]+) <([^<>]+)>\)$/.exec(media);
        if (!match) return media;
        const flags = match[2].split(',').map(flag => {
            flag = flag.trim();
            return flag === 'rxpause' ? 'RX pause' : flag === 'txpause' ? 'TX pause' : flag;
        });
        return [match[1].trim(), ...flags, 'autoselect'].filter(Boolean).join(' · ');
    }
    function networkCounters(counters) {
        const entries = Object.entries(counters || {});
        return entries.length ? entries.map(([key, value]) =>
            (Object.hasOwn(networkCounterLabels, key) ? networkCounterLabels[key] : key.replace(/_/g, ' ')) + ': ' +
            (Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString() : text(value))).join('\n') : 'Not exposed';
    }
    function networkObservation(nic) {
        const parts = [];
        if (nic.status === 'no carrier') parts.push('No carrier. If this port should be connected, check the cable and peer.');
        const compared = networkFaultKeys.flatMap(key => {
            const value = nic.fault_deltas?.[key];
            return Number.isSafeInteger(value) && value >= 0 ? [{key, value}] : [];
        });
        const increases = compared.filter(item => item.value > 0);
        if (increases.length) {
            parts.push('New since the previous comparable sample: ' + increases.map(item =>
                networkCounterLabels[item.key] + ' +' + item.value.toLocaleString()).join(', ') + '.');
            parts.push('Check the cable or transceiver, peer port, and error trend.');
        } else if (compared.length) {
            parts.push('No increases in available comparable error counters.');
        } else {
            parts.push('No comparable error counters; cumulative values may be historical.');
        }
        return parts.join(' ');
    }
    function buildInventoryRows() {
        const rows = [];
        const add = (...values) => rows.push(evidenceRow(...values));
        const board = snapshot.board || [];
        const identity = new Map();
        for (const {section, field, value} of board) {
            if (!identity.has(section)) identity.set(section, new Map());
            const fields = identity.get(section);
            if (!fields.has(field)) fields.set(field, value);
        }
        const identityField = (section, field) => identity.get(section)?.get(field);
        board.forEach(item => {
            const component = String(item.section || '');
            const field = String(item.field || '');
            let manufacturer = field === 'Manufacturer' || field === 'Vendor' ? item.value : '';
            if (!manufacturer) {
                if (component === 'BIOS Information') manufacturer = identityField('System Information', 'Manufacturer');
                else if (['System Information', 'Base Board Information'].includes(component) || component.startsWith('Processor')) {
                    manufacturer = identityField(component, 'Manufacturer');
                }
            }
            if (component.startsWith('NVMe ')) {
                const value = identityField(component, 'Model') || item.value || '';
                manufacturer = (/^samsung\b/i.test(value) && 'Samsung') ||
                    (/^(?:wd|western digital|sandisk)\b/i.test(value) && 'Western Digital') ||
                    (/^seagate\b/i.test(value) && 'Seagate') ||
                    (/^kingston\b/i.test(value) && 'Kingston') ||
                    (/^crucial\b/i.test(value) && 'Crucial') ||
                    (/^solidigm\b/i.test(value) && 'Solidigm') || '';
            }
            add('Hardware Identity', component + ' / ' + field, item.value, {
                section: text(item.section), field: text(item.field), reference: officialReference(manufacturer)
            });
        });
        (snapshot.nic || []).forEach(nic => {
            const counters = Object.entries(nic.counters || {}).map(pair => pair.join(': ')).join(', ') || 'Not exposed';
            add('Interface Status', nic.name, text(nic.status) + ' / ' + text(nic.media) + ' / ' + counters,
                {interface: text(nic.name), status: text(nic.status), media: text(nic.media), counters: counters,
                    observation: networkObservation(nic), counter_display: networkCounters(nic.counters),
                    reference: /^ix\d+$|^igc\d+$/.test(nic.name) ? officialReference('Intel') : ''});
        });
        (snapshot.pci || []).forEach(device => {
            add('PCI Network', device.interface, [device.location, device.vendor_id, device.device_id,
                device.vendor, device.device].filter(Boolean).join(' / '), {
                interface: text(device.interface), location: text(device.location),
                vendor_id: text(device.vendor_id), device_id: text(device.device_id),
                vendor: text(device.vendor), device: text(device.device)
            });
        });
        const sfpReading = (value, unit) => {
            const numeric = typeof value === 'number' ? value :
                typeof value === 'string' && value.trim() ? Number(value) : NaN;
            return Number.isFinite(numeric) ? numeric.toFixed(2) + ' ' + unit : text(null);
        };
        (snapshot.sfp || []).forEach(sfp => {
            const fields = {interface: text(sfp.interface), vendor: text(sfp.vendor || sfp.vendor_name),
                part_number: text(sfp.part_number), serial_number: text(sfp.serial_number),
                date_code: text(sfp.date_code), capability: text(sfp.capability || sfp.compliance),
                temperature_c: sfp.temperature_c,
                voltage_v: sfpReading(sfp.voltage_v, 'V'),
                receive_power_dbm: sfpReading(sfp.receive_power_dbm, 'dBm'),
                transmit_power_dbm: sfpReading(sfp.transmit_power_dbm, 'dBm'),
                transmit_bias_ma: sfpReading(sfp.transmit_bias_ma, 'mA'),
                reference: officialReference(sfp.vendor || sfp.vendor_name)};
            add('SFP', fields.interface, Object.values(fields).join(' / '), fields);
        });
        (snapshot.fans || []).forEach(fan => {
            const rpm = Number.isSafeInteger(fan.rpm) && fan.rpm >= 0 ? fan.rpm : null;
            const reading = rpm === null ? 'Unknown' : rpm.toLocaleString() + ' RPM';
            add('Fans', fan.name, reading, {
                rpm: reading,
                activity: rpm === 0 ? '0 RPM: stopped, disconnected or allowed to idle' :
                    rpm > 0 ? 'Active' : 'Unknown'
            });
        });
        const gib = bytes => Number.isFinite(bytes) ? (bytes / 1024 ** 3).toFixed(1) + ' GiB' : 'Unknown';
        const countersText = counters => Object.entries(counters || {}).map(([key, value]) =>
            key.replace(/_/g, ' ') + ': ' + value).join(', ') || 'Not reported';
        (snapshot.drives || []).forEach(drive => {
            const fields = {
                device: [drive.name, drive.model].filter(Boolean).join(' · '), protocol: drive.transport,
                size: gib(drive.capacity_bytes), temperature: drive.temperature_c, health: hardwareStates[drive.health] || 'Unknown',
                counters: countersText(drive.counters), storage_counters: drive.counters,
                storage_name: drive.name, storage_model: drive.model, storage_state: drive.health
            };
            add('Storage', drive.name, fields.device, fields);
        });
        (snapshot.nvme || []).forEach(drive => {
            const controller = String(drive.device || '').replace(/^\/dev\//, '');
            const health = hwNvmeHealth(drive);
            const fields = {
                device: drive.device, protocol: 'NVMe controller', temperature: drive.temperature_c, size: 'Not reported',
                health: health.label, storage_state: health.state,
                storage_name: drive.device, storage_model: identityField('NVMe ' + controller, 'Model'),
                storage_firmware: identityField('NVMe ' + controller, 'Firmware version'),
                counters: countersText(drive.health_counters), storage_counters: drive.health_counters
            };
            add('Storage', drive.device, fields.protocol, fields);
        });
        (snapshot.pools || []).forEach(pool => {
            const counts = Object.fromEntries(Object.entries({
                read_errors: pool.read_errors, write_errors: pool.write_errors, checksum_errors: pool.checksum_errors,
                data_errors: pool.data_errors, scan: pool.scan_state
            }).filter(([, value]) => value != null));
            add('ZFS', pool.name, pool.state, {status: pool.state, health: hardwareStates[pool.health] || 'Unknown',
                counters: countersText(counts), pool_state: pool.health, pool_counts: counts,
                scan: pool.scan_state || 'Not reported'});
        });
        return rows;
    }
    const filterQuery = selector => $(selector).val().trim().toLowerCase();
    function matchingRows(rows, query) {
        return query ? rows.filter(row => columns.some(key =>
            String(row[key] ?? '').toLowerCase().includes(query) ||
            ((row.table === 'SFP' && key === 'temperature_c') || (row.table === 'Storage' && key === 'temperature')) &&
                evidenceValue(row, key).toLowerCase().includes(query)) ||
            row.table === 'Interface Status' && ['observation', 'counter_display'].some(key =>
                String(row[key] ?? '').toLowerCase().includes(query)) ||
            row.table === 'Storage' && (['storage_name', 'storage_model', 'storage_firmware'].some(key =>
                String(row[key] ?? '').toLowerCase().includes(query)) ||
                evidenceValue(row, 'counters').toLowerCase().includes(query)) ||
            row.table === 'ZFS' && ['counters', 'scan'].some(key =>
                evidenceValue(row, key).toLowerCase().includes(query))) : rows.slice();
    }
    function sortedRows(entries, {key = 'name', ascending = true} = {}) {
        const sortValue = row => row.table === 'SFP' && ['module', 'diagnostics'].includes(key) ?
            evidenceValue(row, key) : String(row[key] ?? '');
        return entries.sort((a, b) => (ascending ? 1 : -1) * sortValue(a).localeCompare(sortValue(b)));
    }
    const evidenceColumnLabels = {
        vendor_id: 'Vendor ID', device_id: 'Device ID', rpm: 'Fan speed', temperature_c: 'Temperature',
        voltage_v: 'Voltage', receive_power_dbm: 'Rx power', transmit_power_dbm: 'Tx power', transmit_bias_ma: 'Bias current',
        scan: 'Scan state'
    };
    const storageCounterLabels = {
        available_spare_percent: 'Available spare', spare_threshold_percent: 'Spare threshold',
        percentage_used: 'Endurance used', media_errors: 'Media errors',
        unsafe_shutdowns: 'Unsafe shutdowns', power_on_hours: 'Power-on hours',
        data_units_read: 'Data units read', data_units_written: 'Data units written'
    };
    function storageCounterDetails(row) {
        return Object.entries(row.storage_counters || {}).map(([key, value]) => {
            const label = Object.hasOwn(storageCounterLabels, key) ? storageCounterLabels[key] : key.replace(/_/g, ' ');
            const reading = Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString() : text(value);
            return [label, reading + (['available_spare_percent', 'spare_threshold_percent', 'percentage_used'].includes(key) ? '%' : '')];
        });
    }
    function zfsCounterDetails(row) {
        return [
            ['Vdev read errors', 'read_errors'], ['Vdev write errors', 'write_errors'],
            ['Vdev checksum errors', 'checksum_errors'], ['Pool data errors', 'data_errors']
        ].map(([label, key]) => {
            const value = row.pool_counts?.[key];
            return [label, Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString() : 'Not reported'];
        });
    }
    function sfpDetails(row, key) {
        const fields = key === 'module' ?
            [['Vendor', 'vendor'], ['Part', 'part_number'], ['Serial', 'serial_number'], ['Date', 'date_code']] :
            [['Temperature', 'temperature_c'], ['Voltage', 'voltage_v'], ['RX power', 'receive_power_dbm'],
                ['TX power', 'transmit_power_dbm'], ['Bias current', 'transmit_bias_ma']];
        const details = fields.map(([label, field]) => [label, evidenceValue(row, field)]);
        return key === 'module' ? details.filter(([, value]) => value !== 'Not exposed') : details;
    }
    function evidenceValue(row, key) {
        const value = row[key];
        if (row.table === 'SFP' && ['module', 'diagnostics'].includes(key)) {
            const details = sfpDetails(row, key);
            return !details.length || details.every(([, item]) => item === 'Not exposed') ?
                'Not exposed' : details.map(([label, item]) => label + ': ' + item).join('\n');
        }
        if (row.table === 'Interface Status' && key === 'media') return networkMedia(value);
        if (row.table === 'Interface Status' && key === 'counters') return row.counter_display;
        if (row.table === 'Interface Status' && key === 'status') {
            return value === 'active' ? 'Active' : value === 'no carrier' ? 'No carrier' : text(value);
        }
        if (row.table === 'Storage' && key === 'device') {
            return [row.storage_name, row.storage_model, row.storage_firmware && 'Firmware: ' + row.storage_firmware]
                .filter(Boolean).join(' · ') || text(value);
        }
        if (row.table === 'Storage' && key === 'protocol' && typeof value === 'string') {
            return value.toLowerCase() === 'nvme' ? 'NVMe' : value.toLowerCase() === 'ata' ? 'ATA' : value;
        }
        if (row.table === 'Storage' && key === 'counters') {
            const details = storageCounterDetails(row);
            return details.length ? details.map(([label, reading]) => label + ': ' + reading).join('\n') : 'Not reported';
        }
        if (row.table === 'ZFS' && key === 'counters') {
            return zfsCounterDetails(row).map(([label, reading]) => label + ': ' + reading).join('\n');
        }
        if ((row.table === 'SFP' && key === 'temperature_c') ||
            (row.table === 'Storage' && key === 'temperature')) {
            const numeric = typeof value === 'number' ? value :
                typeof value === 'string' && value.trim() ? Number(value) : NaN;
            return Number.isFinite(numeric) ? temperatureDisplay(snapshot.meta?.temperature_display_unit).format(numeric) : text(null);
        }
        return text(value);
    }
    function evidenceTable(target, title, entries, rerender) {
        const sort = tableSorts.get(title);
        const keys = tableColumns[title];
        const index = title === 'Events' ? inventoryTypes.length : inventoryTypes.indexOf(title);
        const table = $('<table class="table table-striped table-condensed"></table>');
        if (title === 'Interface Status') table.addClass('hw-interface-table');
        if (title === 'SFP') table.addClass('hw-sfp-table');
        if (title === 'Storage') table.addClass('hw-storage-table');
        if (title === 'ZFS') table.addClass('hw-zfs-table');
        $('<caption class="sr-only"></caption>').text(title).appendTo(table);
        const header = $('<tr></tr>').appendTo($('<thead></thead>').appendTo(table));
        keys.forEach(key => {
            const heading = $('<th scope="col"></th>').appendTo(header);
            if (sort?.key === key) heading.attr('aria-sort', sort.ascending ? 'ascending' : 'descending');
            const id = 'hw-sort-' + index + '-' + key;
            const label = key.replace(/_/g, ' ');
            $('<button type="button" class="hw-sort"></button>').attr('id', id)
                .attr('aria-label', 'Sort ' + title + ' by ' + label)
                .text((evidenceColumnLabels[key] || label[0].toUpperCase() + label.slice(1)) +
                    (sort?.key === key ? sort.ascending ? ' ↑' : ' ↓' : ' ↕'))
                .on('click', () => {
                    tableSorts.set(title, {key, ascending: sort?.key === key ? !sort.ascending : true});
                    rerender();
                    $('#' + id).trigger('focus');
                }).appendTo(heading);
        });
        $('<th scope="col"></th>').text('Copy').appendTo(header);
        const body = $('<tbody></tbody>').appendTo(table);
        if (!entries.length) {
            const available = title === 'Events' ? eventRows.length : inventoryRows.some(row => row.table === title);
            $('<td></td>').attr('colspan', keys.length + 1)
                .text(available ? 'No matching data' : 'No data available')
                .appendTo($('<tr></tr>').appendTo(body));
        }
        sortedRows(entries, sort).forEach(row => {
            const tr = $('<tr></tr>').appendTo(body);
            keys.forEach((key, index) => {
                const cell = $(index === 0 ? '<th scope="row"></th>' : '<td></td>').appendTo(tr);
                if (title === 'Interface Status' && ['interface', 'counters', 'observation'].includes(key)) {
                    cell.addClass({interface: 'hw-interface-name', counters: 'hw-interface-counters',
                        observation: 'hw-interface-observation'}[key]);
                }
                if (title === 'Storage' && key === 'device') {
                    cell.addClass('hw-storage-device').text(text(row.storage_name));
                    if (row.storage_model) $('<span class="hw-storage-meta"></span>').text(row.storage_model).appendTo(cell);
                    if (row.storage_firmware) $('<span class="hw-storage-meta"></span>')
                        .text('Firmware: ' + row.storage_firmware).appendTo(cell);
                } else if (['Storage', 'ZFS'].includes(title) && key === 'counters') {
                    cell.addClass(title === 'Storage' ? 'hw-storage-counters' : 'hw-zfs-counters');
                    const details = title === 'Storage' ? storageCounterDetails(row) : zfsCounterDetails(row);
                    if (!details.length) cell.text('Not reported');
                    else {
                        const grid = $('<div class="hw-storage-counter-grid"></div>').appendTo(cell);
                        details.forEach(([label, value]) => {
                            const item = $('<div class="hw-storage-counter"></div>').appendTo(grid);
                            $('<span class="hw-storage-counter-label"></span>').text(label).appendTo(item);
                            $('<span class="hw-storage-counter-value"></span>').text(value).appendTo(item);
                        });
                    }
                } else if (['Storage', 'ZFS'].includes(title) && key === 'health') {
                    const badge = $('<span class="hw-storage-health"></span>').appendTo(cell);
                    hardwareStatus(title === 'Storage' ? row.storage_state : row.pool_state, row.health)
                        .attr('aria-hidden', 'true').appendTo(badge);
                    $('<span></span>').text(row.health).appendTo(badge);
                } else if (title === 'SFP' && ['module', 'diagnostics'].includes(key)) {
                    cell.addClass(key === 'module' ? 'hw-sfp-module' : 'hw-sfp-diagnostics');
                    const details = sfpDetails(row, key);
                    if (!details.length || details.every(([, value]) => value === 'Not exposed')) {
                        cell.text('Not exposed');
                    } else {
                        details.forEach(([label, value]) => {
                            const line = $('<div class="hw-sfp-detail"></div>').appendTo(cell);
                            $('<span class="hw-sfp-label"></span>').text(label + ':').appendTo(line);
                            $('<span></span>').text(value).appendTo(line);
                        });
                    }
                    if (key === 'module') {
                        const link = officialReferences.find(item => item.url === row.reference);
                        if (link) $('<a class="hw-sfp-reference" target="_blank" rel="noopener noreferrer"></a>')
                            .attr('href', link.url).text(link.name + ' official support').appendTo(cell);
                    }
                } else if (key === 'reference') {
                    const link = officialReferences.find(item => item.url === row[key]);
                    if (link) $('<a target="_blank" rel="noopener noreferrer"></a>').attr('href', link.url)
                        .text(link.name + ' official support').appendTo(cell);
                } else {
                    cell.text(evidenceValue(row, key));
                }
            });
            const copy = $('<button class="btn btn-default btn-xs hw-copy" type="button">Copy</button>')
                .attr('aria-label', 'Copy ' + title + ' row: ' + row.name);
            copy.on('click', () => {
                if (!navigator.clipboard) { showError('Clipboard is unavailable.'); return; }
                const values = keys.map(key => evidenceValue(row, key));
                if (title === 'SFP' && row.reference) values.push(row.reference);
                navigator.clipboard.writeText(values.join('\t')).catch(() => showError('Could not copy row.'));
            });
            copy.appendTo($('<td></td>').appendTo(tr));
        });
        const wrapper = $('<div class="hw-table-wrap panel panel-default"></div>');
        if (title !== 'Events') wrapper.attr('tabindex', '0').attr('role', 'region').attr('aria-label', title + ' table');
        table.appendTo(wrapper);
        wrapper.appendTo(target);
    }
    function renderInventoryTables() {
        const query = filterQuery('#hw-hardware-filter');
        const open = !inventorySearching ? [...inventoryDisclosures].filter(([, node]) => node.prop('open'))
            .map(([type]) => type) : [];
        inventorySearching = Boolean(query);
        inventoryDisclosures.clear();
        const target = $('#hw-hardware-tables').empty();
        const matches = matchingRows(inventoryRows, query);
        let hits = 0;
        for (const type of inventoryTypes) {
            const entries = matches.filter(row => row.table === type);
            if (!entries.length) continue;
            hits += entries.length;
            const disclosure = $('<details class="hw-inventory-disclosure"></details>')
                .prop('open', inventorySearching || open.includes(type)).appendTo(target);
            const summary = $('<summary></summary>').text(type).appendTo(disclosure);
            $('<span class="hw-inventory-count"></span>').text('(' + entries.length + ')').appendTo(summary);
            inventoryDisclosures.set(type, disclosure);
            if (type === 'Interface Status') {
                $('<p class="hw-inventory-note"></p>')
                    .text('Counters are cumulative. Observations use available changes between comparable samples; they are rules, not AI diagnosis.')
                    .appendTo(disclosure);
            }
            if (type === 'Storage') {
                $('<p class="hw-inventory-note"></p>')
                    .text('Disk and controller records are listed separately. Counters are cumulative; device warnings do not assess temperature or every aspect of drive health.')
                    .appendTo(disclosure);
            }
            if (type === 'ZFS') {
                $('<p class="hw-inventory-note"></p>')
                    .text('Health reflects the reported pool state and data errors. Vdev counters may be historical; missing counts and scan state are not treated as zero or a completed scan.')
                    .appendTo(disclosure);
            }
            evidenceTable(disclosure, type, entries, renderInventoryTables);
        }
        $('#hw-inventory-search-status').text(query ? (hits ?
            hits.toLocaleString() + (hits === 1 ? ' matching row' : ' matching rows') : 'No matching inventory rows.') :
            hits ? '' : 'No inventory tables were reported in this sample.');
    }
    function renderEventTable() {
        const target = $('#hw-events-table').empty();
        $('<h3></h3>').text('Events').appendTo(target);
        evidenceTable(target, 'Events', matchingRows(eventRows, filterQuery('#hw-events-filter')), renderEventTable);
    }
    function renderRange(preserveSelection = false) {
        if (!snapshot) return;
        selectRange();
        const sampling = snapshot.meta?.sampling;
        const unavailable = ['collector', 'history', 'settings'].some(name => snapshot.sources?.[name] === 'collector_failed');
        const count = range.times.length, limit = snapshot.meta?.limits?.max_json;
        const coverage = [];
        if (sampling) {
            coverage.push(sampling.enabled ? 'Sampling every ' + sampling.interval_seconds + ' s' : 'Sampler off');
            coverage.push(sampling.retention_days + '-day local retention');
            if (sampling.enabled && snapshot.sources?.sampler === 'collector_failed') coverage.push('Latest sample is stale');
        }
        if (snapshot.meta?.history_truncated) coverage.push('Response budget reached; showing recent samples');
        if (count && limit && !range.previous && snapshot.timeline.length >= limit && range.times[0] > range.start) {
            coverage.push('Snapshot sample limit reached (' + limit.toLocaleString() + ')');
        }
        $('#hw-history-note').text(unavailable ? 'Stored history could not be read. See Data-source health.' :
            count ? count.toLocaleString() + (count === 1 ? ' stored sample' : ' stored samples') + ' in this range' :
            'No samples in selected range.');
        $('#hw-history-status').text(coverage.join(' · '));
        timeline.render(range, temperatureDisplay(snapshot.meta?.temperature_display_unit),
            sampling?.interval_seconds, snapshot.routing, preserveSelection);
        eventRows = range.events.map(event => evidenceRow('Events',
            text(event.timestamp) + ' / ' + event.source + ' / ' + text(event.kind) + ' / ' + event.severity,
            event.message, {timestamp: text(event.timestamp), source: text(event.source),
                severity: text(event.severity), message: text(event.message)}));
        renderEventTable();
    }
    function missingTelemetry(data, sources) {
        const matches = name => typeof name === 'string' &&
            sources.some(source => name === source || name.startsWith(source + ':'));
        const codes = Object.entries(data.sources || {}).filter(([name]) => matches(name)).map(([, code]) => code)
            .concat((data.errors || []).filter(issue => matches(issue.source)).map(issue => issue.code));
        if (codes.some(code => ['collector_failed', 'command_not_installed', 'permission_denied'].includes(code))) {
            return 'Unavailable — see data-source health';
        }
        if (codes.includes('not_exposed')) return 'Not exposed on this platform';
        return 'No data reported — see data-source health';
    }
    function renderReaderGuidance() {
        const sample = snapshotFailed ? null : snapshot;
        const sources = sample?.sources || {};
        const sampleNotes = {
            disabled: 'Local sampling is off.',
            not_exposed: 'Waiting for the first saved hardware sample.',
            unavailable: 'Waiting for a sample using the applied settings.',
            collector_failed: 'The latest sample is unavailable. See Data-source health.'
        };
        const sampleNote = snapshotFailed || sources.collector === 'collector_failed' ?
            'The hardware snapshot could not be loaded.' : sampleNotes[sources.sampler];
        const accessDenied = microcodeState === 'denied';
        const cached = !accessDenied && sources.sampler === 'present' && hasCpuContext(sample?.cpu_identity) ?
            sample.cpu_identity : null;
        const data = microcodeData || cached;
        const context = microcodeContext(data);
        const physical = context.environment === 'physical';
        const vendor = microcodeVendor(data);
        const model = data?.model || sample?.platform?.model;
        const vendorSource = {boot_identity: 'CPU boot identity', processor_model: 'Processor model'};
        $('#hw-about-cpu').text(model || vendor || (sample ? 'Not reported' : 'Waiting for evidence'));
        $('#hw-about-cpu-source').text(vendor && vendorSource[data.vendor_source] ?
            vendor + ' / ' + vendorSource[data.vendor_source] : '');
        $('#hw-about-runtime').text(microcodeEnvironments[context.environment]);
        const revision = context.hostManaged ? 'Managed by the underlying host' :
            accessDenied ? 'Access denied' :
            microcodeData ? microcodeRevision(microcodeData, context) :
            microcodeState === 'unavailable' ? 'Not available' : 'Waiting for evidence';
        $('#hw-about-revision').text(revision);
        for (const candidate of ['Intel', 'AMD']) {
            $('#hw-about-' + candidate.toLowerCase()).text(context.hostManaged ? 'Host managed' :
                accessDenied ? 'Access denied' : !physical ? 'Host not verified' :
                !vendor ? 'CPU vendor not verified' : vendor === candidate ? 'Matches CPU' : 'Not applicable');
        }
        let guidance;
        if (context.inconsistent) {
            guidance = 'Virtualization readings disagree. Reload saved readings before choosing a plugin.';
        } else if (context.hostManaged) {
            guidance = 'CPU microcode is managed on the host. Neither plugin applies in this runtime.';
        } else if (accessDenied) {
            guidance = 'This account cannot view CPU microcode evidence.';
        } else if (!data) {
            guidance = sampleNote || (microcodeState === 'unavailable' ?
                'No CPU evidence could be read. Reload saved readings after the next sample.' : 'Waiting for saved CPU evidence.');
        } else if (!physical) {
            guidance = 'The execution context is not verified. Do not choose a plugin based on the reported CPU alone.';
        } else if (data.vendor_source === 'conflicting') {
            guidance = 'CPU identity readings disagree. Neither vendor plugin is matched.';
        } else if (!vendor) {
            guidance = 'The CPU vendor was not identified. Neither vendor plugin is matched.';
        } else {
            guidance = vendor + ' is the reported CPU vendor.' +
                (microcodeState === 'unavailable' ? ' The vendor is from the saved inventory; the revision could not be reloaded.' : '');
        }
        $('#hw-settings-microcode-recommendation').text(guidance);

        const nvmeReported = Array.isArray(sample?.nvme) && sample.nvme.length > 0;
        $('#hw-about-smart-guidance').text(nvmeReported ? 'Native NVMe health is available without smartctl.' :
            sources.nvme === 'present' ? 'An NVMe controller was found, but health readings are unavailable.' :
                sources.nvme === 'not_exposed' ? 'No NVMe controller was reported; native ATA SMART is separate.' :
                sampleNote || (sample ? 'NVMe inventory is unavailable. See Data-source health.' : 'Waiting for a hardware snapshot.'));
        const identity = sample?.firmware_identity || {};
        const missing = Object.entries({
            system_manufacturer: 'system manufacturer', system_product: 'system model',
            bios_vendor: 'BIOS vendor', bios_version: 'BIOS version'
        }).filter(([key]) => !identity[key]).map(([, label]) => label);
        $('#hw-about-dmi-guidance').text(sampleNote || (!sample ? 'Waiting for system and BIOS identity.' :
            missing.length ? 'Not reported: ' + missing.join(', ') + '.' : 'Basic system and BIOS identity is already reported.'));
        $('#hw-about-x86info-guidance').text(context.hostManaged ? 'Check microcode on the host instead.' :
            'Requires a supported host with an existing cpuctl device.');
        const fanDriver = dependencies?.fan_driver;
        const release = typeof fanDriver?.kernel_release === 'string' && fanDriver.kernel_release ?
            ' Running kernel: ' + fanDriver.kernel_release + '; no separate driver package version.' : '';
        $('#hw-about-fan-driver').text(typeof fanDriver?.module_file !== 'boolean' ?
            'Module availability not checked.' : (fanDriver.module_file ?
                'Kernel module file found.' : 'Kernel module file not found; it may be built into the kernel.') + release);
        const fanStatus = {
            present: 'Fan RPM readings are exposed in the saved sample.',
            disabled: 'Fan RPM reading is disabled.',
            not_exposed: 'No fan RPM readings are exposed; this does not prove a fan is absent.'
        };
        $('#hw-about-fan-readings').text(sampleNote || fanStatus[sources.fan_rpm] ||
            (sample ? 'Fan RPM source unavailable; see Data-source health.' : 'Waiting for a saved hardware sample.'));
        const thermalDriver = dependencies?.thermal_driver;
        const thermalRelease = typeof thermalDriver?.kernel_release === 'string' && thermalDriver.kernel_release ?
            ' Running kernel: ' + thermalDriver.kernel_release + '; no separate driver package version.' : '';
        $('#hw-about-thermal-driver').text(typeof thermalDriver?.module_file !== 'boolean' ?
            'Module availability not checked.' : (thermalDriver.module_file ?
                'Kernel module file found.' : 'Kernel module file not found; it may be built into the kernel.') + thermalRelease);
        const thermalStatus = {
            present: 'Additional platform temperature readings are exposed in the saved sample.',
            not_exposed: 'No additional platform temperature readings are exposed.'
        };
        $('#hw-about-thermal-readings').text(sampleNote || thermalStatus[sources.platform_thermal] ||
            (sample ? 'Platform thermal source unavailable; see Data-source health.' : 'Waiting for a saved hardware sample.'));
    }
    function renderDeviceProfile(profile, temperature) {
        const status = profile?.match_status || 'unavailable';
        const labels = {
            detected: 'Hardware profile match; manufacturer and board revision are not verified: ' + (profile?.name || 'known profile'),
            administrator_selected: 'Administrator-selected profile: ' + (profile?.name || 'known profile'),
            not_detected: 'No device profile matched local hardware. Confirm the exact model in Settings before selecting one.',
            unavailable: 'Device profile could not be read from the current snapshot.'
        };
        $('#hw-device-profile-status').text(labels[status] || labels.unavailable);
        $('#hw-device-profile-evidence').toggleClass('hidden', !['detected', 'administrator_selected'].includes(status));
        const fan = profile?.fan;
        const physical = fan?.physical_fan === true ? 'Installed (owner-confirmed)' :
            fan?.physical_fan === false ? 'Not installed' : 'Physical presence not verified';
        $('#hw-device-profile-fan').text(fan ? [
            'Fan: ' + physical + '.',
            fan.physical_evidence || '',
            fan.tachometer_requirement || ''
        ].filter(Boolean).map(value => temperature.description(value)).join(' ') : '');
        const fillList = (selector, values) => {
            const target = $(selector).empty();
            (Array.isArray(values) ? values : [])
                .filter(value => typeof value === 'string' && value.length <= 600)
                .forEach(value => $('<li></li>').text(temperature.description(value)).appendTo(target));
        };
        fillList('#hw-device-profile-facts', profile?.facts);
        fillList('#hw-device-profile-conditions', profile?.operating_conditions);
        fillList('#hw-device-profile-notes', profile?.notes);
        const links = $('#hw-device-profile-links').empty();
        (Array.isArray(profile?.links) ? profile.links : []).forEach(item => {
            const url = typeof item?.url === 'string' ? item.url : '';
            if (/^https:\/\/(?:cwwk\.com|cwwk\.net|www\.cwwkipc\.com|doc\.x86pi\.cn|drive\.google\.com|www\.intel\.com)(?:\/|$)/.test(url)) {
                $('<a class="btn btn-default" target="_blank" rel="noopener noreferrer"></a>')
                    .text(typeof item.label === 'string' ? item.label : 'Official source')
                    .attr('href', url)
                    .appendTo(links);
            }
        });
    }
    function render(data, preserveSelection = false) {
        configureRefresh(data.meta?.page_refresh_interval_seconds);
        const previousEnvironment = snapshotEnvironment();
        const inventoryChanged = typeof data.meta?.inventory_at === 'string' &&
            data.meta.inventory_at !== snapshot?.meta?.inventory_at;
        const inventoryRecovered = !firmwareLoaded && firmwareData?.inventory_status &&
            firmwareData.inventory_status !== 'present' && data.sources?.sampler === 'present';
        snapshot = data;
        snapshotFailed = false;
        renderReaderGuidance();
        const generated = Date.parse((data.meta || {}).generated_at);
        windowEnd = Number.isFinite(generated) ? generated : Date.now();
        const temperature = temperatureDisplay(data.meta?.temperature_display_unit);
        renderHwOverview(data, windowEnd, temperature, sources => missingTelemetry(data, sources), hardwareStatus);
        syncFindings();
        const sampleTime = Date.parse(data.meta?.sampled_at === undefined ? data.meta?.generated_at : data.meta.sampled_at);
        $('#hw-updated').text('Last updated: ' + (Number.isFinite(sampleTime) ? new Date(sampleTime).toLocaleString() : 'Waiting for a sample'));
        inventory.render(data, temperature, snapshotEnvironment(), sources => missingTelemetry(data, sources));
        renderDeviceProfile(data.device_profile, temperature);
        renderSources();
        inventoryRows = buildInventoryRows();
        renderRange(preserveSelection);
        renderInventoryTables();
        renderFirmwareViews();
        if ((inventoryChanged || inventoryRecovered) && firmwareIdentityRequest > 0) {
            firmwareLoaded = false;
            loadFirmware();
        } else if (microcodeRequest > 0 && previousEnvironment !== snapshotEnvironment()) loadMicrocode();
    }
    function refresh(preserveSelection = false) {
        const request = ++snapshotRequest;
        snapshotPending = true;
        $('#hw-error').addClass('hidden');
        $.getJSON('/api/hardwarehealth/status/snapshot').done(data => {
            if (request === snapshotRequest) {
                snapshotPending = false;
                render(data, preserveSelection);
            }
        }).fail(() => {
            if (request === snapshotRequest) {
                snapshotPending = false;
                snapshotFailed = true;
                showError('Unable to retrieve a hardware snapshot.');
                renderReaderGuidance();
            }
        });
    }
    function refreshVisible() {
        if (refreshInterval > 0 && !document.hidden && !snapshotPending) refresh(true);
    }
    function configureRefresh(seconds) {
        const interval = Number.isInteger(seconds) && (seconds === 0 || seconds >= 15 && seconds <= 3600) ?
            seconds : 30;
        if (interval === refreshInterval) return;
        if (refreshTimer !== null) clearInterval(refreshTimer);
        refreshInterval = interval;
        refreshTimer = interval ? setInterval(refreshVisible, interval * 1000) : null;
    }
    $('#hw-hardware-filter').on('input', renderInventoryTables);
    $('#hw-events-filter').on('input', renderEventTable);
    $('.hw-history-link').on('click', function (event) {
        const title = document.getElementById(this.hash.slice(1));
        if (!title) return;
        event.preventDefault();
        $('#hw-tab-timeline').tab('show');
        timeline.selectPort(this.getAttribute('data-interface'));
        title.focus();
    });
    $('.hw-details-link').on('click', function (event) {
        const target = document.getElementById(this.hash.slice(1));
        if (!target) return;
        event.preventDefault();
        $('#hw-tab-details').tab('show');
        target.focus();
    });
    $('.hw-tabs [role="tab"]').on('shown.bs.tab', function () {
        $('.hw-tabs [role="tab"]').attr('aria-selected', 'false').attr('tabindex', '-1');
        $(this).attr('aria-selected', 'true').attr('tabindex', '0');
        if (this.id === 'hw-tab-details') syncFindings();
    }).on('keydown', function (event) {
        const tabs = Array.from(document.querySelectorAll('.hw-tabs [role="tab"]'));
        const current = tabs.indexOf(this);
        let next;
        if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (current + tabs.length - 1) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        $(tabs[next]).tab('show');
        tabs[next].focus();
    });
    $('.hw-window').on('click', function () {
        $('.hw-window').removeClass('active').attr('aria-pressed', 'false');
        $(this).addClass('active').attr('aria-pressed', 'true');
        seconds = Number($(this).data('seconds')); renderRange();
    });
    $('#hw-json').on('click', () => {
        if (!snapshot) return;
        const exportData = Object.assign({}, snapshot, {
            meta: Object.assign({}, snapshot.meta, {exported_at: new Date().toISOString(),
                window_start: new Date(range.start).toISOString(), window_end: new Date(range.end).toISOString()}),
            timeline: range.samples,
            events: range.events
        });
        delete exportData.meta.temperature_display_unit;
        delete exportData.meta.page_refresh_interval_seconds;
        download('hardware-health.json', JSON.stringify(exportData, null, 2), 'application/json');
    });
    $('#hw-csv').on('click', () => {
        if (!snapshot) return;
        const quote = value => {
            const cell = String(value);
            return '"' + (/^(?:\s*[=+\-@]|[ ]*[\t\r\n])/.test(cell) ? "'" : '') + cell.replace(/"/g, '""') + '"';
        };
        const lines = [['exported_at', new Date().toISOString()], ['window_start', new Date(range.start).toISOString()],
            ['window_end', new Date(range.end).toISOString()], ['environment', snapshotEnvironment()], columns];
        const rows = [...inventoryRows, ...eventRows, ...sourceRows];
        sortedRows(matchingRows(rows, filterQuery('#hw-filter'))).slice(0, snapshot.meta?.limits?.max_csv || 5000)
            .forEach(row => lines.push(columns.map(key => row[key] ?? '')));
        download('hardware-health.csv', lines.map(row => row.map(quote).join(',')).join('\r\n'), 'text/csv');
    });
    function settingsApplied() {
        catalogRequest++;
        catalogData = null;
        catalogPending = false;
        $('#hw-firmware-check').prop('disabled', false);
        refresh();
        if (firmwareIdentityRequest > 0) {
            firmwareLoaded = false;
            loadFirmware();
        }
    }
    initHwSettings(done => saveFormToEndpoint('/api/hardwarehealth/settings/set', 'frm_HwSettings', response => {
        if (response?.result !== 'saved') {
            done({status: 'failed', message: 'Could not confirm that settings were saved. Retry saving your changes.'});
            return;
        }
        ajaxCall('/api/hardwarehealth/service/apply', {}, response => {
            done(response?.status === 'ok' ? {status: 'ok'} : {
                status: 'failed',
                message: 'Settings were saved, but applying them failed or could not be confirmed. Retry saving settings.'
            });
        });
    }, true, response => done({
        status: 'failed',
        message: response?.validations ?
            'Changes are not saved. Correct the highlighted fields.' :
            'Could not save settings or access is denied. Retry saving your changes.'
    })), data => {
        dependencies = data;
        if (snapshot) renderSources();
        renderReaderGuidance();
        renderFirmwareViews();
        if (microcodeRequest > 0) loadMicrocode();
    }, temperatureDisplay, settingsApplied);
    refresh();
    document.addEventListener('visibilitychange', refreshVisible);
});
</script>
