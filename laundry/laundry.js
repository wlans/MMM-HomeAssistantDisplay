/* Laundry appliances for MMM-HomeAssistantDisplay
 *
 * Loaded by the module when its config has `laundry: true` (or an options
 * object). laundrySections(options) builds the module's sections; laundry.css
 * holds the animations.
 *
 * The drawings are built here, in the browser, once. Home Assistant only
 * renders a one-word state for them ("washing", "spinning", ...), which
 * becomes an `is-<state>` class on the drawing; CSS does the animating.
 * Changing the class never rebuilds the drawing, and the countdown and text
 * live in their own sections, so time updates never restart an animation.
 */

// Defaults. Override any of these with `laundry: { ... }` in the module config.
const LAUNDRY = {
	// Keep the appliances on screen when off. Set true to hide them instead.
	hideWasherWhenOff: false,
	hideDryerWhenOff: false,

	// The dryer counts as running while its power average, rounded down to
	// whole watts, is above this. 0 matches the old `| int <= 0` check.
	dryerPowerThreshold: 0,
	// The power sensor cannot see the dryer tumble while its heater is off,
	// which happens for up to 8 minutes at a time near the end of a load. So
	// it shows as off only after this many minutes without power,
	dryerOffMinutes: 5,
	// and if power returns within this many, it is still the same load.
	dryerPauseMinutes: 10,

	// Washer: two integrations combined. Home Assistant's built-in LG ThinQ
	// integration is updated by LG in near real time, so it decides the
	// stage and countdown. LG SmartThinQ Sensors (polled every 5 minutes)
	// adds the program name and error details, and takes over the stage and
	// time when LG ThinQ is unavailable. Leave any entity "" to skip it.
	washer: {
		// LG ThinQ: stage (running, rinsing, spinning, end, power_off, ...)
		runState: "sensor.basement_top_load_washer_current_status",
		// LG ThinQ: finish time (timestamp); "H:MM" or minutes also work.
		remaining: "sensor.basement_top_load_washer_remaining_time_2",
		// LG ThinQ: "washing_is_complete" event. The stage can stay on
		// "spinning" long after the wash has ended, so this ends it too.
		notification: "event.basement_top_load_washer_notification",
		// SmartThinQ: used when the two above are unknown or unavailable.
		fallbackRunState: "sensor.basement_top_load_washer_run_state",
		fallbackRemaining: "sensor.basement_top_load_washer_remaining_time",
		power: "sensor.basement_top_load_washer",
		// SmartThinQ: details LG ThinQ does not report.
		course: "sensor.basement_top_load_washer_current_course",
		errorBinary: "binary_sensor.basement_top_load_washer_error_state",
		errorText: "sensor.basement_top_load_washer_error_message",
		// Optional separate finish-time sensor.
		eta: ""
	},
	dryer: {
		power: "sensor.dryer_power_minute_average"
	}
};

/* ------------------------------------------------------------------ SVG -- */

// Brushed-silver cabinet shared by both appliances. `id` prefixes the
// gradient ids so two appliances on one page never collide.
function laundryCabinetSvg (id, brand) {
	return `
<rect x="5" y="6" width="110" height="146" rx="9" fill="url(#${id}-body)" stroke="#2e3134" stroke-width="1"/>
<rect x="6.5" y="7.5" width="107" height="3" rx="1.5" fill="#fff" opacity=".35"/>
<rect x="11" y="11" width="98" height="21" rx="4" fill="#15171a" stroke="#000" stroke-opacity=".6"/>
<rect x="12" y="12" width="96" height="6" rx="3" fill="#fff" opacity=".05"/>
<text x="18.5" y="25.3" font-family="Helvetica, Arial, sans-serif" font-size="9" fill="#c9ced4" letter-spacing=".4">${brand}</text>
<circle cx="48" cy="21.5" r="6.5" fill="url(#${id}-knob)" stroke="#2a2c2f" stroke-width=".6"/>
<path d="M48 16.4 V19" stroke="#6b6f74" stroke-width="1" stroke-linecap="round"/>
<path d="M9 120 H111" stroke="#6d7175" stroke-opacity=".55" stroke-width=".8"/>
<rect x="10" y="139" width="100" height="9" rx="3" fill="#7d8186" opacity=".45"/>`;
}

function laundryCabinetDefs (id) {
	return `
<linearGradient id="${id}-body" x1="0" x2="1" y1="0" y2="0">
	<stop offset="0" stop-color="#686c70"/><stop offset=".12" stop-color="#c4c7cb"/>
	<stop offset=".3" stop-color="#eff0f2"/><stop offset=".5" stop-color="#b2b5b9"/>
	<stop offset=".72" stop-color="#e2e4e7"/><stop offset=".9" stop-color="#9ea1a5"/>
	<stop offset="1" stop-color="#5f6266"/>
</linearGradient>
<radialGradient id="${id}-knob" cx=".38" cy=".35" r=".75">
	<stop offset="0" stop-color="#fbfbfc"/><stop offset=".6" stop-color="#b8bbbf"/><stop offset="1" stop-color="#7c7f84"/>
</radialGradient>
<linearGradient id="${id}-ring" x1="0" x2="1" y1="0" y2="1">
	<stop offset="0" stop-color="#f4f5f7"/><stop offset=".45" stop-color="#9da1a6"/>
	<stop offset=".7" stop-color="#e3e5e8"/><stop offset="1" stop-color="#75797e"/>
</linearGradient>`;
}

// Glass badges for Finished / Error, drawn around (0,0).
function laundryBadgesSvg (prefix) {
	return `
<g class="${prefix}-done laundry-badge">
	<circle r="17" fill="#173326" fill-opacity=".92" stroke="#6fdc8c" stroke-opacity=".35"/>
	<path d="M-8 0 L-2.5 6 L9 -6.5" fill="none" stroke="#6fdc8c" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
</g>
<g class="${prefix}-err laundry-badge">
	<circle r="17" fill="#3a1717" fill-opacity=".92" stroke="#f07070" stroke-opacity=".4"/>
	<path d="M0 -9 V3" stroke="#f07070" stroke-width="4" stroke-linecap="round"/>
	<circle cy="9" r="2.3" fill="#f07070"/>
</g>`;
}

// LG top-load washer seen from slightly above: the round glass lid reads as
// an ellipse. Everything inside the tub is drawn as a circle around (0,0)
// and squashed, so the drum spins correctly in perspective.
function laundryWasherSvg () {
	const id = "lw";
	let holes = "";
	for (let i = 0; i < 18; i++) {
		const a = (i * 20 * Math.PI) / 180;
		holes += `<circle cx="${(39 * Math.cos(a)).toFixed(1)}" cy="${(39 * Math.sin(a)).toFixed(1)}" r="1.3"/>`;
	}
	const wave = "M-66 0 q7.5 -3.2 15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 V60 H-66 Z";
	return `<svg class="laundry-svg" viewBox="0 0 120 156" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs>${laundryCabinetDefs(id)}
	<radialGradient id="${id}-drum" cx=".5" cy=".45" r=".6">
		<stop offset="0" stop-color="#3a4148"/><stop offset=".7" stop-color="#5b636b"/><stop offset="1" stop-color="#1c2025"/>
	</radialGradient>
	<radialGradient id="${id}-glass" cx=".5" cy=".5" r=".55">
		<stop offset=".6" stop-color="#0b1116" stop-opacity="0"/><stop offset="1" stop-color="#05080b" stop-opacity=".75"/>
	</radialGradient>
	<clipPath id="${id}-clip"><circle r="44"/></clipPath>
</defs>
<ellipse cx="60" cy="153.5" rx="52" ry="2.5" fill="#000" opacity=".55"/>
${laundryCabinetSvg(id, "LG")}
<circle class="${id}-led laundry-led" cx="58.5" cy="21.5" r="1.4"/>
<rect x="64" y="15" width="40" height="13" rx="2" fill="#07090b"/>
<rect x="9" y="37" width="102" height="78" rx="7" fill="#000" opacity=".08"/>
<ellipse cx="60" cy="75" rx="48" ry="34" fill="url(#${id}-ring)" stroke="#55595e" stroke-width=".8"/>
<ellipse cx="60" cy="75" rx="45" ry="31" fill="#0c0f12"/>
<g transform="translate(60 75) scale(1 .68)">
	<g clip-path="url(#${id}-clip)">
		<circle r="44" fill="url(#${id}-drum)"/>
		<g class="${id}-drum" fill="#1a1e22" opacity=".85">${holes}<circle r="31" fill="#262b31"/></g>
		<g class="${id}-water"><path class="${id}-wave" d="${wave}" fill="#5f9fd3" opacity=".55"/></g>
		<g class="${id}-clothes">
			<path d="M-27 -18 L-6 -30 L4 -12 L-10 2 L-29 -4 Z" fill="#c3cfdc"/>
			<path d="M4 -12 L-6 -30 L18 -28 L30 -10 L16 6 Z" fill="#6c8098"/>
			<path d="M16 6 L30 -10 L31 12 L15 26 L2 14 Z" fill="#8ea3bb"/>
			<path d="M-10 2 L4 -12 L16 6 L2 14 L-14 26 L-25 12 Z" fill="#d8dce1"/>
			<path d="M-29 -4 L-10 2 L-25 12 L-31 6 Z" fill="#9aaec4"/>
			<path d="M-14 26 L2 14 L15 26 L-2 32 Z" fill="#53667c"/>
			<circle r="6.5" fill="#383e45" stroke="#7c848d" stroke-width="1.2"/>
			<path d="M-4 0 H4 M0 -4 V4" stroke="#7c848d" stroke-width="1"/>
		</g>
		<g class="${id}-water ${id}-water-front"><path class="${id}-wave" d="${wave}" fill="#9fd0f2" opacity=".32"/></g>
		<g class="${id}-bubbles" fill="none" stroke="#d6ecff" stroke-width="1.2">
			<circle cx="-16" cy="14" r="3"/><circle cx="8" cy="20" r="2.2"/><circle cx="20" cy="8" r="3.4"/><circle cx="-4" cy="26" r="2"/>
		</g>
	</g>
</g>
<ellipse cx="60" cy="75" rx="45" ry="31" fill="url(#${id}-glass)"/>
<path d="M24 66 Q34 50 62 46" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2.6" stroke-linecap="round"/>
<path d="M82 99 Q95 92 99 80" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="2" stroke-linecap="round"/>
<g transform="translate(60 75)">${laundryBadgesSvg(id)}</g>
<rect x="47" y="106.5" width="26" height="4" rx="2" fill="#8a8e93" stroke="#55595e" stroke-width=".5"/>
</svg>`;
}

// GE front-load dryer with a round glass door.
function laundryDryerSvg () {
	const id = "ld";
	return `<svg class="laundry-svg" viewBox="0 0 120 156" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs>${laundryCabinetDefs(id)}
	<radialGradient id="${id}-drum" cx=".5" cy=".42" r=".6">
		<stop offset="0" stop-color="#3b4046"/><stop offset=".75" stop-color="#24282c"/><stop offset="1" stop-color="#101214"/>
	</radialGradient>
	<radialGradient id="${id}-glass" cx=".5" cy=".5" r=".5">
		<stop offset=".65" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/>
	</radialGradient>
	<clipPath id="${id}-clip"><circle r="33"/></clipPath>
</defs>
<ellipse cx="60" cy="153.5" rx="52" ry="2.5" fill="#000" opacity=".55"/>
${laundryCabinetSvg(id, "GE")}
<rect x="64" y="15" width="40" height="13" rx="2" fill="#07090b"/>
<circle class="${id}-led laundry-led" cx="97" cy="21.5" r="2.4"/>
<g transform="translate(60 88)">
	<circle r="41" fill="url(#${id}-ring)" stroke="#4f5357" stroke-width=".8"/>
	<circle r="36" fill="#0d0f11"/>
	<g clip-path="url(#${id}-clip)">
		<circle r="33" fill="url(#${id}-drum)"/>
		<g class="${id}-drum">
			<circle r="30.5" fill="none" stroke="#454b51" stroke-width="1.6" stroke-dasharray="2 4"/>
			<path d="M-3.5 -33 h7 l-1.5 9 h-4 Z" fill="#50565c"/>
			<path d="M-3.5 -33 h7 l-1.5 9 h-4 Z" fill="#50565c" transform="rotate(120)"/>
			<path d="M-3.5 -33 h7 l-1.5 9 h-4 Z" fill="#50565c" transform="rotate(240)"/>
		</g>
		<g class="${id}-clothes ${id}-c1">
			<path d="M-24 10 L-10 4 L-4 18 L-14 28 L-27 22 Z" fill="#c9a98a"/>
			<path d="M-4 18 L-10 4 L6 6 L10 22 L0 30 Z" fill="#cfd2d6"/>
		</g>
		<g class="${id}-clothes ${id}-c2">
			<path d="M6 6 L22 8 L27 20 L16 30 L10 22 Z" fill="#87a0b5"/>
			<path d="M-14 28 L0 30 L16 30 L4 34 L-10 34 Z" fill="#5c6f84"/>
		</g>
		<g class="${id}-heat" fill="none" stroke="#ffb27d" stroke-width="1.4" stroke-linecap="round">
			<path d="M-12 -4 q2.5 -3 0 -6 t0 -6"/><path d="M0 -2 q2.5 -3 0 -6 t0 -6"/><path d="M12 -4 q2.5 -3 0 -6 t0 -6"/>
		</g>
	</g>
	<circle r="33" fill="url(#${id}-glass)"/>
	<path d="M-24 -15 A27 27 0 0 1 4 -28" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2.6" stroke-linecap="round"/>
	<path d="M16 24 A27 27 0 0 0 25 12" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="2" stroke-linecap="round"/>
	<rect x="37.5" y="-8" width="4" height="16" rx="2" fill="#a9adb1" stroke="#55595e" stroke-width=".5"/>
</g>
</svg>`;
}

/* ------------------------------------------------------------ Drawings -- */

const LAUNDRY_ART = { washer: laundryWasherSvg, dryer: laundryDryerSvg };
const laundryArtCache = {};

function laundryArtClass (kind, state) {
	const safe = String(state).trim().toLowerCase().replace(/[^a-z-]/g, "") || "off";
	return `laundry-appliance laundry-${kind} is-${safe}`;
}

// Markup for an art section whose template rendered `state`.
function laundryArtHtml (kind, state) {
	if (!laundryArtCache[kind]) {
		laundryArtCache[kind] = LAUNDRY_ART[kind]();
	}
	return `<div class="${laundryArtClass(kind, state)}">${laundryArtCache[kind]}</div>`;
}

// Switch an art section that is already on screen to a new state, keeping
// the drawing (and any animation that still applies) in place.
function laundryArtUpdate (el, kind, state) {
	const appliance = el.querySelector(".laundry-appliance");
	if (appliance) {
		appliance.setAttribute("class", laundryArtClass(kind, state));
	} else {
		el.innerHTML = laundryArtHtml(kind, state);
	}
}

/* -------------------------------------------------------------- Jinja2 -- */

// Sets `s` (normalized state), `label`, `rs_raw`, `mins`, `eta_txt`,
// `course`, `err_msg`. Home Assistant's LG ThinQ integration reports the
// stage as an enum: initial, pause, running, detecting, firmware, power_off,
// reserved, end, rinsing, spinning, soaking, error; its remaining time is a
// finish timestamp, counted down here (the LCD section refreshes every
// minute). Also verified against ollo69/ha-smartthinq-sensors:
// run_state is the translated text ("Detecting", "Washing", "Rinsing",
// "Spinning", "Paused", "Finished", "Standby", "Delay Set", "Rinse Hold",
// "Cool Down", "Error", ...) or "-" when off; models with their own language
// pack can add stages such as soaking, filling or draining, and untranslated
// ones come through as raw enums like "@WM_STATE_SOAK_W". Remaining time is
// "H:MM". The error binary sensor is on/off.
function laundryWasherJinja (cfg) {
	const W = cfg.washer;
	// Entities left "" read as unknown, without asking Home Assistant.
	const st = (id) => (id ? `states('${id}')` : "'unknown'");
	return `
{%- set missing = ['unknown', 'unavailable', 'none', ''] -%}
{%- set rs_live = ${st(W.runState)} | string | trim -%}
{%- set live = rs_live | lower not in missing -%}
{%- set rs_raw = rs_live if live else (${st(W.fallbackRunState)} | string | trim) -%}
{%- set rs = rs_raw | lower | replace('_', ' ') | regex_replace('^@?(wm )?(state )?', '') | regex_replace(' w$', '') | trim -%}
{#- The polled power and error sensors can lag by minutes, so they only
    decide the state when the live stage is unavailable. -#}
{%- set pw = '' if live else (${st(W.power)} | lower | trim) -%}
{%- set benign = ['', '-', 'off', 'none', 'no error', 'no_error', 'noerror', 'error_noerror', 'error noerror', 'error_noerror_title', 'ok', 'false', '0', 'unknown', 'unavailable'] -%}
{%- set et_raw = ${st(W.errorText)} | string | trim -%}
{%- set et = et_raw | lower -%}
{%- set has_err = rs == 'error' or (not live and (${W.errorBinary ? `is_state('${W.errorBinary}', 'on')` : "false"} or et not in benign)) -%}
{%- set err_msg = et_raw if et not in benign and et not in ['on', 'problem', 'true', '1'] else '' -%}
{%- set off_words = ['', '-', 'none', 'off', 'power off', 'standby', 'initial', 'unknown', 'unavailable'] -%}
{%- if has_err -%}{%- set s = 'error' -%}
{%- elif rs in missing and pw in missing -%}{%- set s = 'unavailable' -%}
{%- elif 'pause' in rs or 'hold' in rs -%}{%- set s = 'paused' -%}
{%- elif rs in ['end', 'finished', 'complete', 'done'] or 'finish' in rs or 'complete' in rs -%}{%- set s = 'finished' -%}
{%- elif pw == 'off' or rs in off_words or 'power off' in rs or 'initial' in rs or 'delay' in rs or 'reserve' in rs -%}{%- set s = 'off' -%}
{%- elif 'detect' in rs or 'sensing' in rs -%}{%- set s = 'detecting' -%}
{%- elif 'fill' in rs or 'water supply' in rs -%}{%- set s = 'filling' -%}
{%- elif 'soak' in rs -%}{%- set s = 'soaking' -%}
{%- elif 'rins' in rs -%}{%- set s = 'rinsing' -%}
{%- elif 'spin' in rs or 'dehydrat' in rs -%}{%- set s = 'spinning' -%}
{%- elif 'drain' in rs -%}{%- set s = 'draining' -%}
{%- elif 'wash' in rs or 'running' in rs or 'refresh' in rs or 'steam' in rs or 'tumbl' in rs -%}{%- set s = 'washing' -%}
{%- else -%}{%- set s = 'other' -%}
{%- endif -%}
{%- set labels = {'detecting': 'Detecting', 'filling': 'Filling', 'washing': 'Washing', 'soaking': 'Soaking', 'rinsing': 'Rinsing', 'spinning': 'Spinning', 'draining': 'Draining', 'paused': 'Paused', 'finished': 'Finished', 'error': 'Error', 'off': 'Off', 'unavailable': 'Unavailable'} -%}
{%- set stage = (rs_raw if rs_raw[:1] != '@' else rs) | replace('_', ' ') | title -%}
{%- set label = labels.get(s, stage) -%}
{%- set active = s in ['detecting', 'filling', 'washing', 'soaking', 'rinsing', 'spinning', 'draining', 'paused', 'other'] -%}
{%- set rt_live = ${st(W.remaining)} | string | trim -%}
{%- set rt = rt_live if rt_live | lower not in missing else (${st(W.fallbackRemaining)} | string | trim) -%}
{%- set mins = 0 -%}
{%- set end_dt = none -%}
{%- if rt is match('^[0-9]{4}-[0-9]{2}-[0-9]{2}') -%}
	{%- set end_dt = as_datetime(rt) -%}
	{%- if end_dt -%}{%- set mins = [((end_dt - now()).total_seconds() / 60) | round(0, 'ceil') | int, 0] | max -%}{%- endif -%}
{%- elif rt is match('^[0-9]+:[0-9]{2}') -%}{%- set p = rt.split(':') -%}{%- set mins = (p[0] | int(0)) * 60 + (p[1] | int(0)) -%}
{%- elif rt is match('^[0-9]+(\\\\.[0-9]+)?$') -%}{%- set mins = rt | float(0) | round(0) | int -%}
{%- endif -%}
{#- LG can leave the stage on "spinning" after the wash ends. Finished means
    a completion event since the stage last changed, or 10 minutes past the
    finish time. -#}
{%- set overdue = false -%}
{%- set done_raw = ${st(W.notification)} if ${W.notification ? `state_attr('${W.notification}', 'event_type') == 'washing_is_complete'` : "false"} else '' -%}
{%- set done_dt = as_datetime(done_raw) if done_raw is match('^[0-9]{4}-[0-9]{2}-[0-9]{2}') else none -%}
{#- When it finished, for the text: also shown after the washer turns off. -#}
{%- set ended = done_dt if done_dt and (now() - done_dt).total_seconds() < 43200 else none -%}
{%- if live and active and s != 'paused' -%}
	{%- set since = ${W.runState ? `states['${W.runState}'].last_changed` : "now()"} -%}
	{%- set over = (now() - end_dt).total_seconds() if end_dt else -1 -%}
	{%- if (done_dt and done_dt >= since) or (over > 600 and (now() - since).total_seconds() > 600) -%}
		{%- set s = 'finished' -%}{%- set active = false -%}{%- set label = labels[s] -%}
		{%- if not (done_dt and done_dt >= since) -%}{%- set ended = end_dt -%}{%- endif -%}
	{%- else -%}{%- set overdue = over >= 0 -%}
	{%- endif -%}
{%- endif -%}
{%- set ended_txt = '' -%}
{%- if ended -%}
	{%- set ago = ((now() - ended).total_seconds() / 60) | int -%}
	{%- set ended_txt = as_local(ended).strftime('%-I:%M %p') ~ ' · ' ~ ('just now' if ago < 1 else ((ago ~ ' min') if ago < 60 else ((ago // 60) ~ ' h')) ~ ' ago') -%}
{%- endif -%}
{%- set eta_raw = ${st(W.eta)} | string | trim -%}
{%- set eta_txt = '' -%}
{%- if active -%}
	{%- if eta_raw is match('^[0-9]{4}-[0-9]{2}-[0-9]{2}') -%}
		{%- set eta_dt = as_datetime(eta_raw) -%}
		{%- if eta_dt -%}{%- set eta_txt = as_local(eta_dt).strftime('%-I:%M %p') -%}{%- endif -%}
	{%- elif eta_raw | lower not in ['unknown', 'unavailable', 'none', '-', ''] -%}{%- set eta_txt = eta_raw -%}
	{%- elif end_dt and mins > 0 -%}{%- set eta_txt = as_local(end_dt).strftime('%-I:%M %p') -%}
	{%- elif mins > 0 and s != 'paused' -%}{%- set eta_txt = as_local(now() + timedelta(minutes=mins)).strftime('%-I:%M %p') -%}
	{%- endif -%}
{%- endif -%}
{%- set course_raw = ${st(W.course)} | string | trim -%}
{%- set course = course_raw if course_raw | lower not in ['unknown', 'unavailable', 'none', '-', ''] else '' -%}
{%- set hidden = ${cfg.hideWasherWhenOff ? "true" : "false"} and s in ['off', 'unavailable'] -%}`;
}

// For the module, which works out when the dryer started and stopped.
function laundryDryerRun (cfg) {
	return { entity: cfg.dryer.power, threshold: Number(cfg.dryerPowerThreshold) || 0, pause: Number(cfg.dryerPauseMinutes) || 0 };
}

function laundryDryerJinja (cfg) {
	const D = cfg.dryer;
	return `
{%- set p = states('${D.power}') | string | lower | trim -%}
{%- if p in ['unknown', 'unavailable', 'none', ''] -%}{%- set s = 'unavailable' -%}
{%- elif p | float(0) | int > ${Number(cfg.dryerPowerThreshold) || 0} -%}{%- set s = 'running' -%}
{%- else -%}{%- set s = 'off' -%}
{%- endif -%}
{#- run_start and run_end come from the module (see laundryDryerRun), and are
    missing if Home Assistant has no history for the sensor. -#}
{%- set began = run_start if run_start is defined else none -%}
{%- set ended = run_end if run_end is defined else none -%}
{%- if ended and (now() - ended).total_seconds() >= 43200 -%}{%- set ended = none -%}{%- endif -%}
{#- Only the heater is off: still running. -#}
{%- if s == 'off' and ended and (now() - ended).total_seconds() < ${(Number(cfg.dryerOffMinutes) || 0) * 60} -%}
	{%- set s = 'running' -%}{%- set ended = none -%}
{%- endif -%}
{%- set hidden = ${cfg.hideDryerWhenOff ? "true" : "false"} and s != 'running' -%}`;
}

/* ------------------------------------------------------------ Sections -- */

// Defaults merged with one module entry's options; LAUNDRY itself is never
// changed, so two laundry entries can use different settings.
function laundryOptions (options) {
	const o = options && typeof options === "object" ? options : {};
	return {
		...LAUNDRY,
		...o,
		washer: { ...LAUNDRY.washer, ...(o.washer || {}) },
		dryer: { ...LAUNDRY.dryer, ...(o.dryer || {}) }
	};
}

function laundrySections (options) {
	const cfg = laundryOptions(options);
	const W = cfg.washer;
	const washerEntities = [W.runState, W.remaining, W.notification, W.fallbackRunState, W.fallbackRemaining, W.power, W.course, W.errorBinary, W.errorText, W.eta].filter(Boolean);
	const dryerEntities = [cfg.dryer.power];
	return [
		{
			// Drawing: the template renders only the state word; the module
			// draws the washer (see laundryArtHtml). Empty when hidden.
			class: "laundry-washer-art",
			laundryArt: "washer",
			triggerEntities: washerEntities,
			displayTemplate: `${laundryWasherJinja(cfg)}{{ '' if hidden else s }}`
		},
		{
			// The washer's own display window: countdown, End or Err.
			class: "laundry-washer-lcd",
			triggerEntities: washerEntities,
			// Re-render every minute so a finish-time countdown keeps moving.
			// (A refresh re-renders all sections; unchanged ones stay as is.)
			refreshTimer: 60,
			displayTemplate: `${laundryWasherJinja(cfg)}
{%- if not hidden -%}<div class="laundry-lcd-box">
{%- if s == 'error' -%}<span class="laundry-lcd is-error">Err</span>
{%- elif s == 'finished' -%}<span class="laundry-lcd">End</span>
{%- elif active and mins > 0 -%}<span class="laundry-lcd{{ ' is-paused' if s == 'paused' else '' }}">{{ '%d:%02d' % (mins // 60, mins % 60) }}</span>
{%- elif active -%}<span class="laundry-lcd">{{ '0:00' if overdue else '--:--' }}</span>
{%- endif -%}</div>{%- endif -%}`
		},
		{
			class: "laundry-washer-info",
			triggerEntities: washerEntities,
			displayTemplate: `${laundryWasherJinja(cfg)}
{%- if not hidden -%}<div class="laundry-info">
<div class="laundry-title{{ ' is-dim' if s in ['off', 'unavailable'] else '' }}">{{ 'Laundry ready' if s == 'finished' else label }}</div>
{%- if s == 'error' -%}<div class="laundry-sub is-error">{{ err_msg or 'Check washer' }}</div>
{%- elif s == 'finished' -%}<div class="laundry-sub">{{ course or 'Finished' }}</div>
	{%- if ended_txt -%}<div class="laundry-meta">{{ ended_txt }}</div>{%- endif -%}
{%- elif active -%}
	<div class="laundry-sub">{{ course }}{{ ' · ' ~ stage if s == 'other' and course else '' }}</div>
	{%- set bits = [] -%}
	{%- if mins > 0 -%}{%- set bits = bits + [(mins // 60 ~ ' h ' if mins >= 60 else '') ~ (mins % 60) ~ ' min left'] -%}{%- endif -%}
	{%- if overdue -%}{%- set bits = ['Finishing up'] -%}{%- endif -%}
	{%- if eta_txt -%}{%- set bits = bits + ['done ' ~ eta_txt] -%}{%- endif -%}
	{%- if bits -%}<div class="laundry-meta">{{ bits | join(' · ') }}</div>{%- endif -%}
{%- elif s == 'unavailable' -%}<div class="laundry-sub">No data</div>
{%- elif s == 'off' and ended_txt -%}<div class="laundry-sub">Finished {{ ended_txt.split(' · ')[0] }}</div><div class="laundry-sub">{{ ended_txt.split(' · ')[1] }}</div>
{%- else -%}<div class="laundry-sub">{{ stage if rs_raw not in ['-', '', 'unknown', 'unavailable'] and stage | lower not in ['off', 'power off', 'initial'] else 'Idle' }}</div>
{%- endif -%}
</div>{%- endif -%}`
		},
		{
			class: "laundry-dryer-art",
			run: laundryDryerRun(cfg),
			laundryArt: "dryer",
			triggerEntities: dryerEntities,
			displayTemplate: `${laundryDryerJinja(cfg)}{{ '' if hidden else s }}`
		},
		{
			// No countdown or percentage: the dryer only reports power. The
			// module works out when it started and stopped from that.
			run: laundryDryerRun(cfg),
			class: "laundry-dryer-info",
			triggerEntities: dryerEntities,
			displayTemplate: `${laundryDryerJinja(cfg)}
{%- if not hidden -%}<div class="laundry-info">
{%- if s == 'running' -%}<div class="laundry-title">Drying</div>
	{%- if began and not ended -%}
	{%- set ran = ((now() - began).total_seconds() / 60) | int -%}
<div class="laundry-sub">{{ (ran // 60 ~ ' h ' if ran >= 60 else '') ~ (ran % 60) }} min so far</div><div class="laundry-meta">started {{ as_local(began).strftime('%-I:%M %p') }}</div>
	{%- else -%}<div class="laundry-sub">Running</div>{%- endif -%}
{%- elif s == 'off' and ended -%}
	{%- set ago = ((now() - ended).total_seconds() / 60) | int -%}
<div class="laundry-title is-dim">Off</div><div class="laundry-sub">Finished {{ as_local(ended).strftime('%-I:%M %p') }}</div><div class="laundry-sub">{{ 'just now' if ago < 1 else ((ago ~ ' min') if ago < 60 else ((ago // 60) ~ ' h')) ~ ' ago' }}</div>
{%- else -%}<div class="laundry-title is-dim">Off</div><div class="laundry-sub">Idle</div>
{%- endif -%}</div>{%- endif -%}`
		}
	];
}

// Also loadable with require() (tests, or older configs that imported it).
if (typeof module !== "undefined" && module.exports) {
	module.exports = { LAUNDRY, laundrySections, laundryWasherSvg, laundryDryerSvg, laundryArtHtml, laundryArtUpdate };
}
