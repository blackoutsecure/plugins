<?php

namespace OPNsense\HardwareHealth\Api;

use OPNsense\Base\ApiControllerBase;
use OPNsense\Core\Backend;
use OPNsense\Core\Config;
use OPNsense\HardwareHealth\HardwareHealth;
use OPNsense\Routing\GatewayGroups;
use OPNsense\Routing\Gateways;

class StatusController extends ApiControllerBase
{
    private function presentationSettings(): array
    {
        $settings = new HardwareHealth();
        $interval = filter_var((string)($settings->general->page_refresh_interval ?? '30'), FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 15, 'max_range' => 3600],
        ]);
        return [
            'temperature_display_unit' => (string)$settings->general->temperature_display_unit === 'fahrenheit' ?
                'fahrenheit' : 'celsius',
            'page_refresh_interval_seconds' => (string)($settings->general->auto_refresh ?? '1') === '0' ?
                0 : ($interval === false ? 30 : $interval),
        ];
    }

    public function dashboardAction()
    {
        $result = json_decode((new Backend())->configdRun('hardware-health dashboard'), true);
        if (!is_array($result) || !isset($result['status'])) {
            return ['status' => 'collector_failed'];
        }
        if ($result['status'] === 'present') {
            $result['temperature_display_unit'] = $this->presentationSettings()['temperature_display_unit'];
        }
        return $result;
    }

    public function snapshotAction()
    {
        return $this->readSnapshot('hardware-health snapshot');
    }

    public function overviewAction()
    {
        return $this->readSnapshot('hardware-health overview');
    }

    public function capabilitiesAction()
    {
        $result = $this->readCollectorSnapshot('hardware-health overview');
        return [
            'sampled_at' => $result['meta']['sampled_at'] ?? null,
            'capabilities' => $result['capabilities'] ?? [],
            'errors' => $result['errors'] ?? [],
        ];
    }

    private function routingName($value): ?string
    {
        $name = is_scalar($value) ? (string)$value : '';
        return strlen($name) > 0 && strlen($name) <= 64 && !preg_match('/[\x00-\x1f\x7f]/', $name) ?
            $name : null;
    }

    private function routingContext(array $result): array
    {
        $defaults = [];
        foreach (($result['resources']['default_route_interfaces'] ?? []) as $name) {
            if (is_string($name) && preg_match('/^[A-Za-z0-9_.:-]{1,32}$/', $name)) {
                $defaults[$name] = true;
            }
        }

        $assignments = [];
        $descriptions = [];
        $config = Config::getInstance()->object();
        if (isset($config->interfaces)) {
            foreach ($config->interfaces->children() as $assignment => $item) {
                $interface = $this->routingName((string)($item->if ?? ''));
                $assignment = $this->routingName($assignment);
                if ($interface && $assignment) {
                    $assignments[$interface] = $assignment;
                    $descriptions[$interface] = $this->routingName(trim((string)($item->descr ?? '')));
                }
            }
        }

        $gateways = [];
        foreach ((new Gateways())->gatewaysIndexedByName() as $name => $gateway) {
            $name = $this->routingName($name);
            $interface = $this->routingName($gateway['if'] ?? '');
            if ($name && $interface) {
                $gateways[$name] = $interface;
            }
        }

        $memberships = [];
        foreach ((new GatewayGroups())->getGroupsConfig() as $group => $data) {
            $group = $this->routingName($group);
            foreach (($data['tiers'] ?? []) as $tier => $names) {
                if ($group && is_array($names) && is_numeric($tier)) {
                    foreach ($names as $name) {
                        $name = $this->routingName($name);
                        $interface = $gateways[$name] ?? null;
                        if ($interface && !isset($memberships[$interface][$group][$name])) {
                            $memberships[$interface][$group][$name] = (int)$tier;
                        }
                    }
                }
            }
        }

        $devices = [];
        foreach (($result['nic'] ?? []) as $nic) {
            $name = $this->routingName($nic['name'] ?? '');
            if ($name) {
                $devices[$name] = true;
            }
        }
        foreach (array_keys($assignments) as $interface) {
            if (isset($result['sources']['ifconfig:' . $interface])) {
                $devices[$interface] = true;
            }
        }
        foreach (array_unique(array_merge(array_keys($defaults), array_keys($memberships))) as $interface) {
            $devices[$interface] = true;
        }

        $interfaces = [];
        foreach (array_keys($devices) as $interface) {
            $gateway_context = [];
            $tiers = [];
            foreach (($memberships[$interface] ?? []) as $group => $names) {
                foreach ($names as $gateway => $tier) {
                    $gateway_context[] = [
                        'name' => $gateway,
                        'group' => $group,
                        'tier' => $tier,
                    ];
                    $tiers[] = $tier;
                }
            }
            $current = isset($defaults[$interface]);
            $minimum_tier = $tiers ? min($tiers) : null;
            $role = $current ? 'active_route' :
                ($minimum_tier !== null ?
                    ($minimum_tier > 1 ? 'backup_gateway' : 'available_gateway') :
                    (($assignments[$interface] ?? '') === 'lan' ? 'internal' : 'link'));
            $interfaces[] = [
                'interface' => $interface,
                'assignment' => $assignments[$interface] ?? null,
                'description' => $descriptions[$interface] ?? null,
                'current_default_route' => $current,
                'role' => $role,
                'gateways' => $gateway_context,
            ];
        }

        usort($interfaces, fn($left, $right) =>
            (!$left['current_default_route'] <=> !$right['current_default_route']) ?:
            strcmp($left['interface'], $right['interface']));

        return [
            'status' => $defaults || $interfaces ? 'present' : 'not_exposed',
            'default_route_interfaces' => array_keys($defaults),
            'interfaces' => $interfaces,
            'links' => [
                'gateway_status' => '/ui/routing/configuration',
                'gateway_groups' => '/ui/routing/gateway_groups',
                'gateway_log' => '/ui/diagnostics/log/core/gateways',
            ],
        ];
    }

    private function cpuIdentity($report): ?array
    {
        $environment = $report['environment'] ?? null;
        if (!is_array($report) || !in_array($environment, ['physical', 'virtual', 'container', 'unknown'], true)) {
            return null;
        }

        $model = $report['model'] ?? null;
        $vendor = $report['vendor'] ?? null;
        $source = $report['vendor_source'] ?? null;
        return [
            'model' => is_string($model) && strlen($model) <= 160 && !preg_match('/[\x00-\x1f\x7f]/', $model) ?
                $model : null,
            'vendor' => $source !== 'conflicting' && in_array($vendor, ['Intel', 'AMD'], true) ? $vendor : null,
            'vendor_source' => in_array($source, ['boot_identity', 'processor_model', 'conflicting'], true) ?
                $source : 'unknown',
            'environment' => $environment,
        ];
    }

    private function readCollectorSnapshot(string $action): array
    {
        $result = json_decode((new Backend())->configdRun($action), true);
        if (!is_array($result) || !is_array($result['meta'] ?? null) || !isset($result['summary'])) {
            return [
                'meta' => ['generated_at' => gmdate('c')],
                'summary' => ['status' => 'unknown', 'findings' => []],
                'cpu' => ['cores' => []], 'acpi' => [], 'thermal' => [], 'nvme' => [], 'nic' => [],
                'sfp' => [], 'board' => [], 'events' => [], 'timeline' => [],
                'sources' => ['collector' => 'collector_failed'],
                'errors' => [[
                    'source' => 'collector',
                    'code' => 'collector_failed',
                    'message' => 'Collector returned an invalid response.',
                    'severity' => 'error',
                ]],
            ];
        }
        return $result;
    }

    private function readSnapshot(string $action): array
    {
        $result = $this->readCollectorSnapshot($action);
        $cpuIdentity = $this->cpuIdentity($result['microcode'] ?? null);
        unset($result['microcode'], $result['cpu_identity']);
        if ($cpuIdentity !== null) {
            $result['cpu_identity'] = $cpuIdentity;
        }
        $result['meta'] = array_merge($result['meta'], $this->presentationSettings());
        $result['routing'] = $this->routingContext($result);
        return $result;
    }
}
