/* Make-up air and 3D printer displays for MMM-HomeAssistantDisplay
 *
 * Loaded by the module when its config has `makeupAir` or `printer` set to
 * true (or an options object). Home Assistant renders one short line per
 * display, "state|progress|screen text|html"; the drawing itself is built here once
 * and only gets a new `is-<state>` class and `--p` progress value, so its
 * animation is never restarted by a sensor update.
 */

// Defaults. Override with `makeupAir: { ... }` / `printer: { ... }`.
const MAKEUP_AIR = {
	label: "Make-up air",
	entity: "switch.make_up_air_socket_1",
	openState: "on"
};

const PRINTER = {
	label: "3D printer",
	hideWhenOff: false,
	// OctoPrint over MQTT
	status: "sensor.octoprint_print_status",
	progress: "sensor.octoprint_print_progress",
	timeLeft: "sensor.octoprint_print_time_left",
	file: "sensor.octoprint_print_file",
	nozzle: "sensor.octoprint_tool_0_temperature",
	nozzleTarget: "sensor.octoprint_tool_0_target",
	bed: "sensor.octoprint_bed_temperature",
	bedTarget: "sensor.octoprint_bed_target",
	// OctoPrint integration: "on" always counts as printing / as an error.
	printing: "binary_sensor.octoprint_printing",
	error: "binary_sensor.octoprint_printing_error",
	// OctoPrint integration, each used while its MQTT sensor is unavailable.
	// timeLeft and fallbackTimeLeft take a duration or a finish timestamp.
	fallbackStatus: "sensor.octoprint_current_state",
	fallbackProgress: "sensor.octoprint_job_percentage",
	fallbackTimeLeft: "sensor.octoprint_estimated_finish_time",
	fallbackFile: "sensor.octoprint_current_file",
	fallbackNozzle: "sensor.octoprint_actual_tool0_temp",
	fallbackNozzleTarget: "sensor.octoprint_target_tool0_temp",
	fallbackBed: "sensor.octoprint_actual_bed_temp",
	fallbackBedTarget: "sensor.octoprint_target_bed_temp"
};

/* ------------------------------------------------------------------ SVG -- */

function makeupAirSvg () {
	const puffs = (cls, x, y, r) => [1, 2, 3].map(() => `<g transform="translate(${x} ${y})"><circle class="${cls}" r="${r}" fill="url(#ma-puff)"/></g>`).join("");
	const slats = [0, 1, 2, 3].map((i) => `<g transform="translate(34 ${159.5 + i * 7.7})"><rect class="ma-slat" x="-11" y="-3.6" width="22" height="7.2" rx="1"/></g>`).join("");
	return `<svg viewBox="0 0 260 226" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs>
	<linearGradient id="ma-steel" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#808387"/><stop offset=".4" stop-color="#c9ccd0"/><stop offset="1" stop-color="#85888c"/></linearGradient>
	<radialGradient id="ma-puff"><stop offset="0" stop-color="#e8ecf0" stop-opacity=".6"/><stop offset="1" stop-color="#e8ecf0" stop-opacity="0"/></radialGradient>
</defs>
${puffs("ma-exhaust", 180, 34, 15)}
<path d="M34 86 V216 H238 V86" fill="none" stroke="#9a9da0" stroke-width="3.5"/>
<path d="M20 93 L136 34 L252 93" fill="none" stroke="#9a9da0" stroke-width="3.5" stroke-linejoin="round"/>
<rect x="166" y="42" width="28" height="57" fill="url(#ma-steel)"/>
<rect x="163" y="39" width="34" height="4" rx="1" fill="#b9bcc0"/>
<path d="M166 98 H194 L219 118 H141 Z" fill="url(#ma-steel)"/>
<rect x="140" y="118" width="80" height="6" rx="1" fill="#dcdee1"/>
${puffs("ma-steam", 171, 160, 11)}
<path d="M157 164 H185 L182 175 H160 Z" fill="#8b8e92"/><path d="M185 167 H198" stroke="#8b8e92" stroke-width="3" stroke-linecap="round"/>
<rect x="146" y="175" width="70" height="4" rx="1" fill="#d0d2d5"/>
<rect x="151" y="179" width="60" height="37" fill="url(#ma-steel)"/>
<rect x="158" y="189" width="46" height="20" rx="2" fill="#1c1f22"/>
<g class="ma-air" fill="none" stroke="#8cc8f5" stroke-width="3.2" stroke-linecap="round">
	<path class="ma-flow" d="M-2 171 H20"/>
	<path class="ma-flow" d="M50 171 C98 171 112 160 126 146 S140 131 156 130"/>
	<path d="M148 125 L157 130 L150 138" stroke-linejoin="round"/>
</g>
<rect x="20" y="153" width="28" height="36" rx="2.5" fill="#15181b" stroke="#b4b7bb" stroke-width="2"/>
${slats}
</svg>`;
}

function printerSvg () {
	const layers = `${[-5, -10, -15, -20, -25, -30].map((y) => `M-19 ${y} H19`).join(" ")} M-15.5 -35 H15.5`;
	const blades = [0, 60, 120, 180, 240, 300].map((a) => `<path d="M2 -3 C1 -8 4 -13 9 -11.5 C10 -7 7 -3 3 -1 Z" transform="rotate(${a}) scale(.8)"/>`).join("");
	return `<svg viewBox="6 17 138 117" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs>
	<linearGradient id="pr-steel" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#d5d8db"/><stop offset="1" stop-color="#85888c"/></linearGradient>
	<linearGradient id="pr-base" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8d9094"/><stop offset="1" stop-color="#56595d"/></linearGradient>
	<linearGradient id="pr-hot" x1="0" x2="0" y1="0" y2="1"><stop offset=".35" stop-color="#ff7a33" stop-opacity="0"/><stop offset="1" stop-color="#ff7a33"/></linearGradient>
	<radialGradient id="pr-halo"><stop offset="0" stop-color="#ffa45c" stop-opacity=".55"/><stop offset="1" stop-color="#ffa45c" stop-opacity="0"/></radialGradient>
	<linearGradient id="pr-edge" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#ffab6b" stop-opacity="0"/><stop offset=".25" stop-color="#ffab6b"/><stop offset=".75" stop-color="#ffab6b"/><stop offset="1" stop-color="#ffab6b" stop-opacity="0"/></linearGradient>
	<clipPath id="pr-done"><rect class="pr-reveal" x="-24" y="-40" width="48" height="40"/></clipPath>
</defs>
<path d="M22 114 V26 H126 V114" fill="none" stroke="#a6a9ad" stroke-width="5"/>
<rect x="19.5" y="23.5" width="109" height="6" rx="1" fill="#dcdee1"/>
<path d="M30 104 H118 L128 114 H20 Z" fill="url(#pr-steel)"/>
<rect class="pr-bed-heat" x="22" y="112.4" width="104" height="1.6" fill="url(#pr-edge)"/>
<g fill="none" stroke="#ffc9a3" stroke-width="1.3" stroke-linecap="round">${[48, 74, 100].map((x) => `<path class="pr-wave" d="M${x} 101 q-3 -3 0 -6 t0 -6 t0 -6"/>`).join("")}</g>
<g transform="translate(74 104)"><g clip-path="url(#pr-done)">
	<path d="M-19 0 V-30 L-12 -40 H12 L19 -30 V0 Z" fill="#86b3c4"/>
	<path d="${layers}" stroke="#4f7d8f" stroke-width="1"/>
	<path d="M-19 0 V-30 L-12 -40 H-7 L-13 -30 V0 Z" fill="#fff" opacity=".18"/>
</g></g>
<g class="pr-gantry">
	<path d="M24 80 H124" stroke="#b9bcc0" stroke-width="3"/>
	<g class="pr-head"><g transform="translate(74 80)">
		<rect x="-17" y="-8" width="34" height="14" rx="2" fill="#8d9094" stroke="#d5d8db" stroke-width="1"/>
		<path d="M-14.5 8.5 H14.5 M-14.5 11 H14.5 M-14.5 13.5 H14.5" stroke="#b9bcc0" stroke-width="1.3"/>
		<g transform="translate(0 1.5)">
			<rect x="-12" y="-12" width="24" height="24" rx="2.5" fill="#2b2e31" stroke="#c4c7ca" stroke-width="1.2"/>
			<circle r="10.4" fill="#101214"/>
			<g class="pr-fan" fill="#a6a9ad">${blades}<circle r="3.6" fill="#d5d8db"/></g>
		</g>
		<rect x="-11" y="14.5" width="22" height="4.5" rx=".8" fill="#b08a56"/>
		<path d="M-3.5 19 H3.5 L.9 22 H-.9 Z" fill="#d9b478"/>
		<g class="pr-nozzle-heat"><ellipse cy="19" rx="15" ry="7" fill="url(#pr-halo)"/><rect x="-11" y="14.5" width="22" height="4.5" rx=".8" fill="url(#pr-hot)"/><path d="M-3.5 19 H3.5 L.9 22 H-.9 Z" fill="#ff8a45"/></g>
		<circle class="pr-tip" cy="22" r="1.1" fill="#ffd2ad"/>
	</g></g>
</g>
<rect x="12" y="114" width="126" height="17" rx="3" fill="url(#pr-base)"/>
<circle class="pr-led" cx="22" cy="122.5" r="2.4"/>
<rect x="74" y="116" width="58" height="13" rx="2" fill="#0b151b" stroke="#3c4044" stroke-width=".8"/>
<text class="pr-lcd" x="103" y="126" text-anchor="middle" font-size="10" font-family="Helvetica Neue, Arial, sans-serif"></text>
</svg>`;
}

/* ------------------------------------------------------------- Drawing -- */

const HA_VISUALS = { makeupair: makeupAirSvg, printer: printerSvg };
let haVisualCount = 0;

// Ids are page-wide, so each drawing gets its own: otherwise every printer
// would be clipped to the first one's progress.
function haVisualSvg (kind) {
	const n = ++haVisualCount;
	return HA_VISUALS[kind]().replace(/(id="|url\(#)([\w-]+)/g, `$1$2-${n}`);
}

// "state|progress|screen|html" -> parts. `state` can be several words, such as
// "printing nozzle-hot bed-hot"; each becomes an is-<word> class.
function haVisualParse (render) {
	const [state, progress, lcd, ...html] = String(render).split("|");
	return {
		classes: (state.toLowerCase().match(/[a-z-]+/g) || ["unavailable"]).map((w) => `is-${w}`).join(" "),
		p: Math.min(1, Math.max(0, (parseFloat(progress) || 0) / 100)),
		// Text for the appliance's own screen, if it has one.
		lcd: (lcd || "").replace(/[<>&]/g, "").trim(),
		html: html.join("|").trim()
	};
}

function haVisualHtml (kind, render) {
	const v = haVisualParse(render);
	return `<div class="ha-visual ha-visual-${kind} ${v.classes}" style="--p: ${v.p}"><div class="ha-visual-art">${haVisualSvg(kind).replace("></text>", `>${v.lcd}</text>`)}</div><div class="ha-visual-info">${v.html}</div></div>`;
}

// Update a display that is already on screen without touching its drawing.
function haVisualUpdate (el, kind, render) {
	const root = el.querySelector(".ha-visual");
	if (!root) {
		el.innerHTML = haVisualHtml(kind, render);
		return;
	}
	const v = haVisualParse(render);
	const cls = `ha-visual ha-visual-${kind} ${v.classes}`;
	if (root.className !== cls) {
		root.className = cls;
	}
	root.style.setProperty("--p", v.p);
	const lcd = root.querySelector(".pr-lcd");
	if (lcd) {
		lcd.textContent = v.lcd;
	}
	root.querySelector(".ha-visual-info").innerHTML = v.html;
}

/* -------------------------------------------------------------- Jinja2 -- */

function makeupAirSection (options) {
	const c = { ...MAKEUP_AIR, ...(typeof options === "object" ? options : {}) };
	return {
		class: "ha-visual-section",
		visual: "makeupair",
		triggerEntities: [c.entity],
		displayTemplate: `
{%- set v = states('${c.entity}') | lower -%}
{%- set s = 'unavailable' if v in ['unknown', 'unavailable'] else ('open' if v == '${String(c.openState).toLowerCase()}' else 'closed') -%}
{{ s }}|0||<div class="ha-visual-label">${c.label}</div><div class="ha-visual-value">{{ 'No data' if s == 'unavailable' else s | title }}</div>`
	};
}

// OctoPrint states: Operational, Starting, Printing, Pausing, Paused,
// Resuming, Finishing, Cancelling, Error, Offline, "Offline after error"...
// Offline (including after an error) is what a switched-off printer reports.
function printerSection (options) {
	const c = { ...PRINTER, ...(typeof options === "object" ? options : {}) };
	const st = (id) => (id ? `states('${id}')` : "'unknown'");
	const unit = (id) => (id ? `state_attr('${id}', 'unit_of_measurement')` : "none");
	// Sets `<name>`: the temperature in °C (-1 when unknown), from the main
	// entity or its fallback. The two integrations can use different units.
	const temp = (name, id, fallback) => `
{%- set ${name} = -1 -%}
{%- if ${st(id)} | lower not in missing -%}{%- set ${name} = ${st(id)} | float(-1) -%}{%- set u = ${unit(id)} -%}
{%- else -%}{%- set ${name} = ${st(fallback)} | float(-1) -%}{%- set u = ${unit(fallback)} -%}{%- endif -%}
{%- if u == '°F' and ${name} != -1 -%}{%- set ${name} = (${name} - 32) * 5 / 9 -%}{%- endif -%}`;
	return {
		class: "ha-visual-section",
		visual: "printer",
		triggerEntities: Object.keys(PRINTER).filter((k) => !["label", "hideWhenOff"].includes(k)).map((k) => c[k]).filter(Boolean),
		refreshTimer: 60,
		displayTemplate: `
{%- set missing = ['unknown', 'unavailable', 'none', ''] -%}
{%- set main = ${st(c.status)} | lower not in missing -%}
{%- set rs = (${st(c.status)} if main else ${st(c.fallbackStatus)}) | lower | replace('_', ' ') | trim -%}
{%- if ${st(c.printing)} == 'on' and not ('print' in rs or 'paus' in rs) -%}{%- set rs = 'printing' -%}{%- endif -%}
{%- set pct_main = ${st(c.progress)} -%}
{%- set pct = (pct_main if pct_main | lower not in missing else ${st(c.fallbackProgress)}) | float(0) | round(0) | int -%}
{%- set tl_main = ${st(c.timeLeft)} -%}
{%- set use_tl = tl_main | lower not in missing -%}
{%- set tl = tl_main if use_tl else ${st(c.fallbackTimeLeft)} -%}
{%- set tu = ${unit(c.timeLeft)} if use_tl else ${unit(c.fallbackTimeLeft)} -%}
{%- if rs in missing -%}{%- set s = 'unavailable' -%}
{%- elif 'offline' in rs or rs in ['off', 'closed'] -%}{%- set s = 'off' -%}
{%- elif 'error' in rs or ${st(c.error)} == 'on' -%}{%- set s = 'error' -%}
{%- elif 'paus' in rs -%}{%- set s = 'paused' -%}
{%- elif 'print' in rs or 'start' in rs or 'resum' in rs or 'finishing' in rs or 'cancel' in rs -%}{%- set s = 'printing' -%}
{%- elif rs == 'operational' and pct >= 100 -%}{%- set s = 'finished' -%}
{%- else -%}{%- set s = 'ready' -%}
{%- endif -%}
${temp("nz", c.nozzle, c.fallbackNozzle)}${temp("nzt", c.nozzleTarget, c.fallbackNozzleTarget)}${temp("bd", c.bed, c.fallbackBed)}${temp("bdt", c.bedTarget, c.fallbackBedTarget)}
{#- Offline, the last temperatures are stale. -#}
{%- set live = s not in ['off', 'unavailable'] -%}
{%- set nz_hot = live and nz >= 50 -%}{%- set bd_hot = live and bd >= 40 -%}
{%- set nz_up = nzt > 0 and nz >= 0 and nz < nzt - 8 -%}{%- set bd_up = bdt > 0 and bd >= 0 and bd < bdt - 4 -%}
{#- Warming up: before a print really starts, or a manual preheat. -#}
{%- if (nz_up or bd_up) and (s in ['ready', 'finished'] or (s == 'printing' and pct < 3)) -%}{%- set s = 'heating' -%}{%- endif -%}
{%- set file_main = ${st(c.file)} -%}
{%- set file = file_main if file_main | lower not in missing else ${st(c.fallbackFile)} -%}
{%- set file = '' if file | lower in missing else (file.split('/') | last | replace('.gcode', '') | replace('_', ' ')) -%}
{%- set temps = [] -%}
{%- if live and nz >= 0 and (nz_hot or nzt > 0) -%}{%- set temps = temps + ['Nozzle ' ~ (nz | round(0) | int) ~ ('/' ~ (nzt | round(0) | int) if nz_up else '') ~ '°'] -%}{%- endif -%}
{%- if live and bd >= 0 and (bd_hot or bdt > 0) -%}{%- set temps = temps + ['Bed ' ~ (bd | round(0) | int) ~ ('/' ~ (bdt | round(0) | int) if bd_up else '') ~ '°'] -%}{%- endif -%}
{%- set lcd = ([(nz | round(0) | int) ~ '°'] if live and nz >= 0 else []) + ([(bd | round(0) | int) ~ '°'] if live and bd >= 0 else []) -%}
{%- set secs = 0 -%}
{%- if tl is match('^[0-9]{4}-[0-9]{2}-[0-9]{2}') -%}
	{%- set end_dt = as_datetime(tl) -%}
	{%- if end_dt -%}{%- set secs = (end_dt - now()).total_seconds() -%}{%- endif -%}
{%- else -%}{%- set secs = tl | float(0) * {'h': 3600, 'min': 60, 'd': 86400}.get(tu, 1) -%}
{%- endif -%}
{%- set mins = (secs / 60) | round(0, 'ceil') | int -%}
{%- set busy = s in ['printing', 'paused'] -%}
{%- if not (${c.hideWhenOff ? "true" : "false"} and s in ['off', 'unavailable']) -%}
{{ s }}{{ ' nozzle-hot' if nz_hot or nz_up else '' }}{{ ' bed-hot' if bd_hot or bd_up else '' }}|{{ 100 if s == 'finished' else (pct if busy else 0) }}|{{ lcd | join(' · ') }}|<div class="ha-visual-label">${c.label}</div>
{%- if busy -%}<div class="ha-visual-value">{{ pct }}%</div>
{%- if file -%}<div class="ha-visual-file">{{ file | e }}</div>{%- endif -%}
{%- if mins > 0 -%}<div class="ha-visual-sub">{{ (mins // 60) ~ 'h ' if mins >= 60 else '' }}{{ mins % 60 }}m remaining</div>{%- endif -%}
<div class="ha-visual-bar"><i></i></div><div class="ha-visual-note">{{ rs | capitalize }}{% if mins > 0 and s == 'printing' %} · done {{ as_local(now() + timedelta(minutes=mins)).strftime('%-I:%M %p') }}{% endif %}</div>
{%- else -%}<div class="ha-visual-value">{{ {'off': 'Off', 'heating': 'Heating', 'error': 'Error', 'finished': 'Finished', 'ready': 'Ready'}.get(s, 'No data') }}</div>
{%- if s == 'error' -%}<div class="ha-visual-sub">Check printer</div>{%- elif s == 'finished' -%}<div class="ha-visual-sub">{{ file | e or 'Print complete' }}</div>{%- endif -%}
{%- endif -%}
{%- if temps -%}<div class="ha-visual-note">{{ temps | join(' · ') }}</div>{%- endif -%}
{%- endif -%}`
	};
}

// Sections for one module entry's `makeupAir` and `printer` settings.
function haVisualSections (config) {
	return [
		config.makeupAir && makeupAirSection(config.makeupAir),
		config.printer && printerSection(config.printer)
	].filter(Boolean);
}

// For tests and laundry/debug.js.
if (typeof module !== "undefined" && module.exports) {
	module.exports = { haVisualSections, haVisualHtml, haVisualUpdate };
}
