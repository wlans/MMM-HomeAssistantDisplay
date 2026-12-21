/* Energy display for MMM-HomeAssistantDisplay
 *
 * Loaded by the module when its config has `energy` set to true (or an options
 * object). Shows, like Home Assistant's Energy dashboard:
 *
 *   - grid -> home flow: watts now, kWh today, dots faster with more watts;
 *   - this bill's estimate, spent so far, and the last one's, by calendar month
 *     or, with `billStart`, by the utility's billing period;
 *   - kWh per day for the last week, today's bar growing as it comes in;
 *   - the month's top circuits ("energy hogs"), marked while drawing power.
 *
 * The numbers come from helpers/EnergyStats.js, which reads the statistics of
 * the Energy dashboard over the websocket and sets `energy` for the template.
 * The template returns it as "energy|<json>"; the drawing is built here once, then only
 * its numbers and sizes change, so its animations never restart.
 */

// Defaults. Override with `energy: { ... }`.
const ENERGY = {
	label: "Energy",
	// Watts of the whole house, now.
	power: "sensor.home_power_minute_average",
	// kWh statistic. Default: the grid set in Home Assistant's Energy dashboard.
	stat: null,
	// Price per kWh and fixed charge per month. Default: energy/rates.js.
	price: null,
	fixedCharge: null,
	// Roughly the day of the month bills start, e.g. 20; or the date one
	// starts, "2026-12-21", or a list. Default: calendar months.
	billStart: null,
	// Currency symbol before amounts.
	currency: "$",
	// Circuits: [{ name, energy, power }], energy a kWh-this-month sensor.
	// Default: every Emporia Vue "<name>_energy_this_month" sensor except
	// home and balance. skipCircuits leaves some out, by entity or name.
	circuits: null,
	skipCircuits: [],
	top: 5,
	// A circuit drawing at least this many watts is marked as on.
	liveWatts: 50,
	// The grid ring is green, then yellow, orange and red from these watts.
	levels: [2000, 4000, 7000]
};

// What the grid ring's colors mean, shown beside "Grid".
const ENERGY_LEVELS = ["normal", "elevated", "high", "very high"];

const ENERGY_FLOW_PATH = 226; // px between the two rings

function energySection (options) {
	const c = { ...ENERGY, ...(typeof options === "object" ? options : {}) };
	return {
		class: "ha-energy-section",
		energyDisplay: true,
		label: c.label,
		currency: c.currency,
		levels: c.levels,
		// Sent to node_helper, which reads the statistics.
		energy: {
			stat: c.stat, price: c.price, fixedCharge: c.fixedCharge, billStart: c.billStart, power: c.power, circuits: c.circuits, skipCircuits: c.skipCircuits, top: c.top, liveWatts: c.liveWatts
		},
		triggerEntities: [c.power].filter(Boolean),
		refreshTimer: 60,
		// "energy|<json>": the REST client would parse bare JSON into an object,
		// which the module takes for a template error.
		displayTemplate: "{{ 'energy|' ~ (energy | tojson) if energy is defined else '' }}"
	};
}

/* ------------------------------------------------------------- numbers -- */

function energyParse (render) {
	try {
		const d = JSON.parse(String(render).replace(/^energy\|/, ""));
		return d && Array.isArray(d.week) ? d : null;
	} catch (e) {
		return null;
	}
}

// Everything the drawing shows, from the numbers Home Assistant sent.
function energyModel (d, currency, levels = ENERGY.levels) {
	const full = d.week.filter((v) => v[1] !== null).map((v) => v[1]);
	const avg = full.length ? full.reduce((a, b) => a + b, 0) / full.length : d.today / Math.max(d.dayFrac, 0.05);
	// Rest of the bill at last week's daily average.
	const daysLeft = d.daysInMonth - d.day + Math.max(0, 1 - d.dayFrac);
	const estKwh = d.month + avg * daysLeft;
	// Bills include the whole fixed charge. Without a price: kWh.
	const priced = d.price > 0;
	const bill = (kwh) => (priced ? kwh * d.price + (d.fixed || 0) : kwh);
	const amount = (v) => (priced ? `${currency}${Math.round(v).toLocaleString()}` : `${Math.round(v).toLocaleString()} kWh`);
	const est = bill(estKwh);
	const sofar = bill(d.month);
	const last = !d.last ? null : (priced ? d.last * (d.lastPrice || d.price) + (d.lastFixed || 0) : d.last);
	const pace = d.dayFrac >= 0.2 ? d.today / d.dayFrac : avg;
	const max = Math.max(1, ...full, d.today, pace) * 1.05;
	let trend = null;
	if (d.last) {
		const diff = est - last;
		trend = { up: diff >= 0, text: `${diff >= 0 ? "▲" : "▼"} ${amount(Math.abs(diff))} vs ${d.bill ? "last bill" : d.lastName.slice(0, 3)}` };
	}
	return {
		watts: d.w,
		// 0 (green) to 3 (red); null without a reading.
		level: d.w === null ? null : levels.filter((l) => d.w >= l).length,
		// More watts, faster dots: 9 s across at idle down to 4 s from 5 kW.
		// Whole seconds, as the dots jump a little when it changes.
		dur: Math.round(Math.max(4, 9 - (d.w || 0) / 1000)),
		today: d.today,
		rate: priced ? `${currency}${d.price.toFixed(3)}/kWh` : "",
		est: amount(est),
		estLabel: d.bill ? "est. bill" : `est. ${d.monthName.slice(0, 3)} bill`,
		period: d.bill ? `${d.bill.from} – ${d.bill.to}` : "",
		billed: d.bill ? `bill ~${d.bill.billed}` : "",
		sofar: amount(sofar),
		spent: est > 0 ? sofar / est : 0,
		lastTick: last && est > 0 ? Math.min(1, last / est) : null,
		lastText: d.last ? `${d.bill ? "Last bill" : d.lastName}: ${amount(last)}` : "",
		trend,
		bars: d.week.map(([label, v]) => ({ label: label.charAt(0), v })).concat([{ label: "Today", v: d.today, today: true }]),
		pace,
		avg,
		max,
		topPeriod: d.topPeriod || "",
		hogs: (d.top || []).map(([name, kwh, w]) => ({
			name,
			kwh,
			pct: d.calendarMonth > 0 ? Math.round(kwh / d.calendarMonth * 100) : 0,
			width: d.top[0][1] > 0 ? kwh / d.top[0][1] : 0,
			live: w !== null && w >= d.liveWatts
		}))
	};
}

/* ------------------------------------------------------------- drawing -- */

const energyEsc = (s) => String(s).replace(/[<>&"]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[ch]));

function energyFlowSvg () {
	const R = 27;
	const gx = 40;
	const hx = gx + 2 * R + ENERGY_FLOW_PATH;
	const cy = 34;
	// Material Design Icons transmission-tower and home, as Home Assistant uses.
	const tower = "M8.28,5.45L6.5,4.55L7.76,2H16.23L17.5,4.55L15.72,5.44L15,4H9L8.28,5.45M18.62,8H14.09L13.3,5H10.7L9.91,8H5.38L4.1,10.55L5.89,11.44L6.62,10H17.38L18.1,11.45L19.89,10.56L18.62,8M17.77,22H15.7L15.46,21.1L12,15.9L8.53,21.1L8.3,22H6.23L9.12,11H11.19L10.83,12.35L12,14.1L13.16,12.35L12.81,11H14.88L17.77,22M11.4,15L10.5,13.65L9.32,18.13L11.4,15M14.68,18.12L13.5,13.64L12.6,15L14.68,18.12Z";
	const home = "M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z";
	const dots = [0, 1, 2].map((i) => `<circle class="en-dot" style="animation-delay: calc(var(--dur) * -${i} / 3)" cx="${gx + R}" cy="${cy}" r="3.2"/>`).join("");
	return `<svg class="en-flow" viewBox="0 0 ${hx + R + 13} 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<line class="en-line" x1="${gx + R}" y1="${cy}" x2="${hx - R}" y2="${cy}"/>${dots}
<circle class="en-ring en-grid-ring" cx="${gx}" cy="${cy}" r="${R}"/>
<path class="en-icon" transform="translate(${gx - 9} ${cy - 20}) scale(.75)" d="${tower}"/>
<text class="en-grid-w" x="${gx}" y="${cy + 14}"></text>
<text class="en-cap" x="${gx}" y="${cy + R + 15}">Grid<tspan class="en-level"></tspan></text>
<circle class="en-ring" cx="${hx}" cy="${cy}" r="${R}"/>
<path class="en-icon" transform="translate(${hx - 9} ${cy - 20}) scale(.75)" d="${home}"/>
<text class="en-home-kwh" x="${hx}" y="${cy + 14}"></text>
<text class="en-cap" x="${hx}" y="${cy + R + 15}">Home today</text>
</svg>`;
}

function energySkeleton (section, m) {
	const cols = m.bars.map((b) => `<div class="en-col${b.today ? " en-today" : ""}">${b.today ? "<div class=\"en-pace\"></div>" : ""}<div class="en-val"></div><div class="en-bar"></div></div>`).join("");
	const days = m.bars.map((b) => `<div${b.today ? " class=\"en-today\"" : ""}>${energyEsc(b.label)}</div>`).join("");
	return `<div class="ha-energy">
<div class="en-hdr"><span>${energyEsc(section.label || "Energy")}</span><span class="en-rate"></span></div>
${energyFlowSvg()}
<div class="en-bill"><div class="en-est"><span class="en-est-v"></span><small class="en-est-l"></small></div><div class="en-sofar"><b></b> so far<span class="en-trend"></span></div></div>
<div class="en-track"><div class="en-spent"></div><div class="en-last"></div></div>
<div class="en-period"><span class="en-from"></span><span class="en-billed"></span></div>
<div class="en-chart"><div class="en-avg"></div>${cols}</div>
<div class="en-days">${days}</div>
<div class="en-hogs-hdr"><span class="en-hogs-l"></span><span class="en-hogs-p"></span></div>
<div class="en-hogs"></div>
</div>`;
}

function energyHogsHtml (hogs) {
	return hogs.map((h) => `<div class="en-hog${h.live ? " is-live" : ""}"><div class="en-name"><span>${energyEsc(h.name)}</span></div><div class="en-htrack"><div class="en-fill" style="width: ${(h.width * 100).toFixed(1)}%"></div></div><div class="en-kwh">${Math.round(h.kwh)} kWh<small>${h.pct}%</small></div></div>`).join("");
}

// Fill in the numbers of a drawing built by energySkeleton.
function energyApply (root, m) {
	const H = 60;
	const px = (v) => `${Math.max(0, (v || 0) / m.max * H).toFixed(1)}px`;
	const set = (sel, text) => { const e = root.querySelector(sel); if (e && e.textContent !== text) e.textContent = text; };
	root.style.setProperty("--dur", `${m.dur}s`);
	set(".en-grid-w", m.watts === null ? "—" : `${m.watts.toLocaleString()} W`);
	const level = m.level === null ? "" : ` is-level-${m.level}`;
	root.querySelector(".en-grid-ring").setAttribute("class", `en-ring en-grid-ring${level}`);
	root.querySelector(".en-level").setAttribute("class", `en-level${level}`);
	set(".en-level", m.level === null ? "" : ` · ${ENERGY_LEVELS[Math.min(m.level, ENERGY_LEVELS.length - 1)]}`);
	set(".en-home-kwh", `${m.today.toFixed(1)} kWh`);
	set(".en-rate", m.rate);
	set(".en-est-v", m.est);
	set(".en-est-l", m.estLabel);
	set(".en-sofar b", m.sofar);
	set(".en-from", m.period);
	set(".en-billed", m.billed);
	const trend = root.querySelector(".en-trend");
	trend.textContent = m.trend ? ` · ${m.trend.text}` : "";
	trend.className = `en-trend${m.trend && m.trend.up ? " is-up" : " is-down"}`;
	root.querySelector(".en-spent").style.width = `${(Math.min(1, m.spent) * 100).toFixed(1)}%`;
	const tick = root.querySelector(".en-last");
	tick.style.display = m.lastTick === null ? "none" : "";
	tick.style.left = `${((m.lastTick || 0) * 100).toFixed(1)}%`;
	tick.title = m.lastText;
	root.querySelector(".en-avg").style.bottom = px(m.avg);
	root.querySelectorAll(".en-col").forEach((col, i) => {
		const b = m.bars[i];
		col.querySelector(".en-bar").style.height = px(b.v);
		col.querySelector(".en-val").textContent = b.v === null ? "" : Math.round(b.v);
		const pace = col.querySelector(".en-pace");
		if (pace) {
			pace.style.height = px(m.pace);
		}
	});
	set(".en-hogs-l", m.hogs.length ? `Top ${m.hogs.length} this month` : "");
	set(".en-hogs-p", m.hogs.length ? m.topPeriod : "");
	// Same circuits in the same order: change them in place, so their bars
	// do not grow in again. Otherwise rebuild the list.
	const box = root.querySelector(".en-hogs");
	const names = m.hogs.map((h) => h.name).join("\n");
	if (box.dataset.names !== names) {
		box.dataset.names = names;
		box.innerHTML = energyHogsHtml(m.hogs);
		return;
	}
	box.querySelectorAll(".en-hog").forEach((row, i) => {
		const h = m.hogs[i];
		row.classList.toggle("is-live", h.live);
		row.querySelector(".en-fill").style.width = `${(h.width * 100).toFixed(1)}%`;
		row.querySelector(".en-kwh").innerHTML = `${Math.round(h.kwh)} kWh<small>${h.pct}%</small>`;
	});
}

function energyHtml (section, render) {
	const d = energyParse(render);
	if (!d) {
		return "";
	}
	const m = energyModel(d, section.currency || "$", section.levels);
	const tmp = document.createElement("div");
	tmp.innerHTML = energySkeleton(section, m);
	energyApply(tmp.firstElementChild, m);
	return tmp.innerHTML;
}

// Update a display that is already on screen, leaving its animations running.
function energyUpdate (el, section, render) {
	const d = energyParse(render);
	const root = el.querySelector(".ha-energy");
	if (!d) {
		return;
	}
	const m = energyModel(d, section.currency || "$", section.levels);
	if (!root || root.querySelectorAll(".en-col").length !== m.bars.length) {
		el.innerHTML = energyHtml(section, render);
		return;
	}
	energyApply(root, m);
}

// For tests.
if (typeof module !== "undefined" && module.exports) {
	module.exports = { energySection, energyModel, energyParse, ENERGY };
}
