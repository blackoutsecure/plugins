<?php

namespace OPNsense\HardwareHealth;

use OPNsense\Base\BaseModel;
use OPNsense\Base\Messages\Message;

class HardwareHealth extends BaseModel
{
    public function performValidation($validateFullModel = false)
    {
        $messages = parent::performValidation($validateFullModel);
        foreach ([
            ['cpu_warn', 'cpu_critical'],
            ['nvme_warn', 'nvme_critical'],
            ['flap_warn', 'flap_critical'],
        ] as [$warn, $critical]) {
            if ((int)(string)$this->general->$warn >= (int)(string)$this->general->$critical) {
                $messages->appendMessage(new Message(
                    gettext('The warning threshold must be lower than the critical threshold.'),
                    'general.' . $warn
                ));
            }
        }
        return $messages;
    }
}
