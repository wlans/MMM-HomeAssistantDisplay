>[!WARNING] 
> I am no longer running Magic Mirror or maintaining this plugin. I am going to archive this repo.  I would recommend that you fork this repo and maintain your own of make it into something else if you want.

# Home Assistant Display Magic Mirror Module
## MMM-HomeAssistantDisplay

This is a module to display [Home Assistant](https://www.home-assistant.io/) information in the form of [Templates](https://www.home-assistant.io/docs/configuration/templating/) that are processed by Home Assistant ifself and then display the results on your Magic Mirror.

Templates allow you to output virtually any HTML you want to in the contents of the module.  It allows you to use the standard Jinja2 templating engine along with all of the Home Assistant custom template functions to be able to format the output of the module in whatever way you want to display it.

# Table of Contents
* [How to use](#how-to-use)
* [Features](#features)
* [Configuration Options](#configuration-options)
    * [Module Configuration Options](#module-configuration-options)
    * [Section Configuration Options](#section-configuration-options)
* [Examples](#examples)
    * [Simple Hiding](#simple-hiding)
    * [Media Info when Playing](#media-info-when-playing)
    * [Always Displayed with Complex Template](#always-displayed-with-complex-template)
    * [Programmatic Sections](#programmatic-sections)
* [License](#license)    

### Features:
* Template rendering directly in Home Assistant.
* Hiding or displaying module based on Home Assistant entity state or template render.
* Websocket connection to Home Assistant for fast response to state changes.
* Auto reconnect to Home Assistant when connection is lost.
* Custom CSS classes added to the module and every section.
* Targeted rerender of templates only on state change of watched entity.
* Material Design icons embedded in module to use with output.

### How to use
1. Clone this repo into your Magic Mirrors modules directory with the following command:
```bash
git clone https://github.com/wonderslug/MMM-HomeAssistantDisplay.git
```
.
2. Install all the npm modules with:
```bash
npm install
```
3. Update your Magic Mirror Configto setup a Module Instance.  See the configuration options and examples below.

### Configuration Options
#### Module Configuration Options
| Option | Description |
|---|---|
| title | Title to display at the top of the module. <br><br> **Default:** `Home Assistant` |
| host | The hostname or ip address of the Home Assistant instance. <br><br> **Default:** `REQUIRED hassio.local` |
| port | The port that Home Assistant is listening on. <br><br> **Default:** `8321` |
| useTLS | To use TLS (SSL) for the connections to Home Assistant. <br><br> **Default:** false |
| ignoreCert | Check the validity of the TLS (SSL) cert when using TLS. <br><br> **Default:** true |
| token | The long lived token. <br><br> **Default:** `REQUIRED` |
| useModuleTigger | Use a module trigger to determine if the module should be shown. <br><br> **Default:** false |
| moduleTriggerTemplate | The template to render when using the Module Trigger.  Must return **true** or **on** to display the module.|
| moduleTriggerEntities | The array of entities to watch for state changes to determine if the moduleTriggerTemplate should be re-rendered. |
| animationSpeed | The animation speed to use when updating the display of the module. <br><br>**Default:** 3000 |
| class | The CSS class to add to the module `<div>` to allow for easier CSS selection.  |
| sections | The array sections of the module will try to render templates for.  See the sections config. <br><br> **Default:** [] |

#### Section Configuration Options
| Option | Description |
|---|---|
| triggerEntities | The array of entities to watch for state changes to determine if this sections displayTemplate should be re-rendered. An entry of the form `device_class:<class>` (for example `device_class:battery` or `device_class:moisture`) matches every entity with that device class, so templates that loop over all such entities update without listing each one. |
| displayTemplate | The template to send to Home Assistant to render.  The results of the render will be displayed as the contents of this section in the module. |
| class | The CSS class name to add to the `<div>` surrounding this section of the module. This is a name you choose yourself, for example "HAValues". You can then style this section by adding a .HAvalues-section in custom.css. |
| refreshTimer | Set a refresh timeout in seconds to re-render this section's displayTemplate, regardless of whether or not an entity has changed states. |

#### Note

When working on your templates you can always check them in the [Home Assistant Template Editor](https://my.home-assistant.io/redirect/developer_template). 

[![Home Assistant Template Editor](https://my.home-assistant.io/badges/developer_template.svg)](https://my.home-assistant.io/redirect/developer_template)

### Examples

#### Simple Hiding

A Simple hiding module only displayed on Module Trigger:

This sets up a simple module that only displays the module when the binary_sensor.put_trash_out entity is set to **on**.  It will then display if the trash and/or the recycle icons need to be displayed based on the *displayTemplate*.

![Trash and Recycle](images/trash_and_recycle.png)

```javascript
{
    module: 'MMM-HomeAssistantDisplay',
    position: 'top_left',
    config: {
        host: "YOUR_HOME_ASSISTANT_HOST",
        token: "YOUR_HOME_ASSISTANT_TOKEN",
        port: 8123,
        useTLS: true,
        title: "To the Curb",				
        useModuleTigger: true,
        moduleTriggerTemplate: `{{ states.binary_sensor.put_trash_out.state == "on"}}`,
        moduleTriggerEntities: ["binary_sensor.put_trash_out"],
        class: "to-the-curb",
        sections: [{
            triggerEntities: [
                "binary_sensor.put_recycle_out",
                "binary_sensor.put_trash_out"
            ],
            displayTemplate: `
                {% if states.binary_sensor.put_trash_out.state == "on" %}<i class='mdi mdi-trash-can'></i>{% endif %}
                {% if states.binary_sensor.put_recycle_out.state == "on" %}<i class='mdi mdi-recycle'></i>{% endif %}
                `,
            class: "put-outs"
        }]
    },
},
```
#### Media Info when Playing

Showing playing media info only when actually playing:

This example pulls the info from a media player entity in Home Assistant.  It only shows the module when its playing and grabs the title and image url from the attributes of the media player.

![Media](images/now_playing.png)

```javascript
{
    module: 'MMM-HomeAssistantDisplay',
    position: 'top_right',
    config: {
        host: "YOUR_HOME_ASSISTANT_HOST",
        token: "YOUR_HOME_ASSISTANT_TOKEN",
        port: 8123,
        useTLS: true,
        title: "Playing in Master Bedroom",
        useModuleTigger: true,
        moduleTriggerTemplate: `{{ states.media_player.master_bedroom_echo_show.state == "playing"}}`,
        moduleTriggerEntities: [
            "media_player.master_bedroom_echo_show"
        ],
        class: "playing_in_master",
        sections: [
            {
                triggerEntities: [
                    "media_player.master_bedroom_echo_show"
                ],
                displayTemplate: `
                <div class="image"><img src="YOUR_HOME_ASSISTANT_BASE_URL{{ states.media_player.master_bedroom_echo_show.attributes.entity_picture_local }}" height="200"/></div>
                <div class="title">{{ states.media_player.master_bedroom_echo_show.attributes.media_title }}</div>
                `,
                class: "playing_info"
            }
        ]
    },
},
```

#### Simple example

![Media](images/simpleExample.png)

```javascript
{
        module: 'MMM-HomeAssistantDisplay',
        position: 'top_right',
        config: {
            host: "YOUR_HOME_ASSISTANT_HOST",
            token: "YOUR_HOME_ASSISTANT_TOKEN",
            port: 8123,
            useTLS: false,
                class: "HAvalues", 
                sections: [{
                    displayTemplate: `
                        <i class='mdi mdi-email'></i> Post: {{states('sensor.postleverans')}}<br>
                    `
                }]
         }
}
```


#### Always Displayed with Complex Template

Always displayed module with complex display template:

This example will show a complex template logic that is always displayed because it does not use the module trigger.

![Security](images/security_states.gif)

```javascript
{
    module: 'MMM-HomeAssistantDisplay',
    position: 'top_left',
    config: {
        host: "YOUR_HOME_ASSISTANT_HOST",
        token: "YOUR_HOME_ASSISTANT_TOKEN",
        port: 8123,
        useTLS: true,				
        title: "Security",
        class: "security",
        sections: [{
                triggerEntities: [
                    "alarm_control_panel.outside_perimeter"
                ],
                displayTemplate: `
                {%- if states.alarm_control_panel.outside_perimeter.state == "disarmed" -%}
                {%- set icon = "shield-check" -%}
                {%- set stateText = "Disarmed" -%}
                {%- elif states.alarm_control_panel.outside_perimeter.state == "armed_night" -%}
                {%- set icon = "shield-home" -%}
                {%- set stateText = "Armed" -%}
                {%- elif states.alarm_control_panel.outside_perimeter.state == "armed_away" -%}
                {%- set icon = "shield-lock" -%}
                {%- set stateText = "Armed" -%}
                {%- elif states.alarm_control_panel.outside_perimeter.state == "triggered" -%}
                {%- set icon = "bell-ring blink" -%}
                {%- set stateText = "Triggered" -%}
                {%- endif -%}
                <i class='mdi mdi-{{icon}}'></i> Perimeter - {{stateText}}
                `,
                class: "perimeter"
            },
        ]
    },
},
```        


#### Programmatic Sections

Programmatic setting of sections from long list for always displayed module:

This shows how you can use code to set the configuration for the module.  It takes a long list of entities to watch and sets each of them as a section of the module to display only when opened.

![Trash and Recycle](images/windows_open.png)

```javascript
// Top of config.js
let perimeterWindows = [
    {
        entity: "binary_sensor.front_office_window",
        name: "Front Office Window"
    },
    {
        entity: "binary_sensor.garage_window",
        name: "Garage Window"
    },
    {
        entity: "binary_sensor.dining_room_window",
        name: "Dining Room Window"
    },
    {
        entity: "binary_sensor.master_bedroom_left_window",
        name: "Master Left Window"
    },
    {
        entity: "binary_sensor.master_bedroom_center_window",
        name: "Master Center Window"
    },
    {
        entity: "binary_sensor.master_bedroom_right_window",
        name: "Master Right Window"
    },
    {
        entity: "binary_sensor.guest_room_window",
        name: "Guest Room Window"
    },
];
let perimeterWindowSections = [];
perimeterWindows.forEach((item, i) => {
    perimeterWindowSections.push({
        triggerEntities: [
            item.entity
        ],
        displayTemplate: `
        {% if states.${item.entity}.state == "on" %}<i class='mdi mdi-window-open'></i> ${item.name}{% endif %}
        `,
        class: "window"
    });
});
....
// The module entry
{       
    module: 'MMM-HomeAssistantDisplay',
    position: 'top_right',
    config: {
        host: "YOUR_HOME_ASSISTANT_HOST",
        token: "YOUR_HOME_ASSISTANT_TOKEN",
        port: 8123,
        useTLS: true,
        title: "Open Windows",
        useModuleTigger: false,
        class: "windows",
        sections: [
            ...perimeterWindowSections,
        ]
    },
},
```

#### Animated Laundry Appliances

Set `laundry: true` to show an animated LG top-load washer and GE dryer, drawn as inline SVG with CSS animations for each washer stage (detecting, filling, washing, soaking, rinsing, spinning, draining, paused, finished, error, off) and for the dryer (running / off). It reads the washer from Home Assistant's LG ThinQ and LG SmartThinQ Sensors integrations (see below) and the dryer from a power sensor. The module builds the sections and loads its own styles, so nothing else is needed.

```javascript
{
    module: "MMM-HomeAssistantDisplay",
    position: "top_left",
    config: {
        host: "YOUR_HOME_ASSISTANT_HOST",
        token: "YOUR_HOME_ASSISTANT_TOKEN",
        port: 8123,
        title: "Laundry Status",
        laundry: true
    }
},
```

The washer combines two integrations. Home Assistant's built-in [LG ThinQ integration](https://www.home-assistant.io/integrations/lg_thinq/), which LG updates in near real time, decides the stage and the countdown. [LG SmartThinQ Sensors](https://github.com/ollo69/ha-smartthinq-sensors), which polls LG every 300 seconds since v0.43.0, adds the program name and error message, and takes over the stage and time when LG ThinQ is unavailable. Its power and error sensors only decide the state in that case, so a stale value never overrides a live stage.

To change the entities or behaviour, pass an object instead of `true`. Every key is optional; leave an entity `""` to skip it:

```javascript
laundry: {
    hideWasherWhenOff: false,
    hideDryerWhenOff: false,
    dryerPowerThreshold: 0,   // dryer runs while whole watts > this
    dryerOffMinutes: 5,       // and shows as off once the power has been off this long
    dryerPauseMinutes: 10,    // power back within this long is the same load
    washer: {
        // LG ThinQ (live)
        runState: "sensor.basement_top_load_washer_current_status",
        remaining: "sensor.basement_top_load_washer_remaining_time_2",   // finish time, "H:MM" or minutes
        // LG ThinQ completion event, for when the stage stays on "spinning"
        notification: "event.basement_top_load_washer_notification",
        // SmartThinQ (fallback and details)
        fallbackRunState: "sensor.basement_top_load_washer_run_state",
        fallbackRemaining: "sensor.basement_top_load_washer_remaining_time",
        power: "sensor.basement_top_load_washer",
        course: "sensor.basement_top_load_washer_current_course",
        errorBinary: "binary_sensor.basement_top_load_washer_error_state",
        errorText: "sensor.basement_top_load_washer_error_message",
        eta: ""   // optional separate finish-time sensor
    },
    dryer: {
        power: "sensor.dryer_power_minute_average"
    }
}
```

The dryer only reports power, so the module works out its run from that: how long it has been going and when it started, then when it finished (for 12 hours). It reads the last 24 hours of the power sensor from Home Assistant's history, so this survives a mirror restart, but the sensor must not be excluded from the recorder. A power sensor may read 0 while the dryer tumbles with its heater off, so it shows as running until the power has been off for `dryerOffMinutes`; the finish time shown is still when the power went off. If the power returns within `dryerPauseMinutes`, it is the same load and keeps its start time.

With `laundry` set, the module shows only the washer and dryer: any `sections` in the same entry are ignored, so use a separate entry for other Home Assistant content. Open `laundry/preview.html` from a local web server to see every state with sample data.

If an appliance shows the wrong state, run `node laundry/debug.js` from the module folder. It reads your MagicMirror config and prints each laundry entity's state and unit and each laundry template's result from Home Assistant, without printing your token or host. Add `--watch` to keep it connected and print each laundry state change as it arrives, with the time since that entity's previous update. The LG SmartThinQ integration polls LG every 300 seconds by default, so washer stages can reach Home Assistant, and the mirror, up to 5 minutes late.

Sections now update in place: a section whose rendered template has not changed is left alone, and a changed one replaces only its own markup. This keeps CSS animations in other sections from restarting on every state change.

#### Animated Make-Up Air, 3D Printer and Dishwasher

Set `makeupAir: true`, `printer: true` and/or `dishwasher: true` to show an animated make-up air vent (open or closed) and an OctoPrint 3D printer (over MQTT, with the HomeAssistant Discovery plugin) whose part grows with the print progress. The nozzle and bed glow when hot, and the printer's screen shows their temperatures (nozzle, then bed) in °C. The dishwasher shows its stage (pre-wash, washing, rinsing, drying, finished), program, time left, door, and low rinse aid, with its temperature in °F and °C on the bottom panel during a cycle, orange while it heats. A door that opens during the drying stage is the dishwasher opening itself, shown as "Auto Open" with the door ajar and steam escaping. It stays "Auto Open" after the cycle ends, until the door is shut. For 12 hours after a cycle it also shows when it finished, even once the dishwasher is off.

Use them in their own entry, where two or more stand side by side with their text underneath, or add them to the `laundry` entry, where the dishwasher stands beside the washer and dryer with its text underneath. As with `laundry`, any `sections` in the same entry are ignored.

```javascript
{
    module: "MMM-HomeAssistantDisplay",
    position: "top_right",
    config: {
        host: "YOUR_HA_HOST",
        token: "YOUR_LONG_LIVED_TOKEN",
        title: "Home",
        makeupAir: true,
        printer: true,
        dishwasher: true
    }
}
```

Pass an object instead of `true` to change any of the defaults:

```javascript
makeupAir: {
    label: "Make-up air",
    entity: "switch.make_up_air_socket_1",
    openState: "on"
},
printer: {
    label: "3D printer",
    hideWhenOff: false,
    // OctoPrint over MQTT
    status: "sensor.octoprint_print_status",
    progress: "sensor.octoprint_print_progress",
    timeLeft: "sensor.octoprint_print_time_left",   // duration or finish timestamp
    file: "sensor.octoprint_print_file",
    nozzle: "sensor.octoprint_tool_0_temperature",
    nozzleTarget: "sensor.octoprint_tool_0_target",
    bed: "sensor.octoprint_bed_temperature",
    bedTarget: "sensor.octoprint_bed_target"
},
dishwasher: {
    label: "Dishwasher",
    hideWhenOff: false,
    // Midea AC LAN
    status: "sensor.kitchen_dishwasher_status",
    progress: "sensor.kitchen_dishwasher_progress",
    runState: "sensor.kitchen_dishwasher_run_state",
    mode: "sensor.kitchen_dishwasher_mode",
    modeNames: { strong_wash: "Heavy" },   // program names as on your machine
    timeRemaining: "sensor.kitchen_dishwasher_time_remaining_2",   // minutes or finish timestamp
    delayRemaining: "sensor.kitchen_dishwasher_delayed_start_remaining",
    errorCode: "sensor.kitchen_dishwasher_error_code",
    door: "binary_sensor.kitchen_dishwasher_door",
    rinseAid: "binary_sensor.kitchen_dishwasher_rinse_aid_shortage",
    temperature: "sensor.kitchen_dishwasher_temperature_2",   // "" to hide
    // Circuit power: heating, and running or off while status is unavailable
    power: "sensor.dishwasher_outlets_power_minute_average",
    runWatts: 15,      // running above this
    idleWatts: 2,      // off at or below this; in between, no change
    heatWatts: 400     // shown as heating from this
}
```

The dishwasher uses [Midea AC LAN](https://github.com/wuwentao/midea_ac_lan) from HACS, because Home Assistant's built-in Midea integration has no dishwasher status. Its sensors are off by default: turn them on under the integration's **Configure**. Without it, set `status: ""` to go by the power sensor alone.

#### Animated Energy Use

Set `energy: true` to show, like Home Assistant's Energy dashboard:

* the watts the house draws from the grid now and today's kWh, joined by moving dots that go faster with more watts. The grid's ring turns from green to yellow, orange and red as the house draws more, with a word beside it: normal, elevated, high or very high;
* the estimated bill, what has been spent so far, and how it compares with the last one (the grey tick on the bar). With `billStart`, also the billing period and about when the bill comes;
* kWh per day for the last week. Today's bar grows as it comes in; its dashed outline is where it ends at today's pace;
* the month's top circuits and their share, with a dot on those drawing power now.

```javascript
{
    module: "MMM-HomeAssistantDisplay",
    position: "top_left",
    config: {
        host: "YOUR_HA_HOST",
        token: "YOUR_LONG_LIVED_TOKEN",
        title: "",
        energy: true
    }
}
```

The kWh come from the grid source set in Home Assistant's Energy dashboard, read from its statistics about every 5 minutes. The estimate is the bill so far plus the last 6 days' average for the days left.

The price per kWh and the fixed monthly charge are in [`energy/rates.js`](energy/rates.js): United Illuminating's Rate R with UI's own supply, by the date they start, so last month keeps the prices it had. When UI changes them, add a block there as its first lines explain, then restart the mirror. For another utility or supplier, set `price` and `fixedCharge` instead. The price in use shows at the top right.

Bills are counted by calendar month unless `billStart` gives roughly the day of the month they start:

```javascript
energy: { billStart: 20 }
```

For a closer estimate, give the date a bill starts instead, `"2026-12-21"`, or a list of them, `["2026-11-19", "2026-12-21"]`. On a UI bill that is the "Next Meter Reading" date, which starts the next bill. Later starts are then estimated as the same working day of each month. The top circuits always count the calendar month, not the bill; the dates are shown above them.

As with `laundry`, any `sections` in the same entry are ignored. Pass an object instead of `true` to change any of the defaults:

```javascript
energy: {
    label: "Energy",
    power: "sensor.home_power_minute_average",   // whole house, watts now
    stat: null,          // kWh sensor; default: the Energy dashboard's grid source
    price: null,         // per kWh; default: energy/rates.js
    fixedCharge: null,   // per month; default: energy/rates.js
    billStart: null,     // day of the month, 20, or date(s); default: calendar months
    currency: "$",
    // Default: every Emporia Vue "<name>_energy_this_month" sensor except home
    // and balance, with "<name>_power_minute_average" for its watts now.
    circuits: null,      // or [{ name: "Dryer", energy: "sensor...", power: "sensor..." }]
    skipCircuits: [],    // leave some out, by entity id or name
    top: 5,
    liveWatts: 50,       // marked as on from this many watts
    levels: [2000, 4000, 7000]   // watts where the grid ring turns yellow, orange, red
}
```

### License
The MIT License (MIT)
=====================

Copyright © 2021 Brian Towles

Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation
files (the “Software”), to deal in the Software without
restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

**The software is provided “as is”, without warranty of any kind, express or implied, including but not limited to the warranties of merchantability, fitness for a particular purpose and noninfringement. In no event shall the authors or copyright holders be liable for any claim, damages or other liability, whether in an action of contract, tort or otherwise, arising from, out of or in connection with the software or the use or other dealings in the software.**

