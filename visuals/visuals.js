/* Make-up air, 3D printer and dishwasher displays for MMM-HomeAssistantDisplay
 *
 * Loaded by the module when its config has `makeupAir`, `printer` or
 * `dishwasher` set to true (or an options object). Home Assistant renders one short line per
 * display, "state|progress|screen text|html"; the drawing itself is built here once
 * and only gets a new `is-<state>` class and `--p` progress value, so its
 * animation is never restarted by a sensor update.
 */

// Defaults. Override with `makeupAir: { ... }` and so on.
const MAKEUP_AIR = {
	label: "Make-up air",
	entity: "switch.make_up_air_socket_1",
	openState: "on"
};

const PRINTER = {
	label: "3D printer",
	hideWhenOff: false,
	// OctoPrint over MQTT (HomeAssistant Discovery plugin).
	// timeLeft takes a duration or a finish timestamp.
	status: "sensor.octoprint_print_status",
	progress: "sensor.octoprint_print_progress",
	timeLeft: "sensor.octoprint_print_time_left",
	file: "sensor.octoprint_print_file",
	nozzle: "sensor.octoprint_tool_0_temperature",
	nozzleTarget: "sensor.octoprint_tool_0_target",
	bed: "sensor.octoprint_bed_temperature",
	bedTarget: "sensor.octoprint_bed_target"
};

const DISHWASHER = {
	label: "Dishwasher",
	hideWhenOff: false,
	// Midea AC LAN (HACS), with these sensors enabled under its Configure.
	// Home Assistant's built-in Midea integration has no dishwasher status.
	status: "sensor.kitchen_dishwasher_status",
	progress: "sensor.kitchen_dishwasher_progress",
	runState: "sensor.kitchen_dishwasher_run_state",
	mode: "sensor.kitchen_dishwasher_mode",
	// Program names as printed on the dishwasher. Others are tidied up from
	// the integration's own name: "eco_wash" shows as "Eco".
	modeNames: { strong_wash: "Heavy" },
	// Minutes, or a finish timestamp.
	timeRemaining: "sensor.kitchen_dishwasher_time_remaining_2",
	delayRemaining: "sensor.kitchen_dishwasher_delayed_start_remaining",
	errorCode: "sensor.kitchen_dishwasher_error_code",
	door: "binary_sensor.kitchen_dishwasher_door",
	rinseAid: "binary_sensor.kitchen_dishwasher_rinse_aid_shortage",
	// Shown in °F and °C during a cycle.
	temperature: "sensor.kitchen_dishwasher_temperature_2",
	// Watts of the dishwasher's circuit: shows when it heats, and decides
	// whether it is running only while `status` is unavailable. Above
	// runWatts: running. Up to idleWatts: off. In between (a pause in a cycle,
	// or the short pump-out an hour after it): no change.
	power: "sensor.dishwasher_outlets_power_minute_average",
	runWatts: 15,
	idleWatts: 2,
	heatWatts: 400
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

// Front view with a glass door, so the racks and spray arms show.
function dishwasherSvg () {
	const plates = [0, 1, 2, 3, 4, 5, 6].map((i) => `<ellipse cx="${40 + i * 11.5}" cy="103" rx="4.6" ry="13" fill="url(#dw-plate)" stroke="#8d9398" stroke-width=".6"/><ellipse cx="${41 + i * 11.5}" cy="103" rx="2.5" ry="8.5" fill="none" stroke="#9aa1a7" stroke-width=".6"/>`).join("");
	const glasses = [36, 50, 64].map((x) => `<path d="M${x} 68 L${x + 1.2} 52 H${x + 8.8} L${x + 10} 68 Z" fill="#bcd6e4" fill-opacity=".28" stroke="#c3d5df" stroke-width=".8"/>`).join("");
	const mugs = [80, 97].map((x) => `<path d="M${x} 68 V56 Q${x} 54 ${x + 2} 54 H${x + 9} Q${x + 11} 54 ${x + 11} 56 V68 Z" fill="url(#dw-plate)"/><path d="M${x + 11} 58 q4 0 4 3.5 t-4 3.5" fill="none" stroke="#b5babf" stroke-width="1.6"/>`).join("");
	const rack = (y, h) => `<path d="M30 ${y - h} V${y} H120 V${y - h} M30 ${y - h / 2} H120 ${[42, 54, 66, 78, 90, 102, 114].map((x) => `M${x - 3} ${y - h} V${y}`).join(" ")}" fill="none" stroke="#a6abb0" stroke-width="1" opacity=".8"/>`;
	const jets = (y, len) => [-34, -20, -7, 7, 20, 34].map((x) => `M${75 + x * .8} ${y} L${75 + x * 1.15} ${y - len}`).join(" ");
	const arm = (y) => `<g transform="translate(75 ${y})"><g class="dw-arm"><rect x="-35" y="-1.8" width="70" height="3.6" rx="1.8" fill="#c9cdd1"/></g><rect x="-4" y="-2.6" width="8" height="6" rx="1.5" fill="#83888d"/></g>`;
	const drops = [[40, 48], [58, 62], [79, 46], [96, 66], [111, 52]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path class="dw-drop" d="M0 -3 C1.8 0 1.8 2.4 0 2.6 C-1.8 2.4 -1.8 0 0 -3 Z" fill="#cfeaff"/></g>`).join("");
	const steam = [48, 75, 102].map((x) => `<g transform="translate(${x} 80)"><circle class="dw-steam" r="15" fill="url(#dw-puff)"/></g>`).join("");
	// Steam curls leaving the gap: a soft wide stroke with a brighter core.
	const curl = "M0 2 C-8 -7 8 -15 0 -24 S-8 -41 0 -50";
	const escape = [[36, 1], [55, 1.15], [75, .95], [95, 1.2], [114, 1]].map(([x, k]) => `<g transform="translate(${x} 47) scale(1 ${k})"><g class="dw-escape" fill="none" stroke="#f4f9fc" stroke-linecap="round"><path d="${curl}" stroke-width="7" opacity=".22"/><path d="${curl}" stroke-width="2.6" opacity=".7"/></g></g>`).join("");
	return `<svg viewBox="8 6 134 152" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs>
	<linearGradient id="dw-steel" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#777b80"/><stop offset=".35" stop-color="#c6c9cd"/><stop offset="1" stop-color="#7d8186"/></linearGradient>
	<linearGradient id="dw-tub" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#22292e"/><stop offset="1" stop-color="#12171a"/></linearGradient>
	<linearGradient id="dw-plate" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#e6e9ec"/><stop offset="1" stop-color="#a9aeb3"/></linearGradient>
	<radialGradient id="dw-lamp" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#bfe4ff" stop-opacity=".5"/><stop offset="1" stop-color="#bfe4ff" stop-opacity="0"/></radialGradient>
	<linearGradient id="dw-heat" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ff9a5c" stop-opacity="0"/><stop offset="1" stop-color="#ff9a5c" stop-opacity=".5"/></linearGradient>
	<radialGradient id="dw-puff"><stop offset="0" stop-color="#e8f2f8" stop-opacity=".4"/><stop offset="1" stop-color="#e8f2f8" stop-opacity="0"/></radialGradient>
	<clipPath id="dw-window"><rect x="25" y="42" width="100" height="94" rx="4"/></clipPath>
</defs>
<rect x="12" y="9" width="126" height="141" rx="4" fill="url(#dw-steel)"/>
<rect x="18" y="150" width="114" height="6" fill="#24272a"/>
<rect x="12" y="9" width="126" height="20" rx="4" fill="#2a2d31"/>
<circle class="dw-led" cx="103" cy="19" r="2.2"/>
<rect x="53" y="12" width="44" height="14" rx="2" fill="#0b151b" stroke="#3c4044" stroke-width=".8"/>
<text class="dw-lcd" x="75" y="23" text-anchor="middle" font-size="11" font-family="Helvetica Neue, Arial, sans-serif"></text>
<text x="18" y="22.2" font-size="9" fill="#e6e8ea" font-family="Helvetica Neue, Arial, sans-serif">Midea</text>
<path d="M110 19 H115 M119 19 H124 M128 19 H133" stroke="#7d8287" stroke-width="2" stroke-linecap="round"/>
<rect x="25" y="42" width="100" height="94" rx="4" fill="url(#dw-tub)"/>
<g clip-path="url(#dw-window)">
	<rect class="dw-light" x="25" y="42" width="100" height="94" fill="url(#dw-lamp)"/>
	<g class="dw-dishes">${glasses}${mugs}${rack(70, 9)}${plates}${rack(118, 13)}</g>
	${arm(77)}${arm(127)}
	<rect class="dw-heat" x="25" y="106" width="100" height="30" fill="url(#dw-heat)"/>
	<g class="dw-water" fill="none" stroke="#9bd3f7" stroke-linecap="round"><path class="dw-jet" d="${jets(74, 30)}" stroke-width="1.3"/><path class="dw-jet" d="${jets(124, 42)}" stroke-width="1.5"/></g>
	${steam}${drops}
</g>
<rect x="25" y="42" width="100" height="94" rx="4" fill="none" stroke="#4a4e53" stroke-width="2.5"/>
<g class="dw-shut"><path d="M32 46 H56 L38 132 H32 Z" fill="#fff" opacity=".05"/><rect x="30" y="33" width="90" height="4.6" rx="2.3" fill="#eceef0" stroke="#74787c" stroke-width=".7"/></g>
<g class="dw-open"><path d="M25 136 H125 L136 152 H14 Z" fill="url(#dw-steel)" stroke="#55595d" stroke-width="1"/><path d="M34 139 H116 L122 148 H28 Z" fill="#3a4046"/><rect x="14" y="152" width="122" height="4.5" rx="1.5" fill="#dcdee1"/></g>
<g class="dw-ajar"><rect class="dw-gap" x="26" y="41" width="98" height="14" fill="#d9f0ff"/><g class="dw-door"><path d="M19 54 H131 L125 137 H25 Z" fill="#dff1fb" fill-opacity=".1" stroke="#44484d" stroke-width="3" stroke-linejoin="round"/><path d="M28 59 H54 L40 132 H31 Z" fill="#fff" opacity=".07"/><rect x="17" y="50.5" width="116" height="5.5" rx="2.5" fill="#eceef0" stroke="#74787c" stroke-width=".7"/></g>${escape}</g>
<g class="dw-temp"><rect x="36" y="138" width="78" height="12" rx="2" fill="#0b151b" stroke="#3c4044" stroke-width=".8"/><text class="dw-temp-text" x="75" y="147.8" text-anchor="middle" font-size="10.5" font-family="Helvetica Neue, Arial, sans-serif"></text></g>
<g transform="translate(75 89) scale(1.12)"><g class="dw-done"><circle r="17" fill="#173326" fill-opacity=".92" stroke="#6fdc8c" stroke-opacity=".35"/><path d="M-8 0 L-2.5 6 L9 -6.5" fill="none" stroke="#6fdc8c" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/></g></g>
</svg>`;
}

/* ------------------------------------------------------------- Drawing -- */

const HA_VISUALS = { makeupair: makeupAirSvg, printer: printerSvg, dishwasher: dishwasherSvg };
let haVisualCount = 0;

// Ids are page-wide, so each drawing gets its own: otherwise every printer
// would be clipped to the first one's progress.
function haVisualSvg (kind) {
	const n = ++haVisualCount;
	return HA_VISUALS[kind]().replace(/(id="|url\(#)([\w-]+)/g, `$1$2-${n}`);
}

// "state|progress|screen|html" -> parts. The dishwasher's screen can be
// "screen~temperature", the latter for its bottom panel. `state` can be
// several words, such as "printing nozzle-hot bed-hot"; each becomes an
// is-<word> class.
function haVisualParse (render) {
	const [state, progress, screen, ...html] = String(render).split("|");
	const [lcd, temp] = (screen || "").replace(/[<>&]/g, "").split("~").map((t) => t.trim());
	return {
		classes: (state.toLowerCase().match(/[a-z-]+/g) || ["unavailable"]).map((w) => `is-${w}`).join(" "),
		p: Math.min(1, Math.max(0, (parseFloat(progress) || 0) / 100)),
		// Text for the appliance's own screen, if it has one.
		lcd,
		temp: temp || "",
		html: html.join("|").trim()
	};
}

function haVisualHtml (kind, render) {
	const v = haVisualParse(render);
	return `<div class="ha-visual ha-visual-${kind} ${v.classes}" style="--p: ${v.p}"><div class="ha-visual-art">${haVisualSvg(kind).replace("></text>", `>${v.lcd}</text>`).replace("></text>", `>${v.temp}</text>`)}</div><div class="ha-visual-info">${v.html}</div></div>`;
}

// A "hold" render means the reading is ambiguous: keep what is on screen.
function haVisualHolds (render) {
	return (/^[a-z -]*\bhold\b/).test(String(render));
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
	const lcd = root.querySelector("svg text");
	if (lcd) {
		lcd.textContent = v.lcd;
	}
	// Left as it was when it goes, to fade out with its text.
	const temp = root.querySelector(".dw-temp-text");
	if (temp && v.temp) {
		temp.textContent = v.temp;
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
	// Sets `<name>`: the temperature in °C, or -1 when unknown.
	const temp = (name, id) => `
{%- set ${name} = ${st(id)} | float(-1) -%}
{%- if ${unit(id)} == '°F' and ${name} != -1 -%}{%- set ${name} = (${name} - 32) * 5 / 9 -%}{%- endif -%}`;
	return {
		class: "ha-visual-section",
		visual: "printer",
		triggerEntities: Object.keys(PRINTER).filter((k) => !["label", "hideWhenOff"].includes(k)).map((k) => c[k]).filter(Boolean),
		refreshTimer: 60,
		displayTemplate: `
{%- set missing = ['unknown', 'unavailable', 'none', ''] -%}
{%- set rs = ${st(c.status)} | lower | replace('_', ' ') | trim -%}
{%- set pct = ${st(c.progress)} | float(0) | round(0) | int -%}
{%- set tl = ${st(c.timeLeft)} -%}
{%- set tu = ${unit(c.timeLeft)} -%}
{%- if rs in missing -%}{%- set s = 'unavailable' -%}
{%- elif 'offline' in rs or rs in ['off', 'closed'] -%}{%- set s = 'off' -%}
{%- elif 'error' in rs -%}{%- set s = 'error' -%}
{%- elif 'paus' in rs -%}{%- set s = 'paused' -%}
{%- elif 'print' in rs or 'start' in rs or 'resum' in rs or 'finishing' in rs or 'cancel' in rs -%}{%- set s = 'printing' -%}
{%- elif rs == 'operational' and pct >= 100 -%}{%- set s = 'finished' -%}
{%- else -%}{%- set s = 'ready' -%}
{%- endif -%}
${temp("nz", c.nozzle)}${temp("nzt", c.nozzleTarget)}${temp("bd", c.bed)}${temp("bdt", c.bedTarget)}
{#- Offline, the last temperatures are stale. -#}
{%- set live = s not in ['off', 'unavailable'] -%}
{%- set nz_hot = live and nz >= 50 -%}{%- set bd_hot = live and bd >= 40 -%}
{%- set nz_up = nzt > 0 and nz >= 0 and nz < nzt - 8 -%}{%- set bd_up = bdt > 0 and bd >= 0 and bd < bdt - 4 -%}
{#- Warming up: before a print really starts, or a manual preheat. -#}
{%- if (nz_up or bd_up) and (s in ['ready', 'finished'] or (s == 'printing' and pct < 3)) -%}{%- set s = 'heating' -%}{%- endif -%}
{%- set file = ${st(c.file)} -%}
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

// Midea AC LAN states. status: power_off, cancel, delay, running, error,
// soft_gear. progress: idle, pre_wash, wash, rinse, dry, complete.
function dishwasherSection (options) {
	const c = { ...DISHWASHER, ...(typeof options === "object" ? options : {}) };
	const st = (id) => (id ? `states('${id}')` : "'unknown'");
	const on = (id) => (id ? `is_state('${id}', 'on')` : "false");
	const changed = (id) => `as_timestamp(states['${id}'].last_changed, 0)`;
	return {
		class: "ha-visual-section ha-dishwasher-section",
		visual: "dishwasher",
		// Not temperature: it changes every few seconds. refreshTimer reads it.
		triggerEntities: ["status", "progress", "runState", "mode", "timeRemaining", "delayRemaining", "errorCode", "door", "rinseAid", "power"].map((k) => c[k]).filter(Boolean),
		refreshTimer: 60,
		// The module works out when the last cycle finished from this.
		run: c.progress ? { entity: c.progress, working: ["pre_wash", "wash", "rinse", "dry"], done: ["dry", "complete"] } : undefined,
		displayTemplate: `
{%- set missing = ['unknown', 'unavailable', 'none', ''] -%}
{%- set ended = run_end if run_end is defined else none -%}
{%- if ended and (now() - ended).total_seconds() >= 43200 -%}{%- set ended = none -%}{%- endif -%}
{%- set rs = ${st(c.status)} | lower -%}
{%- set stage = ${st(c.progress)} | lower -%}
{%- set w = ${st(c.power)} | float(0) -%}
{%- set door = ${on(c.door)} -%}
{%- set hold = false -%}
{%- if rs in missing -%}
	{%- set s = 'open' if door else ('running' if w > ${Number(c.idleWatts)} else 'off') -%}
	{%- set hold = s == 'running' and w <= ${Number(c.runWatts)} -%}
{%- elif rs == 'error' or ${st(c.errorCode)} | int(0) > 0 -%}{%- set s = 'error' -%}
{%- elif rs == 'power_off' -%}{%- set s = 'open' if door else 'off' -%}
{%- elif stage == 'complete' -%}{%- set s = 'finished' -%}
{#- It can open its own door to dry, so that is still drying. -#}
{%- elif rs == 'running' and stage == 'dry' -%}{%- set s = 'drying' -%}
{%- elif door -%}{%- set s = 'open' -%}
{%- elif rs == 'running' -%}{%- set s = 'paused' if ${st(c.runState)} | lower == 'pause' else 'running' -%}
{%- elif rs == 'delay' -%}{%- set s = 'delayed' -%}
{%- else -%}{%- set s = 'off' -%}
{%- endif -%}
{#- It opened its own door, and stays that way until the door is shut: open
    while drying, or since before the cycle ended (a 2 minute margin, in case
    it opens just as it ends) or before it switched off. -#}
{%- set auto = false -%}
{%- if door and s == 'drying' -%}{%- set auto = true -%}
${c.door && c.progress ? `{%- elif door and stage == 'complete' and s in ['finished', 'open'] -%}{%- set auto = ${changed(c.door)} <= ${changed(c.progress)} + 120 -%}` : ""}
${c.door && c.status ? `{%- elif door and rs == 'power_off' -%}{%- set auto = ${changed(c.door)} <= (as_timestamp(ended) + 120 if ended else ${changed(c.status)}) -%}` : ""}
{%- endif -%}
{%- set heat = s in ['running', 'drying'] and w >= ${Number(c.heatWatts)} -%}
{%- set tl = ${st(c.delayRemaining)} if s == 'delayed' else (${st(c.timeRemaining)} if s in ['running', 'drying', 'paused'] else '') -%}
{%- if tl is match('^[0-9]{4}-[0-9]{2}-[0-9]{2}') -%}
	{%- set end_dt = as_datetime(tl) -%}
	{%- set mins = ((end_dt - now()).total_seconds() / 60) | round(0, 'ceil') | int if end_dt else 0 -%}
{%- else -%}{%- set mins = tl | float(0) | round(0, 'ceil') | int -%}
{%- endif -%}
{%- set left = ((mins // 60) ~ 'h ' if mins >= 60 else '') ~ (mins % 60) ~ 'm' -%}
{%- set at = as_local(now() + timedelta(minutes=mins)).strftime('%-I:%M %p') -%}
{%- set mode = ${st(c.mode)} | lower -%}
{%- set names = ${JSON.stringify(c.modeNames || {})} -%}
{%- set mode = '' if mode in missing + ['neutral_gear', '0'] else names[mode] if mode in names else mode | replace('_wash', '') | replace('_', ' ') | capitalize -%}
{%- set t = ${st(c.temperature)} | float(-999) -%}
{%- set tc = t if ${c.temperature ? `state_attr('${c.temperature}', 'unit_of_measurement')` : "none"} == '°C' else (t - 32) * 5 / 9 -%}
{%- set temp = ((tc * 9 / 5 + 32) | round(0) | int) ~ '°F · ' ~ (tc | round(0) | int) ~ '°C' if t > -999 and s in ['running', 'drying', 'paused'] else '' -%}
{%- if not (${c.hideWhenOff ? "true" : "false"} and s == 'off') -%}
{{ s }}{{ ' heating' if heat else '' }}{{ ' temp' if temp else '' }}{{ ' open' if door and s != 'open' else '' }}{{ ' auto' if auto else '' }}{{ ' hold' if hold else '' }}|0|{{ 'Err' if s == 'error' else ('End' if s == 'finished' else ('%d:%02d' % (mins // 60, mins % 60) if mins > 0 else '')) }}{{ '~' ~ temp if temp else '' }}|<div class="ha-visual-label">${c.label}</div>
{%- if auto -%}{%- set title = 'Auto Open' -%}
{%- elif s == 'running' and rs not in missing -%}{%- set title = {'pre_wash': 'Pre-wash', 'wash': 'Washing', 'rinse': 'Rinsing'}.get(stage, 'Running') -%}
{%- else -%}{%- set title = {'open': 'Door open', 'delayed': 'Delayed'}.get(s, s | capitalize) -%}{%- endif -%}
<div class="ha-visual-value">{{ title }}</div>
{%- if auto and s == 'drying' -%}<div class="ha-visual-note">Drying</div>
{%- elif s in ['running', 'drying', 'paused'] and mode and rs not in missing -%}<div class="ha-visual-note">{{ mode | e }}</div>{%- endif -%}
{%- if mins > 0 and s == 'delayed' -%}<div class="ha-visual-sub">Starts {{ at }}</div>
{%- elif mins > 0 -%}<div class="ha-visual-sub">{{ left }} remaining</div>{%- if s != 'paused' -%}<div class="ha-visual-note">Done {{ at }}</div>{%- endif -%}
{%- elif s == 'finished' or auto -%}<div class="ha-visual-sub">Dishes ready</div>
{%- elif s == 'error' -%}<div class="ha-visual-sub">Check dishwasher</div>{%- endif -%}
{%- if ended and (s in ['finished', 'off'] or auto and s != 'drying') -%}
	{%- set ago = ((now() - ended).total_seconds() / 60) | int -%}
	{%- set ago = 'just now' if ago < 1 else ((ago ~ ' min') if ago < 60 else ((ago // 60) ~ ' h')) ~ ' ago' -%}
	{%- set ended_at = as_local(ended).strftime('%-I:%M %p') -%}
	{%- if s == 'off' -%}<div class="ha-visual-sub">Finished {{ ended_at }}</div><div class="ha-visual-note">{{ ago }}</div>
	{%- else -%}<div class="ha-visual-note">{{ ended_at }} · {{ ago }}</div>{%- endif -%}
{%- endif -%}
{%- if ${on(c.rinseAid)} -%}<div class="ha-visual-note">Rinse aid low</div>{%- endif -%}
{%- endif -%}`
	};
}

// Sections for one module entry's `makeupAir`, `printer` and `dishwasher`.
function haVisualSections (config) {
	return [
		config.makeupAir && makeupAirSection(config.makeupAir),
		config.printer && printerSection(config.printer),
		config.dishwasher && dishwasherSection(config.dishwasher)
	].filter(Boolean);
}

// For tests and laundry/debug.js.
if (typeof module !== "undefined" && module.exports) {
	module.exports = { haVisualSections, haVisualHtml, haVisualUpdate, haVisualHolds };
}
