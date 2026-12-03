{#
 * Copyright 2021 Miha Kralj
 * Copyright (C) 2026 Bill Mcilhargey
 * SPDX-License-Identifier: BSD-2-Clause
#}

<style>
    .bootstrap-dialog.opn-provider-consent-dialog .modal-header {
        background-color: #f0ad4e;
    }
    .bootstrap-dialog.opn-provider-consent-dialog .bootstrap-dialog-title {
        color: #3e2100;
    }
    .opn-provider-consent .alert-warning {
        background-color: #fff3d4;
        border-color: #d6aa59;
        color: #603900;
    }
    .opn-provider-consent .help-block {
        color: inherit;
    }
    .bootstrap-dialog.opn-provider-consent-dialog .modal-footer .btn-primary {
        color: #fff;
        background-color: #c03e14;
        border-color: #a53410;
    }
    .bootstrap-dialog.opn-provider-consent-dialog .modal-footer .btn-primary:hover,
    .bootstrap-dialog.opn-provider-consent-dialog .modal-footer .btn-primary:focus,
    .bootstrap-dialog.opn-provider-consent-dialog .modal-footer .btn-primary:active {
        color: #fff;
        background-color: #982f0f;
        border-color: #86280c;
    }
    .opn-speedtest {
        --opn-speedtest-orange: #C03E14;
        --opn-speedtest-green: #5cb85c;
        --opn-speedtest-rule: rgba(110, 110, 110, 0.28);
    }
    .opn-speedtest details > summary {
        display: list-item;
        list-style: disclosure-closed inside;
    }
    .opn-speedtest details[open] > summary {
        list-style-type: disclosure-open;
    }
    .opn-speedtest-header {
        display: flex;
        align-items: center;
        gap: 1.25rem;
        padding: 0.5rem 0 1.25rem;
    }
    .opn-speedtest-mark {
        flex: 0 0 4.75rem;
        width: 4.75rem;
        color: var(--opn-speedtest-orange);
        font-size: 4rem;
        line-height: 1;
        text-align: center;
    }
    .opn-speedtest-heading h2 {
        margin: 0 0 0.25rem;
    }
    .opn-speedtest-heading p {
        max-width: 70ch;
        margin: 0;
        color: inherit;
        opacity: 0.78;
    }
    .opn-speedtest-stats {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        margin-bottom: 1.25rem;
        border-top: 1px solid var(--opn-speedtest-rule);
        border-bottom: 1px solid var(--opn-speedtest-rule);
    }
    .opn-speedtest-stat {
        min-width: 0;
        padding: 1rem 1.25rem;
        border-right: 1px solid var(--opn-speedtest-rule);
    }
    .opn-speedtest-stat:last-child {
        border-right: 0;
    }
    .opn-speedtest-stat strong {
        display: block;
        overflow-wrap: anywhere;
        font-size: 1.35rem;
        font-variant-numeric: tabular-nums;
    }
    .opn-speedtest-stat span,
    .opn-speedtest-stat small {
        display: block;
        opacity: 0.72;
    }
    .opn-speedtest-stat span {
        margin-top: 0.2rem;
        font-weight: 600;
    }
    .opn-speedtest-controls {
        padding: 1rem;
    }
    #speedtest-error.alert-danger {
        color: #fff;
        background-color: #8f2626;
        border-color: #b94a48;
    }
    .opn-provider-table {
        margin-bottom: 0.55rem;
    }
    .opn-provider-table td {
        vertical-align: middle;
        overflow-wrap: anywhere;
    }
    .opn-provider-table .provider-name {
        min-width: 10rem;
    }
    .opn-provider-table .provider-name > a,
    .opn-provider-table .provider-name small {
        display: block;
    }
    .opn-provider-table .provider-name > a {
        font-weight: 600;
    }
    .opn-provider-table .provider-name small {
        margin-top: 0.15rem;
        opacity: 0.7;
    }
    .opn-provider-capability {
        display: inline-block;
        margin: 0 0.35rem 0.25rem 0;
        padding: 0.1rem 0.35rem;
        border: 1px solid var(--opn-speedtest-rule);
        border-radius: 3px;
        font-size: 0.85rem;
    }
    .opn-provider-switch {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        margin: 0;
        white-space: nowrap;
    }
    .opn-provider-switch input {
        margin: 0;
    }
    .opn-phase-track {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 0.25rem;
        margin: 0.75rem 0 0;
        padding: 0;
        list-style: none;
    }
    .opn-phase-track li {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        min-width: 0;
        padding: 0.35rem 0.45rem;
        border-bottom: 2px solid var(--opn-speedtest-rule);
        opacity: 0.55;
    }
    .opn-phase-track i {
        width: 0.7rem;
        height: 0.7rem;
        flex: 0 0 auto;
        border: 2px solid currentColor;
        border-radius: 50%;
    }
    .opn-phase-track li.is-active {
        border-bottom-color: var(--opn-speedtest-orange);
        opacity: 1;
        font-weight: 600;
    }
    .opn-phase-track li.is-active i {
        background: var(--opn-speedtest-orange);
        border-color: var(--opn-speedtest-orange);
        animation: opn-speedtest-pulse 700ms ease-in-out infinite alternate;
    }
    .opn-phase-track li.is-complete {
        border-bottom-color: var(--opn-speedtest-green);
        opacity: 0.88;
    }
    .opn-phase-track li.is-complete i {
        background: var(--opn-speedtest-green);
        border-color: var(--opn-speedtest-green);
    }
    .opn-provider-settings {
        border-top: 1px solid var(--opn-speedtest-rule);
    }
    .opn-provider-settings section {
        display: grid;
        grid-template-columns: minmax(0, 1.25fr) minmax(24rem, 0.75fr);
        gap: 0 2rem;
        min-width: 0;
        scroll-margin-top: 1rem;
        padding: 1.25rem;
        border-bottom: 1px solid var(--opn-speedtest-rule);
    }
    .opn-provider-settings section:last-child {
        border-bottom: 0;
    }
    .opn-provider-info,
    .opn-provider-config {
        min-width: 0;
    }
    .opn-provider-config {
        padding-left: 2rem;
        border-left: 1px solid var(--opn-speedtest-rule);
    }
    .opn-provider-settings h3 {
        margin: 0 0 0.25rem;
        font-size: 1.2rem;
    }
    .opn-provider-settings .provider-subtitle {
        max-width: 76ch;
        margin-bottom: 0.75rem;
        opacity: 0.72;
    }
    .opn-provider-links {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem 0.75rem;
        margin-bottom: 0.5rem;
    }
    .opn-provider-links a {
        white-space: nowrap;
    }
    .opn-provider-capabilities {
        margin: 0.5rem 0;
    }
    .opn-provider-capabilities > summary {
        width: fit-content;
    }
    .opn-provider-capabilities > div {
        margin-top: 0.4rem;
    }
    .opn-provider-consent-status:empty {
        display: none;
    }
    .opn-provider-config .form-group {
        margin-right: 0;
        margin-left: 0;
    }
    .opn-provider-reset {
        margin-top: 0.75rem;
    }
    .opn-autosave-status {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.4rem 0.75rem;
        margin: 0.65rem 0;
    }
    .opn-autosave-status .help-block {
        margin: 0;
    }
    .opn-provider-feedback {
        margin-top: 0.75rem;
    }
    .opn-provider-feedback.alert-info {
        color: #16445c;
        background-color: #e7f4fb;
        border-color: #9dc9df;
    }
    .opn-provider-feedback.alert-success {
        color: #1a4c26;
        background-color: #e6f4e8;
        border-color: #a7cfad;
    }
    .opn-provider-feedback.alert-warning {
        color: #603900;
        background-color: #fff3d4;
        border-color: #d6aa59;
    }
    .opn-provider-feedback.alert-danger {
        color: #7b2424;
        background-color: #fcebea;
        border-color: #e2a5a2;
    }
    .opn-settings-surface {
        padding: 0 1rem 1rem;
    }
    .opn-catalog-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin: 0.75rem 0;
    }
    .opn-catalog-policy {
        max-width: 72ch;
        margin: 0;
    }
    .opn-target-provider-summary {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
        gap: 0.75rem;
        margin-bottom: 1rem;
    }
    .opn-target-provider-card {
        min-width: 0;
        padding: 0.75rem;
        border: 1px solid var(--opn-speedtest-rule);
        border-radius: 3px;
    }
    .opn-target-provider-card header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        margin-bottom: 0.4rem;
    }
    .opn-target-provider-card h4 {
        margin: 0;
        font-size: 1rem;
    }
    .opn-target-provider-card p {
        margin: 0.35rem 0 0.6rem;
        opacity: 0.72;
    }
    @media (max-width: 480px) {
        .opn-target-provider-summary {
            grid-template-columns: 1fr;
        }
    }
    .opn-target-filters {
        display: grid;
        grid-template-columns: repeat(4, minmax(10rem, 1fr)) auto;
        align-items: end;
        gap: 0.75rem;
        margin: 1rem 0;
    }
    .opn-target-filters label {
        display: block;
        margin-bottom: 0.25rem;
    }
    .opn-target-filter-actions {
        white-space: nowrap;
    }
    .opn-schedule-strip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin: 0.75rem 0;
        padding: 0.75rem 1rem;
        border-top: 1px solid var(--opn-speedtest-rule);
        border-bottom: 1px solid var(--opn-speedtest-rule);
    }
    .opn-schedule-strip code {
        display: inline-block;
        margin-top: 0.2rem;
    }
    .help-block.opn-field-validation {
        color: inherit;
        font-weight: 600;
    }
    .form-control.opn-integer-input {
        width: 100%;
    }
    .opn-overview-primary {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1.75rem;
        padding: 0.75rem 0 1.25rem;
    }
    .opn-overview-primary h3 {
        margin: 0 0 0.25rem;
        font-size: 1.6rem;
    }
    .opn-overview-primary p {
        max-width: 58ch;
        margin: 0;
    }
    #reportAct {
        min-height: 44px;
        padding: 0.65em 1.2em;
        font-weight: 700;
        white-space: normal;
    }
    .opn-run-options-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
        align-items: end;
        gap: 0.75rem;
        padding-bottom: 0.85rem;
    }
    .opn-run-status {
        margin-top: 1.25rem;
    }
    .opn-run-status-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 1rem;
    }
    .opn-run-status .progress {
        height: 0.45rem;
        margin: 0.65rem 0 0.25rem;
    }
    #speedtest-live-chart,
    .opn-result-timeline svg {
        display: block;
        width: 100%;
        height: 7.5rem;
    }
    .opn-live-chart-grid,
    .opn-result-chart-grid {
        stroke: var(--opn-speedtest-rule);
        stroke-width: 1;
    }
    .opn-live-chart-line {
        fill: none;
        stroke-width: 3;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .opn-live-chart-container {
        position: relative;
    }
    .opn-live-chart-placeholder {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 0.75rem;
        text-align: center;
        pointer-events: none;
    }
    #opn-live-download,
    #opn-result-download {
        stroke: var(--opn-speedtest-orange);
    }
    #opn-live-upload,
    #opn-result-upload {
        stroke: var(--opn-speedtest-green);
    }
    .opn-gauge-panel {
        padding: 1.5rem 0 1.25rem;
        border-top: 1px solid var(--opn-speedtest-rule);
        border-bottom: 1px solid var(--opn-speedtest-rule);
    }
    .opn-gauge-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .opn-gauge {
        --opn-gauge-accent: #c94b22;
        min-width: 0;
        padding: 0 1.1rem;
        text-align: center;
        border-right: 1px solid var(--opn-speedtest-rule);
    }
    .opn-gauge[data-gauge="upload"] {
        --opn-gauge-accent: #408450;
    }
    .opn-gauge[data-gauge="latency"] {
        --opn-gauge-accent: #447a9f;
    }
    .opn-gauge[data-gauge="jitter"] {
        --opn-gauge-accent: #9369b0;
    }
    .opn-gauge:last-child {
        border-right: 0;
    }
    .opn-gauge svg {
        display: block;
        width: 100%;
        max-width: 22rem;
        height: auto;
        margin: 0 auto;
    }
    .opn-gauge-track,
    .opn-gauge-arc {
        fill: none;
        stroke-width: 8;
        stroke-linecap: round;
    }
    .opn-gauge-track {
        stroke: currentColor;
        opacity: 0.2;
    }
    .opn-gauge-arc {
        stroke: var(--opn-gauge-accent);
        stroke-dasharray: 0 200;
        transition: stroke-dasharray 400ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .opn-gauge-ticks {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        opacity: 0.4;
    }
    .opn-gauge-marker {
        fill: var(--opn-gauge-accent);
        transform-origin: 110px 104px;
        transition: transform 400ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .opn-gauge-value {
        fill: currentColor;
        font-size: 32px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }
    .opn-gauge-unit,
    .opn-gauge-scale {
        fill: currentColor;
        font-size: 13px;
    }
    .opn-gauge:not(.has-reading) .opn-gauge-arc,
    .opn-gauge:not(.has-reading) .opn-gauge-marker,
    .opn-gauge:not(.has-reading) .opn-gauge-scale {
        visibility: hidden;
    }
    .opn-gauge-name {
        margin: 0.35rem 0 0.15rem;
        font-size: 1.4rem;
        font-weight: 600;
    }
    .opn-gauge-detail {
        min-height: 1.5em;
        font-size: 0.95em;
    }
    .opn-gauge.is-measuring .opn-gauge-track {
        stroke: var(--opn-gauge-accent);
        animation: opn-speedtest-pulse 800ms ease-in-out infinite alternate;
    }
    @keyframes opn-speedtest-pulse {
        from { opacity: 0.24; }
        to { opacity: 0.55; }
    }
    @media (prefers-reduced-motion: reduce) {
        .opn-gauge.is-measuring .opn-gauge-track,
        .opn-phase-track li.is-active i,
        .opn-speedtest-controls .progress-bar,
        #reportAct i {
            animation: none;
        }
        .opn-gauge-arc,
        .opn-gauge-marker,
        .opn-speedtest-controls .progress-bar {
            transition: none;
        }
    }
    .opn-run-summary {
        margin: 1rem 0 0;
        overflow-wrap: anywhere;
    }
    .opn-result-details-panel {
        margin-top: 0.75rem;
        border-top: 1px solid var(--opn-speedtest-rule);
    }
    .opn-result-details-panel > summary {
        padding: 0.7rem 0;
        cursor: pointer;
        font-weight: 600;
    }
    .opn-result-details {
        display: grid;
        grid-template-columns: minmax(9rem, 24%) minmax(0, 1fr);
        gap: 0.45rem 1rem;
        margin: 0;
        padding-bottom: 0.75rem;
    }
    .opn-result-details dt,
    .opn-result-details dd {
        margin: 0;
        overflow-wrap: anywhere;
    }
    .opn-result-warnings {
        margin: 0;
        padding-inline-start: 1.4em;
    }
    .opn-result-warnings li {
        overflow-wrap: anywhere;
        white-space: pre-wrap;
    }
    .opn-result-warnings li + li {
        margin-top: 0.35rem;
    }
    .opn-result-meta {
        display: grid;
        grid-template-columns: minmax(0, max-content) minmax(0, 1fr);
        gap: 0.2rem 0.75rem;
        margin: 0;
    }
    .opn-result-details .opn-result-meta dt,
    .opn-result-field .opn-result-meta dt {
        font-weight: 500;
        opacity: 0.85;
    }
    .opn-result-meta dd {
        min-width: 0;
        overflow-wrap: anywhere;
    }
    .opn-target-name {
        display: block;
        overflow-wrap: anywhere;
    }
    .opn-target-name a {
        color: inherit;
        text-decoration: underline;
    }
    .opn-target-name + .opn-result-meta {
        margin-top: 0.25rem;
    }
    .opn-selection-evidence {
        margin-top: 1rem;
        padding: 1rem 0;
        border-top: 1px solid var(--opn-speedtest-rule);
    }
    .opn-selection-evidence h4 {
        margin: 0 0 0.6rem;
    }
    .opn-selection-evidence p {
        max-width: 70ch;
    }
    .opn-selection-evidence summary {
        cursor: pointer;
        font-weight: 600;
    }
    .opn-probe-plot {
        margin: 1rem 0;
    }
    .opn-probe-plot svg {
        display: block;
        width: 100%;
        max-width: 36rem;
    }
    .opn-probe-plot text {
        fill: currentColor;
        font-size: 13px;
    }
    .opn-probe-plot figcaption {
        font-weight: 600;
    }
    .opn-probe-line {
        fill: none;
        stroke: var(--opn-speedtest-orange);
        stroke-width: 2.5;
    }
    .opn-probe-line.is-comparison {
        stroke: currentColor;
        stroke-dasharray: 4 3;
    }
    .opn-probe-legend {
        margin: 0.4rem 0 0;
        padding: 0;
        list-style: none;
    }
    .opn-probe-legend li {
        overflow-wrap: anywhere;
    }
    .opn-probe-legend li::before {
        display: inline-block;
        width: 1.4rem;
        margin-right: 0.5rem;
        border-top: 2px solid var(--opn-speedtest-orange);
        vertical-align: middle;
        content: "";
    }
    .opn-probe-legend li + li::before {
        border-top: 2px dashed currentColor;
    }
    .opn-selection-evidence a,
    #speedtest-result-fields a {
        color: inherit;
        text-decoration: underline;
        overflow-wrap: anywhere;
    }
    .opn-probe-group {
        max-width: 90rem;
        margin-top: 1rem;
    }
    .opn-probe-group h5 {
        margin: 0 0 0.5rem;
        font-size: 1.4rem;
        font-weight: 600;
    }
    .opn-probe-group ul {
        padding: 0;
        margin: 0;
        list-style: none;
    }
    .opn-probe-item {
        padding: 0.8rem 0;
        border-top: 1px solid var(--opn-speedtest-rule);
    }
    .opn-probe-heading,
    .opn-probe-metrics,
    .opn-probe-metrics > div {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
    }
    .opn-probe-heading {
        gap: 0.4rem 0.6rem;
    }
    .opn-probe-heading strong,
    .opn-probe-endpoint dd,
    .opn-probe-metrics > div,
    .opn-probe-metrics dt,
    .opn-probe-metrics dd {
        min-width: 0;
        overflow-wrap: anywhere;
    }
    .opn-probe-heading .label-success {
        color: #17250e;
        background-color: #9bd275;
    }
    .opn-probe-endpoint {
        display: grid;
        grid-template-columns: minmax(0, max-content) minmax(0, 1fr);
        gap: 0.5rem;
        margin: 0.35rem 0 0;
    }
    .opn-probe-metrics {
        gap: 0.4rem 1.5rem;
        margin: 0.4rem 0 0;
        font-variant-numeric: tabular-nums;
    }
    .opn-probe-metrics > div {
        gap: 0.2rem 0.4rem;
        max-width: 100%;
    }
    .opn-probe-endpoint dt,
    .opn-probe-metrics dt {
        font-weight: 500;
        opacity: 0.85;
    }
    .opn-probe-endpoint dd,
    .opn-probe-metrics dd {
        margin: 0;
    }
    .opn-probe-message {
        margin: 0.4rem 0 0;
        overflow-wrap: anywhere;
        white-space: pre-wrap;
    }
    .opn-history {
        padding: 1rem 1.25rem 0.5rem;
    }
    .opn-history-heading {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 0.35rem;
    }
    .opn-history-plot {
        display: grid;
        grid-template-columns: 4rem minmax(0, 1fr);
    }
    .opn-history-axis {
        position: relative;
        height: 11rem;
        font-size: 0.875em;
        font-variant-numeric: tabular-nums;
    }
    .opn-history-axis span {
        position: absolute;
        right: 0.4rem;
        transform: translateY(-50%);
    }
    .opn-history-axis span:nth-child(1) { top: 16%; }
    .opn-history-axis span:nth-child(2) { top: 46%; }
    .opn-history-axis span:nth-child(3) { top: 76%; }
    .opn-history-plot svg {
        display: block;
        width: 100%;
        height: 11rem;
    }
    .opn-history-range {
        display: flex;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-left: 4rem;
        padding: 0 6%;
        font-size: 0.875em;
    }
    .opn-history-grid {
        stroke: var(--opn-speedtest-rule);
        stroke-width: 1;
        vector-effect: non-scaling-stroke;
    }
    .opn-history-line {
        fill: none;
        stroke-width: 3;
        stroke-linecap: round;
        stroke-linejoin: round;
        vector-effect: non-scaling-stroke;
    }
    #opn-history-download {
        stroke: var(--opn-speedtest-orange);
    }
    #opn-history-upload {
        stroke: var(--opn-speedtest-green);
    }
    #opn-history-latency {
        stroke: var(--opn-speedtest-orange);
    }
    .opn-history-legend span {
        display: inline-flex;
        align-items: center;
        margin-right: 1rem;
    }
    .opn-history-legend i {
        width: 1.5rem;
        height: 0.22rem;
        margin-right: 0.4rem;
        background: var(--opn-speedtest-orange);
    }
    .opn-history-legend .upload {
        background: var(--opn-speedtest-green);
    }
    .opn-results-panels {
        padding-top: 1rem;
    }
    .opn-results-trends {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1rem;
    }
    .opn-results-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 0.75rem;
    }
    .opn-results-filters,
    .opn-results-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
    }
    .opn-results-filters {
        flex: 1 1 32rem;
    }
    .opn-results-search {
        flex: 2 1 18rem;
    }
    .opn-results-provider {
        flex: 1 1 12rem;
    }
    .opn-results-columns {
        margin-bottom: 0.75rem;
    }
    .opn-results-columns fieldset {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem 1rem;
        margin-top: 0.5rem;
    }
    .opn-results-columns label {
        font-weight: normal;
        margin: 0;
    }
    .opn-results-pagination {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        margin-top: 0.75rem;
    }
    .opn-results-pagination p {
        margin: 0;
    }
    .opn-results-page {
        display: inline-block;
        min-width: 4rem;
        text-align: center;
    }
    .opn-results-table .is-numeric {
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }
    .opn-results-table tbody tr {
        cursor: pointer;
    }
    .opn-results-table tbody tr.is-selected,
    .opn-results-table tbody tr:hover {
        background: rgba(192, 62, 20, 0.08);
    }
    .opn-result-inspector {
        margin-top: 1rem;
        padding-top: 1rem;
        border-top: 1px solid var(--opn-speedtest-rule);
    }
    .opn-result-inspector-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.1fr) minmax(18rem, 1fr);
        gap: 1.5rem;
    }
    .opn-result-field {
        display: grid;
        grid-template-columns: 10rem minmax(0, 1fr);
        gap: 0.35rem 0.75rem;
        margin-bottom: 0.25rem;
    }
    .opn-result-field dt {
        margin: 0;
        opacity: 0.7;
    }
    .opn-result-field .opn-result-route-label,
    .opn-result-field .opn-result-route-content,
    .opn-result-field .opn-result-target-label,
    .opn-result-field .opn-result-target-content,
    .opn-result-field .opn-result-network-label,
    .opn-result-field .opn-result-network-content {
        grid-column: 1 / -1;
    }
    .opn-result-field dt.opn-result-warning-label,
    .opn-result-field dt.opn-result-route-label,
    .opn-result-field dt.opn-result-target-label,
    .opn-result-field dt.opn-result-network-label {
        opacity: 1;
    }
    .opn-result-field dd {
        margin: 0;
        overflow-wrap: anywhere;
    }
    .opn-result-network-content .opn-result-meta {
        grid-template-columns: minmax(0, 14rem) minmax(0, 1fr);
    }
    .opn-result-network-content .opn-result-meta dt {
        min-width: 0;
        overflow-wrap: anywhere;
    }
    .opn-network-trace {
        margin-top: 0.75rem;
    }
    .opn-network-trace h5 {
        margin: 0 0 0.25rem;
        font-weight: 600;
    }
    .opn-network-trace p {
        margin: 0 0 0.4rem;
    }
    .opn-network-extra {
        margin-top: 0.5rem;
    }
    .opn-network-extra summary {
        cursor: pointer;
    }
    .opn-network-extra .opn-result-meta {
        margin-top: 0.4rem;
    }
    .opn-network-extra dd {
        white-space: pre-wrap;
    }
    .opn-result-raw {
        margin-top: 1rem;
    }
    .opn-result-raw pre {
        max-height: 30rem;
        overflow: auto;
        white-space: pre;
    }
    .opn-about-summary {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0;
        margin-bottom: 1rem;
        border-top: 1px solid var(--opn-speedtest-rule);
        border-bottom: 1px solid var(--opn-speedtest-rule);
    }
    .opn-about-summary > div {
        padding: 0.8rem 1rem;
        border-right: 1px solid var(--opn-speedtest-rule);
    }
    .opn-about-summary > div:last-child {
        border-right: 0;
    }
    .opn-about-summary strong,
    .opn-about-summary span {
        display: block;
    }
    .opn-about-dependencies td {
        vertical-align: middle;
        overflow-wrap: anywhere;
    }
    @media (max-width: 767px) {
        .opn-speedtest-header {
            align-items: flex-start;
        }
        .opn-speedtest-mark {
            flex-basis: 3.8rem;
            width: 3.8rem;
            height: 3.8rem;
        }
        .opn-speedtest-stats {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .opn-speedtest-stat:nth-child(2) {
            border-right: 0;
        }
        .opn-speedtest-stat:nth-child(-n+2) {
            border-bottom: 1px solid var(--opn-speedtest-rule);
        }
        .opn-gauge-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .opn-overview-primary {
            align-items: stretch;
            flex-direction: column;
        }
        #reportAct {
            width: 100%;
        }
        .opn-run-options-grid {
            grid-template-columns: 1fr;
        }
        .opn-gauge {
            padding: 0.75rem 0.4rem;
            border-bottom: 1px solid var(--opn-speedtest-rule);
        }
        .opn-gauge:nth-child(2n) {
            border-right: 0;
        }
        .opn-gauge:nth-last-child(-n+2) {
            border-bottom: 0;
        }
        .opn-history-heading {
            align-items: flex-start;
            flex-direction: column;
        }
        .opn-results-trends {
            grid-template-columns: 1fr;
        }
        .opn-results-toolbar,
        .opn-run-status-head,
        .opn-result-inspector-grid {
            display: block;
        }
        .opn-results-toolbar .form-control {
            min-width: 0;
            margin-bottom: 0.5rem;
        }
        .opn-result-field {
            grid-template-columns: 8rem minmax(0, 1fr);
        }
        .opn-result-network-content .opn-result-meta {
            grid-template-columns: minmax(0, 40%) minmax(0, 1fr);
        }
        .opn-result-details {
            grid-template-columns: minmax(11rem, 42%) minmax(0, 1fr);
        }
        .opn-result-details dt {
            overflow-wrap: normal;
        }
        .opn-result-warning-label,
        .opn-result-warning-content,
        .opn-result-route-label,
        .opn-result-route-content,
        .opn-result-target-label,
        .opn-result-target-content {
            grid-column: 1 / -1;
        }
        .opn-about-summary {
            grid-template-columns: 1fr;
        }
        .opn-about-summary > div {
            border-right: 0;
            border-bottom: 1px solid var(--opn-speedtest-rule);
        }
        .opn-about-summary > div:last-child {
            border-bottom: 0;
        }
        .opn-phase-track {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .opn-provider-settings section {
            grid-template-columns: 1fr;
            gap: 1rem 0;
        }
        .opn-provider-config {
            padding: 1rem 0 0;
            border-top: 1px solid var(--opn-speedtest-rule);
            border-left: 0;
        }
        .opn-catalog-actions {
            align-items: flex-start;
            flex-direction: column;
        }
        .opn-target-filters {
            grid-template-columns: 1fr;
        }
        .opn-target-filter-actions .btn {
            width: 100%;
        }
        .opn-schedule-strip {
            align-items: flex-start;
            flex-direction: column;
        }
    }
    .opn-shaper-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin-top: 1rem;
    }
    .opn-shaper-status {
        margin-top: 1rem;
    }
    .opn-shaper-summary {
        display: grid;
        grid-template-columns: minmax(12rem, 1fr) minmax(12rem, 2fr);
        gap: 1rem;
        margin: 1rem 0;
    }
    .opn-shaper-summary > div {
        padding: 0.75rem 1rem;
        border: 1px solid var(--opn-speedtest-rule);
        border-radius: 6px;
    }
    .opn-shaper-summary span,
    .opn-shaper-summary small {
        display: block;
    }
    .opn-shaper-history th,
    .opn-shaper-history td {
        vertical-align: top;
    }
    .opn-settings-tabs {
        margin-bottom: 1.5rem;
    }
    .opn-settings-content > .tab-pane {
        padding-top: 0.25rem;
    }
    .opn-specific-run {
        margin: 1rem 0;
        padding: 0.9rem 1rem;
        border: 1px solid var(--opn-speedtest-rule);
        border-radius: 6px;
    }
    .opn-specific-run > summary {
        font-weight: 600;
        cursor: pointer;
    }
    .opn-specific-run > .help-block {
        margin-top: 0.75rem;
    }
</style>

<div class="opn-speedtest">
    <div class="opn-speedtest-header">
        <i class="fa fa-tachometer-alt fa-fw opn-speedtest-mark" aria-hidden="true"></i>
        <div class="opn-speedtest-heading">
            <h2>{{ lang._('Speedtest') }}</h2>
            <p>
                {{ lang._('Measure WAN throughput, latency, and target health using the enabled measurement networks and your own custom targets.') }}
            </p>
        </div>
    </div>

    <ul class="nav nav-tabs" data-tabs="tabs" id="speedtest-tabs">
        <li class="active"><a data-toggle="tab" href="#speedtest-run">{{ lang._('Overview') }}</a></li>
        <li><a data-toggle="tab" href="#speedtest-results-history">{{ lang._('Results') }}</a></li>
        <li><a data-toggle="tab" href="#speedtest-settings">{{ lang._('Settings') }}</a></li>
    </ul>

    <div class="tab-content content-box">
        <div class="tab-pane fade in active" id="speedtest-run">
            <section class="opn-speedtest-controls" aria-labelledby="speedtest-run-heading">
                <div class="opn-overview-primary">
                    <div>
                        <h3 id="speedtest-run-heading">{{ lang._('Measure your connection') }}</h3>
                        <p>{{ lang._('Run an automatic test from this firewall. The test can briefly use your full connection.') }}</p>
                    </div>
                    <button class="btn btn-primary" id="reportAct" type="button" disabled>
                        <i class="fa fa-play" id="reportAct_icon" aria-hidden="true"></i>
                        <span id="reportAct_label">{{ lang._('Start speed test') }}</span>
                    </button>
                </div>
                <div class="alert alert-danger" id="speedtest-error" role="alert" aria-live="polite" style="display: none;"></div>
                <details class="opn-specific-run">
                    <summary>{{ lang._('Run a specific test') }}</summary>
                    <p class="help-block">
                        {{ lang._('Choose a network or target for one run. This does not change the automatic selection policy.') }}
                    </p>
                    <div class="opn-run-options-grid">
                        <div>
                            <label for="speedtest-provider">{{ lang._('Network source') }}</label>
                            <select id="speedtest-provider" class="form-control">
                                <option value="auto">{{ lang._('Automatic') }}</option>
                            </select>
                        </div>
                        <div>
                            <label for="speedtest-server">{{ lang._('Measurement target') }}</label>
                            <select id="speedtest-server" class="form-control">
                                <option value="auto">{{ lang._('Automatic best target') }}</option>
                            </select>
                        </div>
                        <button class="btn btn-default" id="reportSpecificAct" type="button" disabled>
                            {{ lang._('Run with these options') }}
                        </button>
                    </div>
                    <p class="help-block" id="speedtest-specific-readiness"
                       role="status" aria-live="polite" style="display:none"></p>
                </details>
                <div class="opn-gauge-panel">
                    <div class="opn-gauge-grid">
                        {% for meter in [
                            ['kind':'download', 'valueId':'dlspeed', 'label':lang._('Download'), 'unit':'Mbps'],
                            ['kind':'upload', 'valueId':'ulspeed', 'label':lang._('Upload'), 'unit':'Mbps'],
                            ['kind':'latency', 'valueId':'latency', 'label':lang._('Latency'), 'unit':'ms'],
                            ['kind':'jitter', 'valueId':'jitter', 'label':lang._('Jitter'), 'unit':'ms']
                        ] %}
                            <div class="opn-gauge" data-gauge="{{ meter['kind'] }}" role="group"
                                 aria-labelledby="{{ meter['kind'] }}-gauge-name"
                                 aria-describedby="{{ meter['kind'] }}-gauge-reading {{ meter['kind'] }}-gauge-detail">
                                <svg viewBox="0 0 220 132" aria-hidden="true">
                                    <path class="opn-gauge-track" d="M28 104A82 82 0 0 1 192 104"/>
                                    <path class="opn-gauge-arc" id="{{ meter['kind'] }}-gauge-arc"
                                          pathLength="100" d="M28 104A82 82 0 0 1 192 104"/>
                                    <path class="opn-gauge-ticks"
                                          d="M40 104h7M61 51l5 5M110 35v7M159 51l-5 5M180 104h-7"/>
                                    <circle class="opn-gauge-marker" id="{{ meter['kind'] }}-gauge-marker"
                                            cx="28" cy="104" r="6"/>
                                    <text x="110" y="82" text-anchor="middle" class="opn-gauge-value"
                                          id="{{ meter['valueId'] }}">&#8212;</text>
                                    <text x="110" y="104" text-anchor="middle"
                                          class="opn-gauge-unit">{{ meter['unit'] }}</text>
                                    <text x="22" y="126" class="opn-gauge-scale">0</text>
                                    <text x="198" y="126" text-anchor="end" class="opn-gauge-scale"
                                          id="{{ meter['kind'] }}-gauge-maximum"></text>
                                </svg>
                                <h4 class="opn-gauge-name" id="{{ meter['kind'] }}-gauge-name">{{ meter['label'] }}</h4>
                                <span class="sr-only" id="{{ meter['kind'] }}-gauge-reading"></span>
                                <div class="opn-gauge-detail" id="{{ meter['kind'] }}-gauge-detail">
                                    {{ lang._('Not measured yet') }}
                                </div>
                            </div>
                        {% endfor %}
                    </div>
                </div>
                <div id="speedtest-live-status" class="opn-run-status" style="display:none">
                    <div class="opn-run-status-head">
                        <strong id="speedtest-live-title" role="status" aria-live="polite"></strong>
                        <small id="speedtest-live-time">0 s</small>
                    </div>
                    <div id="speedtest-live-message"></div>
                    <div class="progress">
                        <div id="speedtest-live-progress" class="progress-bar progress-bar-warning"
                             role="progressbar" aria-label="{{ lang._('Measurement progress') }}"
                             aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" style="width:0%">
                        </div>
                    </div>
                    <ol class="opn-phase-track" aria-label="{{ lang._('Measurement progress phases') }}">
                        <li data-phase="selecting-target"><i></i><span>{{ lang._('Select target') }}</span></li>
                        <li data-phase="measuring-latency"><i></i><span>{{ lang._('Latency') }}</span></li>
                        <li data-phase="measuring-download"><i></i><span>{{ lang._('Download') }}</span></li>
                        <li data-phase="measuring-upload"><i></i><span>{{ lang._('Upload') }}</span></li>
                        <li data-phase="complete"><i></i><span>{{ lang._('Complete') }}</span></li>
                    </ol>
                </div>
                <p class="opn-run-summary" id="speedtest-run-summary" style="display:none"></p>
                <details class="opn-result-details-panel" id="speedtest-run-details" style="display:none">
                    <summary>{{ lang._('Measurement details') }}</summary>
                    <div class="opn-live-chart-container">
                        <svg id="speedtest-live-chart" viewBox="0 0 720 110"
                             role="img" aria-label="{{ lang._('Download and upload activity for this run') }}"
                             style="display:none">
                            <line class="opn-live-chart-grid" x1="12" x2="708" y1="22" y2="22"/>
                            <line class="opn-live-chart-grid" x1="12" x2="708" y1="88" y2="88"/>
                            <polyline class="opn-live-chart-line" id="opn-live-download" points=""/>
                            <polyline class="opn-live-chart-line" id="opn-live-upload" points=""/>
                        </svg>
                        <div class="opn-live-chart-placeholder" id="opn-live-chart-placeholder" aria-hidden="true">
                            {{ lang._('Waiting for transfer activity') }}
                        </div>
                    </div>
                    <dl class="opn-result-details" id="speedtest-run-details-fields" style="display:none">
                        <dt>{{ lang._('Measurement source') }}</dt>
                        <dd id="result_provider"></dd>
                        <dt class="opn-result-target-label">{{ lang._('Selected target') }}</dt>
                        <dd id="result_server" class="opn-result-target-content"></dd>
                        <dt>{{ lang._('Packet loss') }}</dt>
                        <dd id="result_packet_loss"></dd>
                        <dt id="result_retransmission_label" style="display:none">{{ lang._('Download TCP retransmission') }}</dt>
                        <dd id="result_retransmission" style="display:none"></dd>
                        <dt id="result_upload_method_label" style="display:none">{{ lang._('Upload measurement') }}</dt>
                        <dd id="result_upload_method" style="display:none"></dd>
                        <dt>{{ lang._('Selection') }}</dt>
                        <dd id="result_selection"></dd>
                        <dt id="result_warnings_row" class="opn-result-warning-label" style="display:none">{{ lang._('Warnings') }}</dt>
                        <dd id="result_warnings" class="opn-result-warning-content" style="display:none"></dd>
                        <dt class="opn-result-route-label">{{ lang._('Measurement route') }}</dt>
                        <dd id="result_route" class="opn-result-route-content"></dd>
                        <dt id="server_location_label" style="display:none">{{ lang._('Test server location') }}</dt>
                        <dd id="server_location" style="display:none"></dd>
                        <dt>{{ lang._('External IP') }}</dt>
                        <dd id="client"></dd>
                        <dt id="client_location_label" style="display:none">{{ lang._('Client location (estimated)') }}</dt>
                        <dd id="client_location" style="display:none"></dd>
                        <dt id="client_network_label" style="display:none">{{ lang._('ISP / network') }}</dt>
                        <dd id="client_network" style="display:none"></dd>
                        <dt id="client_timezone_label" style="display:none">{{ lang._('Client time zone') }}</dt>
                        <dd id="client_timezone" style="display:none"></dd>
                        <dt id="result_link_label" style="display:none">{{ lang._('Shareable result') }}</dt>
                        <dd id="result" style="display:none"></dd>
                    </dl>
                    <section class="opn-selection-evidence" id="speedtest-run-evidence-container" style="display:none">
                        <div id="speedtest-run-evidence-pending">
                            <h4>{{ lang._('Target checks') }}</h4>
                            <p id="speedtest-run-evidence-status"></p>
                        </div>
                        <div id="speedtest-run-evidence" style="display:none"></div>
                    </section>
                </details>
            </section>
        </div>

        <div class="tab-pane fade" id="speedtest-results-history">
            <h2>{{ lang._('Results') }}</h2>
            <p class="help-block">
                {{ lang._('Overview summarizes local history. Measurements shows the latest 5,000 results; export CSV for the complete history.') }}
            </p>
            <div id="speedtest-results-error" class="alert alert-danger" role="alert" style="display:none"></div>
            <ul class="nav nav-tabs" id="speedtest-results-tabs">
                <li class="active"><a data-toggle="tab" href="#speedtest-results-overview">{{ lang._('Overview') }}</a></li>
                <li><a data-toggle="tab" href="#speedtest-results-measurements">{{ lang._('Measurements') }}</a></li>
            </ul>
            <div class="tab-content opn-results-panels">
            <div class="tab-pane fade in active" id="speedtest-results-overview">
            <div id="speedtest-stat-error" class="alert alert-danger" role="alert" style="display:none"></div>
            <div class="opn-speedtest-stats" role="list"
                 aria-label="{{ lang._('Speedtest history') }}">
                <div class="opn-speedtest-stat" role="listitem">
                    <strong id="stat_samples">0</strong>
                    <span>{{ lang._('Measurements') }}</span>
                    <small>{{ lang._('saved in local history') }}</small>
                </div>
                <div class="opn-speedtest-stat" role="listitem">
                    <strong id="stat_download">&#8212;</strong>
                    <span>{{ lang._('Average download') }}</span>
                    <small id="stat_download_range">{{ lang._('No saved measurements') }}</small>
                </div>
                <div class="opn-speedtest-stat" role="listitem">
                    <strong id="stat_upload">&#8212;</strong>
                    <span>{{ lang._('Average upload') }}</span>
                    <small id="stat_upload_range">{{ lang._('No saved measurements') }}</small>
                </div>
                <div class="opn-speedtest-stat" role="listitem">
                    <strong id="stat_latency">&#8212;</strong>
                    <span>{{ lang._('Average latency') }}</span>
                    <small id="stat_latency_range">{{ lang._('No saved measurements') }}</small>
                </div>
            </div>

            <div id="speedtest-chart-error" class="alert alert-danger" role="alert" style="display:none"></div>
            <div class="opn-results-trends">
            <div class="content-box">
                <div class="opn-history">
                    <div class="opn-history-heading">
                        <div>
                            <strong>{{ lang._('Recent throughput') }}</strong>
                            <div class="help-block">{{ lang._('Last 20 completed measurements in Mbps, newest at right') }}</div>
                        </div>
                        <div class="opn-history-legend">
                            <span><i></i>{{ lang._('Download') }}</span>
                            <span><i class="upload"></i>{{ lang._('Upload') }}</span>
                        </div>
                    </div>
                    <div id="speedtest-history-empty" class="help-block">
                        {{ lang._('No measurements have been recorded yet.') }}
                    </div>
                    <div class="opn-history-plot" id="speedtest-history-plot" style="display:none">
                    <div class="opn-history-axis" aria-hidden="true">
                        <span id="opn-history-max">0</span>
                        <span id="opn-history-mid">0</span>
                        <span>0</span>
                    </div>
                    <svg id="speedtest-history-chart" viewBox="0 0 720 150" preserveAspectRatio="none"
                         role="img" aria-label="{{ lang._('Recent download and upload throughput chart') }}"
                         style="display:none">
                        <line class="opn-history-grid" x1="46" x2="706" y1="24" y2="24"/>
                        <line class="opn-history-grid" x1="46" x2="706" y1="69" y2="69"/>
                        <line class="opn-history-grid" x1="46" x2="706" y1="114" y2="114"/>
                        <polyline class="opn-history-line" id="opn-history-download" points=""/>
                        <polyline class="opn-history-line" id="opn-history-upload" points=""/>
                    </svg>
                    </div>
                    <div class="opn-history-range">
                        <span id="opn-history-first"></span><span id="opn-history-last"></span>
                    </div>
                </div>
            </div>
            <div class="content-box">
                <div class="opn-history">
                    <div class="opn-history-heading">
                        <div>
                            <strong>{{ lang._('Recent latency') }}</strong>
                            <div class="help-block">{{ lang._('Last 20 reported values in ms; methods can differ by provider') }}</div>
                        </div>
                    </div>
                    <div id="speedtest-latency-history-empty" class="help-block">
                        {{ lang._('No latency measurements have been recorded yet.') }}
                    </div>
                    <div class="opn-history-plot" id="speedtest-latency-history-plot" style="display:none">
                    <div class="opn-history-axis" aria-hidden="true">
                        <span id="opn-history-latency-max">0</span>
                        <span id="opn-history-latency-mid">0</span>
                        <span>0</span>
                    </div>
                    <svg id="speedtest-latency-history-chart" viewBox="0 0 720 150" preserveAspectRatio="none"
                         role="img" aria-label="{{ lang._('Recent latency chart in milliseconds') }}"
                         style="display:none">
                        <line class="opn-history-grid" x1="46" x2="706" y1="24" y2="24"/>
                        <line class="opn-history-grid" x1="46" x2="706" y1="69" y2="69"/>
                        <line class="opn-history-grid" x1="46" x2="706" y1="114" y2="114"/>
                        <polyline class="opn-history-line" id="opn-history-latency" points=""/>
                    </svg>
                    </div>
                    <div class="opn-history-range">
                        <span id="opn-history-latency-first"></span><span id="opn-history-latency-last"></span>
                    </div>
                </div>
            </div>
            </div>
            </div>
            <div class="tab-pane fade" id="speedtest-results-measurements">
            <div class="opn-results-toolbar">
                <div class="opn-results-filters">
                    <div class="opn-results-search">
                        <label for="speedtest-results-search">{{ lang._('Search saved data') }}</label>
                        <input id="speedtest-results-search" class="form-control" type="search"
                               placeholder="{{ lang._('Search any saved field') }}">
                    </div>
                    <div class="opn-results-provider">
                        <label for="speedtest-results-provider">{{ lang._('Network') }}</label>
                        <select id="speedtest-results-provider" class="form-control">
                            <option value="all">{{ lang._('All networks') }}</option>
                        </select>
                    </div>
                </div>
                <div class="opn-results-actions">
                    <a href="/api/speedtest/download/csv" class="btn btn-default">
                        {{ lang._('Export CSV') }}
                    </a>
                    <button class="btn btn-default" id="deletelogAct" type="button">
                        {{ lang._('Clear history') }} <i id="deletelogAct_progress"></i>
                    </button>
                </div>
            </div>
            <details class="opn-results-columns" id="speedtest-results-columns">
                <summary>{{ lang._('Visible columns') }}</summary>
                <fieldset aria-label="{{ lang._('Visible measurement columns') }}">
                    <label><input type="checkbox" value="date" checked> {{ lang._('Date') }}</label>
                    <label><input type="checkbox" value="provider" checked> {{ lang._('Network') }}</label>
                    <label><input type="checkbox" value="target" checked> {{ lang._('Target') }}</label>
                    <label><input type="checkbox" value="client" checked> {{ lang._('External IP / location') }}</label>
                    <label><input type="checkbox" value="download" checked> {{ lang._('Download') }}</label>
                    <label><input type="checkbox" value="upload" checked> {{ lang._('Upload') }}</label>
                    <label><input type="checkbox" value="latency" checked> {{ lang._('Latency') }}</label>
                    <label><input type="checkbox" value="jitter" checked> {{ lang._('Jitter') }}</label>
                    <label><input type="checkbox" value="loss" checked> {{ lang._('Packet loss') }}</label>
                </fieldset>
            </details>
            <div class="content-box table-responsive">
                <table class="table table-condensed opn-results-table">
                    <thead>
                        <tr>
                            <th data-speedtest-result-column="date">{{ lang._('Date') }}</th>
                            <th data-speedtest-result-column="provider">{{ lang._('Network') }}</th>
                            <th data-speedtest-result-column="target">{{ lang._('Target') }}</th>
                            <th data-speedtest-result-column="client">{{ lang._('External IP / location') }}</th>
                            <th class="is-numeric" data-speedtest-result-column="download">{{ lang._('Download') }}</th>
                            <th class="is-numeric" data-speedtest-result-column="upload">{{ lang._('Upload') }}</th>
                            <th class="is-numeric" data-speedtest-result-column="latency">{{ lang._('Latency') }}</th>
                            <th class="is-numeric" data-speedtest-result-column="jitter">{{ lang._('Jitter') }}</th>
                            <th class="is-numeric" data-speedtest-result-column="loss">{{ lang._('Packet loss') }}</th>
                            <th>{{ lang._('Details') }}</th>
                        </tr>
                    </thead>
                    <tbody id="speedtest-results-body"></tbody>
                </table>
                <div id="speedtest-results-empty" class="help-block" style="padding:1rem">
                    {{ lang._('No completed measurements are available.') }}
                </div>
            </div>
            <div class="opn-results-pagination">
                <p id="speedtest-results-count" aria-live="polite"></p>
                <div>
                    <button class="btn btn-default btn-sm" type="button" id="speedtest-results-previous">{{ lang._('Previous') }}</button>
                    <span class="opn-results-page" id="speedtest-results-page"></span>
                    <button class="btn btn-default btn-sm" type="button" id="speedtest-results-next">{{ lang._('Next') }}</button>
                </div>
            </div>
            <div id="speedtest-result-inspector" class="opn-result-inspector" style="display:none">
                <h3 id="speedtest-result-title">{{ lang._('Measurement details') }}</h3>
                <h4>{{ lang._('Measured result') }}</h4>
                <div class="opn-result-inspector-grid">
                    <dl id="speedtest-result-fields" class="opn-result-field"></dl>
                    <div class="opn-result-timeline">
                        <strong>{{ lang._('Run timeline') }}</strong>
                        <div id="speedtest-result-timeline-note" class="help-block"></div>
                        <svg id="speedtest-result-timeline-chart" viewBox="0 0 720 140"
                             role="img" aria-label="{{ lang._('Selected measurement throughput timeline') }}">
                            <line class="opn-result-chart-grid" x1="10" x2="710" y1="22" y2="22"/>
                            <line class="opn-result-chart-grid" x1="10" x2="710" y1="110" y2="110"/>
                            <polyline class="opn-live-chart-line" id="opn-result-download" points=""/>
                            <polyline class="opn-live-chart-line" id="opn-result-upload" points=""/>
                        </svg>
                    </div>
                </div>
                <section class="opn-selection-evidence" id="speedtest-history-evidence" style="display:none"></section>
                <details class="opn-result-raw">
                    <summary>{{ lang._('Raw saved data') }}</summary>
                    <p class="help-block">{{ lang._('This record may contain IP addresses and route information.') }}</p>
                    <pre id="speedtest-result-raw"></pre>
                </details>
            </div>
            </div>
            </div>
        </div>

        <div class="tab-pane fade" id="speedtest-settings">
            <ul class="nav nav-pills opn-settings-tabs" data-tabs="tabs" id="speedtest-settings-tabs">
                <li class="active"><a data-toggle="tab" href="#speedtest-settings-behavior">{{ lang._('Behavior') }}</a></li>
                <li><a data-toggle="tab" href="#speedtest-settings-providers">{{ lang._('Providers') }}</a></li>
                <li><a data-toggle="tab" href="#speedtest-settings-targets">{{ lang._('Servers & endpoints') }}</a></li>
                <li><a data-toggle="tab" href="#speedtest-settings-scheduling">{{ lang._('Scheduling') }}</a></li>
                <li><a data-toggle="tab" href="#speedtest-settings-shaping">{{ lang._('Traffic Shaping') }}</a></li>
                <li><a data-toggle="tab" href="#speedtest-settings-about">{{ lang._('About') }}</a></li>
            </ul>
            <div class="alert opn-shaper-status" id="speedtest-shaper-status"
                 role="status" aria-live="polite" style="display:none"></div>
            <div class="tab-content opn-settings-content">
        <div class="tab-pane fade" id="speedtest-settings-scheduling">
            <h2>{{ lang._('Scheduling') }}</h2>
            <p class="help-block">
                {{ lang._('Schedule automatic measurements independently of traffic shaping. The configured provider selection is used for each run.') }}
            </p>
            <div class="content-box opn-settings-surface">
                <h3>{{ lang._('Scheduled measurements') }}</h3>
                <p class="help-block">
                    {{ lang._('Measurements run overnight through the same automatic provider selection used on the Overview tab. Results feed the shaper calculation only after they have completed successfully.') }}
                </p>
                {{ partial("layout_partials/base_form", ['fields':scheduleForm, 'id':'frm_speedtest_schedule']) }}
                <div class="opn-autosave-status">
                    <span class="help-block" id="speedtest-autosave-schedule" role="status" aria-live="polite">
                        {{ lang._('Changes save and update the schedule automatically.') }}
                    </span>
                    <button class="btn btn-default btn-xs speedtest-autosave-retry"
                            type="button" data-group="schedule" style="display:none">{{ lang._('Retry') }}</button>
                </div>
            </div>
        </div>

        <div class="tab-pane fade" id="speedtest-settings-shaping">
            <h2>{{ lang._('Traffic Shaping') }}</h2>
            <div class="content-box opn-settings-surface">
                <h3>{{ lang._('Automatic pipe updates') }}</h3>
                <p class="help-block">
                    {{ lang._('Pipe rates are calculated from the best valid hourly results in recent days. Rates decrease immediately when the configured safety margin requires it, and increase only after repeated healthy results. Only existing, uniquely identified pipes on the selected interface are updated; missing or ambiguous pipes are reported and left unchanged.') }}
                </p>
                {{ partial("layout_partials/base_form", ['fields':shaperForm, 'id':'frm_speedtest_shaper']) }}
                <div class="opn-autosave-status">
                    <span class="help-block" id="speedtest-autosave-shaper" role="status" aria-live="polite">
                        {{ lang._('Settings save automatically. Create or apply rules separately.') }}
                    </span>
                    <button class="btn btn-default btn-xs speedtest-autosave-retry"
                            type="button" data-group="shaper" style="display:none">{{ lang._('Retry') }}</button>
                </div>
                <div class="opn-shaper-summary">
                    <div>
                        <strong>{{ lang._('MSS clamping') }}</strong>
                        <span id="speedtest-shaper-mss">{{ lang._('Checking...') }}</span>
                        <small>{{ lang._('For PPPoE and other sub-1500 MTU links') }}</small>
                    </div>
                    <div>
                        <strong>{{ lang._('Safety model') }}</strong>
                        <span>{{ lang._('No pipe writes occur unless exactly one pipe can be identified per direction.') }}</span>
                        <small>{{ lang._('The firewall reloads only after a valid configuration is saved.') }}</small>
                    </div>
                </div>
                <div class="opn-shaper-actions">
                    <button class="btn btn-default" id="createShaperAct" type="button">
                        {{ lang._('Create shaper') }}
                        <i id="createShaperAct_progress"></i>
                    </button>
                    <button class="btn btn-default" id="applyShaperAct" type="button">
                        {{ lang._('Apply now') }}
                        <i id="applyShaperAct_progress"></i>
                    </button>
                    <button class="btn btn-default" id="setMssAct" type="button" style="display:none">
                        {{ lang._('Set MSS clamping') }}
                        <i id="setMssAct_progress"></i>
                    </button>
                </div>
            </div>

            <h3>{{ lang._('Pipe update history') }}</h3>
            <p class="help-block">
                {{ lang._('Every scheduled or manual update records the pipe value, reason, and result basis.') }}
            </p>
            <div class="opn-shaper-actions">
                <a class="btn btn-default btn-sm" href="/api/speedtest/shaper/export">
                    {{ lang._('Export CSV') }}
                </a>
                <button class="btn btn-default btn-sm" id="clearShaperHistoryAct" type="button">
                    {{ lang._('Clear history') }}
                    <i id="clearShaperHistoryAct_progress"></i>
                </button>
            </div>
            <div class="content-box table-responsive">
                <table class="table table-condensed opn-shaper-history">
                    <thead>
                        <tr>
                            <th>{{ lang._('Time (local)') }}</th>
                            <th>{{ lang._('Download') }}</th>
                            <th>{{ lang._('Upload') }}</th>
                            <th>{{ lang._('Measured best') }}</th>
                            <th>{{ lang._('Basis / message') }}</th>
                        </tr>
                    </thead>
                    <tbody id="speedtest-shaper-history">
                        <tr><td colspan="5" class="text-muted">{{ lang._('Loading pipe updates...') }}</td></tr>
                    </tbody>
                </table>
            </div>
        </div>

        <div class="tab-pane fade in active" id="speedtest-settings-behavior">
            <h2>{{ lang._('Automatic behavior') }}</h2>
            <div class="content-box opn-settings-surface">
                <p class="help-block">
                    {{ lang._('Default network first uses the configured network when usable. Adaptive compares live target checks and recent results. Each test records the firewall route when available.') }}
                </p>
                {{ partial("layout_partials/base_form", ['fields':generalForm, 'id':'frm_speedtest_settings']) }}
                <p class="help-block" id="speedtest-selection-policy-note" aria-live="polite"></p>
                <p class="help-block" id="speedtest-default-network-note" aria-live="polite"></p>
                <div class="opn-autosave-status">
                    <span class="help-block" id="speedtest-autosave-behavior" role="status" aria-live="polite">
                        {{ lang._('Changes save automatically.') }}
                    </span>
                    <button class="btn btn-default btn-xs speedtest-autosave-retry"
                            type="button" data-group="behavior" style="display:none">{{ lang._('Retry') }}</button>
                </div>
            </div>
        </div>

        <div class="tab-pane fade" id="speedtest-settings-providers">
            <h2>{{ lang._('Providers') }}</h2>
            <p class="help-block">
                {{ lang._('Choose the networks to use. Required clients are installed when needed; unused clients installed by Speedtest may be removed when disabled. Review each provider before enabling it.') }}
            </p>
            <div class="alert" id="speedtest-provider-install-status"
                 style="display:none" role="status" aria-live="polite"></div>
            <div class="alert" id="speedtest-provider-refresh-status"
                 style="display:none" role="status" aria-live="polite"></div>
            <div class="table-responsive">
                <table class="table table-condensed opn-provider-table">
                    <thead>
                        <tr>
                            <th scope="col">{{ lang._('Provider') }}</th>
                            <th scope="col">{{ lang._('Enabled') }}</th>
                            <th scope="col">{{ lang._('Servers & endpoints') }}</th>
                        </tr>
                    </thead>
                    <tbody id="speedtest-provider-overview-body">
                        <tr><td colspan="3" class="text-muted">
                            {{ lang._('Loading providers...') }}
                        </td></tr>
                    </tbody>
                </table>
            </div>
            <div id="speedtest-provider-installs"></div>

            <h2>{{ lang._('Provider settings') }}</h2>
            <p class="help-block">
                {{ lang._('Reset to official URL saves only that provider address. Refresh the catalog afterward to update existing public servers.') }}
            </p>
            <div class="content-box opn-provider-settings">
                <section id="speedtest-provider-settings-cloudflare" data-provider-settings="cloudflare">
                    <div class="opn-provider-info">
                        <h3>Cloudflare</h3>
                        <p class="provider-subtitle" id="speedtest-provider-description-cloudflare"></p>
                        <div class="opn-provider-links" id="speedtest-provider-links-cloudflare"></div>
                        <details class="opn-provider-capabilities">
                            <summary class="btn btn-default btn-xs">{{ lang._('View capabilities') }}</summary>
                            <div id="speedtest-provider-capabilities-cloudflare"></div>
                        </details>
                    </div>
                    <div class="opn-provider-config">
                        {{ partial("layout_partials/base_form", ['fields':providerForms['cloudflare'], 'id':'frm_speedtest_provider_cloudflare']) }}
                        <div class="opn-autosave-status">
                            <span class="help-block" id="speedtest-autosave-provider-cloudflare" role="status" aria-live="polite">
                                {{ lang._('Address changes save automatically.') }}
                            </span>
                            <button class="btn btn-default btn-xs speedtest-autosave-retry"
                                    type="button" data-group="provider-cloudflare" style="display:none">{{ lang._('Retry') }}</button>
                        </div>
                        <button class="btn btn-default opn-provider-reset speedtest-provider-reset"
                                type="button" data-provider="cloudflare" data-field="cloudflareBaseUrl"
                                aria-label="{{ lang._('Reset and save the Cloudflare edge URL to its official default') }}">
                            {{ lang._('Reset to official URL') }}
                        </button>
                    </div>
                </section>
                <section id="speedtest-provider-settings-librespeed" data-provider-settings="librespeed">
                    <div class="opn-provider-info">
                        <h3>LibreSpeed</h3>
                        <p class="provider-subtitle" id="speedtest-provider-description-librespeed"></p>
                        <div class="opn-provider-links" id="speedtest-provider-links-librespeed"></div>
                        <details class="opn-provider-capabilities">
                            <summary class="btn btn-default btn-xs">{{ lang._('View capabilities') }}</summary>
                            <div id="speedtest-provider-capabilities-librespeed"></div>
                        </details>
                    </div>
                    <div class="opn-provider-config">
                        {{ partial("layout_partials/base_form", ['fields':providerForms['librespeed'], 'id':'frm_speedtest_provider_librespeed']) }}
                        <div class="opn-autosave-status">
                            <span class="help-block" id="speedtest-autosave-provider-librespeed" role="status" aria-live="polite">
                                {{ lang._('Address changes save automatically.') }}
                            </span>
                            <button class="btn btn-default btn-xs speedtest-autosave-retry"
                                    type="button" data-group="provider-librespeed" style="display:none">{{ lang._('Retry') }}</button>
                        </div>
                        <button class="btn btn-default opn-provider-reset speedtest-provider-reset"
                                type="button" data-provider="librespeed" data-field="librespeedListUrl"
                                aria-label="{{ lang._('Reset and save the LibreSpeed catalog URL to its official default') }}">
                            {{ lang._('Reset to official URL') }}
                        </button>
                    </div>
                </section>
                <section id="speedtest-provider-settings-ookla" data-provider-settings="ookla">
                    <div class="opn-provider-info">
                        <h3>Speedtest.net (Ookla)</h3>
                        <p class="provider-subtitle" id="speedtest-provider-description-ookla"></p>
                        <div class="opn-provider-links" id="speedtest-provider-links-ookla"></div>
                        <details class="opn-provider-capabilities">
                            <summary class="btn btn-default btn-xs">{{ lang._('View capabilities') }}</summary>
                            <div id="speedtest-provider-capabilities-ookla"></div>
                        </details>
                        <div class="help-block opn-provider-consent-status"
                             id="speedtest-provider-consent-status-ookla"></div>
                    </div>
                    <div class="opn-provider-config">
                        {{ partial("layout_partials/base_form", ['fields':providerForms['ookla'], 'id':'frm_speedtest_provider_ookla']) }}
                    </div>
                </section>
                <section id="speedtest-provider-settings-ndt7" data-provider-settings="ndt7">
                    <div class="opn-provider-info">
                        <h3>M-Lab NDT7</h3>
                        <p class="provider-subtitle" id="speedtest-provider-description-ndt7"></p>
                        <div class="opn-provider-links" id="speedtest-provider-links-ndt7"></div>
                        <details class="opn-provider-capabilities">
                            <summary class="btn btn-default btn-xs">{{ lang._('View capabilities') }}</summary>
                            <div id="speedtest-provider-capabilities-ndt7"></div>
                        </details>
                        <div class="help-block opn-provider-consent-status"
                             id="speedtest-provider-consent-status-ndt7"></div>
                    </div>
                    <div class="opn-provider-config">
                        {{ partial("layout_partials/base_form", ['fields':providerForms['ndt7'], 'id':'frm_speedtest_provider_ndt7']) }}
                        <div class="opn-autosave-status">
                            <span class="help-block" id="speedtest-autosave-provider-ndt7" role="status" aria-live="polite">
                                {{ lang._('Address changes save automatically.') }}
                            </span>
                            <button class="btn btn-default btn-xs speedtest-autosave-retry"
                                    type="button" data-group="provider-ndt7" style="display:none">{{ lang._('Retry') }}</button>
                        </div>
                        <button class="btn btn-default opn-provider-reset speedtest-provider-reset"
                                type="button" data-provider="ndt7" data-field="ndt7LocateUrl"
                                aria-label="{{ lang._('Reset and save the NDT7 Locate URL to its official default') }}">
                            {{ lang._('Reset to official URL') }}
                        </button>
                    </div>
                </section>
                <section id="speedtest-provider-settings-iperf3" data-provider-settings="iperf3">
                    <div class="opn-provider-info">
                        <h3>iperf3</h3>
                        <p class="provider-subtitle" id="speedtest-provider-description-iperf3"></p>
                        <div class="opn-provider-links" id="speedtest-provider-links-iperf3"></div>
                        <details class="opn-provider-capabilities">
                            <summary class="btn btn-default btn-xs">{{ lang._('View capabilities') }}</summary>
                            <div id="speedtest-provider-capabilities-iperf3"></div>
                        </details>
                    </div>
                    <div class="opn-provider-config">
                        {{ partial("layout_partials/base_form", ['fields':providerForms['iperf3'], 'id':'frm_speedtest_provider_iperf3']) }}
                    </div>
                </section>
            </div>
        </div>

        <div class="tab-pane fade" id="speedtest-settings-targets">
            <h2>{{ lang._('Server and endpoint catalog') }}</h2>
            <div class="alert alert-warning" id="speedtest-refresh-status" style="display:none"></div>
            <div class="opn-catalog-actions">
                <p class="help-block opn-catalog-policy">
                    {{ lang._('Catalog records remain visible when a provider is disabled. A disabled provider is not selectable for a measurement, but its public and custom targets can still be inspected and organized here.') }}
                </p>
                <button class="btn btn-default" id="refreshServersAct" type="button">
                    <b>{{ lang._('Check provider catalog updates') }}</b>
                    <i id="refreshServersAct_progress"></i>
                </button>
            </div>
            <p class="help-block" id="speedtest-catalog-last-updated"></p>
            <div class="content-box">
                <h3>{{ lang._('All servers & endpoints') }}</h3>
                <p class="help-block">
                    {{ lang._('Public and custom targets from every provider. Search, filter, sort, and toggle target inclusion without changing provider enablement.') }}
                </p>
                <p class="help-block">
                    {{ lang._('Selectable targets are included and present or configured, with an enabled, available provider. Present means returned by the last successful catalog check; Not returned does not mean offline. Reachability is checked when a test runs.') }}
                </p>
                <div class="opn-target-provider-summary" id="speedtest-target-provider-summary"></div>
                <div class="opn-target-filters" id="speedtest-target-filters">
                    <div>
                        <label for="speedtest-target-provider-filter">{{ lang._('Provider') }}</label>
                        <select class="form-control" id="speedtest-target-provider-filter">
                            <option value="all">{{ lang._('All providers') }}</option>
                        </select>
                    </div>
                    <div>
                        <label for="speedtest-target-source-filter">{{ lang._('Source') }}</label>
                        <select class="form-control" id="speedtest-target-source-filter">
                            <option value="all">{{ lang._('Public and custom') }}</option>
                            <option value="public">{{ lang._('Public catalog') }}</option>
                            <option value="custom">{{ lang._('Custom servers & endpoints') }}</option>
                        </select>
                    </div>
                    <div>
                        <label for="speedtest-target-provider-state-filter">{{ lang._('Provider state') }}</label>
                        <select class="form-control" id="speedtest-target-provider-state-filter">
                            <option value="all">{{ lang._('Any provider state') }}</option>
                            <option value="active">{{ lang._('Provider active') }}</option>
                            <option value="inactive">{{ lang._('Provider inactive') }}</option>
                        </select>
                    </div>
                    <div>
                        <label for="speedtest-target-state-filter">{{ lang._('Inclusion / catalog state') }}</label>
                        <select class="form-control" id="speedtest-target-state-filter">
                            <option value="all">{{ lang._('Any target state') }}</option>
                            <option value="included">{{ lang._('Included') }}</option>
                            <option value="excluded">{{ lang._('Excluded') }}</option>
                            <option value="available">{{ lang._('Present / configured') }}</option>
                            <option value="unavailable">{{ lang._('Not returned / unavailable') }}</option>
                            <option value="with-endpoint">{{ lang._('Has endpoint') }}</option>
                            <option value="missing-endpoint">{{ lang._('Missing endpoint') }}</option>
                        </select>
                    </div>
                    <div class="opn-target-filter-actions">
                        <button class="btn btn-default" id="speedtest-target-clear-filters" type="button">
                            {{ lang._('Clear filters') }}
                        </button>
                    </div>
                </div>
                {{ partial('layout_partials/base_bootgrid_table', allServerGrid) }}
            </div>
            <div class="content-box">
                <h3>{{ lang._('Custom servers & endpoints') }}</h3>
                <p class="help-block">
                    {{ lang._('Add, edit, or delete operator-managed servers and endpoints here. Changes appear in the combined catalog immediately.') }}
                </p>
                {{ partial('layout_partials/base_bootgrid_table', serverGrid) }}
            </div>
        </div>

        <div class="tab-pane fade" id="speedtest-settings-about">
            <div class="content-box" style="padding-bottom:1.5rem">
                <div class="col-md-12 __mt">
                    <details>
                        <summary>{{ lang._('Command line and automation help') }}</summary>
                        <p class="help-block">
                            {{ lang._('The plugin exposes the same network selection, progress, and saved-results functions to OPNsense automation.') }}
                        </p>
                        <pre>configctl speedtest about
configctl speedtest version
configctl speedtest providers
configctl speedtest serverlist-provider all
configctl speedtest discover all
configctl speedtest run-provider auto auto
configctl speedtest progress
configctl speedtest results 1000
configctl speedtest scheduled
configctl speedtest setshaper
configctl speedtest setshaper now
configctl speedtest createshaper
configctl speedtest shaperhistory
configctl speedtest showstat
configctl speedtest showlog
configctl speedtest showrecent
configctl speedtest deletelog

configctl speedtest run 0
configctl speedtest run 63762
configctl speedtest serverlist</pre>
                        <p class="help-block">
                            {{ lang._('Direct CLI: /usr/local/opnsense/scripts/OPNsense/speedtest/opn_speedtest.py [version|providers|list|discover|run|progress|results|stat|log|recent|clear].') }}
                        </p>
                    </details>
                </div>
            </div>
            <h2>{{ lang._('Factory reset') }}</h2>
            <div class="content-box" style="padding:1rem">
                <p>
                    {{ lang._('Restore Speedtest settings to their factory defaults, including provider agreements, targets, scheduling, and traffic shaping settings.') }}
                </p>
                <p class="help-block">
                    {{ lang._('Measurement and shaper history, existing firewall rules and pipes, MSS settings, and installed clients are kept. Requires Speedtest and Traffic shaper privileges.') }}
                </p>
                <button class="btn btn-danger" id="speedtest-factory-reset" type="button">
                    {{ lang._('Reset Speedtest settings') }}
                </button>
                <div class="alert" id="speedtest-factory-reset-status" role="status" aria-live="polite"
                     style="display:none; margin-top:1rem"></div>
            </div>
            <h2>{{ lang._('About Speedtest') }}</h2>
            <div class="content-box" style="padding:1rem">
                <p>
                    <a class="btn btn-default btn-sm" href="https://github.com/mimugmail/opn-repo"
                       target="_blank" rel="noopener noreferrer">
                        {{ lang._('View repository on GitHub') }}
                    </a>
                </p>
                <div id="speedtest-about-loading" class="text-muted">
                    {{ lang._('Loading package and client information...') }}
                </div>
                <div id="speedtest-about-content" style="display:none">
                    <div class="opn-about-summary">
                        <div>
                            <strong id="speedtest-about-version"></strong>
                            <span class="text-muted">{{ lang._('Installed package') }}</span>
                        </div>
                        <div>
                            <strong id="speedtest-about-abi"></strong>
                            <span class="text-muted">{{ lang._('OPNsense ABI / architecture') }}</span>
                        </div>
                        <div>
                            <strong id="speedtest-about-hash"></strong>
                            <span class="text-muted">{{ lang._('Build hash') }}</span>
                        </div>
                    </div>
                    <h3>{{ lang._('Provider clients and engines') }}</h3>
                    <p class="help-block">
                        {{ lang._('Built-in engines run inside Speedtest. Native clients are managed when needed; existing or shared clients are preserved. Capabilities depend on the selected client and target.') }}
                    </p>
                    <table class="table table-condensed opn-about-dependencies" id="speedtest-about-clients">
                        <thead>
                            <tr>
                                <th>{{ lang._('Provider') }}</th>
                                <th>{{ lang._('Client / engine') }}</th>
                                <th>{{ lang._('Capabilities') }}</th>
                            </tr>
                        </thead>
                        <tbody id="speedtest-about-dependencies"></tbody>
                    </table>
                </div>
            </div>
        </div>
    </div>
</div>
</div>
</div>

{{ partial("layout_partials/base_dialog", [
    'fields':serverForm,
    'id':serverGrid['edit_dialog_id'],
    'label':lang._('Add or edit measurement target')
]) }}

<script>
    let speedtestServers = [];
    let speedtestProviders = [];
    let speedtestResults = [];
    let speedtestResultsPage = 0;
    let speedtestResultsRequestSequence = 0;
    let speedtestStatsRequestSequence = 0;
    let speedtestHistoryRequestSequence = 0;
    let speedtestAboutRequestSequence = 0;
    let speedtestAboutComponents = null;
    const speedtestResultsPageSize = 50;
    const speedtestResultsColumns = new Set([
        'date', 'provider', 'target', 'client', 'download', 'upload', 'latency', 'jitter', 'loss'
    ]);
    const speedtestVisibleResultsColumns = new Set(speedtestResultsColumns);
    let speedtestProgressTimer = null;
    let speedtestProgressRequest = false;
    let speedtestRunRequestActive = false;
    let speedtestRunSequence = 0;
    let speedtestRunHasTargetChecks = false;
    let speedtestProviderLoadSequence = 0;
    let speedtestServerLoadSequence = 0;
    let speedtestProviderLoadState = 'loading';
    let speedtestServerLoadState = 'loading';
    let speedtestInitialReadinessPending = true;
    let speedtestProviderLoadError = '';
    let speedtestServerLoadError = '';
    let speedtestRunFailure = '';
    let speedtestTargetMutations = 0;
    let speedtestShaperMutations = 0;
    let speedtestCatalogRefreshes = 0;
    let speedtestFactoryResetConfirming = false;
    let speedtestFactoryResetActive = false;
    let speedtestFactoryResetNeedsReload = false;
    const speedtestProviderBusy = new Set();
    const speedtestIntegerGroups = {{ integerLimitsJson }};
    const speedtestScheduleFields = speedtestIntegerGroups.schedule;
    const speedtestShaperFields = speedtestIntegerGroups.shaper;
    const speedtestBehaviorFields = speedtestIntegerGroups.behavior;
    const speedtestServerFields = speedtestIntegerGroups.server;
    const speedtestProviderUrlFields = {
        cloudflare: {id: 'speedtest.cloudflareBaseUrl', allowQuery: false},
        librespeed: {id: 'speedtest.librespeedListUrl', allowQuery: true},
        ndt7: {id: 'speedtest.ndt7LocateUrl', allowQuery: true}
    };
    const speedtestAutosaveFields = new Map();
    const speedtestAutosaveQueue = new Map();
    let speedtestAutosaveActive = null;
    let speedtestSettingsReady = false;
    let speedtestSettingsMapping = false;
    const speedtestGauges = {
        download: {selector: '#dlspeed', unit: 'Mbps'},
        upload: {selector: '#ulspeed', unit: 'Mbps'},
        latency: {selector: '#latency', unit: 'ms'},
        jitter: {selector: '#jitter', unit: 'ms'}
    };

    function speedtestFormat(value) {
        return value === null || value === undefined ? '' : String(value);
    }

    function speedtestLocalTimestamp(value) {
        const text = speedtestFormat(value);
        if (!text) {
            return "";
        }
        const parsed = new Date(text);
        return Number.isNaN(parsed.getTime()) ? text : parsed.toLocaleString();
    }

    function speedtestUpdateSelectionPolicyNote() {
        const mode = $('[id="speedtest.selectionMode"]').val();
        const notes = {
            preferred: "{{ lang._('The default network is preferred when it is enabled and usable.') }}",
            adaptive: "{{ lang._('Adaptive compares eligible providers; the saved default network is not preferred in this mode.') }}",
            latency: "{{ lang._('Lowest live latency compares eligible providers; the saved default network is not preferred in this mode.') }}"
        };
        $('#speedtest-selection-policy-note').text(notes[mode] || '');
    }

    function speedtestSyncDefaultNetwork() {
        const control = $('[id="speedtest.defaultProvider"]');
        if (!control[0]) {
            return;
        }
        if (!speedtestSettingsReady) {
            control.prop('disabled', true).selectpicker('refresh');
            return;
        }
        const selected = control.val();
        const ready = speedtestSettingsReady && speedtestProviderLoadState === 'ready' &&
            !speedtestProviderBusy.size;
        const enabled = new Set(speedtestProviders.filter(provider => speedtestEnabledFlag(provider.enabled))
            .map(provider => provider.id));
        control.find('option').each(function() {
            const option = $(this);
            option.prop('disabled', !enabled.has(option.val()) && option.val() !== selected);
        });
        control.prop('disabled', !ready || !enabled.size);
        $('#speedtest-default-network-note').text(
            speedtestProviderLoadState === 'error'
                ? "{{ lang._('Unable to verify enabled networks. Reload the page before changing the default network.') }}"
                : (ready && !enabled.size
                    ? "{{ lang._('Enable a network in Settings > Providers before choosing a default network.') }}"
                    : (ready && selected && !enabled.has(selected)
                        ? "{{ lang._('The selected default network is disabled. Enable it or choose an enabled network.') }}"
                        : ''))
        );
        control.selectpicker('refresh');
    }

    function speedtestIntegerFieldMessage(field, value, badInput) {
        const text = String(value ?? '').trim();
        if (!badInput && !field.required && text === '') {
            return '';
        }
        const number = Number(text);
        if (badInput || !/^[0-9]+$/.test(text) || !Number.isSafeInteger(number) ||
            number < field.min || number > field.max) {
            return (field.required
                ? "{{ lang._('Enter a whole number from %min% to %max%.') }}"
                : "{{ lang._('Enter a whole number from %min% to %max%, or leave blank.') }}")
                .replace('%min%', String(field.min))
                .replace('%max%', String(field.max));
        }
        return '';
    }

    function speedtestPrepareFieldValidation(control, id) {
        const helpId = 'help_block_' + id;
        const described = (control.attr('aria-describedby') || '').split(/\s+/).filter(Boolean);
        if (!described.includes(helpId)) {
            described.push(helpId);
        }
        control.attr('aria-describedby', described.join(' '));
        $('[id="' + helpId + '"]').addClass('opn-field-validation')
            .attr('aria-live', 'polite').attr('aria-atomic', 'true');
    }

    function speedtestShowFieldValidation(control, id, message) {
        control[0].setCustomValidity(message);
        control.attr('aria-invalid', message ? 'true' : 'false');
        control.toggleClass('has-error', Boolean(message));
        control.closest('tr').toggleClass('has-error', Boolean(message));
        $('[id="help_block_' + id + '"]').text(message);
        return !message;
    }

    function speedtestCheckIntegerField(field) {
        const control = $('[id="' + field.id + '"]');
        const input = control[0];
        if (!input) {
            $('#speedtest-shaper-status').removeClass('alert-info alert-success alert-warning')
                .addClass('alert-danger')
                .text("{{ lang._('Unable to validate an input field. Reload the page and retry.') }}")
                .show();
            return false;
        }
        const message = speedtestIntegerFieldMessage(field, control.val(), input.validity.badInput);
        return speedtestShowFieldValidation(control, field.id, message);
    }

    function speedtestValidateIntegerFields(fields, focusInvalid = false, normalize = false) {
        let valid = true;
        let firstInvalid = null;
        fields.forEach(function(field) {
            if (!speedtestCheckIntegerField(field)) {
                valid = false;
                const control = $('[id="' + field.id + '"]');
                if (!firstInvalid && control[0]) {
                    firstInvalid = control;
                }
            }
        });
        if (!valid) {
            if (focusInvalid && firstInvalid) {
                firstInvalid.closest('tr').show();
                firstInvalid[0].focus();
            }
            return false;
        }
        if (normalize) {
            fields.forEach(function(field) {
                const control = $('[id="' + field.id + '"]');
                if (String(control.val()).trim() !== '') {
                    control.val(String(Number(control.val())));
                }
            });
        }
        return true;
    }

    function speedtestValidateSchedule(focusInvalid = false, normalize = false) {
        return speedtestValidateIntegerFields(speedtestScheduleFields, focusInvalid, normalize);
    }

    function speedtestInitIntegerFields(fields) {
        // The shared OPNsense form partial renders text fields, so enhance them after rendering.
        fields.forEach(function(field) {
            const control = $('[id="' + field.id + '"]');
            speedtestPrepareFieldValidation(control, field.id);
            control.attr({
                type: 'number',
                min: field.min,
                max: field.max,
                step: '1',
                inputmode: 'numeric'
            }).prop('required', field.required)
                .addClass('opn-integer-input')
                .off('input.speedtestInteger change.speedtestInteger')
                .on('input.speedtestInteger change.speedtestInteger', function() {
                    speedtestCheckIntegerField(field);
                });
        });
    }

    function speedtestProviderUrlMessage(field, value) {
        const text = String(value ?? '');
        if (!text) {
            return '';
        }
        const message = field.allowQuery
            ? "{{ lang._('Enter a valid HTTP(S) URL up to 2,048 bytes, without spaces, credentials, or a fragment.') }}"
            : "{{ lang._('Enter a valid HTTP(S) URL up to 2,048 bytes, without spaces, credentials, a query, or a fragment.') }}";
        const authority = text.match(/^https?:\/\/([^/?#]*)/i);
        if (new TextEncoder().encode(text).length > 2048 || /[\s\\\x00-\x1f\x7f]/u.test(text) ||
            !authority || authority[1].includes('@') || text.includes('#')) {
            return message;
        }
        let parsed;
        try {
            parsed = new URL(text);
        } catch (error) {
            return message;
        }
        if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname ||
            (!field.allowQuery && parsed.search)) {
            return message;
        }
        return '';
    }

    function speedtestCheckProviderUrl(field, focusInvalid = false) {
        const control = $('[id="' + field.id + '"]');
        if (!control[0]) {
            $('#speedtest-shaper-status').removeClass('alert-info alert-success alert-warning')
                .addClass('alert-danger')
                .text("{{ lang._('Unable to validate an input field. Reload the page and retry.') }}")
                .show();
            return false;
        }
        const valid = speedtestShowFieldValidation(
            control, field.id, speedtestProviderUrlMessage(field, control.val())
        );
        if (!valid && focusInvalid) {
            control.closest('tr').show();
            control[0].focus();
        }
        return valid;
    }

    function speedtestInitProviderUrlFields() {
        Object.values(speedtestProviderUrlFields).forEach(function(field) {
            const control = $('[id="' + field.id + '"]');
            speedtestPrepareFieldValidation(control, field.id);
            control.off('input.speedtestUrl change.speedtestUrl')
                .on('input.speedtestUrl change.speedtestUrl', function() {
                    speedtestCheckProviderUrl(field);
                });
        });
    }

    function speedtestAutosaveValue(state) {
        return state.control.prop('type') === 'checkbox'
            ? (state.control.prop('checked') ? '1' : '0')
            : String(state.control.val() ?? '');
    }

    function speedtestAutosaveGroupDirty(group) {
        return Array.from(speedtestAutosaveFields.values()).some(function(state) {
            return state.group === group && (state.dirty || state.error);
        }) || Array.from(speedtestAutosaveQueue.values()).some(function(job) {
            return job.state.group === group;
        }) || speedtestAutosaveActive?.group === group;
    }

    function speedtestAutosaveRender(group) {
        const states = Array.from(speedtestAutosaveFields.values())
            .filter(state => state.group === group);
        const failed = states.find(state => state.error);
        const busy = speedtestAutosaveActive?.group === group ||
            Array.from(speedtestAutosaveQueue.values()).some(job => job.state.group === group);
        const dirty = states.some(state => state.dirty);
        let message;
        if (failed) {
            message = failed.error.message;
        } else if (busy) {
            message = "{{ lang._('Saving changes...') }}";
        } else if (dirty) {
            message = "{{ lang._('Finish editing to save.') }}";
        } else {
            message = "{{ lang._('All changes saved.') }}";
        }
        const status = $('#speedtest-autosave-' + group);
        if (status.text() !== message) {
            status.text(message);
        }
        status.toggleClass('text-danger', Boolean(failed));
        const retryable = states.some(state => state.error && !state.error.invalid);
        $('.speedtest-autosave-retry[data-group="' + group + '"]')
            .toggle(retryable);
        if (group === 'shaper') {
            speedtestShaperButtons();
        }
    }

    function speedtestAutosavePayload(id, value) {
        const parts = id.split('.');
        const payload = {};
        let node = payload;
        parts.forEach(function(part, index) {
            if (index === parts.length - 1) {
                node[part] = value;
            } else {
                node[part] = {};
                node = node[part];
            }
        });
        return payload;
    }

    function speedtestAutosaveEdit(state, commit) {
        if (!speedtestSettingsReady || speedtestSettingsMapping) {
            return;
        }
        state.revision += 1;
        state.dirty = true;
        state.error = null;
        if (!state.integer && !state.url) {
            speedtestShowFieldValidation(state.control, state.id, '');
        }
        speedtestAutosaveQueue.delete(state.id);
        if (!commit) {
            const active = speedtestAutosaveActive?.state === state ? speedtestAutosaveActive : null;
            const badInput = state.integer && state.control[0].validity.badInput;
            state.dirty = Boolean(state.uncertain || badInput || speedtestAutosaveValue(state) !== state.saved ||
                (active && (active.kind !== 'save' || active.value !== state.saved)));
            speedtestAutosaveRender(state.group);
            speedtestAutosavePump();
            return;
        }
        const validNetwork = state.id !== 'speedtest.defaultProvider' ||
            (speedtestProviderLoadState === 'ready' && !speedtestProviderBusy.size &&
                speedtestProviders.some(provider => provider.id === speedtestAutosaveValue(state) &&
                    speedtestEnabledFlag(provider.enabled)));
        if (!validNetwork) {
            speedtestShowFieldValidation(state.control, state.id,
                "{{ lang._('Choose an enabled network after provider updates finish.') }}");
        }
        const valid = validNetwork && (state.integer
            ? speedtestCheckIntegerField(state.integer)
            : (!state.url || speedtestCheckProviderUrl(state.url)));
        if (!valid) {
            state.error = {
                invalid: true,
                message: "{{ lang._('Not saved. Correct the highlighted field.') }}"
            };
            speedtestAutosaveRender(state.group);
            speedtestAutosavePump();
            return;
        }
        let value = speedtestAutosaveValue(state);
        if (state.integer && value !== '') {
            value = String(Number(value));
            state.control.val(value);
        }
        if (speedtestAutosaveActive?.state === state &&
            speedtestAutosaveActive.kind === 'save' && speedtestAutosaveActive.value === value) {
            speedtestAutosaveActive.revision = state.revision;
        } else if (!state.uncertain && value === state.saved && speedtestAutosaveActive?.state !== state) {
            state.dirty = false;
        } else {
            speedtestAutosaveQueue.set(state.id, {
                kind: 'save', group: state.group, state: state,
                revision: state.revision, value: value
            });
        }
        speedtestAutosaveRender(state.group);
        speedtestAutosavePump();
    }

    function speedtestRegisterAutosaveField(id, group, endpoint, integer = null, url = null) {
        const control = $('[id="' + id + '"]');
        if (!control[0]) {
            return;
        }
        const state = {
            id: id, group: group, endpoint: endpoint, control: control,
            integer: integer, url: url, saved: '', revision: 0, dirty: false, error: null, uncertain: false
        };
        speedtestAutosaveFields.set(id, state);
        speedtestPrepareFieldValidation(control, id);
        control.off('input.speedtestAutosave change.speedtestAutosave blur.speedtestAutosave')
            .on('input.speedtestAutosave', function() {
                speedtestAutosaveEdit(state, false);
            })
            .on('change.speedtestAutosave', function() {
                if (['text', 'number'].includes(state.control.prop('type')) &&
                    document.activeElement === this) {
                    return;
                }
                speedtestAutosaveEdit(state, true);
            })
            .on('blur.speedtestAutosave', function() {
                if (state.dirty && !state.error) {
                    speedtestAutosaveEdit(state, true);
                }
            });
    }

    function speedtestInitAutosaveFields() {
        [
            {form:'frm_speedtest_settings', group:'behavior',
                endpoint:'/api/speedtest/settings/set', integers:speedtestBehaviorFields},
            {form:'frm_speedtest_schedule', group:'schedule',
                endpoint:'/api/speedtest/shaper/autosave', integers:speedtestScheduleFields},
            {form:'frm_speedtest_shaper', group:'shaper',
                endpoint:'/api/speedtest/shaper/autosave', integers:speedtestShaperFields}
        ].forEach(function(config) {
            $('#' + config.form).find('input[id^="speedtest."], select[id^="speedtest."]').each(function() {
                const integer = config.integers.find(field => field.id === this.id) || null;
                speedtestRegisterAutosaveField(this.id, config.group, config.endpoint, integer);
            });
        });
        Object.entries(speedtestProviderUrlFields).forEach(function([provider, field]) {
            speedtestRegisterAutosaveField(
                field.id, 'provider-' + provider, '/api/speedtest/settings/set', null, field
            );
        });
        const required = [
            'speedtest.defaultProvider', 'speedtest.selectionMode', 'speedtest.autoRefresh',
            'speedtest.shaper.schedule', 'speedtest.shaper.enabled',
            'speedtest.shaper.interface', 'speedtest.shaper.dsltype',
            ...speedtestBehaviorFields.map(field => field.id),
            ...speedtestScheduleFields.map(field => field.id),
            ...speedtestShaperFields.map(field => field.id),
            ...Object.values(speedtestProviderUrlFields).map(field => field.id)
        ];
        if (required.some(id => !speedtestAutosaveFields.has(id))) {
            speedtestShaperFeedback({
                status:'error',
                message:"{{ lang._('Unable to initialize automatic saving. Reload the page and retry.') }}"
            }, 'error');
            return false;
        }
        return true;
    }

    function speedtestSettingsHasField(data, id) {
        let value = data;
        return id.split('.').every(function(part) {
            if (!value || typeof value !== 'object' ||
                !Object.prototype.hasOwnProperty.call(value, part)) {
                return false;
            }
            value = value[part];
            return true;
        });
    }

    function speedtestAutosaveMessage(data, state) {
        const validation = data?.validations?.[state.id];
        const detail = Array.isArray(validation) ? validation.join(' ') : validation;
        if (detail) {
            speedtestShowFieldValidation(state.control, state.id, String(detail));
        }
        return [data?.message, data?.error, detail].find(value => typeof value === 'string' && value) ||
            "{{ lang._('Unable to save changes. Retry or edit the field.') }}";
    }

    function speedtestAutosaveResetResult(job, data, status) {
        const state = job.state;
        state.control.prop('disabled', false);
        speedtestSetProviderBusy(job.provider, false);
        if (status !== 'success' || data?.result !== 'saved' ||
            data.field !== job.fieldId || typeof data.value !== 'string' || !data.value) {
            const validation = data?.validations
                ? Object.values(data.validations).flat().join(' ')
                : '';
            const message = [data?.error, data?.message, validation]
                .find(value => typeof value === 'string' && value) ||
                "{{ lang._('Unable to restore the official provider URL.') }}";
            state.error = {message: message, kind: 'reset', provider: job.provider,
                fieldId: job.fieldId, feedback: job.feedback};
            state.uncertain = true;
            state.dirty = true;
            job.feedback.removeClass('alert-info alert-success alert-warning').addClass('alert-danger')
                .text(message).show();
        } else {
            state.saved = data.value;
            state.error = null;
            state.uncertain = false;
            if (speedtestAutosaveValue(state) === job.previous) {
                state.control.val(data.value);
                speedtestCheckProviderUrl(state.url);
                state.dirty = false;
                job.feedback.removeClass('alert-info alert-warning alert-danger').addClass('alert-success')
                    .text("{{ lang._('Official URL restored and saved. Refresh the server catalog to update existing public entries.') }}")
                    .show();
            } else {
                job.feedback.removeClass('alert-info alert-warning alert-danger').addClass('alert-success')
                    .text("{{ lang._('Official URL saved; your newer edit will be saved when valid.') }}")
                    .show();
                speedtestAutosaveEdit(state, true);
            }
        }
    }

    function speedtestAutosaveRequest(endpoint, payload, callback) {
        let completed = false;
        let timer = null;
        const request = ajaxCall(endpoint, payload, function(data, status) {
            if (completed) {
                return;
            }
            completed = true;
            if (timer !== null) {
                clearTimeout(timer);
            }
            callback(data, status);
        });
        if (!completed && request && typeof request.abort === 'function') {
            timer = setTimeout(function() {
                request.abort('timeout');
            }, 150000);
        }
    }

    function speedtestAutosavePump() {
        if (speedtestAutosaveActive) {
            return;
        }
        const next = speedtestAutosaveQueue.entries().next();
        if (!next.done) {
            const [id, job] = next.value;
            speedtestAutosaveQueue.delete(id);
            speedtestAutosaveActive = job;
            speedtestAutosaveRender(job.group);
            const endpoint = job.kind === 'reset'
                ? '/api/speedtest/settings/reset_provider_url/' + encodeURIComponent(job.provider)
                : job.state.endpoint;
            const payload = job.kind === 'reset' ? {} : speedtestAutosavePayload(id, job.value);
            speedtestAutosaveRequest(endpoint, payload, function(data, status) {
                speedtestAutosaveActive = null;
                if (job.kind === 'reset') {
                    speedtestAutosaveResetResult(job, data, status);
                } else if (status === 'success' && data?.result === 'saved') {
                    job.state.saved = job.value;
                    job.state.uncertain = false;
                    if (job.state.revision === job.revision) {
                        job.state.dirty = false;
                        job.state.error = null;
                    }
                    if (id === 'speedtest.defaultProvider' || id === 'speedtest.selectionMode') {
                        speedtestReloadProviders();
                    } else if (id === 'speedtest.shaper.interface') {
                        speedtestShaperMssReload();
                    }
                } else {
                    job.state.uncertain = true;
                    job.state.dirty = true;
                    const queued = speedtestAutosaveQueue.get(id);
                    if (status !== 'success' && job.state.revision !== job.revision) {
                        const message = "{{ lang._('Unable to confirm the previous save. Retry the latest change.') }}";
                        speedtestAutosaveQueue.delete(id);
                        if (queued?.kind === 'reset') {
                            job.state.control.prop('disabled', false);
                            speedtestSetProviderBusy(queued.provider, false);
                            job.state.error = {message:message, kind:'reset', provider:queued.provider,
                                fieldId:queued.fieldId, feedback:queued.feedback};
                            queued.feedback.removeClass('alert-info alert-success alert-warning')
                                .addClass('alert-danger').text(message).show();
                        } else {
                            job.state.error = {message:message, kind:'save'};
                        }
                    } else if (job.state.revision === job.revision) {
                        job.state.error = {
                            message: speedtestAutosaveMessage(data, job.state),
                            kind: 'save'
                        };
                    }
                }
                speedtestAutosaveRender(job.group);
                speedtestAutosavePump();
            });
        }
    }

    function speedtestRetryAutosave(group) {
        Array.from(speedtestAutosaveFields.values())
            .filter(state => state.group === group && state.error && !state.error.invalid)
            .forEach(function(state) {
                if (state.error.kind === 'reset') {
                    speedtestResetProviderUrl(state.error.provider, state.error.fieldId, state.error.feedback);
                } else {
                    speedtestAutosaveEdit(state, true);
                }
            });
    }

    function speedtestAutosaveBeforeUnload(event) {
        if (speedtestAutosaveActive || speedtestAutosaveQueue.size ||
            Array.from(speedtestAutosaveFields.values()).some(state => state.dirty || state.error)) {
            event.preventDefault();
            event.returnValue = '';
        }
    }

    function speedtestFactoryResetReady() {
        return speedtestSettingsReady && !speedtestSettingsMapping &&
            !speedtestAutosaveActive && !speedtestAutosaveQueue.size &&
            !Array.from(speedtestAutosaveFields.values()).some(state => state.uncertain) &&
            !speedtestProviderBusy.size && !speedtestTargetMutations &&
            !speedtestShaperMutations && !speedtestCatalogRefreshes &&
            !speedtestRunRequestActive && !speedtestFactoryResetActive &&
            !speedtestFactoryResetNeedsReload;
    }

    function speedtestFactoryResetFeedback(message) {
        $('#speedtest-factory-reset-status')
            .removeClass('alert-info alert-success alert-warning')
            .addClass('alert-danger').text(message).show();
    }

    function speedtestFactoryResetReload() {
        window.removeEventListener('beforeunload', speedtestAutosaveBeforeUnload);
        window.location.reload();
    }

    function speedtestFactoryResetStart() {
        if (!speedtestFactoryResetReady()) {
            speedtestFactoryResetFeedback(
                "{{ lang._('Settings or another operation changed while confirming. Wait for it to finish and try again.') }}"
            );
            return;
        }
        speedtestFactoryResetActive = true;
        $('#speedtest-factory-reset').prop('disabled', true);
        $('#speedtest-factory-reset-status').hide();
        speedtestSyncRunControls();
        let outcome = null;
        const busy = BootstrapDialog.show({
            title: "{{ lang._('Resetting Speedtest settings') }}",
            message: "{{ lang._('Please wait while settings and schedules are updated.') }}",
            type: BootstrapDialog.TYPE_INFO,
            closable: false,
            onhidden: function() {
                if (!outcome) {
                    return;
                }
                const {data, status} = outcome;
                speedtestFactoryResetActive = false;
                if (status === 'success' && data?.result === 'saved') {
                    speedtestFactoryResetReload();
                    return;
                }
                if (data?.result === 'error' && data?.state === 'unchanged') {
                    $('#speedtest-factory-reset').prop('disabled', false);
                    speedtestSyncRunControls();
                    speedtestFactoryResetFeedback(data.message ||
                        "{{ lang._('Unable to reset settings. Check your privileges and retry.') }}");
                    return;
                }
                speedtestFactoryResetNeedsReload = true;
                speedtestSettingsReady = false;
                speedtestSetSettingsFormsDisabled(true);
                speedtestApplyProviderBusy();
                speedtestShaperButtons();
                speedtestSyncRunControls();
                const message = data?.result === 'partial'
                    ? "{{ lang._('Settings were reset, but cron could not be restarted. Scheduled tasks may still run. Restart cron, or reload and retry the reset.') }}"
                    : "{{ lang._('The reset could not be confirmed. Reload and check the settings before retrying.') }}";
                speedtestFactoryResetFeedback(message);
                BootstrapDialog.show({
                    title: "{{ lang._('Reload Speedtest settings') }}",
                    message: $('<div>').text(message),
                    type: BootstrapDialog.TYPE_WARNING,
                    closable: false,
                    buttons: [{
                        label: "{{ lang._('Reload settings') }}",
                        cssClass: 'btn-primary',
                        action: speedtestFactoryResetReload
                    }]
                });
            }
        });
        speedtestAutosaveRequest('/api/speedtest/settings/factory_reset', {confirm:'1'}, function(data, status) {
            outcome = {data, status};
            busy.close();
        });
    }

    function speedtestFactoryReset() {
        if (speedtestFactoryResetConfirming || speedtestFactoryResetActive || speedtestFactoryResetNeedsReload) {
            return;
        }
        if (!speedtestFactoryResetReady()) {
            speedtestFactoryResetFeedback(
                "{{ lang._('Wait for tests, catalog checks, and settings updates to finish. Retry any unconfirmed saves before resetting.') }}"
            );
            return;
        }
        speedtestFactoryResetConfirming = true;
        let confirmed = false;
        BootstrapDialog.show({
            title: "{{ lang._('Reset Speedtest settings?') }}",
            message: "{{ lang._('Remove all Speedtest settings, saved provider agreements, custom and cached targets, and Speedtest-owned schedules? Unsaved edits will be discarded. Measurement and shaper history, existing firewall rules and pipes, MSS settings, and installed clients will remain. Defaults enable Cloudflare, LibreSpeed, and iperf3; automatic catalog checks may contact Cloudflare and LibreSpeed.') }}",
            type: BootstrapDialog.TYPE_DANGER,
            closable: false,
            buttons: [{
                label: "{{ lang._('Cancel') }}",
                action: function(dialog) {
                    dialog.close();
                }
            }, {
                label: "{{ lang._('Reset settings') }}",
                cssClass: 'btn-danger',
                action: function(dialog) {
                    confirmed = true;
                    dialog.close();
                }
            }],
            onhidden: function() {
                speedtestFactoryResetConfirming = false;
                if (confirmed) {
                    speedtestFactoryResetStart();
                }
            }
        });
    }

    function speedtestSetSettingsFormsDisabled(disabled) {
        [
            'frm_speedtest_settings', 'frm_speedtest_schedule', 'frm_speedtest_shaper',
            'frm_speedtest_provider_cloudflare', 'frm_speedtest_provider_librespeed',
            'frm_speedtest_provider_ookla', 'frm_speedtest_provider_ndt7',
            'frm_speedtest_provider_iperf3'
        ].forEach(function(form) {
            $('#' + form).find('input, select, textarea').prop('disabled', disabled);
        });
        $('.selectpicker').selectpicker('refresh');
    }

    function speedtestLoadSettingsForms() {
        ajaxGet("/api/speedtest/settings/get", {}, function(data, status) {
            if (status !== "success" || !data?.speedtest ||
                Array.from(speedtestAutosaveFields.keys()).some(id => !speedtestSettingsHasField(data, id))) {
                speedtestShaperFeedback({
                    status: 'error',
                    message: "{{ lang._('Unable to load settings. Reload the page before making changes.') }}"
                }, 'error');
                return;
            }
            speedtestSettingsMapping = true;
            try {
                [
                    'frm_speedtest_settings',
                    'frm_speedtest_schedule',
                    'frm_speedtest_shaper',
                    'frm_speedtest_provider_cloudflare',
                    'frm_speedtest_provider_librespeed',
                    'frm_speedtest_provider_ookla',
                    'frm_speedtest_provider_ndt7',
                    'frm_speedtest_provider_iperf3'
                ].forEach(function(formId) {
                    setFormData(formId, data);
                });
                speedtestAutosaveFields.forEach(function(state) {
                    state.saved = speedtestAutosaveValue(state);
                });
                speedtestSettingsReady = true;
                speedtestSetSettingsFormsDisabled(false);
                speedtestSyncDefaultNetwork();
                speedtestShaperButtons();
                formatTokenizersUI();
                speedtestUpdateSelectionPolicyNote();
                speedtestApplyProviderBusy();
                speedtestValidateSchedule();
                speedtestValidateIntegerFields(speedtestShaperFields);
                speedtestValidateIntegerFields(speedtestBehaviorFields);
                Object.values(speedtestProviderUrlFields).forEach(function(field) {
                    speedtestCheckProviderUrl(field);
                });
            } finally {
                speedtestSettingsMapping = false;
            }
            ['behavior', 'schedule', 'shaper', 'provider-cloudflare', 'provider-librespeed', 'provider-ndt7']
                .forEach(speedtestAutosaveRender);
        });
    }

    function speedtestShaperEnabled() {
        return $('[id="speedtest.shaper.enabled"]').is(':checked');
    }

    function speedtestShaperButtons() {
        const state = speedtestAutosaveFields.get('speedtest.shaper.enabled');
        const clean = speedtestSettingsReady && !speedtestAutosaveGroupDirty('shaper');
        const enabled = clean && state?.saved === '1' && speedtestShaperEnabled();
        $('#createShaperAct, #applyShaperAct').prop('disabled', !enabled);
        $('#setMssAct').prop('disabled', !clean);
    }

    function speedtestShaperFeedback(data, status) {
        const requestStatus = status || (data?.error ? "error" : "success");
        const failed = requestStatus !== "success" || data?.status === "error" || data?.error;
        const disabled = data?.status === "disabled";
        const message = data?.message || data?.error ||
            (failed ? "{{ lang._('The traffic shaper request failed.') }}" : "{{ lang._('Traffic shaper settings saved.') }}");
        $('#speedtest-shaper-status')
            .removeClass('alert-success alert-warning alert-danger')
            .addClass(disabled ? 'alert-warning' : (failed ? 'alert-danger' : 'alert-success'))
            .text(message)
            .show();
    }

    function speedtestGuardServerSave(event) {
        const button = event.target && typeof event.target.closest === 'function'
            ? event.target.closest('button')
            : null;
        if (!button || button.id !== "btn_{{serverGrid['edit_dialog_id']}}_save") {
            return;
        }
        if (!speedtestValidateIntegerFields(speedtestServerFields, true, true)) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }

    function speedtestBindServerIntegerValidation() {
        const dialogId = "{{serverGrid['edit_dialog_id']}}";
        const dialog = document.getElementById(dialogId);
        if (!dialog) {
            $('#speedtest-shaper-status').removeClass('alert-info alert-success alert-warning')
                .addClass('alert-danger')
                .text("{{ lang._('Unable to validate server inputs. Reload the page and retry.') }}")
                .show();
            return;
        }
        // UIBootgrid replaces its save handler on each open, so validate before that handler runs.
        dialog.addEventListener('click', speedtestGuardServerSave, true);
        $('#' + dialogId).on('opnsense_bootgrid_mapped', function() {
            speedtestValidateIntegerFields(speedtestServerFields);
        });
    }

    function speedtestShaperMssReload() {
        ajaxGet("/api/speedtest/shaper/mss", {}, function(data, status) {
            const missing = status === "success" && data?.status === "missing";
            $('#speedtest-shaper-mss')
                .toggleClass('text-danger', missing)
                .text(data?.message || "{{ lang._('MSS status unavailable') }}");
            $('#setMssAct').toggle(missing);
        });
    }

    function speedtestShaperFormatPipe(row, direction) {
        const beforeValue = row[direction + " before (Mbit/s)"];
        const afterValue = row[direction + " after (Mbit/s)"];
        if (beforeValue === undefined || beforeValue === "") {
            return "";
        }
        const format = function(value) {
            const numeric = Number.parseFloat(value);
            if (!Number.isFinite(numeric)) {
                return String(value);
            }
            return numeric < 20 ? numeric.toFixed(3).replace(/\.?0+$/, "") : numeric.toFixed(0);
        };
        const bandwidth = beforeValue === afterValue
            ? format(afterValue)
            : format(beforeValue) + " \u2192 " + format(afterValue);
        const note = String(row[direction] || "");
        return bandwidth + " Mbit/s" + (note ? " (" + note + ")" : "");
    }

    function speedtestShaperHistoryReload() {
        ajaxGet("/api/speedtest/shaper/history", {}, function(rows, status) {
            const body = $('#speedtest-shaper-history').empty();
            if (status !== "success" || !Array.isArray(rows)) {
                body.append($('<tr/>').append(
                    $('<td colspan="5" class="text-danger"/>').text(
                        rows?.error || "{{ lang._('Pipe update history is unavailable.') }}"
                    )
                ));
                return;
            }
            if (!rows.length) {
                body.append($('<tr/>').append(
                    $('<td colspan="5" class="text-muted"/>').text(
                        "{{ lang._('No pipe updates have been recorded yet.') }}"
                    )
                ));
                return;
            }
            rows.forEach(function(row) {
                const rawUtc = String(row["time (UTC)"] || "");
                let utc = rawUtc.replace(" ", "T");
                if (utc && !/(Z|[+-]\d\d:\d\d)$/i.test(utc)) {
                    utc += "Z";
                }
                const tr = $('<tr/>').append(
                    $('<td/>').text(speedtestLocalTimestamp(utc)).attr('title', rawUtc + " UTC")
                );
                if (row.status === "error") {
                    tr.append(
                        $('<td colspan="4" class="text-danger"/>').text(row.message || "")
                    );
                } else {
                    const bestDownload = row["best download (Mbit/s)"];
                    const bestUpload = row["best upload (Mbit/s)"];
                    let measured = "\u2013";
                    if (bestDownload !== "" && bestUpload !== "") {
                        measured = Number.parseFloat(bestDownload).toFixed(2) + " / " +
                            Number.parseFloat(bestUpload).toFixed(2) + " Mbps";
                    }
                    tr.append(
                        $('<td/>').text(speedtestShaperFormatPipe(row, "download")),
                        $('<td/>').text(speedtestShaperFormatPipe(row, "upload")),
                        $('<td/>').text(measured),
                        $('<td/>').text(row.basis || "")
                    );
                }
                body.append(tr);
            });
        });
    }

    function speedtestShaperRun(button, endpoint) {
        if (!speedtestValidateIntegerFields(speedtestShaperFields, true, true)) {
            return;
        }
        const enabled = speedtestAutosaveFields.get('speedtest.shaper.enabled');
        if (!speedtestSettingsReady || speedtestAutosaveGroupDirty('shaper') ||
            enabled?.saved !== '1' || !speedtestShaperEnabled()) {
            speedtestShaperFeedback({
                status: 'error',
                message: "{{ lang._('Wait for valid traffic shaper settings to be saved before continuing.') }}"
            }, 'error');
            return;
        }
        const progress = '#' + button + '_progress';
        $(progress).addClass("fa fa-spinner fa-pulse");
        ajaxCall(endpoint, {}, function(data, status) {
            $(progress).removeClass("fa fa-spinner fa-pulse");
            speedtestShaperFeedback(data, status);
            speedtestShaperMssReload();
            speedtestShaperHistoryReload();
        });
    }

    function speedtestNiceMaximum(value, minimum = 100) {
        const numeric = Math.max(Number(value) || 0, 0);
        minimum = Math.max(Number(minimum) || 1, 1);
        if (numeric <= minimum) {
            return minimum;
        }
        const magnitude = Math.pow(10, Math.floor(Math.log10(numeric)));
        return Math.ceil((numeric * 1.12) / (magnitude / 2)) * (magnitude / 2);
    }

    function speedtestHasReading(value) {
        return (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) &&
            Number.isFinite(Number(value)) && Number(value) >= 0;
    }

    function speedtestSetGauge(kind, value, live = false) {
        const gauge = speedtestGauges[kind];
        const reading = speedtestHasReading(value);
        const numeric = reading ? Number(value) : null;
        if (live && numeric === gauge.target) {
            return;
        }
        gauge.target = numeric;
        if (gauge.frame !== undefined) {
            cancelAnimationFrame(gauge.frame);
            delete gauge.frame;
        }

        const element = $(gauge.selector);
        const timeBased = kind === 'latency' || kind === 'jitter';
        const precision = live && !timeBased ? 1 : 2;
        const start = gauge.display ?? numeric;
        const priorMaximum = live ? (gauge.maximum || 0) : 0;
        gauge.maximum = reading
            ? Math.max(priorMaximum, speedtestNiceMaximum(numeric, timeBased ? 10 : 100))
            : 0;
        const amount = reading ? 100 * numeric / gauge.maximum : 0;
        $('.opn-gauge[data-gauge="' + kind + '"]').toggleClass('has-reading', reading);
        $('#' + kind + '-gauge-arc').css(
            'stroke-dasharray',
            amount.toFixed(2) + ' 200'
        );
        $('#' + kind + '-gauge-marker').css('transform', 'rotate(' + (amount * 1.8) + 'deg)');
        $('#' + kind + '-gauge-maximum').text(gauge.maximum);
        $('#' + kind + '-gauge-reading').text(reading ? numeric.toFixed(precision) + ' ' + gauge.unit : '');

        const render = function(next) {
            gauge.display = next;
            element.text(next === null ? '\u2014' : next.toFixed(precision));
        };
        if (
            !reading ||
            !live ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
            Math.abs(numeric - start) < 0.005
        ) {
            render(numeric);
            return;
        }
        const started = performance.now();
        const tick = function(timestamp) {
            const progress = Math.max(0, Math.min(1, (timestamp - started) / 400));
            const eased = 1 - Math.pow(1 - progress, 3);
            render(start + (numeric - start) * eased);
            if (progress < 1) {
                gauge.frame = requestAnimationFrame(tick);
            } else {
                delete gauge.frame;
            }
        };
        gauge.frame = requestAnimationFrame(tick);
    }

    function speedtestResetGauges(message) {
        Object.keys(speedtestGauges).forEach(function(kind) {
            speedtestSetGauge(kind, null);
            $('#' + kind + '-gauge-detail').text(message);
        });
        $('#jitter-gauge-name').text("{{ lang._('Jitter') }}");
        $('.opn-gauge').removeClass('is-measuring');
    }

    function speedtestHistoryPoints(values, maximum) {
        const left = 46, right = 706, top = 24, bottom = 114;
        const coordinates = values.map(function(value, index) {
            const x = values.length === 1 ? (left + right) / 2 :
                left + (right - left) * index / (values.length - 1);
            const y = bottom - (bottom - top) * Math.min(value / maximum, 1);
            return x.toFixed(2) + "," + y.toFixed(2);
        });
        return coordinates.length === 1
            ? coordinates[0] + " " + coordinates[0]
            : coordinates.join(" ");
    }

    function speedtestHistoryDates(rows, first, last) {
        $(first).text(rows.length ? speedtestLocalTimestamp(rows[0][0]) : '');
        $(last).text(rows.length > 1 ? speedtestLocalTimestamp(rows[rows.length - 1][0]) : '');
    }

    function speedtestRenderHistory(rows) {
        const history = Array.isArray(rows) ? rows : [];
        const valid = history
            .filter(function(row) {
                return speedtestHasReading(row[5]) && speedtestHasReading(row[6]);
            })
            .slice(0, 20)
            .reverse();
        $('#speedtest-history-chart').toggle(valid.length > 0);
        $('#speedtest-history-plot').toggle(valid.length > 0);
        $('#speedtest-history-empty').toggle(valid.length === 0);
        speedtestHistoryDates(valid, '#opn-history-first', '#opn-history-last');
        if (valid.length) {
            const downloads = valid.map(function(row) { return Number(row[5]); });
            const uploads = valid.map(function(row) { return Number(row[6]); });
            const maximum = speedtestNiceMaximum(Math.max.apply(Math, downloads.concat(uploads)));
            $('#opn-history-download').attr('points', speedtestHistoryPoints(downloads, maximum));
            $('#opn-history-upload').attr('points', speedtestHistoryPoints(uploads, maximum));
            $('#opn-history-max').text(maximum.toFixed(maximum < 10 ? 1 : 0));
            $('#opn-history-mid').text((maximum / 2).toFixed(maximum < 10 ? 1 : 0));
        }
        const latencyRows = history.filter(function(row) {
            return speedtestHasReading(row[7]);
        }).slice(0, 20).reverse();
        $('#speedtest-latency-history-chart').toggle(latencyRows.length > 0);
        $('#speedtest-latency-history-plot').toggle(latencyRows.length > 0);
        $('#speedtest-latency-history-empty').toggle(latencyRows.length === 0);
        speedtestHistoryDates(latencyRows, '#opn-history-latency-first', '#opn-history-latency-last');
        if (latencyRows.length) {
            const latencies = latencyRows.map(function(row) { return Number(row[7]); });
            const maximum = speedtestNiceMaximum(Math.max.apply(Math, latencies), 1);
            $('#opn-history-latency').attr('points', speedtestHistoryPoints(latencies, maximum));
            $('#opn-history-latency-max').text(maximum.toFixed(maximum < 10 ? 1 : 0));
            $('#opn-history-latency-mid').text((maximum / 2).toFixed(maximum < 10 ? 1 : 0));
        }
    }

    function speedtestSamplesByDirection(samples, direction) {
        return (Array.isArray(samples) ? samples : [])
            .filter(function(sample) {
                return sample.direction === direction || (
                    sample.direction === "result" && sample[direction] !== undefined
                );
            })
            .map(function(sample) {
                return {
                    time: parseFloat(sample.time) || 0,
                    value: sample.direction === "result" ? sample[direction] : sample.mbps
                };
            })
            .filter(function(sample) {
                return speedtestHasReading(sample.value);
            })
            .map(function(sample) {
                return {time: sample.time, value: Number(sample.value)};
            });
    }

    function speedtestRenderActivityChart(samples, downloadSelector, uploadSelector) {
        const download = speedtestSamplesByDirection(samples, "download");
        const upload = speedtestSamplesByDirection(samples, "upload");
        const values = download.concat(upload).map(function(sample) { return sample.value; });
        if (!values.length) {
            $(downloadSelector).attr('points', '');
            $(uploadSelector).attr('points', '');
            return false;
        }
        const maximum = speedtestNiceMaximum(Math.max.apply(Math, values));
        const maximumTime = Math.max.apply(
            Math,
            download.concat(upload).map(function(sample) { return sample.time; })
        ) || 1;
        const points = function(series) {
            if (!series.length) {
                return "";
            }
            const coordinates = series.map(function(sample) {
                const x = 12 + 696 * Math.min(sample.time / maximumTime, 1);
                const y = 94 - 76 * Math.min(sample.value / maximum, 1);
                return x.toFixed(2) + "," + y.toFixed(2);
            });
            return coordinates.length === 1
                ? coordinates[0] + " " + coordinates[0]
                : coordinates.join(" ");
        };
        $(downloadSelector).attr("points", points(download));
        $(uploadSelector).attr("points", points(upload));
        return true;
    }

    function speedtestRenderRunActivity(samples, active) {
        const hasSamples = speedtestRenderActivityChart(
            samples, '#opn-live-download', '#opn-live-upload'
        );
        const placeholder = active
            ? "{{ lang._('Waiting for transfer activity') }}"
            : "{{ lang._('No transfer activity was reported') }}";
        $('#opn-live-chart-placeholder').text(placeholder).toggle(!hasSamples);
        $('#speedtest-live-chart')
            .attr('aria-label', hasSamples
                ? "{{ lang._('Download and upload activity for this run') }}"
                : placeholder)
            .show();
    }

    const speedtestRouteFields = [
        ['interface', "{{ lang._('Interface') }}"],
        ['localAddress', "{{ lang._('Source address') }}"],
        ['gateway', "{{ lang._('Gateway') }}"],
        ['destination', "{{ lang._('Destination address') }}"],
        ['family', "{{ lang._('Address family') }}"]
    ];

    function speedtestRouteDetails(route) {
        if (!route || typeof route !== 'object' || Array.isArray(route)) {
            return null;
        }
        const fields = speedtestRouteFields.filter(function(field) {
            return typeof route[field[0]] === 'string' && route[field[0]].trim() !== '';
        });
        if (!fields.length) {
            return null;
        }
        const details = $('<dl>').addClass('opn-result-meta');
        fields.forEach(function(field) {
            details.append($('<dt>').text(field[1]), $('<dd>').text(route[field[0]]));
        });
        return details;
    }

    function speedtestDetailValue(...values) {
        const value = values.find(item => (
            typeof item === 'string' && item.trim() !== ''
        ) || (
            typeof item === 'number' && Number.isFinite(item)
        ));
        return value === undefined ? '' : String(value).trim();
    }

    function speedtestTargetDetails(target, selection, measuredServer) {
        const selected = selection || {};
        const server = measuredServer || {};
        const fullName = speedtestDetailValue(target.name, server.name, selected.server);
        const reportedName = speedtestDetailValue(server.name);
        const id = speedtestDetailValue(target.id, server.id, selected.serverId);
        const location = speedtestDetailValue(server.location, target.location);
        const suffix = location ? ', ' + location : '';
        const name = suffix && fullName.endsWith(suffix)
            ? fullName.slice(0, -suffix.length).trim() : fullName;
        const url = speedtestRecordedTargetUrl(selected, server);
        const metadata = [];
        if (id && id !== name && !(target.provider === 'cloudflare' && id === 'edge')) {
            metadata.push(["{{ lang._('Target ID') }}", id, name ? '' : url]);
        }
        if (reportedName && fullName && !fullName.toLocaleLowerCase().includes(reportedName.toLocaleLowerCase())) {
            metadata.push(["{{ lang._('Reported server') }}", reportedName, '']);
        }
        if (!name && !metadata.length) {
            return null;
        }
        const details = $('<div>').addClass('opn-target-details');
        if (name) {
            details.append(
                $('<strong>').addClass('opn-target-name').append(speedtestReference(name, url))
            );
        }
        if (metadata.length) {
            const list = $('<dl>').addClass('opn-result-meta');
            metadata.forEach(function(field) {
                list.append(
                    $('<dt>').text(field[0]),
                    $('<dd>').append(speedtestReference(field[1], field[2]))
                );
            });
            details.append(list);
        }
        return details;
    }

    function speedtestDisplayDetails(container, details, fallback) {
        container.empty();
        if (details) {
            container.append(details);
        } else {
            container.text(fallback);
        }
    }

    function speedtestSetOptionalField(labelSelector, valueSelector, value) {
        $(labelSelector).toggle(Boolean(value));
        $(valueSelector).text(value || '').toggle(Boolean(value));
    }

    function speedtestPrepareRunDetails(provider, target) {
        [
            'result_provider', 'result_packet_loss',
            'result_selection', 'client'
        ].forEach(function(id) {
            $('#' + id).text('\u2014');
        });
        speedtestDisplayDetails($('#result_server'), null, '\u2014');
        speedtestDisplayDetails($('#result_route'), null, '\u2014');
        speedtestSetOptionalField('#result_retransmission_label', '#result_retransmission', '');
        speedtestSetOptionalField('#result_upload_method_label', '#result_upload_method', '');
        speedtestSetOptionalField('#server_location_label', '#server_location', '');
        speedtestSetOptionalField('#client_location_label', '#client_location', '');
        speedtestSetOptionalField('#client_network_label', '#client_network', '');
        speedtestSetOptionalField('#client_timezone_label', '#client_timezone', '');
        $('#result').empty().hide();
        $('#result_link_label').hide();
        $('#result_warnings_row').hide();
        $('#result_warnings').empty().hide();
        $('#speedtest-run-summary').text("{{ lang._('Testing...') }}").show();
        $('#speedtest-run-details-fields').show();
        $('#speedtest-run-details').prop('open', true).show();
        speedtestRunHasTargetChecks = target === 'auto' || (provider === 'auto' && target === '0');
        $('#speedtest-run-evidence').empty().hide();
        $('#speedtest-run-evidence-status').text("{{ lang._('Waiting for target checks...') }}");
        $('#speedtest-run-evidence-pending').toggle(speedtestRunHasTargetChecks);
        $('#speedtest-run-evidence-container').toggle(speedtestRunHasTargetChecks);
        speedtestRenderRunActivity([], true);
    }

    function speedtestRenderLiveDetails(data) {
        const selected = !['preparing', 'selecting-target'].includes(data.phase);
        const provider = typeof data.provider === 'string' && data.provider !== 'auto'
            ? speedtestProviderName(data.provider)
            : '';
        const target = selected && typeof data.target === 'string' && data.target !== 'auto'
            ? data.target
            : '';
        if (provider) {
            $('#result_provider').text(provider);
        }
        if (target) {
            speedtestDisplayDetails(
                $('#result_server'), speedtestTargetDetails({name: target}), '\u2014'
            );
        }
        if (Object.prototype.hasOwnProperty.call(data, 'route')) {
            speedtestDisplayDetails($('#result_route'), speedtestRouteDetails(data.route), '\u2014');
        }
        if (provider || target) {
            $('#speedtest-run-summary').text(speedtestProviderTargetSummary(provider, target));
        }
        if (speedtestRunHasTargetChecks) {
            let message = "{{ lang._('Target checks will be available when the test finishes.') }}";
            if (data.phase === 'preparing' || data.phase === 'selecting-target') {
                message = Number.isInteger(data.checked) && Number.isInteger(data.total) && data.total > 0
                    ? "{{ lang._('Checking targets (%checked% of %total%)...') }}"
                        .replace('%checked%', String(data.checked)).replace('%total%', String(data.total))
                    : "{{ lang._('Waiting for target checks...') }}";
            }
            $('#speedtest-run-evidence-status').text(message);
        }
    }

    function speedtestRenderProgress(data) {
        const phase = data.phase;
        const active = Boolean(data.active);
        const percent = Math.max(0, Math.min(100, Number(data.percent) || 0));
        const title = {
            preparing: "{{ lang._('Preparing measurement') }}",
            'selecting-target': "{{ lang._('Selecting a target') }}",
            'target-selected': "{{ lang._('Target selected') }}",
            'preparing-transfer': "{{ lang._('Preparing transfer') }}",
            'measuring-latency': "{{ lang._('Measuring latency') }}",
            'measuring-ping': "{{ lang._('Measuring latency') }}",
            'measuring-download': "{{ lang._('Measuring download') }}",
            'measuring-upload': "{{ lang._('Measuring upload') }}",
            'measuring-throughput': "{{ lang._('Measuring throughput') }}",
            complete: "{{ lang._('Measurement complete') }}",
            error: "{{ lang._('Measurement failed') }}"
        }[phase] || "{{ lang._('Measurement in progress') }}";
        const liveTitle = $('#speedtest-live-title');
        if (liveTitle.text() !== title) {
            liveTitle.text(title);
        }
        $('#speedtest-live-status').show();
        $('#speedtest-live-message').text(active ? (data.message || '') : '');
        $('#speedtest-live-time').text(Math.max(0, Number(data.elapsed) || 0).toFixed(0) + " s");
        const samples = Array.isArray(data.samples) ? data.samples : [];
        $('#speedtest-live-progress')
            .css('width', percent + '%')
            .attr('aria-valuenow', percent.toFixed(0))
            .toggleClass('progress-bar-warning', active)
            .toggleClass('progress-bar-success', phase === 'complete')
            .toggleClass('progress-bar-danger', phase === 'error')
            .toggleClass('active progress-bar-striped', active && !samples.length);
        speedtestRenderPhaseTrack(phase, active);
        if (!active) {
            $('.opn-gauge').removeClass('is-measuring');
            return; // A completed run uses the final totals, not its last live samples.
        }

        const download = speedtestSamplesByDirection(samples, 'download').slice(-1)[0];
        const upload = speedtestSamplesByDirection(samples, 'upload').slice(-1)[0];
        const readings = {
            download: download?.value, upload: upload?.value, latency: data.latency, jitter: data.jitter
        };
        const measuring = {
            download: ['measuring-download', 'measuring-throughput'].includes(phase),
            upload: ['measuring-upload', 'measuring-throughput'].includes(phase),
            latency: ['measuring-latency', 'measuring-ping'].includes(phase),
            jitter: ['measuring-latency', 'measuring-ping'].includes(phase)
        };
        Object.keys(speedtestGauges).forEach(function(kind) {
            if (speedtestHasReading(readings[kind])) {
                speedtestSetGauge(kind, readings[kind], true);
            } else if (kind === 'jitter' && speedtestGauges.jitter.target != null) {
                speedtestSetGauge('jitter', null);
            }
            const read = speedtestGauges[kind].target != null;
            $('.opn-gauge[data-gauge="' + kind + '"]').toggleClass('is-measuring', measuring[kind]);
            $('#' + kind + '-gauge-detail').text(measuring[kind]
                ? (read ? "{{ lang._('Measuring live') }}" : "{{ lang._('Measuring - waiting for a reading') }}")
                : (read ? "{{ lang._('Last live reading') }}" : "{{ lang._('Waiting') }}"));
        });
        speedtestRenderLiveDetails(data);
        speedtestRenderRunActivity(samples, true);
    }

    function speedtestStopProgressPolling() {
        if (speedtestProgressTimer !== null) {
            clearInterval(speedtestProgressTimer);
            speedtestProgressTimer = null;
        }
    }

    function speedtestPollProgress() {
        if (!speedtestRunRequestActive || speedtestProgressRequest) {
            return;
        }
        const sequence = speedtestRunSequence;
        speedtestProgressRequest = true;
        ajaxCall("/api/speedtest/service/progress", {}, function(data, status) {
            if (sequence !== speedtestRunSequence) {
                return;
            }
            speedtestProgressRequest = false;
            if (speedtestRunRequestActive && status === 'success' && data?.active) {
                speedtestRenderProgress(data);
            }
        });
    }

    function speedtestStatReload() {
        const sequence = ++speedtestStatsRequestSequence;
        ajaxCall("/api/speedtest/service/showstat", {}, function(data, status) {
            if (sequence !== speedtestStatsRequestSequence) {
                return;
            }
            const samples = Number(data?.samples);
            const metrics = ['download', 'upload', 'latency'];
            if (status !== 'success' || !Number.isInteger(samples) || samples < 0 ||
                !metrics.every(name => data[name] &&
                    ['avg', 'min', 'max'].every(key => speedtestHasReading(data[name][key])))) {
                $('#speedtest-stat-error').text(data?.error ||
                    "{{ lang._('Unable to load measurement statistics. Reload Results to retry.') }}").show();
                return;
            }
            $('#speedtest-stat-error').hide();
            $('#stat_samples').text(samples);
            metrics.forEach(function(name) {
                const unit = name === 'latency' ? ' ms' : ' Mbps';
                $('#stat_' + name).text(samples
                    ? speedtestResultNumber(data[name].avg, unit) : '\u2014');
                $('#stat_' + name + '_range').text(samples
                    ? "{{ lang._('min') }} " + speedtestResultNumber(data[name].min, '') + " / " +
                        "{{ lang._('max') }} " + speedtestResultNumber(data[name].max, unit)
                    : "{{ lang._('No saved measurements') }}");
            });
        });
    }

    function speedtestLogReload() {
        const sequence = ++speedtestHistoryRequestSequence;
        ajaxCall("/api/speedtest/service/showlog", {}, function(data, status) {
            if (sequence !== speedtestHistoryRequestSequence) {
                return;
            }
            if (status !== 'success' || !Array.isArray(data)) {
                $('#speedtest-chart-error').text(data?.error ||
                    "{{ lang._('Unable to load recent measurements. Reload Results to retry.') }}").show();
                return;
            }
            $('#speedtest-chart-error').hide();
            speedtestRenderHistory(data);
        });
    }

    function speedtestResultDetails(row) {
        try {
            const details = JSON.parse(row[13] || "{}");
            if (details && typeof details === "object" && !Array.isArray(details)) {
                return details;
            }
        } catch (error) {
            // The original field remains available in the raw record.
        }
        return {invalidSavedDetails: true};
    }

    function speedtestResultTarget(row, details) {
        const server = (details && details.server) || {};
        if (server.name) {
            return server.name;
        }
        const serverId = row[9] === "cloudflare" && row[2] === "edge" ? "" : row[2];
        return [serverId, row[3]].filter(function(value) { return value; }).join(" ");
    }

    function speedtestProviderName(provider) {
        const match = speedtestProviders.find(function(item) {
            return item.id === provider;
        });
        return match ? match.label : provider;
    }

    function speedtestServerLocation(server, fallback) {
        server = server || {};
        fallback = fallback || {};
        const location = speedtestDetailValue(server.location, fallback.location);
        const country = speedtestDetailValue(server.country, fallback.country);
        if (!location) {
            return country;
        }
        if (!country || location.toLocaleLowerCase() === country.toLocaleLowerCase() ||
            location.toLocaleLowerCase().endsWith(', ' + country.toLocaleLowerCase())) {
            return location;
        }
        return location + ', ' + country;
    }

    function speedtestCoordinatePair(latitude, longitude) {
        const lat = speedtestDetailValue(latitude);
        const lon = speedtestDetailValue(longitude);
        const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
        if (!number.test(lat) || !number.test(lon) ||
            !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon)) ||
            Math.abs(Number(lat)) > 90 || Math.abs(Number(lon)) > 180) {
            return '';
        }
        return lat + ', ' + lon;
    }

    function speedtestClientLocation(client) {
        if (!client || typeof client !== "object") {
            return "";
        }
        const nested = client.location && typeof client.location === 'object'
            ? client.location : {};
        const coordinateObject = client.coordinates && typeof client.coordinates === 'object'
            ? client.coordinates : {};
        const country = speedtestDetailValue(
            client.country, client.country_name, client.country_code,
            nested.country, nested.country_name, nested.country_code
        );
        const location = [
            speedtestDetailValue(client.city, client.city_name, nested.city),
            speedtestDetailValue(client.region, client.region_name, nested.region, nested.region_name),
            country
        ].filter(Boolean);
        const loc = speedtestDetailValue(client.loc);
        if (!country && /^[a-z]{2}$/i.test(loc)) {
            location.push(loc.toUpperCase());
        }
        let coordinates = '';
        [client.loc, client.coordinates, client.location].some(function(value) {
            if (typeof value !== 'string') {
                return false;
            }
            const parts = value.split(',');
            coordinates = parts.length === 2 ? speedtestCoordinatePair(parts[0], parts[1]) : '';
            return Boolean(coordinates);
        });
        if (!coordinates) {
            coordinates = speedtestCoordinatePair(
                speedtestDetailValue(client.lat, client.latitude, nested.lat, nested.latitude,
                    coordinateObject.lat, coordinateObject.latitude),
                speedtestDetailValue(client.lon, client.longitude, nested.lon, nested.longitude,
                    coordinateObject.lon, coordinateObject.longitude)
            );
        }
        const locationText = typeof client.location === 'string' ? client.location.trim() : '';
        const locationParts = locationText.split(',').map(part => part.trim());
        const locationIsCoordinates = locationParts.length === 2 &&
            speedtestCoordinatePair(locationParts[0], locationParts[1]);
        if (locationText && !locationIsCoordinates) {
            location.push(...locationParts.filter(Boolean));
        }
        if (coordinates) {
            location.push(coordinates);
        }
        const result = location.filter((value, index) =>
            location.findIndex(item => item.toLocaleLowerCase() === value.toLocaleLowerCase()) === index
        ).join(", ");
        if (!result || !coordinates || client.locationSource !== 'mlab-locate') {
            return result;
        }
        const source = client.locationMethod === 'appengine-country'
            ? "{{ lang._('M-Lab Locate country-level estimate') }}"
            : client.locationMethod === 'appengine-region'
                ? "{{ lang._('M-Lab Locate region-level estimate') }}"
                : "{{ lang._('M-Lab Locate estimate') }}";
        return result + " (" + source + ")";
    }

    function speedtestClientNetwork(client, clientIp) {
        if (!client || typeof client !== "object") {
            return "";
        }
        const asnRecord = client.asn && typeof client.asn === 'object' ? client.asn : {};
        const isp = speedtestDetailValue(client.isp);
        const organization = speedtestDetailValue(
            client.org, client.as_name, client.asOrganization, asnRecord.name
        );
        const parts = isp ? [isp] : [];
        if (organization && organization.toLocaleLowerCase() !== isp.toLocaleLowerCase()) {
            const withoutAsn = organization.replace(/^AS\d+\s+/i, '');
            if (isp && withoutAsn.toLocaleLowerCase() === isp.toLocaleLowerCase()) {
                parts[0] = organization;
            } else {
                parts.push(organization);
            }
        }
        const asnValue = speedtestDetailValue(
            asnRecord.asn, asnRecord.number,
            typeof client.asn === 'object' ? '' : client.asn, client.as
        );
        if (asnValue) {
            const formatted = /^\d+$/.test(asnValue) ? 'AS' + asnValue : asnValue;
            const match = formatted.match(/^AS\d+\b/i);
            const asn = parts.length && match ? match[0] : formatted;
            if (!parts.some(value => value.toLocaleLowerCase().includes(asn.toLocaleLowerCase()))) {
                parts.push(asn);
            }
        }
        if (!parts.length) {
            const ip = speedtestDetailValue(client.ip, clientIp);
            const formatted = speedtestDetailValue(client.processedString);
            const prefix = ip ? ip + ' - ' : '';
            if (prefix && formatted.startsWith(prefix) && formatted.slice(prefix.length).trim()) {
                parts.push(formatted.slice(prefix.length).trim());
            }
        }
        return parts.join(" / ");
    }

    function speedtestDownloadRetransmission(network) {
        const value = network?.retransmissionPercent?.download;
        if (!speedtestHasReading(value)) {
            return '';
        }
        const percentage = Number(value);
        return percentage > 0 && percentage < 0.01 ? '<0.01%' : percentage.toFixed(2) + '%';
    }

    function speedtestUploadMeasurement(network) {
        const methods = {
            'server-application': "{{ lang._('Server application goodput') }}",
            'server-tcp': "{{ lang._('Server TCP byte estimate') }}",
            'client': "{{ lang._('Client bytes sent (estimate)') }}"
        };
        return methods[network?.uploadMeasurementSource] || '';
    }

    function speedtestHistoryBytes(value) {
        if (!speedtestHasReading(value) || !Number.isSafeInteger(Number(value))) {
            return '';
        }
        const bytes = Number(value);
        const units = ['B', 'kB', 'MB', 'GB', 'TB', 'PB'];
        let scaled = bytes;
        let unit = 0;
        while (scaled >= 1000 && unit < units.length - 1) {
            scaled /= 1000;
            unit++;
        }
        if (!unit) {
            return bytes.toLocaleString() + ' B';
        }
        return scaled.toLocaleString(undefined, {maximumFractionDigits: 2}) + ' ' + units[unit] +
            ' (' + bytes.toLocaleString() + ' B)';
    }

    function speedtestHistoryDuration(value, divisor = 1) {
        if (!speedtestHasReading(value)) {
            return '';
        }
        const seconds = Number(value) / divisor;
        return seconds.toLocaleString(undefined, {maximumSignificantDigits: 6}) + ' s';
    }

    function speedtestHistoryPercent(value, maximum = Infinity) {
        if (!speedtestHasReading(value) || Number(value) > maximum) {
            return '';
        }
        const number = Number(value);
        return number > 0 && number < 0.01 ? '<0.01%' : number.toFixed(2) + '%';
    }

    function speedtestAdditionalNetworkDetails(values) {
        const fields = $('<dl>').addClass('opn-result-meta');
        let count = 0;
        let truncated = false;
        const visit = function(value, path, depth) {
            if (value === null || value === undefined || value === '') {
                return;
            }
            if (typeof value === 'object') {
                if (depth >= 5) {
                    truncated = true;
                    return;
                }
                for (const [key, child] of Object.entries(value)) {
                    if (count >= 50) {
                        truncated = true;
                        break;
                    }
                    visit(child, path.concat(key), depth + 1);
                }
                return;
            }
            if (count >= 50) {
                truncated = true;
                return;
            }
            const label = path.map(function(key) {
                if (key.length > 120) {
                    truncated = true;
                }
                return key.slice(0, 120)
                    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
                    .replace(/[_-]+/g, ' ')
                    .replace(/^./, character => character.toLocaleUpperCase());
            }).join(' / ');
            let text = typeof value === 'boolean'
                ? (value ? "{{ lang._('Yes') }}" : "{{ lang._('No') }}")
                : String(value);
            if (text.length > 500) {
                text = text.slice(0, 500) + '\u2026';
                truncated = true;
            }
            fields.append($('<dt>').text(label), $('<dd>').text(text));
            count++;
        };
        Object.entries(values).forEach(function([key, value]) {
            visit(value, [key], 0);
        });
        if (!count && !truncated) {
            return null;
        }
        const details = $('<details>').addClass('opn-network-extra').append(
            $('<summary>').text("{{ lang._('Additional recorded network data') }}")
        );
        if (count) {
            details.append(fields);
        }
        if (truncated) {
            details.append($('<p>').addClass('help-block')
                .text("{{ lang._('Some values are omitted here; see Raw saved data for the complete record.') }}"));
        }
        return details;
    }

    function speedtestHistoryNetworkDetails(network, provider, packetLoss, client, clientIp) {
        if (!network || typeof network !== 'object' || Array.isArray(network)) {
            return $('<p>').text("{{ lang._('Unrecognized network details; see Raw saved data.') }}");
        }
        const remaining = {...network};
        const facts = [];
        const traceFacts = [];
        const take = function(object, key, label, format, destination = facts) {
            if (!Object.prototype.hasOwnProperty.call(object, key)) {
                return false;
            }
            const value = format(object[key]);
            if (value === '') {
                return false;
            }
            destination.push([label, value]);
            delete object[key];
            return true;
        };
        const text = value => speedtestDetailValue(value);
        const count = value => speedtestHasReading(value) && Number.isSafeInteger(Number(value))
            ? Number(value).toLocaleString() : '';
        const rate = value => speedtestHasReading(value)
            ? Number(value).toLocaleString(undefined, {maximumFractionDigits: 2}) + ' Mbps' : '';
        if (remaining.protocol === 'native-cli') {
            take(remaining, 'protocol', "{{ lang._('Measurement engine') }}",
                () => "{{ lang._('Native CLI') }}");
        } else {
            take(remaining, 'protocol', "{{ lang._('Protocol') }}", text);
        }
        take(remaining, 'transferEngine', "{{ lang._('Transfer engine') }}", value =>
            value === 'standard-library' ? "{{ lang._('Built-in HTTP client') }}" : text(value));
        if (!take(remaining, 'downloadBytes', "{{ lang._('Download transferred') }}", speedtestHistoryBytes)) {
            take(remaining, 'bytesReceived', "{{ lang._('Download transferred') }}", speedtestHistoryBytes);
        } else if (speedtestHasReading(remaining.bytesReceived) &&
            Number(remaining.bytesReceived) === Number(network.downloadBytes)) {
            delete remaining.bytesReceived;
        }
        if (provider === 'ookla') {
            take(remaining, 'downloadElapsed', "{{ lang._('Download duration') }}",
                value => speedtestHistoryDuration(value, 1000));
        }
        if (!take(remaining, 'uploadBytes', "{{ lang._('Upload transferred') }}", speedtestHistoryBytes)) {
            take(remaining, 'bytesSent', "{{ lang._('Upload transferred') }}", speedtestHistoryBytes);
        } else if (speedtestHasReading(remaining.bytesSent) &&
            Number(remaining.bytesSent) === Number(network.uploadBytes)) {
            delete remaining.bytesSent;
        }
        if (provider === 'ookla') {
            take(remaining, 'uploadElapsed', "{{ lang._('Upload duration') }}",
                value => speedtestHistoryDuration(value, 1000));
        }
        take(remaining, 'streams', "{{ lang._('Streams') }}", count);
        if (provider === 'iperf3') {
            take(remaining, 'durationSeconds', "{{ lang._('Configured duration per direction') }}",
                speedtestHistoryDuration);
        }
        take(remaining, 'offeredBandwidthMbps', "{{ lang._('Offered bandwidth') }}", rate);
        const providerLoss = speedtestHistoryPercent(remaining.packetLoss, 100);
        if (providerLoss && providerLoss === packetLoss) {
            delete remaining.packetLoss;
        } else {
            take(remaining, 'packetLoss', "{{ lang._('Provider packet loss') }}",
                value => speedtestHistoryPercent(value, 100));
        }
        if (speedtestUploadMeasurement(network)) {
            delete remaining.uploadMeasurementSource;
        }
        if (remaining.route && typeof remaining.route === 'object' && !Array.isArray(remaining.route)) {
            const route = {...remaining.route};
            speedtestRouteFields.forEach(function(field) {
                if (route[field[0]] == null || typeof route[field[0]] === 'string') {
                    delete route[field[0]];
                }
            });
            remaining.route = route;
        }
        if (remaining.retransmissionPercent && typeof remaining.retransmissionPercent === 'object' &&
            !Array.isArray(remaining.retransmissionPercent)) {
            const retransmission = {...remaining.retransmissionPercent};
            if (speedtestDownloadRetransmission(network)) {
                delete retransmission.download;
            }
            take(retransmission, 'upload', "{{ lang._('Upload TCP retransmission') }}",
                speedtestHistoryPercent);
            remaining.retransmissionPercent = retransmission;
        }
        [
            ['download', "{{ lang._('Download retransmissions') }}",
                "{{ lang._('Download jitter') }}", "{{ lang._('Download packet loss') }}"],
            ['upload', "{{ lang._('Upload retransmissions') }}",
                "{{ lang._('Upload jitter') }}", "{{ lang._('Upload packet loss') }}"]
        ].forEach(function([direction, retransmissions, jitter, loss]) {
            const source = remaining[direction];
            if (!source || typeof source !== 'object' || Array.isArray(source)) {
                return;
            }
            const values = {...source};
            take(values, 'retransmits', retransmissions, count);
            take(values, 'jitterMs', jitter, value => speedtestHasReading(value)
                ? Number(value).toFixed(2) + ' ms' : '');
            take(values, 'lostPercent', loss, value => speedtestHistoryPercent(value, 100));
            remaining[direction] = values;
        });
        if (provider === 'cloudflare' && remaining.edge &&
            typeof remaining.edge === 'object' && !Array.isArray(remaining.edge)) {
            const edge = {...remaining.edge};
            const flag = function(value) {
                const raw = text(value);
                return raw.toLowerCase() === 'on' ? "{{ lang._('On') }}" :
                    raw.toLowerCase() === 'off' ? "{{ lang._('Off') }}" : raw;
            };
            const timestamp = function(value) {
                if (!speedtestHasReading(value)) {
                    return '';
                }
                const date = new Date(Number(value) * 1000);
                return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
            };
            take(edge, 'colo', "{{ lang._('Data center') }}", text, traceFacts);
            take(edge, 'h', "{{ lang._('Requested host') }}", text, traceFacts);
            take(edge, 'http', "{{ lang._('HTTP version') }}", text, traceFacts);
            take(edge, 'tls', "{{ lang._('TLS version') }}", text, traceFacts);
            take(edge, 'kex', "{{ lang._('TLS key exchange') }}", text, traceFacts);
            take(edge, 'sni', "{{ lang._('SNI') }}", text, traceFacts);
            take(edge, 'visit_scheme', "{{ lang._('Request scheme') }}", value => {
                const scheme = text(value);
                return /^(https?)$/i.test(scheme) ? scheme.toUpperCase() : scheme;
            }, traceFacts);
            take(edge, 'warp', "{{ lang._('WARP') }}", flag, traceFacts);
            take(edge, 'gateway', "{{ lang._('Cloudflare Gateway') }}", flag, traceFacts);
            take(edge, 'rbi', "{{ lang._('Browser isolation') }}", flag, traceFacts);
            take(edge, 'ts', "{{ lang._('Trace time') }}", timestamp, traceFacts);
            take(edge, 'uag', "{{ lang._('User agent') }}", text, traceFacts);
            if (edge.ip && edge.ip === clientIp) {
                delete edge.ip;
            } else {
                take(edge, 'ip', "{{ lang._('Client IP') }}", text, traceFacts);
            }
            if (edge.loc && edge.loc === client?.loc && speedtestClientLocation(client)) {
                delete edge.loc;
            } else {
                take(edge, 'loc', "{{ lang._('Client country') }}", value => {
                    const country = text(value);
                    return /^[a-z]{2}$/i.test(country) ? country.toUpperCase() : '';
                }, traceFacts);
            }
            remaining.edge = edge;
        }
        take(remaining, 'resultId', "{{ lang._('Result ID') }}", text);
        take(remaining, 'downloadUuid', "{{ lang._('Download measurement ID') }}", text);
        take(remaining, 'uploadUuid', "{{ lang._('Upload measurement ID') }}", text);
        take(remaining, 'publication', "{{ lang._('Publication') }}", text);

        const extra = speedtestAdditionalNetworkDetails(remaining);
        if (!facts.length && !traceFacts.length && !extra) {
            return null;
        }
        const result = $('<div>');
        const addFacts = function(container, values) {
            const list = $('<dl>').addClass('opn-result-meta');
            values.forEach(function([label, value]) {
                list.append($('<dt>').text(label), $('<dd>').text(value));
            });
            container.append(list);
        };
        if (facts.length) {
            addFacts(result, facts);
        }
        if (traceFacts.length) {
            const trace = $('<section>').addClass('opn-network-trace').append(
                $('<h5>').text("{{ lang._('Cloudflare edge trace') }}"),
                $('<p>').addClass('help-block').text(
                    "{{ lang._('These details describe a separate trace request; its connection may differ from the test transfers.') }}"
                )
            );
            addFacts(trace, traceFacts);
            result.append(trace);
        }
        if (extra) {
            result.append(extra);
        }
        return result;
    }

    function speedtestWarningList(value) {
        const values = Array.isArray(value) ? value : (value == null ? [] : [value]);
        const messages = values
            .filter(item => item !== null && item !== undefined)
            .map(item => typeof item === 'string' ? item : JSON.stringify(item))
            .filter(item => typeof item === 'string' && item.trim() !== '');
        if (!messages.length) {
            return null;
        }
        const list = $('<ul>').addClass('opn-result-warnings');
        messages.forEach(function(message) {
            list.append($('<li>').text(message));
        });
        return list;
    }

    function speedtestShowResultDetail(row) {
        const details = speedtestResultDetails(row);
        const client = details.client || {};
        const server = details.server || {};
        const network = details.network == null ? {} : details.network;
        const selection = details.selection || {};
        const samples = details.samples || [];
        const fields = [];
        const addField = function(label, value, url) {
            if (value === null || value === undefined || value === "") {
                return;
            }
            fields.push(
                $('<dt>').text(label),
                $('<dd>').append(speedtestReference(value, url))
            );
        };
        addField("{{ lang._('Date') }}", speedtestLocalTimestamp(row[0]));
        addField("{{ lang._('Network') }}", speedtestProviderName(row[9]), speedtestProviderSite(row[9]));
        if (details.invalidSavedDetails) {
            addField("{{ lang._('Saved details') }}",
                "{{ lang._('Could not decode saved details. The original data is available below.') }}");
        }
        const target = speedtestTargetDetails({
            provider: row[9], name: row[3], id: row[2], country: row[4]
        }, selection, server);
        const targetField = $('<dd>').addClass('opn-result-target-content');
        speedtestDisplayDetails(targetField, target, '\u2014');
        fields.push(
            $('<dt>').addClass('opn-result-target-label').text("{{ lang._('Selected target') }}"),
            targetField
        );
        addField(
            "{{ lang._('Endpoint') }}",
            speedtestRecordedTargetEndpoint(selection, server),
            speedtestWebUrl(speedtestRecordedTargetEndpoint(selection, server))
        );
        addField("{{ lang._('Test server location') }}", speedtestServerLocation(server, {country: row[4]}));
        const clientIp = speedtestDetailValue(client.ip, row[1]);
        addField("{{ lang._('External IP') }}", clientIp);
        addField("{{ lang._('Client location (estimated)') }}", speedtestClientLocation(client));
        addField("{{ lang._('ISP / network') }}", speedtestClientNetwork(client, clientIp));
        addField("{{ lang._('Client time zone') }}", speedtestDetailValue(client.timezone));
        const route = speedtestRouteDetails(network.route) || speedtestRouteDetails(selection.route);
        const routeField = $('<dd>').addClass('opn-result-route-content');
        speedtestDisplayDetails(routeField, route, "{{ lang._('Route details unavailable') }}");
        fields.push(
            $('<dt>').addClass('opn-result-route-label').text("{{ lang._('Measurement route') }}"),
            routeField
        );
        addField("{{ lang._('Download') }}", row[5] + " Mbps");
        addField("{{ lang._('Upload') }}", row[6] + " Mbps");
        addField(
            "{{ lang._('Latency / jitter') }}",
            row[7] + " ms / " + (
                row[10] === "" ? "{{ lang._('not supplied') }}" : row[10] + " ms"
            )
        );
        const packetLoss = speedtestHistoryPercent(row[14], 100) ||
            speedtestHistoryPercent(network.packetLoss, 100);
        addField("{{ lang._('Packet loss') }}", packetLoss
            ? packetLoss + (row[15] ? " (" + row[15] + ")" : "")
            : "{{ lang._('Not reported by this provider') }}");
        const retransmission = speedtestDownloadRetransmission(network);
        addField("{{ lang._('Download TCP retransmission') }}", retransmission);
        const uploadMethod = speedtestUploadMeasurement(network);
        addField("{{ lang._('Upload measurement') }}", uploadMethod);
        addField("{{ lang._('Selection') }}", selection.method ? speedtestSelectionLabel(selection) : "");
        const networkDetails = speedtestHistoryNetworkDetails(network, row[9], packetLoss, client, clientIp);
        if (networkDetails) {
            fields.push(
                $('<dt>').addClass('opn-result-network-label').text("{{ lang._('Network details') }}"),
                $('<dd>').addClass('opn-result-network-content').append(networkDetails)
            );
        }
        const warnings = speedtestWarningList(details.warnings);
        if (warnings) {
            fields.push(
                $('<dt>').addClass('opn-result-warning-label').text("{{ lang._('Warnings') }}"),
                $('<dd>').addClass('opn-result-warning-content').append(warnings)
            );
        }
        const share = speedtestShareUrl(row[8]);
        if (share) {
            addField("{{ lang._('Shareable result') }}", share, share);
        }
        $('#speedtest-result-title').text(
            speedtestProviderName(row[9]) + " \u2014 " + speedtestLocalTimestamp(row[0])
        );
        $('#speedtest-result-fields').empty().append(fields);
        $('#speedtest-result-raw').text(speedtestRawResult(row));
        const hasTimeline = speedtestRenderActivityChart(
            samples,
            '#opn-result-download',
            '#opn-result-upload'
        );
        const hasLiveSamples = samples.some(function(sample) {
            return !sample.summary;
        });
        $('#speedtest-result-timeline-chart').toggle(hasTimeline);
        $('#speedtest-result-timeline-note').text(
            hasTimeline && hasLiveSamples
                ? "{{ lang._('Captured transfer activity for this measurement') }}"
                : "{{ lang._('This source reported final totals only; no intermediate samples were available.') }}"
        );
        speedtestRenderSelectionEvidence('#speedtest-history-evidence', selection, server);
        $('#speedtest-result-inspector').show();
    }

    function speedtestRawResult(row) {
        const names = [
            'timestamp', 'clientIp', 'serverId', 'serverName', 'country',
            'downloadMbps', 'uploadMbps', 'latencyMs', 'shareableResult',
            'provider', 'jitterMs', 'selectionMethod', 'engine', 'details',
            'packetLossPercent', 'packetLossMethod'
        ];
        const record = {};
        names.forEach(function(name, index) {
            record[name] = row[index] === undefined ? null : row[index];
        });
        if (typeof record.details === 'string' && record.details) {
            try {
                record.details = JSON.parse(record.details);
            } catch (error) {
                // Preserve malformed legacy data exactly as stored.
            }
        }
        return JSON.stringify(record, null, 2);
    }

    function speedtestSetResultsColumn(column, visible) {
        if (!speedtestResultsColumns.has(column)) {
            return;
        }
        if (visible) {
            speedtestVisibleResultsColumns.add(column);
        } else {
            speedtestVisibleResultsColumns.delete(column);
        }
        $('[data-speedtest-result-column="' + column + '"]').toggle(Boolean(visible));
    }

    function speedtestResultCell(column, value, numeric = false) {
        const cell = $('<td>')
            .attr('data-speedtest-result-column', column)
            .text(value)
            .toggle(speedtestVisibleResultsColumns.has(column));
        if (numeric) {
            cell.addClass('is-numeric');
        }
        return cell;
    }

    function speedtestResultNumber(value, unit) {
        return speedtestHasReading(value)
            ? Number(value).toFixed(2) + unit
            : '\u2014';
    }

    function speedtestUpdateResultsProviders() {
        const select = $('#speedtest-results-provider');
        const previous = select.val() || 'all';
        const providers = [...new Set(speedtestResults.map(function(row) {
            return speedtestFormat(row[9]).trim();
        }).filter(Boolean))].sort(function(first, second) {
            return speedtestFormat(speedtestProviderName(first))
                .localeCompare(speedtestFormat(speedtestProviderName(second)));
        });
        select.empty().append($('<option>').val('all').text("{{ lang._('All networks') }}"));
        providers.forEach(function(provider) {
            select.append($('<option>').val(provider).text(speedtestProviderName(provider)));
        });
        select.val(providers.includes(previous) ? previous : 'all');
    }

    function speedtestRenderResults(filter) {
        const term = speedtestFormat(filter).trim().toLocaleLowerCase();
        const provider = $('#speedtest-results-provider').val() || 'all';
        const body = $('#speedtest-results-body').empty();
        const rows = speedtestResults.filter(function(row) {
            if (provider !== 'all' && row[9] !== provider) {
                return false;
            }
            if (!term) {
                return true;
            }
            const details = speedtestResultDetails(row);
            return [
                row.join(" "),
                speedtestProviderName(row[9]),
                speedtestResultTarget(row, details),
                speedtestClientLocation(details.client),
                speedtestLocalTimestamp(row[0])
            ].join(" ").toLocaleLowerCase().includes(term);
        });
        const pages = Math.ceil(rows.length / speedtestResultsPageSize);
        speedtestResultsPage = Math.max(0, Math.min(speedtestResultsPage, Math.max(0, pages - 1)));
        const offset = speedtestResultsPage * speedtestResultsPageSize;
        rows.slice(offset, offset + speedtestResultsPageSize).forEach(function(row) {
            const details = speedtestResultDetails(row);
            const client = details.client || {};
            const location = speedtestClientLocation(client);
            const resultRow = $('<tr>');
            const showDetails = function() {
                body.find('tr').removeClass('is-selected');
                resultRow.addClass('is-selected');
                speedtestShowResultDetail(row);
            };
            const trigger = $('<button>')
                .addClass('btn btn-xs btn-default')
                .text("{{ lang._('View') }}")
                .on('click', function(event) {
                    event.stopPropagation();
                    showDetails();
                });
            resultRow
                .append(speedtestResultCell('date', speedtestLocalTimestamp(row[0]))
                    .attr('title', speedtestFormat(row[0]) + " UTC"))
                .append(speedtestResultCell('provider', speedtestProviderName(row[9])))
                .append(speedtestResultCell('target', speedtestResultTarget(row, details)))
                .append(speedtestResultCell('client',
                    [speedtestDetailValue(client.ip, row[1]), location]
                        .filter(function(value) { return value; }).join(" \u2014 ")
                ))
                .append(speedtestResultCell('download', speedtestResultNumber(row[5], " Mbps"), true))
                .append(speedtestResultCell('upload', speedtestResultNumber(row[6], " Mbps"), true))
                .append(speedtestResultCell('latency', speedtestResultNumber(row[7], " ms"), true))
                .append(speedtestResultCell('jitter', speedtestResultNumber(row[10], " ms"), true))
                .append(speedtestResultCell('loss', speedtestResultNumber(row[14], "%"), true))
                .append($('<td>').append(trigger))
                .on('click', showDetails)
                .appendTo(body);
        });
        $('#speedtest-results-empty').text(speedtestResults.length
            ? "{{ lang._('No measurements match the current filters.') }}"
            : "{{ lang._('No completed measurements are available.') }}");
        $('#speedtest-results-empty').toggle(rows.length === 0);
        const count = rows.length
            ? "{{ lang._('Showing %first% to %last% of %total% measurements') }}"
                .replace('%first%', String(offset + 1))
                .replace('%last%', String(Math.min(offset + speedtestResultsPageSize, rows.length)))
                .replace('%total%', String(rows.length))
            : "{{ lang._('No matching measurements') }}";
        $('#speedtest-results-count').text(count);
        $('#speedtest-results-page').text((pages ? speedtestResultsPage + 1 : 0) + ' / ' + pages);
        $('#speedtest-results-previous').prop('disabled', speedtestResultsPage === 0);
        $('#speedtest-results-next').prop('disabled', speedtestResultsPage + 1 >= pages);
    }

    function speedtestResultsReload() {
        const sequence = ++speedtestResultsRequestSequence;
        ajaxCall("/api/speedtest/service/results/5000", {}, function(data, status) {
            if (sequence !== speedtestResultsRequestSequence) {
                return;
            }
            if (status !== 'success' || !Array.isArray(data)) {
                $('#speedtest-results-error').text(data?.error ||
                    "{{ lang._('Unable to load measurement history. Reload Results to retry.') }}").show();
                if (!speedtestResults.length) {
                    $('#speedtest-results-empty').hide();
                }
                return;
            }
            $('#speedtest-results-error').hide();
            speedtestResults = data;
            speedtestUpdateResultsProviders();
            speedtestRenderResults($('#speedtest-results-search').val());
        });
    }

    function speedtestClearHistory() {
        if ($('#deletelogAct').prop('disabled')) {
            return;
        }
        ++speedtestResultsRequestSequence;
        ++speedtestStatsRequestSequence;
        ++speedtestHistoryRequestSequence;
        $('#deletelogAct').prop('disabled', true);
        $('#deletelogAct_progress').addClass("fa fa-spinner fa-pulse");
        ajaxCall("/api/speedtest/service/deletelog", {}, function(data, status) {
            $('#deletelogAct').prop('disabled', false);
            $('#deletelogAct_progress').removeClass("fa fa-spinner fa-pulse");
            if (status !== 'success' || data?.status !== 'ok') {
                $('#speedtest-results-error').text(data?.error ||
                    "{{ lang._('Unable to clear measurement history. Retry the request.') }}").show();
                return;
            }
            ++speedtestResultsRequestSequence;
            $('#speedtest-results-error').hide();
            speedtestStatReload();
            speedtestLogReload();
            speedtestResults = [];
            speedtestResultsPage = 0;
            speedtestUpdateResultsProviders();
            speedtestRenderResults($('#speedtest-results-search').val());
            $('#speedtest-result-inspector').hide();
        });
    }

    function speedtestProviderCapabilities(provider) {
        const providerId = provider.id || provider.providerId;
        const labels = {
            download: "{{ lang._('Download') }}",
            upload: "{{ lang._('Upload') }}",
            latency: "{{ lang._('Latency') }}",
            jitter: "{{ lang._('Jitter') }}",
            'packet-loss': "{{ lang._('Packet loss') }}"
        };
        const container = $('<div>');
        (provider.capabilities || []).forEach(function(capability) {
            let label = labels[capability] || capability.replace(/[-_]/g, ' ');
            let hint = '';
            if (capability === 'packet-loss') {
                if (providerId === 'iperf3') {
                    label = "{{ lang._('Packet loss (UDP)') }}";
                    hint = "{{ lang._('Packet loss is reported for UDP tests when supplied by iperf3.') }}";
                } else {
                    label = "{{ lang._('Packet loss (if reported)') }}";
                    hint = "{{ lang._('Packet loss is shown only when the client reports it.') }}";
                }
            } else if (capability === 'latency' && ['iperf3', 'ndt7'].includes(providerId)) {
                label = "{{ lang._('Latency (TCP)') }}";
            } else if (capability === 'latency' && ['cloudflare', 'librespeed'].includes(providerId)) {
                label = "{{ lang._('Latency (HTTP)') }}";
            } else if (capability === 'jitter' && providerId === 'iperf3') {
                hint = "{{ lang._('UDP jitter or variation between TCP connection probes.') }}";
            } else if (capability === 'jitter' && ['cloudflare', 'librespeed'].includes(providerId)) {
                hint = "{{ lang._('Variation between HTTP latency probes.') }}";
            }
            $('<span>').addClass('opn-provider-capability')
                .attr('title', hint)
                .text(label)
                .appendTo(container);
        });
        return container;
    }

    function speedtestAboutProviderUse(component) {
        if (speedtestProviderLoadState === 'loading' || speedtestProviderBusy.size || speedtestCatalogRefreshes ||
            speedtestTargetMutations) {
            return '';
        }
        const provider = speedtestProviders.find(item => item.id === component.providerId);
        if (speedtestProviderLoadState !== 'ready' || !provider) {
            return "{{ lang._('Unable to verify network and target status. Reload providers and retry.') }}";
        }
        if (!speedtestEnabledFlag(provider.enabled)) {
            return '';
        }
        if (!speedtestEnabledFlag(provider.available)) {
            return "{{ lang._('The measurement client is unavailable. Retry setup in Providers.') }}";
        }
        if (Number(provider.activeServers || 0) === 0) {
            return component.providerId === "iperf3"
                ? "{{ lang._('Add an operator-managed target before using iperf3.') }}"
                : "{{ lang._('No target is currently selectable. Review the server and endpoint catalog.') }}";
        }
        return '';
    }

    function speedtestRenderAboutClients() {
        if (speedtestAboutComponents === null) {
            return;
        }
        $('#speedtest-about-clients').toggle(speedtestAboutComponents.length > 0);
        const body = $('#speedtest-about-dependencies').empty();
        speedtestAboutComponents.forEach(function(component) {
            const name = component.website
                ? $('<a>')
                    .attr('href', component.website)
                    .attr('target', '_blank')
                    .attr('rel', 'noopener noreferrer')
                    .text(component.name)
                : $('<span>').text(component.name);
            const capabilities = $('<td>').append(speedtestProviderCapabilities(component));
            const note = speedtestAboutProviderUse(component);
            if (note) {
                capabilities.append(
                    $('<small>').addClass('text-muted').css('display', 'block').text(note)
                );
            }
            $('<tr>')
                .append($('<td>').append(name))
                .append($('<td>').text(component.version || "\u2014"))
                .append(capabilities)
                .appendTo(body);
        });
    }

    function speedtestAboutReload() {
        const sequence = ++speedtestAboutRequestSequence;
        ajaxCall(url = "/api/speedtest/service/about", sendData = {}, callback = function(data, status) {
            if (sequence !== speedtestAboutRequestSequence) {
                return;
            }
            if (status !== 'success' || !data || data.error) {
                $('#speedtest-about-loading').text(
                    data && data.error ? data.error : "{{ lang._('Package information is unavailable.') }}"
                ).show();
                return;
            }
            const packageInfo = data.package || {};
            const runtime = data.runtime || {};
            $('#speedtest-about-version').text(packageInfo.product_version || "{{ lang._('development') }}");
            $('#speedtest-about-abi').text(
                [packageInfo.product_abi, packageInfo.product_arch || runtime.architecture]
                    .filter(function(value) { return value; })
                    .join(" / ")
            );
            $('#speedtest-about-hash').text(
                packageInfo.product_hash || "{{ lang._('not packaged') }}"
            );
            speedtestAboutComponents = Array.isArray(data.dependencies)
                ? data.dependencies.filter(component => component.providerId)
                : [];
            speedtestRenderAboutClients();
            $('#speedtest-about-loading').hide();
            $('#speedtest-about-content').show();
        });
    }

    function speedtestProviderPackageButton(provider, label, icon) {
        return $('<button>')
            .addClass('btn btn-default btn-sm speedtest-provider-retry')
            .attr('type', 'button')
            .prop('disabled', speedtestProviderBusy.size > 0 || !speedtestSettingsReady)
            .css('margin-right', '0.4rem')
            .text(label + ' ')
            .append($('<i>').addClass(icon))
            .on('click', function() {
                if (speedtestProviderBusy.size) {
                    return;
                }
                const button = $(this);
                speedtestSetProviderBusy(provider.id, true);
                button.prop('disabled', true).find('i').attr('class', 'fa fa-spinner fa-pulse');
                speedtestReconcileProviderDependency(provider.id, function() {
                    speedtestReloadProviders(function(data) {
                        speedtestSetProviderBusy(provider.id, false);
                        if (data) {
                            data.providers.forEach(function(item) {
                                speedtestSyncProviderControls(item.id, item.enabled);
                            });
                        }
                    });
                    speedtestServerlistReload();
                    speedtestAboutReload();
                });
            });
    }

    function speedtestPhaseIndex(phase) {
        if (["preparing", "selecting-target", "target-selected", "preparing-transfer"].includes(phase)) {
            return 0;
        }
        if (["measuring-latency", "measuring-ping"].includes(phase)) {
            return 1;
        }
        if (phase === "measuring-download") {
            return 2;
        }
        if (phase === "measuring-upload" || phase === "measuring-throughput") {
            return 3;
        }
        if (phase === "complete") {
            return 4;
        }
        return -1;
    }

    function speedtestRenderPhaseTrack(phase, active) {
        const index = speedtestPhaseIndex(phase);
        $('.opn-phase-track li').each(function(position) {
            const item = $(this);
            item.removeClass('is-active is-complete').removeAttr('aria-current');
            if (phase === "complete" || position < index) {
                item.addClass('is-complete');
            } else if (active && position === index) {
                item.addClass('is-active').attr('aria-current', 'step');
            }
        });
    }

    function speedtestProviderById(providerId) {
        return speedtestProviders.find(function(provider) {
            return provider.id === providerId;
        }) || null;
    }

    function speedtestProviderConsentWarning(provider) {
        if (provider.id === 'ookla') {
            return "{{ lang._('The official Speedtest.net CLI EULA prohibits use on routers, modems, and other non-personal computers. Only continue if you have permission to use it on this firewall.') }}";
        }
        if (provider.id === 'ndt7') {
            return "{{ lang._('M-Lab publishes NDT7 measurement data and the firewall public IP under its CC0 policy. Published data cannot be recalled, and M-Lab recommends no more than four automated tests per day.') }}";
        }
        return "{{ lang._('Review the provider terms and data practices before continuing.') }}";
    }

    function speedtestProviderConsentDialog(provider, onAgree, onDisagree) {
        const profile = provider.profile || {};
        const message = $('<div>').addClass('opn-provider-consent');
        $('<div>').addClass('alert alert-warning')
            .text(speedtestProviderConsentWarning(provider))
            .appendTo(message);
        if (profile.data) {
            $('<p>').text(profile.data).appendTo(message);
        }
        if (profile.license) {
            $('<p>').append($('<strong>').text("{{ lang._('License and terms:') }} "))
                .append($('<span>').text(profile.license))
                .appendTo(message);
        }
        const links = $('<p>');
        [
            ["{{ lang._('Provider website') }}", profile.website || provider.website],
            ["{{ lang._('Documentation') }}", profile.documentation],
            ["{{ lang._('Terms / EULA') }}", profile.terms],
            ["{{ lang._('Privacy policy') }}", profile.privacy],
            ["{{ lang._('Speedtest README') }}", speedtestProviderGuideUrl(provider)]
        ].forEach(function(link) {
            const url = speedtestShareUrl(link[1]);
            if (!url) {
                return;
            }
            $('<a>')
                .addClass('btn btn-default btn-sm')
                .css('margin-right', '0.5rem')
                .attr('href', url)
                .attr('target', '_blank')
                .attr('rel', 'noopener noreferrer')
                .text(link[0] + " ")
                .append($('<i>').addClass('fa fa-external-link'))
                .appendTo(links);
        });
        links.appendTo(message);
        $('<p>').addClass('help-block')
            .text("{{ lang._('Disagreeing or backing out leaves this provider disabled. No settings are changed.') }}")
            .appendTo(message);
        BootstrapDialog.show({
            type: BootstrapDialog.TYPE_WARNING,
            cssClass: 'opn-provider-consent-dialog',
            title: "{{ lang._('Required agreement') }}: " + provider.label,
            message: message,
            closable: false,
            closeByBackdrop: false,
            closeByKeyboard: false,
            buttons: [
                {
                    label: "{{ lang._('Disagree / back out') }}",
                    cssClass: 'btn-default',
                    action: function(dialog) {
                        if (onDisagree) {
                            onDisagree();
                        }
                        dialog.close();
                    }
                },
                {
                    label: "{{ lang._('I agree and continue') }}",
                    cssClass: 'btn-primary',
                    action: function(dialog) {
                        dialog.close();
                        if (onAgree) {
                            onAgree();
                        }
                    }
                }
            ]
        });
    }

    function speedtestProviderRestoreControl(control, enabled) {
        if (!control) {
            return;
        }
        control.prop('checked', Boolean(enabled));
    }

    function speedtestSyncProviderControls(providerId, enabled) {
        $('[data-speedtest-provider-toggle="' + providerId + '"]')
            .prop('checked', Boolean(enabled))
            .next('span').text(enabled ? "{{ lang._('On') }}" : "{{ lang._('Off') }}");
        $('[id="speedtest.' + providerId + 'Enabled"]')
            .prop('checked', Boolean(enabled));
    }

    function speedtestApplyProviderBusy() {
        const busy = speedtestProviderBusy.size > 0 || !speedtestSettingsReady;
        $('[data-speedtest-provider-toggle], .speedtest-provider-reset, .speedtest-provider-retry')
            .prop('disabled', busy);
        speedtestProviders.forEach(function(provider) {
            $('[id="speedtest.' + provider.id + 'Enabled"]').prop('disabled', busy);
        });
    }

    function speedtestSetProviderBusy(providerId, busy) {
        if (busy) {
            speedtestProviderBusy.add(providerId);
            speedtestRunFailure = '';
        } else {
            speedtestProviderBusy.delete(providerId);
        }
        speedtestApplyProviderBusy();
        speedtestSyncDefaultNetwork();
        speedtestRenderAboutClients();
        speedtestSyncRunControls();
    }

    function speedtestProviderFeedback(providerId) {
        const container = $('[data-provider-settings="' + providerId + '"] .opn-provider-config');
        let feedback = container.find('.opn-provider-feedback').first();
        if (!feedback.length) {
            feedback = $('<div>').addClass('alert opn-provider-feedback')
                .attr('role', 'status').attr('aria-live', 'polite')
                .hide().appendTo(container);
        }
        return feedback;
    }

    function speedtestResetProviderUrl(providerId, fieldId, feedback) {
        if (speedtestProviderBusy.size || !speedtestSettingsReady) {
            feedback.removeClass('alert-info alert-success alert-danger').addClass('alert-warning')
                .text("{{ lang._('Wait for the current provider update to finish.') }}").show();
            return;
        }
        const state = speedtestAutosaveFields.get('speedtest.' + fieldId);
        if (!state || !state.url || speedtestProviderUrlFields[providerId] !== state.url) {
            feedback.removeClass('alert-info alert-success alert-warning').addClass('alert-danger')
                .text("{{ lang._('Unable to find the provider URL field.') }}").show();
            return;
        }
        feedback.removeClass('alert-success alert-warning alert-danger').addClass('alert-info')
            .text("{{ lang._('Restoring the official provider URL...') }}").show();
        state.revision += 1;
        state.dirty = true;
        state.error = null;
        const job = {
            kind:'reset', group:state.group, state:state, revision:state.revision,
            provider:providerId, fieldId:fieldId, feedback:feedback, previous:speedtestAutosaveValue(state)
        };
        speedtestAutosaveQueue.set(state.id, job);
        state.control.prop('disabled', true);
        speedtestSetProviderBusy(providerId, true);
        speedtestAutosaveRender(state.group);
        speedtestAutosavePump();
    }

    function speedtestProviderToggle(provider, enabled, acceptedConsent = false, options = {}) {
        const endpoint = "/api/speedtest/settings/toggle_provider/" +
            encodeURIComponent(provider.id) + "/" + (enabled ? "1" : "0");
        const control = options.control || null;
        ajaxCall(endpoint, acceptedConsent ? {acceptConsent: '1'} : {}, function(result, status) {
            if (status !== 'success' || result?.result !== 'saved') {
                $('#speedtest-provider-install-status')
                    .removeClass('alert-info alert-success alert-warning').addClass('alert-danger')
                    .text(result?.error || "{{ lang._('Unable to update provider state.') }}")
                    .show();
                speedtestProviderRestoreControl(control, provider.enabled);
                speedtestSyncProviderControls(provider.id, provider.enabled);
                speedtestReloadProviders(function() {
                    speedtestSetProviderBusy(provider.id, false);
                    const latest = speedtestProviderById(provider.id);
                    if (latest) {
                        speedtestSyncProviderControls(provider.id, latest.enabled);
                    }
                });
                return;
            }
            provider.enabled = Boolean(enabled);
            if (acceptedConsent && provider.requiresConsent) {
                provider.consented = true;
            }
            speedtestSyncProviderControls(provider.id, provider.enabled);
            speedtestReconcileProviderDependency(provider.id, function() {
                speedtestReloadProviders(function() {
                    speedtestSetProviderBusy(provider.id, false);
                    const latest = speedtestProviderById(provider.id);
                    if (latest) {
                        speedtestSyncProviderControls(provider.id, latest.enabled);
                    }
                    if (options.complete) {
                        options.complete();
                    }
                });
                speedtestRefreshServers(true);
                speedtestServerlistReload();
                speedtestAboutReload();
            });
        });
    }

    function speedtestProviderChange(provider, enabled, options = {}) {
        if (speedtestProviderBusy.size) {
            speedtestProviderRestoreControl(options.control, provider.enabled);
            return;
        }
        speedtestSetProviderBusy(provider.id, true);
        if (enabled && !provider.enabled) {
            speedtestProviderConsentDialog(
                provider,
                function() {
                    speedtestProviderToggle(provider, true, true, options);
                },
                function() {
                    speedtestProviderRestoreControl(options.control, provider.enabled);
                    speedtestSyncProviderControls(provider.id, provider.enabled);
                    speedtestSetProviderBusy(provider.id, false);
                    if (options.onDisagree) {
                        options.onDisagree();
                    }
                }
            );
            return;
        }
        speedtestProviderToggle(provider, Boolean(enabled), false, options);
    }

    function speedtestBindProviderFormToggles() {
        speedtestProviders.forEach(function(provider) {
            const providerId = provider.id;
            $('[id="speedtest.' + providerId + 'Enabled"]')
                .off('change.speedtestProvider')
                .on('change.speedtestProvider', function() {
                    if (speedtestSettingsMapping || !speedtestSettingsReady) {
                        return;
                    }
                    const provider = speedtestProviderById(providerId);
                    const control = $(this).prop('disabled', true);
                    if (!provider) {
                        speedtestProviderRestoreControl(control, false);
                        control.prop('disabled', false);
                        $('#speedtest-provider-install-status')
                            .removeClass('alert-info alert-success alert-warning').addClass('alert-danger')
                            .text("{{ lang._('Unable to find the provider. Reload the page and retry.') }}")
                            .show();
                        return;
                    }
                    speedtestProviderChange(provider, this.checked, {
                        control: control
                    });
                });
        });
    }

    function speedtestReconcileProviderDependency(
        providerId, callback, feedback = $('#speedtest-provider-install-status')
    ) {
        feedback.hide().removeClass('alert-info alert-success alert-warning alert-danger');
        let installed = false;
        let removed = false;
        let lastMessage = '';
        function finish(success, message, level) {
            if (message) {
                feedback.removeClass('alert-info alert-success alert-warning alert-danger')
                    .addClass(level || (success ? 'alert-success' : 'alert-danger'))
                    .text(message).show();
            } else {
                feedback.hide().removeClass('alert-info');
            }
            callback(success);
        }
        function check() {
            ajaxCall("/api/speedtest/service/providerlist", {}, function(data, status) {
                if (status !== 'success' || !Array.isArray(data?.providers)) {
                    finish(false, data?.error ||
                        "{{ lang._('Unable to check the provider dependency.') }}");
                    return;
                }
                const provider = data.providers.find(function(item) {
                    return item.id === providerId;
                });
                if (!provider) {
                    finish(false, "{{ lang._('Provider not found while checking its client. Reload and retry.') }}");
                    return;
                }
                const dependency = provider.dependency || {};
                let action = '';
                let activity = '';
                if (dependency.installRequired) {
                    if (installed) {
                        finish(false,
                            "{{ lang._('Client setup completed, but the client is still unavailable. Review the installation and retry.') }}" +
                            (provider.message ? ' ' + provider.message : ''));
                        return;
                    }
                    installed = true;
                    action = 'installprovider';
                    activity = "{{ lang._('Installing the client required by the enabled provider...') }}";
                } else if (dependency.removeAllowed && !removed) {
                    removed = true;
                    action = 'removeprovider';
                    activity = "{{ lang._('Removing an unused client installed by Speedtest...') }}";
                } else if (dependency.removeAllowed && removed) {
                    finish(false,
                        "{{ lang._('The client remains installed; it may be needed by another package.') }}" +
                        (lastMessage ? ' ' + lastMessage : ''),
                        'alert-warning');
                    return;
                } else {
                    if (provider.enabled && !provider.available) {
                        finish(false, provider.message ||
                            "{{ lang._('The enabled provider is unavailable. Review its client and retry.') }}");
                    } else {
                        finish(true, lastMessage);
                    }
                    return;
                }
                feedback.removeClass('alert-success alert-warning alert-danger')
                    .addClass('alert-info').text(activity).show();
                ajaxCall(
                    "/api/speedtest/service/" + action + "/" + encodeURIComponent(provider.id),
                    {},
                    function(result, requestStatus) {
                        if (requestStatus !== 'success' || !result ||
                            result.error || result.result !== 'ok') {
                            finish(false, result?.error || result?.message ||
                                "{{ lang._('Unable to update the provider dependency.') }}");
                            return;
                        }
                        lastMessage = result.message || '';
                        check();
                    }
                );
            });
        }
        check();
    }

    function speedtestProviderGuideUrl(provider) {
        const sections = new Map([
            ['cloudflare', 'cloudflare'],
            ['librespeed', 'librespeed'],
            ['ookla', 'speedtestnet-ookla'],
            ['ndt7', 'm-lab-ndt7'],
            ['iperf3', 'iperf3']
        ]);
        return 'https://github.com/blackoutsecure/plugins/blob/full-speedtest-parity/' +
            'benchmarks/speedtest/README.md#' + (sections.get(provider.id) || 'providers');
    }

    function speedtestRenderProviderProfile(provider) {
        const profile = provider.profile || {};
        const dependency = provider.dependency || {};
        const identity = [
            profile.operator,
            dependency.package ? "{{ lang._('Native client') }}" : "{{ lang._('Built-in engine') }}"
        ].filter(function(value) { return value; }).join(" \u2022 ");
        $('#speedtest-provider-description-' + provider.id)
            .text([identity, profile.trust || profile.data].filter(function(value) {
                return value;
            }).join(" \u2014 "));
        const links = $('#speedtest-provider-links-' + provider.id).empty();
        [
            ["{{ lang._('Official site') }}", profile.website || provider.website],
            ["{{ lang._('Documentation') }}", profile.documentation],
            ["{{ lang._('Source') }}", profile.source],
            ["{{ lang._('Privacy / policy') }}", profile.privacy],
            ["{{ lang._('Terms') }}", profile.terms],
            ["{{ lang._('Information / README') }}", speedtestProviderGuideUrl(provider)]
        ].forEach(function(link) {
            if (link[1]) {
                $('<a>')
                    .attr('href', link[1])
                    .attr('target', '_blank')
                    .attr('rel', 'noopener noreferrer')
                    .text(link[0])
                    .appendTo(links);
            }
        });
        const capabilities = $('#speedtest-provider-capabilities-' + provider.id).empty();
        if (Array.isArray(provider.capabilities) && provider.capabilities.length) {
            capabilities.append(speedtestProviderCapabilities(provider));
        } else {
            capabilities.text("{{ lang._('No capabilities are listed.') }}");
        }
        const consent = $('#speedtest-provider-consent-status-' + provider.id).empty();
        if (provider.requiresConsent) {
            consent.append(
                $('<i>').addClass(
                    provider.consented ? 'fa fa-check text-success' : 'fa fa-info-circle'
                ),
                ' ',
                provider.consented
                    ? "{{ lang._('Required provider agreement accepted for this firewall.') }}"
                    : "{{ lang._('Enabling this provider opens its required agreement.') }}"
            );
        }
    }

    function speedtestRenderProviderOverview(data) {
        const body = $('#speedtest-provider-overview-body').empty();
        const providers = Array.isArray(data.providers) ? data.providers : [];
        if (!providers.length) {
            $('<tr>').append(
                $('<td>').attr('colspan', 3).addClass('text-muted')
                    .text("{{ lang._('No providers are available.') }}")
            ).appendTo(body);
            return;
        }
        providers.forEach(function(provider) {
            const name = $('<td>').addClass('provider-name')
                .append(
                    $('<a>').attr('href', '#speedtest-provider-settings-' + provider.id)
                        .attr('data-speedtest-settings-provider', provider.id)
                        .text(provider.label)
                );
            if (data.selectionMode === 'preferred' && provider.preferred) {
                name.append($('<small>').text("{{ lang._('Default network') }}"));
            }
            if (provider.enabled && !provider.available) {
                name.append($('<small>').addClass('text-danger')
                    .text(provider.message ||
                        "{{ lang._('The measurement client is unavailable; retry setup below.') }}"));
            }
            const enabled = $('<td>').append(
                $('<label>').addClass('opn-provider-switch')
                    .append(
                        $('<input>')
                            .attr('type', 'checkbox')
                            .attr('aria-label', provider.label)
                            .attr('data-speedtest-provider-toggle', provider.id)
                            .prop('checked', Boolean(provider.enabled))
                            .prop('disabled', speedtestProviderBusy.size > 0)
                            .attr(
                                'title',
                                provider.requiresConsent && !provider.consented
                                    ? "{{ lang._('Enabling opens the required provider agreement') }}"
                                    : ""
                            )
                            .on('change', function() {
                                const control = $(this).prop('disabled', true);
                                speedtestProviderChange(provider, this.checked, {
                                    control: control
                                });
                            })
                    )
                    .append($('<span>').text(
                        provider.enabled ? "{{ lang._('On') }}" : "{{ lang._('Off') }}"
                    ))
            );
            const targets = $('<td>');
            const totalTargets = Number(provider.configuredServers || 0);
            if (provider.id === 'iperf3' && totalTargets === 0) {
                targets.text("{{ lang._('No server configured') }}").append(
                    $('<small>').addClass('help-block')
                        .text("{{ lang._('Add a custom iperf3 server before running a test.') }}")
                );
            } else {
                targets.text(speedtestSavedTargetCount(provider));
                if (provider.id === 'ndt7' && totalTargets > 0) {
                    targets.append($('<small>').addClass('help-block').text(
                        "{{ lang._('Based on the last catalog check; M-Lab recommendations change.') }}"
                    ));
                }
            }
            if (provider.enabled && provider.supportsPublicDiscovery) {
                targets.append(
                    $('<button>')
                        .addClass('btn btn-link btn-xs')
                        .attr('type', 'button')
                        .attr('data-speedtest-refresh-provider', provider.id)
                        .text("{{ lang._('Check updates') }}")
                );
            }
            $('<tr>')
                .append(name)
                .append(enabled)
                .append(targets)
                .appendTo(body);
            speedtestRenderProviderProfile(provider);
        });
    }

    function speedtestPopulateTargetProviderFilter() {
        const select = $('#speedtest-target-provider-filter');
        const previous = select.val();
        select.empty().append(
            $('<option>').val('all').text("{{ lang._('All providers') }}")
        );
        speedtestProviders.forEach(function(provider) {
            $('<option>').val(provider.id).text(provider.label).appendTo(select);
        });
        select.val(
            speedtestProviders.some(provider => provider.id === previous)
                ? previous
                : 'all'
        );
    }

    function speedtestSavedTargetCount(provider) {
        const total = Number(provider.configuredServers || 0);
        const message = total === 1
            ? "{{ lang._('%selectable% of %total% saved target selectable') }}"
            : "{{ lang._('%selectable% of %total% saved targets selectable') }}";
        return message
            .replace('%selectable%', String(Number(provider.activeServers || 0)))
            .replace('%total%', String(total));
    }

    function speedtestTargetSummaryCount(provider) {
        const total = Number(provider.configuredServers || 0);
        const selectable = Number(provider.activeServers || 0);
        if (!total) {
            return "{{ lang._('No saved targets') }}";
        }
        if (!speedtestEnabledFlag(provider.enabled) || !speedtestEnabledFlag(provider.available)) {
            return (total === 1 ? "{{ lang._('%total% saved target') }}" :
                "{{ lang._('%total% saved targets') }}").replace('%total%', String(total));
        }
        if (selectable === total) {
            return (total === 1 ? "{{ lang._('%count% selectable target') }}" :
                "{{ lang._('%count% selectable targets') }}").replace('%count%', String(selectable));
        }
        return "{{ lang._('%selectable% selectable of %total% saved targets') }}"
            .replace('%selectable%', String(selectable))
            .replace('%total%', String(total));
    }

    function speedtestCatalogProviderState(_column, row) {
        return speedtestEnabledFlag(row.providerEnabled)
            ? "{{ lang._('On') }}" : "{{ lang._('Off') }}";
    }

    function speedtestCatalogState(_column, row) {
        const available = speedtestEnabledFlag(row.available);
        if (row.source === 'public') {
            return available ? "{{ lang._('Present') }}" : "{{ lang._('Not returned') }}";
        }
        return available ? "{{ lang._('Configured') }}" : "{{ lang._('Unavailable') }}";
    }

    function speedtestRenderTargetProviderSummary() {
        const container = $('#speedtest-target-provider-summary').empty();
        speedtestProviders.forEach(function(provider) {
            const totalTargets = Number(provider.configuredServers || 0);
            let note;
            if (!provider.enabled) {
                note = provider.requiresConsent && !provider.consented
                    ? "{{ lang._('Agreement required before discovery; no targets can be used yet.') }}"
                    : "{{ lang._('Provider disabled; cached targets remain visible but are not selectable.') }}";
            } else if (!provider.available) {
                note = "{{ lang._('Provider enabled, but its measurement client is unavailable.') }}";
            } else if (totalTargets === 0 && provider.supportsPublicDiscovery) {
                note = "{{ lang._('No catalog records yet; use Check provider catalog updates.') }}";
            } else if (totalTargets === 0 && provider.supportsCustomServers) {
                note = provider.id === 'iperf3'
                    ? "{{ lang._('iperf3 needs an operator-managed server; add one in the custom editor before running a test.') }}"
                    : "{{ lang._('Operator-managed provider; add a server or endpoint in the custom editor.') }}";
            } else if (provider.id === 'ndt7') {
                note = provider.activeServers
                    ? "{{ lang._('M-Lab returns up to four recommendations per check. Older targets remain saved; Not returned does not mean offline.') }}"
                    : "{{ lang._('No saved M-Lab targets are currently selectable. Check inclusion or refresh the catalog; recommendations can change.') }}";
            } else {
                note = provider.activeServers
                    ? ''
                    : "{{ lang._('Check the catalog and inclusion settings to find selectable targets.') }}";
            }
            const card = $('<div>').addClass('opn-target-provider-card').append(
                $('<header>').append(
                    $('<h4>').text(provider.label),
                    $('<span>')
                        .addClass('label ' + (
                            provider.enabled && provider.available
                                ? 'label-success'
                                : (provider.enabled ? 'label-danger' : 'label-default')
                        ))
                        .text(
                            provider.enabled
                                ? (provider.available
                                    ? "{{ lang._('Active') }}"
                                    : "{{ lang._('Unavailable') }}")
                                : "{{ lang._('Inactive') }}"
                        )
                ),
                $('<strong>').text(speedtestTargetSummaryCount(provider)),
                $('<p>').text(note).toggle(Boolean(note)),
                $('<button>')
                    .addClass('btn btn-link btn-xs')
                    .attr('type', 'button')
                    .text("{{ lang._('Filter to this provider') }}")
                    .on('click', function() {
                        $('#speedtest-target-provider-filter').val(provider.id);
                        $("#{{allServerGrid['table_id']}}").bootgrid("reload");
                    })
            );
            container.append(card);
        });
    }

    function speedtestRenderCatalogUpdated(timestamp) {
        const value = Number(timestamp || 0);
        const date = new Date(value * 1000);
        $('#speedtest-catalog-last-updated').text(
            value > 0 && !Number.isNaN(date.getTime())
                ? "{{ lang._('Last catalog update (any provider):') }} " + date.toLocaleString()
                : "{{ lang._('No catalog update recorded yet.') }}"
        );
    }

    function speedtestRenderProviderStatus(data) {
        const previousTargets = speedtestSelectableSignature();
        speedtestProviders = data.providers;
        speedtestProviderLoadState = 'ready';
        speedtestProviderLoadError = '';
        speedtestSyncDefaultNetwork();
        speedtestRenderAboutClients();
        if (previousTargets !== speedtestSelectableSignature()) {
            speedtestRunFailure = '';
        }
        speedtestRenderCatalogUpdated(data.catalogUpdatedAt);
        speedtestPopulateTargetProviderFilter();
        speedtestRenderTargetProviderSummary();
        const select = $('#speedtest-provider');
        const previous = select.val();
        select.find('option:not([value="auto"])').remove();
        const installs = $('#speedtest-provider-installs').empty();
        speedtestProviders.forEach(function(provider) {
            const dependency = provider.dependency || {};
            if (dependency.installRequired) {
                speedtestProviderPackageButton(
                    provider,
                    "{{ lang._('Retry client installation') }}" +
                        " {{ lang._('for') }} " + provider.label,
                    "fa fa-download"
                ).appendTo(installs);
            } else if (dependency.removeAllowed) {
                speedtestProviderPackageButton(
                    provider,
                    "{{ lang._('Retry unused-client cleanup for') }} " + dependency.package,
                    "fa fa-trash"
                ).appendTo(installs);
            }
            const available = provider.enabled && provider.available;
            if (!speedtestProviderBusy.size) {
                speedtestSyncProviderControls(provider.id, provider.enabled);
            }
            const suffix = provider.enabled ? "{{ lang._('unavailable') }}" : "{{ lang._('disabled') }}";
            $('<option>')
                .val(provider.id)
                .prop("disabled", !available)
                .text(provider.label + (available ? "" : " (" + suffix + ")"))
                .appendTo(select);
        });
        speedtestRenderProviderOverview(data);
        $('#speedtest-provider option[value="auto"]').text(
            {
                preferred: "{{ lang._('Default network first') }}",
                adaptive: "{{ lang._('Adaptive') }}",
                latency: "{{ lang._('Lowest live latency') }}"
            }[data.selectionMode] || "{{ lang._('Automatic') }}"
        );
        const preserve = speedtestProviders.some(function(provider) {
            return provider.id === previous && provider.enabled && provider.available;
        });
        select.val(preserve ? previous : 'auto');
        speedtestRenderServers();
        speedtestBindProviderFormToggles();
        speedtestApplyProviderBusy();
        speedtestSyncRunControls();
    }

    function speedtestReloadProviders(callback) {
        const sequence = ++speedtestProviderLoadSequence;
        speedtestProviderLoadState = 'loading';
        speedtestProviderLoadError = '';
        speedtestSyncDefaultNetwork();
        speedtestRenderAboutClients();
        speedtestSyncRunControls();
        ajaxCall("/api/speedtest/service/providerlist", {}, function(data, status) {
            if (sequence !== speedtestProviderLoadSequence) {
                if (callback) {
                    callback(null);
                }
                return;
            }
            if (status !== 'success' || !Array.isArray(data?.providers)) {
                const message = typeof data?.error === 'string' && data.error
                    ? data.error
                    : "{{ lang._('Unable to load measurement providers. Reload the page and retry.') }}";
                speedtestProviderLoadState = 'error';
                speedtestProviderLoadError = message;
                speedtestSyncDefaultNetwork();
                speedtestRenderAboutClients();
                $('#speedtest-provider-overview-body').empty().append(
                    $('<tr>').append($('<td>').attr('colspan', 3).text(message))
                );
                speedtestSyncRunControls();
                if (callback) {
                    callback(null);
                }
                return;
            }
            speedtestRenderProviderStatus(data);
            if (callback) {
                callback(data);
            }
        });
    }

    function speedtestRenderServers() {
        const selectedProvider = $('#speedtest-provider').val() || 'auto';
        const select = $('#speedtest-server');
        const prior = select.find('option:selected');
        const previousKey = prior.val();
        const previousProvider = prior.attr('data-provider');
        select.empty();
        $('<option>').val('auto').text(
            selectedProvider === 'auto'
                ? "{{ lang._('Automatic best target') }}"
                : "{{ lang._('Best target in this network') }}"
        ).appendTo(select);
        const groups = {};
        speedtestSelectableServers().forEach(function(server) {
            if (selectedProvider !== 'auto' && server.provider !== selectedProvider) {
                return;
            }
            const serverKey = server.uuid || server.serverId || server.id;
            if (!serverKey) {
                return;
            }
            if (!groups[server.provider]) {
                const label = (speedtestProviders.find(function(provider) {
                    return provider.id === server.provider;
                }) || {}).label || server.provider;
                groups[server.provider] = $('<optgroup>').attr('label', label).appendTo(select);
            }
            const parts = [server.name, server.location, server.country].filter(function(value) {
                return value;
            });
            $('<option>')
                .val(serverKey)
                .attr('data-provider', server.provider)
                .text(parts.join(", "))
                .prop('selected', serverKey === previousKey && server.provider === previousProvider)
                .appendTo(groups[server.provider]);
        });
        speedtestSyncRunControls();
    }

    function speedtestServerlistReload() {
        const sequence = ++speedtestServerLoadSequence;
        speedtestServerLoadState = 'loading';
        speedtestServerLoadError = '';
        $('#speedtest-server').attr('aria-busy', 'true');
        speedtestSyncRunControls();
        ajaxCall("/api/speedtest/service/serverlist/all", {}, function(data, status) {
            if (sequence !== speedtestServerLoadSequence) {
                return;
            }
            $('#speedtest-server').removeAttr('aria-busy');
            const loaded = status === 'success' && Array.isArray(data);
            const previousTargets = speedtestSelectableSignature();
            speedtestServerLoadState = loaded ? 'ready' : 'error';
            speedtestServerLoadError = loaded ? '' :
                (typeof data?.error === 'string' && data.error
                    ? data.error
                    : "{{ lang._('Unable to load measurement targets. Reload the page and retry.') }}");
            speedtestServers = loaded ? data : [];
            if (loaded && previousTargets !== speedtestSelectableSignature()) {
                speedtestRunFailure = '';
            }
            speedtestRenderServers();
        });
    }

    function speedtestIsTargetMutation(settings) {
        return String(settings?.type || settings?.method || '').toUpperCase() === 'POST' &&
            /^(?:https?:\/\/[^/]+)?\/api\/speedtest\/settings\/(?:add_server|set_server|del_server|toggle_server|toggle_public_server|toggle_target)(?:\/|\?|$)/i
                .test(settings?.url || '');
    }

    function speedtestIsShaperMutation(settings) {
        return String(settings?.type || settings?.method || '').toUpperCase() === 'POST' &&
            /^(?:https?:\/\/[^/]+)?\/api\/speedtest\/shaper\/(?:apply|create|setmss|schedule|clearhistory)(?:\/|\?|$)/i
                .test(settings?.url || '');
    }

    function speedtestTargetMutationStarted() {
        speedtestTargetMutations += 1;
        speedtestRunFailure = '';
        speedtestServerLoadSequence += 1;
        speedtestServerLoadState = 'loading';
        speedtestRenderAboutClients();
        speedtestSyncRunControls();
    }

    function speedtestTargetMutationFinished() {
        if (speedtestTargetMutations > 0) {
            speedtestTargetMutations -= 1;
            if (!speedtestTargetMutations) {
                speedtestReloadProviders();
                speedtestServerlistReload();
            }
        }
    }

    function speedtestBindTargetMutations() {
        $(document).off('ajaxSend.speedtestTargets ajaxComplete.speedtestTargets')
            .on('ajaxSend.speedtestTargets', function(event, xhr, settings) {
                if (speedtestIsTargetMutation(settings)) {
                    speedtestTargetMutationStarted();
                }
                if (speedtestIsShaperMutation(settings)) {
                    speedtestShaperMutations += 1;
                }
            }).on('ajaxComplete.speedtestTargets', function(event, xhr, settings) {
                if (speedtestIsTargetMutation(settings)) {
                    speedtestTargetMutationFinished();
                }
                if (speedtestIsShaperMutation(settings) && speedtestShaperMutations > 0) {
                    speedtestShaperMutations -= 1;
                }
            });
    }

    function speedtestRefreshServers(automatic, provider = "all") {
        const feedback = provider === 'all'
            ? $('#speedtest-refresh-status')
            : $('#speedtest-provider-refresh-status');
        if (!automatic) {
            feedback.removeClass('alert-success alert-warning').addClass('alert-info')
                .text("{{ lang._('Checking the server catalog...') }}").show();
        }
        $('#refreshServersAct_progress').addClass('fa fa-spinner fa-pulse');
        speedtestCatalogRefreshes += 1;
        speedtestRenderAboutClients();
        ajaxCall(
            url = "/api/speedtest/settings/refresh_servers/" +
                encodeURIComponent(provider) + "/" + (automatic ? "1" : "0"),
            sendData = {},
            callback = function(data, status) {
                speedtestCatalogRefreshes = Math.max(0, speedtestCatalogRefreshes - 1);
                $('#refreshServersAct_progress').removeClass('fa fa-spinner fa-pulse');
                const skipped = data && (data.status === 'unchanged' || data.status === 'disabled');
                if (status !== 'success' || !data || data.error ||
                    (!skipped && ((data.result && data.result !== 'saved') ||
                        !Number.isInteger(data.discovered) || data.discovered < 0))) {
                    feedback.removeClass('alert-info alert-success').addClass('alert-warning')
                        .text(data?.error || data?.message ||
                            "{{ lang._('Unable to refresh the server catalog.') }}").show();
                    speedtestReloadProviders();
                    speedtestServerlistReload();
                    return;
                }
                if (skipped) {
                    if (!automatic) {
                        feedback.removeClass('alert-info').addClass('alert-warning')
                            .text(data.status === 'disabled'
                                ? "{{ lang._('The catalog check is disabled.') }}"
                                : "{{ lang._('The catalog is already up to date.') }}").show();
                    }
                    speedtestReloadProviders();
                    speedtestServerlistReload();
                    return;
                }
                if (automatic) {
                    feedback.hide();
                } else {
                    feedback
                        .removeClass('alert-info alert-warning')
                        .addClass('alert-success')
                        .text("{{ lang._('Public server catalog updated') }}" +
                            ": " + data.discovered + " {{ lang._('entries') }}." +
                            ((data.warnings || []).length ? " " + data.warnings.join(" ") : ""))
                        .show();
                }
                $("#{{allServerGrid['table_id']}}").bootgrid("reload");
                $("#{{serverGrid['table_id']}}").bootgrid("reload");
                speedtestReloadProviders();
                speedtestServerlistReload();
            }
        );
    }

    function speedtestShowProviderSettings(provider) {
        $('#speedtest-tabs a[href="#speedtest-settings"]').tab('show');
        $('#speedtest-settings-tabs a[href="#speedtest-settings-providers"]').tab('show');
        const section = $('[data-provider-settings="' + provider + '"]');
        if (section.length) {
            section.attr('tabindex', '-1');
            setTimeout(function() {
                section[0].scrollIntoView({
                    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                        ? 'auto'
                        : 'smooth',
                    block: 'start'
                });
                section[0].focus({preventScroll: true});
            }, 180);
        }
    }

    function speedtestIsAdaptive(selection) {
        return selection.method === 'adaptive-provider-ranking' ||
            (selection.mode || selection.selectionFactors?.mode) === 'adaptive';
    }

    function speedtestSelectionLabel(selection) {
        if (selection.method === 'manual') {
            return "{{ lang._('Target selected manually') }}";
        }
        if (speedtestIsAdaptive(selection)) {
            return "{{ lang._('Adaptive') }}";
        }
        if (selection.mode === 'preferred') {
            return "{{ lang._('Default network first') }}";
        }
        if (selection.method === 'lowest-live-latency') {
            return "{{ lang._('Lowest live target latency and jitter') }}";
        }
        if (selection.method === 'latency-fallback') {
            return "{{ lang._('First selected target failed; retried the next healthy target') }}";
        }
        return "{{ lang._('The most responsive target was selected automatically') }}";
    }

    function speedtestEvidenceProvider(target) {
        return target.providerLabel || speedtestProviderName(target.provider) ||
            "{{ lang._('Unknown provider') }}";
    }

    function speedtestProviderTargetSuffix(provider, target) {
        const label = speedtestFormat(provider).trim();
        const name = speedtestFormat(target).trim();
        if (!label || !name || !name.toLocaleLowerCase().startsWith(label.toLocaleLowerCase())) {
            return null;
        }
        const suffix = name.slice(label.length);
        if (suffix && !/^[\s,;:/|\u2013\u2014-]/.test(suffix)) {
            return null;
        }
        return suffix.replace(/^[\s,;:/|\u2013\u2014-]+/, '').trim();
    }

    function speedtestProviderTargetSummary(provider, target) {
        const label = speedtestFormat(provider).trim();
        const name = speedtestFormat(target).trim();
        if (speedtestProviderTargetSuffix(label, name) !== null) {
            return name;
        }
        return [label, name].filter(Boolean).join(" \u2014 ");
    }

    function speedtestEvidenceTarget(target) {
        return speedtestProviderTargetSummary(
            speedtestEvidenceProvider(target), target.server || target.serverId
        );
    }

    function speedtestWebUrl(value) {
        if (typeof value !== 'string' || !/^https?:\/\/[^/?#]+/i.test(value) ||
            /[\s\\\x00-\x1f\x7f?#]/.test(value)) {
            return '';
        }
        try {
            const url = new URL(value);
            return !url.username && !url.password ? url.href : '';
        } catch (error) {
            return '';
        }
    }

    function speedtestShareUrl(value) {
        if (typeof value !== 'string' || /[\s\\\x00-\x1f\x7f]/.test(value)) {
            return '';
        }
        const authority = value.match(/^https?:\/\/([^/?#]+)/i);
        if (!authority || authority[1].includes('@')) {
            return '';
        }
        try {
            const url = new URL(value);
            return ['http:', 'https:'].includes(url.protocol) && url.hostname &&
                !url.username && !url.password ? url.href : '';
        } catch (error) {
            return '';
        }
    }

    function speedtestProviderSite(provider) {
        const info = speedtestProviders.find(item => item.id === provider);
        return speedtestWebUrl(info?.profile?.website || info?.website);
    }

    function speedtestReference(label, url) {
        return url
            ? $('<a>').attr({href: url, target: '_blank', rel: 'noopener noreferrer', title: url}).text(label)
            : $('<span>').text(label);
    }

    function speedtestTargetName(probe) {
        return probe.server || probe.serverId || "{{ lang._('Unnamed target') }}";
    }

    function speedtestRecordedTargetUrl(probe, measuredServer) {
        return [probe.serverUrl, measuredServer?.baseUrl, measuredServer?.url, probe.server, probe.serverId]
            .map(speedtestWebUrl).find(Boolean) || '';
    }

    function speedtestServerEndpoint(record) {
        if (!record || typeof record !== 'object') {
            return '';
        }
        const direct = [record.serverEndpoint, record.endpoint, record.serverUrl, record.baseUrl, record.url]
            .find(value => typeof value === 'string' && value.trim());
        if (direct) {
            return direct.trim();
        }
        let host = typeof record.host === 'string' ? record.host.trim() : '';
        if (!host) {
            return '';
        }
        if (host.includes(':') && !host.startsWith('[')) {
            host = '[' + host + ']';
        }
        const port = Number(record.port);
        return host + (Number.isInteger(port) && port > 0 ? ':' + port : '');
    }

    function speedtestRecordedTargetEndpoint(probe, measuredServer) {
        const direct = speedtestServerEndpoint(measuredServer) || speedtestServerEndpoint(probe);
        if (direct) {
            return direct;
        }
        const matches = speedtestServers.filter(server => (
            server.provider === probe.provider &&
            (probe.serverUuid && server.uuid
                ? probe.serverUuid === server.uuid
                : probe.serverId && String(probe.serverId) === String(server.serverId))
        ));
        return matches.length === 1 ? speedtestServerEndpoint(matches[0]) : '';
    }

    function speedtestTargetLink(probe, measuredServer) {
        const recorded = speedtestRecordedTargetUrl(probe, measuredServer);
        if (recorded) {
            return {url: recorded, current: false};
        }
        if (!probe.serverUuid && !probe.serverId) {
            return {url: '', current: false};
        }
        const matches = speedtestServers.filter(server => (
            server.provider === probe.provider &&
            (probe.serverUuid && server.uuid
                ? probe.serverUuid === server.uuid
                : probe.serverId && String(probe.serverId) === String(server.serverId)) &&
            (!probe.server || probe.server === server.selectionName)
        ));
        const current = matches.length === 1 ? speedtestWebUrl(matches[0].baseUrl) : '';
        return {url: current, current: Boolean(current)};
    }

    function speedtestGroupProbes(probes) {
        const collator = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'});
        const groups = new Map();
        probes.forEach(function(probe) {
            if (!groups.has(probe.provider)) {
                groups.set(probe.provider, {
                    provider: probe.provider, label: speedtestEvidenceProvider(probe), probes: []
                });
            }
            groups.get(probe.provider).probes.push(probe);
        });
        const ordered = [...groups.values()].sort((a, b) => collator.compare(a.label, b.label));
        ordered.forEach(group => group.probes.sort((a, b) =>
            collator.compare(speedtestTargetName(a), speedtestTargetName(b)) ||
            collator.compare(a.serverId || '', b.serverId || '')
        ));
        return ordered;
    }

    function speedtestSelectedProbe(probe, selection) {
        if (probe.provider !== selection.provider) {
            return false;
        }
        if (probe.serverUuid && selection.serverUuid) {
            return probe.serverUuid === selection.serverUuid;
        }
        if (probe.serverId && selection.serverId) {
            return String(probe.serverId) === String(selection.serverId);
        }
        return Boolean(probe.server && probe.server === selection.server);
    }

    function speedtestProbeJitter(probe) {
        if (!probe || probe.error || !speedtestHasReading(probe.jitter)) {
            return null;
        }
        let count = Number(probe.sampleCount);
        if (probe.sampleCount === null || probe.sampleCount === undefined || probe.sampleCount === '' ||
            !Number.isInteger(count) || count < 0) {
            count = Array.isArray(probe.latencySamples) && probe.latencySamples.every(speedtestHasReading)
                ? probe.latencySamples.length : 0;
        }
        return count >= 2 ? Number(probe.jitter) : null;
    }

    function speedtestResultJitter(result) {
        if (result.jitterMethod !== 'not-supplied' && speedtestHasReading(result.jitter)) {
            return {value: Number(result.jitter), source: 'result'};
        }
        const selection = result.selection || {};
        const probes = Array.isArray(selection.probes) ? selection.probes : [];
        const selected = probes.find(probe => speedtestSelectedProbe(probe, selection));
        const value = speedtestProbeJitter(selected);
        return {value: value, source: value === null ? 'none' : 'probe'};
    }

    function speedtestEvidenceNumber(value, decimals, unit = "") {
        return speedtestHasReading(value) ? Number(value).toFixed(decimals) + unit : "\u2014";
    }

    function speedtestProbePlot(selected, alternatives) {
        const hasTrace = probe => Array.isArray(probe?.latencySamples) &&
            probe.latencySamples.length > 0 && probe.latencySamples.every(speedtestHasReading);
        if (!hasTrace(selected)) {
            return null;
        }
        const comparison = alternatives.find(hasTrace);
        const series = [selected, comparison].filter(Boolean);
        const maximum = speedtestNiceMaximum(Math.max(...series.flatMap(probe => probe.latencySamples)), 1);
        const count = Math.max(...series.map(probe => probe.latencySamples.length));
        const left = 44, right = 382, top = 14, bottom = 78;
        const x = index => count === 1 ? (left + right) / 2 : left + (right - left) * index / (count - 1);
        const y = value => bottom - (bottom - top) * value / maximum;
        const node = function(tag, attrs, value) {
            const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
            Object.entries(attrs).forEach(([name, attribute]) => element.setAttribute(name, attribute));
            if (value !== undefined) {
                element.textContent = value;
            }
            return element;
        };
        const svg = node('svg', {viewBox: '0 0 400 103', 'aria-hidden': 'true', focusable: 'false'});
        [maximum, maximum / 2, 0].forEach(value => {
            svg.append(
                node('line', {class: 'opn-live-chart-grid', x1: left, x2: right, y1: y(value), y2: y(value)}),
                node('text', {x: left - 6, y: y(value) + 4, 'text-anchor': 'end'}, value.toLocaleString())
            );
        });
        svg.append(node('text', {x: x(0), y: 97, 'text-anchor': 'middle'}, '1'));
        if (count > 1) {
            svg.append(node('text', {x: x(count - 1), y: 97, 'text-anchor': 'middle'}, count));
        }
        const legend = $('<ul>').addClass('opn-probe-legend');
        series.forEach((probe, index) => {
            const samples = probe.latencySamples;
            const css = 'opn-probe-line' + (index ? ' is-comparison' : '');
            svg.append(samples.length === 1
                ? node('circle', {class: css, cx: x(0), cy: y(samples[0]), r: 2})
                : node('polyline', {
                    class: css,
                    points: samples.map((value, i) => x(i) + ',' + y(value)).join(' ')
                }));
            legend.append($('<li>').text(speedtestEvidenceTarget(probe) + ': ' +
                samples.map(value => Number(value).toFixed(2)).join(', ') + ' ms'));
        });
        return $('<figure>').addClass('opn-probe-plot').append(
            $('<figcaption>').text("{{ lang._('Latency by probe number (ms)') }}"), svg, legend
        );
    }

    function speedtestProbeGroups(probes, selected, adaptive, measuredServer) {
        const groups = $('<div>');
        speedtestGroupProbes(probes).forEach(function(group) {
            const list = $('<ul>');
            group.probes.forEach(function(probe) {
                const used = probe === selected;
                const measured = used ? measuredServer : undefined;
                const link = speedtestTargetLink(probe, measured);
                const name = speedtestTargetName(probe);
                const suffix = speedtestProviderTargetSuffix(group.label, name);
                const displayName = suffix === null ? name : (suffix || "{{ lang._('Target') }}");
                const heading = $('<div>').addClass('opn-probe-heading').append(
                    $('<strong>').append(speedtestReference(displayName, link.url))
                );
                if (used) {
                    heading.append($('<span>').addClass('label label-success').text("{{ lang._('Used') }}"));
                }
                if (link.current) {
                    heading.append($('<small>').text("{{ lang._('(current catalog)') }}"));
                }
                const item = $('<li>').addClass('opn-probe-item').append(heading);
                const recordedEndpoint = speedtestServerEndpoint(measured) || speedtestServerEndpoint(probe);
                const targetEndpoint = recordedEndpoint || speedtestRecordedTargetEndpoint(probe, measured);
                if (probe.error) {
                    item.append($('<p>').addClass('opn-probe-message').append(
                        $('<strong>').text("{{ lang._('Probe unavailable:') }} "),
                        $('<span>').text(probe.error)
                    ));
                } else {
                    const metrics = $('<dl>').addClass('opn-probe-metrics');
                    let metricCount = 0;
                    const addMetric = function(label, value) {
                        metrics.append($('<div>').append($('<dt>').text(label), $('<dd>').text(value)));
                        metricCount++;
                    };
                    if (speedtestHasReading(probe.latency)) {
                        addMetric("{{ lang._('Median latency') }}", speedtestEvidenceNumber(probe.latency, 2, " ms"));
                    }
                    const jitter = speedtestProbeJitter(probe);
                    if (jitter !== null) {
                        addMetric("{{ lang._('Jitter') }}", speedtestEvidenceNumber(jitter, 2, " ms"));
                    }
                    if (probe.sampleCount > 0) {
                        addMetric("{{ lang._('Samples') }}", String(probe.sampleCount));
                    }
                    const factors = probe.selectionFactors || {};
                    if (adaptive && factors.historyRuns > 0) {
                        if (Object.prototype.hasOwnProperty.call(factors, 'historyDownloadMbps')) {
                            [
                                ["{{ lang._('Recent download') }}", factors.historyDownloadMbps, factors.historyDownloadRuns],
                                ["{{ lang._('Recent upload') }}", factors.historyUploadMbps, factors.historyUploadRuns]
                            ].forEach(function(metric) {
                                if (speedtestHasReading(metric[1])) {
                                    addMetric(metric[0], speedtestEvidenceNumber(metric[1], 2, " Mbps") +
                                        " (" + metric[2] + " {{ lang._('runs') }})");
                                }
                            });
                            const sources = {
                                target: "{{ lang._('This target') }}",
                                provider: "{{ lang._('Provider history') }}"
                            };
                            if (sources[factors.historySource]) {
                                addMetric("{{ lang._('History source') }}", sources[factors.historySource]);
                            }
                        } else if (speedtestHasReading(factors.historyThroughputMbps)) {
                            addMetric("{{ lang._('Recent throughput (composite)') }}",
                                speedtestEvidenceNumber(factors.historyThroughputMbps, 2, " Mbps") +
                                " (" + factors.historyRuns + " {{ lang._('runs') }})"
                            );
                        }
                    }
                    if (adaptive && speedtestHasReading(probe.selectionScore)) {
                        addMetric("{{ lang._('Score') }}", speedtestEvidenceNumber(probe.selectionScore, 4));
                    }
                    item.append(metricCount ? metrics : $('<p>').addClass('opn-probe-message')
                        .text("{{ lang._('No probe measurements available.') }}"));
                }
                if (targetEndpoint) {
                    const value = $('<dd>').text(targetEndpoint);
                    if (!recordedEndpoint && !link.current) {
                        value.append(" ", $('<small>').text("{{ lang._('(current catalog)') }}"));
                    }
                    item.append($('<dl>').addClass('opn-probe-endpoint').append(
                        $('<dt>').text("{{ lang._('Endpoint') }}"), value
                    ));
                }
                list.append(item);
            });
            groups.append($('<section>').addClass('opn-probe-group').append(
                $('<h5>').append(speedtestReference(group.label, speedtestProviderSite(group.provider))),
                list
            ));
        });
        return groups;
    }

    function speedtestRenderSelectionEvidence(selector, selection, measuredServer) {
        const section = $(selector).empty().hide();
        const probes = Array.isArray(selection.probes) ? selection.probes : [];
        if (!probes.length) {
            return false;
        }
        const adaptive = speedtestIsAdaptive(selection);
        const selected = probes.find(probe => speedtestSelectedProbe(probe, selection));
        const ranked = probes.filter(probe => !probe.error && speedtestHasReading(probe.selectionScore));
        const alternatives = ranked.filter(probe => probe !== selected);
        section.append($('<h4>').text(adaptive
            ? "{{ lang._('Adaptive target selection') }}"
            : "{{ lang._('Target checks') }}"));
        const target = selected || selection;
        const providerName = speedtestEvidenceProvider(target);
        const targetName = speedtestTargetName(target);
        const providerUrl = speedtestProviderSite(target.provider);
        const targetUrl = speedtestRecordedTargetUrl(target, measuredServer);
        const suffix = speedtestProviderTargetSuffix(providerName, targetName);
        const used = $('<p>').append($('<strong>').text("{{ lang._('Used for this test:') }} "));
        if (suffix !== null) {
            used.append(speedtestReference(targetName, targetUrl || (suffix === '' ? providerUrl : '')));
        } else {
            used.append(
                speedtestReference(providerName, providerUrl),
                " \u2014 ",
                speedtestReference(targetName, targetUrl)
            );
        }
        section.append(used);
        if (adaptive && selected && speedtestHasReading(selected.latency)) {
            const jitter = speedtestProbeJitter(selected);
            section.append($('<p>').text(
                "{{ lang._('Median latency:') }} " + speedtestEvidenceNumber(selected.latency, 2, " ms") +
                (jitter !== null
                    ? " \u2022 {{ lang._('Jitter:') }} " + speedtestEvidenceNumber(jitter, 2, " ms")
                    : "")
            ));
        }
        if (selection.method === 'latency-fallback') {
            const initial = selection.initialTarget
                ? " {{ lang._('First choice:') }} " + speedtestEvidenceTarget(selection.initialTarget)
                : "";
            section.append($('<p>').text(
                "{{ lang._('The first choice could not complete its transfer. This target completed a retry.') }}" + initial
            ));
        } else if (adaptive && selected && speedtestHasReading(selected.selectionScore)) {
            const nearest = alternatives[0];
            const tied = nearest && Number(nearest.selectionScore) === Number(selected.selectionScore);
            section.append($('<p>').text(
                (tied ? "{{ lang._('Tied for the lowest score:') }}" : "{{ lang._('Lowest score:') }}") + " " +
                speedtestEvidenceNumber(selected.selectionScore, 4) +
                (nearest ? " \u2022 {{ lang._('Next target:') }} " +
                    speedtestEvidenceTarget(nearest) + " (" + speedtestEvidenceNumber(nearest.selectionScore, 4) + ")" : "")
            ));
        }
        if (adaptive) {
            const factors = selected?.selectionFactors || selection.selectionFactors || {};
            const weights = factors.weights;
            const splitHistory = Object.prototype.hasOwnProperty.call(factors, 'historyDownloadMbps');
            const percentage = value => String(Number((value * 100).toFixed(1))) + '%';
            const note = weights && !weights.providerPreference &&
                [weights.latency, weights.jitter, weights.history].every(speedtestHasReading)
                ? [
                    percentage(weights.latency) + " {{ lang._('median latency') }}",
                    percentage(weights.jitter) + " {{ lang._('jitter') }}",
                    ...(splitHistory
                        ? [
                            percentage(weights.history / 2) + " {{ lang._('recent download') }}",
                            percentage(weights.history / 2) + " {{ lang._('recent upload') }}"
                        ]
                        : [percentage(weights.history) + " {{ lang._('recent throughput') }}"])
                ].join(" \u2022 ") + (splitHistory
                    ? ". {{ lang._('Sparse history counts less; missing history is not penalized.') }}"
                    : ". {{ lang._('Sparse history counts less.') }}")
                : "{{ lang._('Scores reflect the rules in effect when the test ran.') }}";
            section.append($('<p>').text("{{ lang._('Lower scores rank higher.') }} " + note));
            if (factors.warning) {
                section.append($('<p>').addClass('opn-probe-message').text(factors.warning));
            }
            const plot = speedtestProbePlot(selected, alternatives);
            if (plot) {
                section.append(plot);
            }
        }
        section.append($('<details>').append(
            $('<summary>').text("{{ lang._('Target checks by provider') }} (" + probes.length + ")"),
            speedtestProbeGroups(probes, selected, adaptive, measuredServer)
        )).show();
        return true;
    }

    function speedtestRenderResult(result, elapsed) {
        const jitter = speedtestResultJitter(result);
        Object.keys(speedtestGauges).forEach(function(kind) {
            const value = kind === 'jitter' ? jitter.value : result[kind];
            speedtestSetGauge(kind, value);
            let detail = speedtestHasReading(value)
                ? "{{ lang._('Final result') }}" : "{{ lang._('Not reported') }}";
            if (kind === 'jitter') {
                $('#jitter-gauge-name').text(jitter.source === 'probe'
                    ? "{{ lang._('Target-check jitter') }}" : "{{ lang._('Jitter') }}");
                const methods = {
                    'http-probe-variation': "{{ lang._('HTTP probe variation') }}",
                    'tcp-connect-difference': "{{ lang._('TCP connection variation') }}",
                    'iperf3-udp': "{{ lang._('UDP jitter') }}",
                    'provider': "{{ lang._('Provider result') }}"
                };
                if (jitter.source === 'probe') {
                    detail = "{{ lang._('Pre-test probe; not provider-reported jitter') }}";
                } else if (jitter.source === 'result') {
                    detail = methods[result.jitterMethod] || detail;
                }
            }
            $('#' + kind + '-gauge-detail').text(detail);
        });
        const provider = result.providerLabel || speedtestProviderName(result.provider);
        $('#speedtest-run-summary').text(speedtestProviderTargetSummary(provider, result.servername)).show();
        $('#result_provider').text(provider);
        const target = speedtestTargetDetails({
            provider: result.provider, name: result.servername, id: result.serverid,
            location: result.location, country: result.country
        }, result.selection, result.serverDetails);
        speedtestDisplayDetails(
            $('#result_server'), target, '\u2014'
        );
        $('#result_packet_loss').text(
            result.packetLossMeasured && result.packetLoss !== null && result.packetLoss !== undefined
                ? Number(result.packetLoss).toFixed(2) + "% " +
                    (result.packetLossMethod ? "(" + result.packetLossMethod + ")" : "")
                : "{{ lang._('Not reported by this provider') }}"
        );
        const client = result.client || {};
        const route = speedtestRouteDetails(result.network && result.network.route) ||
            speedtestRouteDetails(result.selection && result.selection.route);
        speedtestDisplayDetails($('#result_route'), route, "{{ lang._('Route details unavailable') }}");
        speedtestSetOptionalField(
            '#server_location_label', '#server_location',
            speedtestServerLocation(result.serverDetails, {location: result.location, country: result.country})
        );
        const clientIp = speedtestDetailValue(client.ip, result.clientip);
        $('#client').text(clientIp || "\u2014");
        speedtestSetOptionalField(
            '#result_retransmission_label', '#result_retransmission',
            speedtestDownloadRetransmission(result.network)
        );
        speedtestSetOptionalField(
            '#result_upload_method_label', '#result_upload_method',
            speedtestUploadMeasurement(result.network)
        );
        speedtestSetOptionalField('#client_location_label', '#client_location', speedtestClientLocation(client));
        speedtestSetOptionalField('#client_network_label', '#client_network', speedtestClientNetwork(client, clientIp));
        speedtestSetOptionalField('#client_timezone_label', '#client_timezone', speedtestDetailValue(client.timezone));
        const resultBox = $('#result').empty();
        const share = speedtestShareUrl(result.link);
        $('#result_link_label').toggle(Boolean(share));
        resultBox.toggle(Boolean(share));
        if (share) {
            speedtestReference(share, share).appendTo(resultBox);
        }
        const selection = result.selection || {};
        $('#result_selection').text(speedtestSelectionLabel(selection));
        const hasEvidence = speedtestRenderSelectionEvidence(
            '#speedtest-run-evidence', selection, result.serverDetails
        );
        $('#speedtest-run-evidence-status').text("{{ lang._('No target checks were recorded.') }}");
        $('#speedtest-run-evidence-pending').toggle(speedtestRunHasTargetChecks && !hasEvidence);
        $('#speedtest-run-evidence-container').toggle(speedtestRunHasTargetChecks || hasEvidence);
        const warnings = speedtestWarningList(result.warnings);
        $('#result_warnings_row').toggle(Boolean(warnings));
        const warningBox = $('#result_warnings').empty().toggle(Boolean(warnings));
        if (warnings) {
            warningBox.append(warnings);
        }
        speedtestRenderRunActivity(result.samples || [], false);
        $('#speedtest-run-details,#speedtest-run-details-fields').show();
        speedtestRenderProgress({phase: 'complete', percent: 100, elapsed: elapsed});
    }

    function speedtestEnabledFlag(value) {
        return value === true || value === 1 || value === '1';
    }

    function speedtestSelectableServers() {
        return speedtestServers.filter(function(server) {
            if (!server || typeof server.provider !== 'string' ||
                !speedtestEnabledFlag(server.enabled) || !speedtestEnabledFlag(server.available)) {
                return false;
            }
            const provider = speedtestProviders.find(item => item.id === server.provider);
            return provider && speedtestEnabledFlag(provider.enabled) && speedtestEnabledFlag(provider.available);
        });
    }

    function speedtestSelectableSignature() {
        return speedtestSelectableServers().map(function(server) {
            return JSON.stringify([
                server.provider, server.uuid || '', server.serverId || server.id || '',
                server.host || '', server.baseUrl || ''
            ]);
        }).sort().join('|');
    }

    function speedtestCanRun(provider = 'auto', target = 'auto') {
        if (speedtestFactoryResetActive || speedtestFactoryResetNeedsReload ||
            speedtestRunRequestActive || speedtestProviderBusy.size || speedtestTargetMutations ||
            speedtestProviderLoadState !== 'ready' || speedtestServerLoadState !== 'ready') {
            return false;
        }
        return speedtestSelectableServers().some(function(server) {
            if (provider !== 'auto' && server.provider !== provider) {
                return false;
            }
            if (!target || target === 'auto' || target === '0') {
                return true;
            }
            return [server.uuid, server.serverId, server.id]
                .some(value => value !== null && value !== undefined && String(value) === String(target));
        });
    }

    function speedtestSelectedRun() {
        const selected = $('#speedtest-server').find('option:selected');
        const target = selected.val() || 'auto';
        const provider = $('#speedtest-provider').val() || 'auto';
        return {
            target: target,
            provider: target === 'auto' ? provider : (selected.attr('data-provider') || provider)
        };
    }

    function speedtestSyncRunControls() {
        const targets = speedtestSelectableServers();
        const selection = speedtestSelectedRun();
        const canRunAutomatic = speedtestCanRun();
        const canRunSpecific = speedtestCanRun(selection.provider, selection.target);
        if (speedtestProviderLoadState !== 'loading' && speedtestServerLoadState !== 'loading') {
            speedtestInitialReadinessPending = false;
        }
        $('#reportAct').prop('disabled', !canRunAutomatic);
        $('#reportSpecificAct').prop('disabled', !canRunSpecific);
        $('#reportAct_label').text(speedtestRunRequestActive
            ? "{{ lang._('Test running') }}"
            : "{{ lang._('Start speed test') }}");
        $('#reportAct_icon').attr('class', speedtestRunRequestActive ? 'fa fa-spinner fa-pulse' : 'fa fa-play');

        let message = '';
        let loading = false;
        if (!speedtestRunRequestActive) {
            if (speedtestProviderLoadState === 'error') {
                message = speedtestProviderLoadError;
            } else if (speedtestServerLoadState === 'error') {
                message = speedtestServerLoadError;
            } else if (speedtestRunFailure) {
                message = speedtestRunFailure;
            } else if (speedtestProviderBusy.size) {
                message = "{{ lang._('Updating provider settings...') }}";
                loading = true;
            } else if (speedtestTargetMutations) {
                message = "{{ lang._('Updating servers and endpoints...') }}";
                loading = true;
            } else if (speedtestProviderLoadState !== 'ready' || speedtestServerLoadState !== 'ready') {
                if (!speedtestInitialReadinessPending) {
                    message = "{{ lang._('Loading measurement providers and targets...') }}";
                    loading = true;
                }
            } else if (!targets.length) {
                const hasProvider = speedtestProviders.some(provider =>
                    speedtestEnabledFlag(provider.enabled) && speedtestEnabledFlag(provider.available)
                );
                const hasMlab = speedtestProviders.some(provider =>
                    provider.id === 'ndt7' && speedtestEnabledFlag(provider.enabled) &&
                    speedtestEnabledFlag(provider.available)
                );
                message = hasProvider
                    ? (hasMlab
                        ? "{{ lang._('No saved targets are selectable. Refresh the M-Lab catalog or check target inclusion in Settings > Servers & endpoints.') }}"
                        : "{{ lang._('No selectable servers or endpoints. Add or enable a target in Settings > Servers & endpoints.') }}")
                    : "{{ lang._('No enabled provider is available. Review providers and client setup in Settings > Providers.') }}";
            }
        }
        $('#speedtest-error')
            .removeClass('alert-info alert-warning alert-danger')
            .addClass(loading ? 'alert-info' : 'alert-danger')
            .attr('role', loading ? 'status' : 'alert')
            .text(message)
            .toggle(Boolean(message));
        const showSpecificHint = !speedtestRunRequestActive && !speedtestRunFailure &&
            speedtestProviderLoadState === 'ready' && speedtestServerLoadState === 'ready' &&
            !speedtestProviderBusy.size && !speedtestTargetMutations && targets.length > 0 && !canRunSpecific;
        $('#speedtest-specific-readiness').text(showSpecificHint
            ? (selection.target !== 'auto' && selection.target !== '0'
                ? "{{ lang._('The selected target is no longer selectable. Choose another target.') }}"
                : (selection.provider === 'ndt7'
                    ? "{{ lang._('No saved M-Lab targets are selectable. Refresh its catalog or check target inclusion.') }}"
                    : "{{ lang._('No selectable servers for this provider. Add or enable a target in Settings > Servers & endpoints.') }}"))
            : '').toggle(showSpecificHint);
    }

    function speedtestRun(provider, target) {
        if (!speedtestCanRun(provider, target)) {
            speedtestSyncRunControls();
            return;
        }
        speedtestRunFailure = '';
        speedtestRunRequestActive = true;
        speedtestRunSequence += 1;
        speedtestProgressRequest = false;
        speedtestSyncRunControls();
        speedtestPrepareRunDetails(provider, target);
        speedtestResetGauges("{{ lang._('Waiting') }}");
        speedtestRenderProgress({active: true, phase: 'preparing', percent: 0, provider: provider});
        const startedAt = performance.now();
        speedtestProgressTimer = setInterval(speedtestPollProgress, 500);
        ajaxCall(
            "/api/speedtest/service/run/" + encodeURIComponent(provider) + "/" + encodeURIComponent(target),
            {},
            function(result, status) {
                speedtestRunRequestActive = false;
                speedtestStopProgressPolling();
                const elapsed = (performance.now() - startedAt) / 1000;
                if (status !== 'success' || result?.error || !result?.provider) {
                    speedtestRunFailure = typeof result?.error === 'string' && result.error
                        ? result.error
                        : "{{ lang._('The measurement backend returned no result.') }}";
                    speedtestResetGauges("{{ lang._('No result') }}");
                    $('#speedtest-run-summary').hide();
                    $('#speedtest-run-details').prop('open', false).hide();
                    speedtestRenderProgress({phase: 'error', elapsed: elapsed});
                    speedtestSyncRunControls();
                    return;
                }
                speedtestRunFailure = '';
                speedtestSyncRunControls();
                speedtestRenderResult(result, elapsed);
                speedtestStatReload();
                speedtestLogReload();
                if ($('#speedtest-results-history').hasClass('active')) {
                    speedtestResultsReload();
                }
            }
        );
    }

    $(document).ready(function() {
        $("#{{allServerGrid['table_id']}}").UIBootgrid({
            search: '/api/speedtest/settings/search_server/',
            toggle: '/api/speedtest/settings/toggle_target/',
            options: {
                selection: false,
                multiSelect: false,
                formatters: {
                    providerState: speedtestCatalogProviderState,
                    catalogState: speedtestCatalogState
                },
                requestHandler: function(request) {
                    request.providerFilter = $('#speedtest-target-provider-filter').val() || 'all';
                    request.sourceFilter = $('#speedtest-target-source-filter').val() || 'all';
                    request.providerStateFilter =
                        $('#speedtest-target-provider-state-filter').val() || 'all';
                    request.stateFilter = $('#speedtest-target-state-filter').val() || 'all';
                    return request;
                }
            }
        });
        $("#{{serverGrid['table_id']}}").UIBootgrid({
            search: '/api/speedtest/settings/search_custom_server/',
            get: '/api/speedtest/settings/get_server/',
            set: '/api/speedtest/settings/set_server/',
            add: '/api/speedtest/settings/add_server/',
            del: '/api/speedtest/settings/del_server/',
            toggle: '/api/speedtest/settings/toggle_server/'
        });

        Object.values(speedtestIntegerGroups).forEach(speedtestInitIntegerFields);
        speedtestBindServerIntegerValidation();
        speedtestInitProviderUrlFields();
        const autosaveInitialized = speedtestInitAutosaveFields();
        speedtestSetSettingsFormsDisabled(true);
        speedtestShaperButtons();
        if (autosaveInitialized) {
            speedtestLoadSettingsForms();
        }

        speedtestReloadProviders();
        speedtestRefreshServers(true);
        speedtestStatReload();
        speedtestLogReload();
        speedtestAboutReload();
        window.addEventListener('beforeunload', speedtestAutosaveBeforeUnload);
    });

    $(function() {
        speedtestBindTargetMutations();
        $('[id="speedtest.selectionMode"]').on('change', speedtestUpdateSelectionPolicyNote);
        $('[id="speedtest.defaultProvider"]').on('change', speedtestSyncDefaultNetwork);
        $('#speedtest-target-filters select').change(function() {
            $("#{{allServerGrid['table_id']}}").bootgrid("reload");
        });
        $('#speedtest-target-clear-filters').click(function() {
            $('#speedtest-target-filters select').val('all');
            $("#{{allServerGrid['table_id']}}").bootgrid("reload");
        });
        $("#{{serverGrid['table_id']}}").on('loaded.rs.jquery.bootgrid', function() {
            $("#{{allServerGrid['table_id']}}").bootgrid("reload");
        });
        $('#speedtest-provider').change(function() {
            speedtestRunFailure = '';
            speedtestRenderServers();
        });
        $('#speedtest-server').change(function() {
            speedtestRunFailure = '';
            speedtestSyncRunControls();
        });
        $('#refreshServersAct').click(function() {
            speedtestRefreshServers(false);
        });
        $('#speedtest-factory-reset').click(speedtestFactoryReset);
        $('#speedtest-tabs a[data-toggle="tab"]').on('shown.bs.tab', function(event) {
            const target = $(event.target).attr('href');
            if (target === '#speedtest-settings') {
                $('#speedtest-settings-tabs li.active a').trigger('shown.bs.tab');
            } else if (target === '#speedtest-results-history') {
                speedtestStatReload();
                speedtestLogReload();
                speedtestResultsReload();
            }
        });
        $('#speedtest-settings-tabs a[data-toggle="tab"]').on('shown.bs.tab', function(event) {
            const target = $(event.target).attr('href');
            if (target === '#speedtest-settings-targets') {
                $("#{{allServerGrid['table_id']}}").bootgrid("reload");
                $("#{{serverGrid['table_id']}}").bootgrid("reload");
            } else if (target === '#speedtest-settings-about') {
                speedtestReloadProviders();
                speedtestAboutReload();
            } else if (target === '#speedtest-settings-shaping') {
                speedtestShaperMssReload();
                speedtestShaperHistoryReload();
            }
        });
        $('#speedtest-results-search').on('input', function() {
            speedtestResultsPage = 0;
            $('#speedtest-result-inspector').hide();
            speedtestRenderResults($(this).val());
        });
        $('#speedtest-results-provider').on('change', function() {
            speedtestResultsPage = 0;
            $('#speedtest-result-inspector').hide();
            speedtestRenderResults($('#speedtest-results-search').val());
        });
        $('#speedtest-results-columns input').on('change', function() {
            speedtestSetResultsColumn(this.value, this.checked);
        });
        $('#speedtest-results-previous').on('click', function() {
            speedtestResultsPage = Math.max(0, speedtestResultsPage - 1);
            $('#speedtest-result-inspector').hide();
            speedtestRenderResults($('#speedtest-results-search').val());
        });
        $('#speedtest-results-next').on('click', function() {
            speedtestResultsPage += 1;
            $('#speedtest-result-inspector').hide();
            speedtestRenderResults($('#speedtest-results-search').val());
        });
        $(document).on('click', '[data-speedtest-settings-provider]', function(event) {
            event.preventDefault();
            speedtestShowProviderSettings($(this).data('speedtest-settings-provider'));
        });
        $(document).on('click', '[data-speedtest-refresh-provider]', function() {
            speedtestRefreshServers(false, $(this).data('speedtest-refresh-provider'));
        });
        $('.speedtest-autosave-retry').click(function() {
            speedtestRetryAutosave($(this).data('group'));
        });
        $('.speedtest-provider-reset').click(function() {
            const button = $(this);
            const providerId = button.data('provider');
            speedtestResetProviderUrl(
                providerId, button.data('field'), speedtestProviderFeedback(providerId)
            );
        });

        $('[id="speedtest.shaper.enabled"]').change(speedtestShaperButtons);
        $('#createShaperAct').click(function() {
            if (!speedtestValidateIntegerFields(speedtestShaperFields, true, true)) {
                return;
            }
            stdDialogConfirm(
                "{{ lang._('Create traffic shaper') }}",
                "{{ lang._('Create the WAN download/upload pipes, queues, and rules on the selected interface where none exist? Rules created here exclude the firewall address so the Speedtest itself is not shaped.') }}",
                "{{ lang._('Yes') }}",
                "{{ lang._('Cancel') }}",
                function() {
                    speedtestShaperRun('createShaperAct', "/api/speedtest/shaper/create");
                }
            );
        });
        $('#applyShaperAct').click(function() {
            speedtestShaperRun('applyShaperAct', "/api/speedtest/shaper/apply");
        });
        $('#setMssAct').click(function() {
            stdDialogConfirm(
                "{{ lang._('Set MSS clamping') }}",
                "{{ lang._('Set the WAN interface MSS to its MTU and reload the firewall rules?') }}",
                "{{ lang._('Yes') }}",
                "{{ lang._('Cancel') }}",
                function() {
                    $('#setMssAct_progress').addClass("fa fa-spinner fa-pulse");
                    ajaxCall("/api/speedtest/shaper/setmss", {}, function(data, status) {
                        $('#setMssAct_progress').removeClass("fa fa-spinner fa-pulse");
                        speedtestShaperFeedback(data, status);
                        speedtestShaperMssReload();
                    });
                }
            );
        });
        $('#clearShaperHistoryAct').click(function() {
            stdDialogConfirm(
                "{{ lang._('Clear pipe update history') }}",
                "{{ lang._('Clear the saved list of traffic shaper updates?') }}",
                "{{ lang._('Yes') }}",
                "{{ lang._('Cancel') }}",
                function() {
                    $('#clearShaperHistoryAct_progress').addClass("fa fa-spinner fa-pulse");
                    ajaxCall("/api/speedtest/shaper/clearhistory", {}, function(data, status) {
                        $('#clearShaperHistoryAct_progress').removeClass("fa fa-spinner fa-pulse");
                        speedtestShaperFeedback(data, status);
                        speedtestShaperHistoryReload();
                    });
                }
            );
        });

        $('#reportAct').click(function() {
            speedtestRun('auto', 'auto');
        });

        $('#reportSpecificAct').click(function() {
            const selection = speedtestSelectedRun();
            $('#speedtest-tabs a[href="#speedtest-run"]').tab('show').trigger('focus');
            speedtestRun(selection.provider, selection.target);
        });

        $('#deletelogAct').click(speedtestClearHistory);

    });
</script>
