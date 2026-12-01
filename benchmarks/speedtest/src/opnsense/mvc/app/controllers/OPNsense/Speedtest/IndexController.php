<?php

/*
 * Copyright 2021 Miha Kralj
 *    All rights reserved.
 *
 *    Redistribution and use in source and binary forms, with or without
 *    modification, are permitted provided that the following conditions are met:
 *
 *    1. Redistributions of source code must retain the above copyright notice,
 *       this list of conditions and the following disclaimer.
 *
 *    2. Redistributions in binary form must reproduce the above copyright
 *       notice, this list of conditions and the following disclaimer in the
 *       documentation and/or other materials provided with the distribution.
 *
 *    THIS SOFTWARE IS PROVIDED ``AS IS'' AND ANY EXPRESS OR IMPLIED WARRANTIES,
 *    INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY
 *    AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE
 *    AUTHOR BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY,
 *    OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
 *    SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
 *    INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
 *    CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
 *    ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
 *    POSSIBILITY OF SUCH DAMAGE.
 *
 */
namespace OPNsense\Speedtest;

use OPNsense\Base\FieldTypes\ArrayField;
use OPNsense\Base\FieldTypes\IntegerField;

class IndexController extends \OPNsense\Base\IndexController
{
    public function indexAction()
    {
        $this->view->pick('OPNsense/Speedtest/index');
        $forms = [
            'behavior' => $this->getForm('general'),
            'schedule' => $this->getForm('schedule'),
            'shaper' => $this->getForm('shaper'),
            'server' => $this->getForm('dialogServer'),
        ];
        $this->view->generalForm = $forms['behavior'];
        $this->view->scheduleForm = $forms['schedule'];
        $this->view->shaperForm = $forms['shaper'];
        $this->view->serverForm = $forms['server'];

        $model = new Speedtest();
        $servers = $model->getNodeByReference('servers.server');
        if (!($servers instanceof ArrayField)) {
            throw new \RuntimeException('Missing server model for input validation');
        }
        $serverTemplate = $servers->getTemplateNode();
        $integerLimits = [];
        foreach ($forms as $group => $form) {
            $integerLimits[$group] = [];
            foreach ($form['sections'] as $section) {
                foreach ($section['children'] as $entry) {
                    $id = (string)($entry['id'] ?? '');
                    if (($entry['type'] ?? '') !== 'text') {
                        continue;
                    }
                    if (str_starts_with($id, 'speedtest.')) {
                        $field = $model->getNodeByReference(substr($id, strlen('speedtest.')));
                    } elseif (str_starts_with($id, 'server.')) {
                        $field = $serverTemplate->getChild(substr($id, strlen('server.')));
                    } else {
                        continue;
                    }
                    if ($field instanceof IntegerField) {
                        $integerLimits[$group][] = [
                            'id' => $id,
                            'min' => (int)$field->getMinimumValue(),
                            'max' => (int)$field->getMaximumValue(),
                            'required' => $field->isRequired(),
                        ];
                    }
                }
            }
        }
        $this->view->integerLimitsJson = json_encode(
            $integerLimits,
            JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR
        );
        $this->view->providerForms = [
            'cloudflare' => $this->getForm('providerCloudflare'),
            'librespeed' => $this->getForm('providerLibreSpeed'),
            'ookla' => $this->getForm('providerOokla'),
            'ndt7' => $this->getForm('providerNdt7'),
            'iperf3' => $this->getForm('providerIperf3'),
        ];
        $this->view->publicServerGrid = $this->getFormGrid('publicServer');
        $this->view->allServerGrid = $this->getFormGrid('allServer');
        $this->view->serverGrid = $this->getFormGrid('dialogServer');
    }
}
