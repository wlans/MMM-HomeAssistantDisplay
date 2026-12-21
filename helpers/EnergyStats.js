/* Numbers for the energy display (energy/energy.js), read over the websocket:
 *
 *   - kWh per day for the last week, today so far, this bill and the last one
 *     (calendar months unless `billStart` is set, see energy/billing.js),
 *     from the statistics behind Home Assistant's Energy dashboard;
 *   - the price per kWh and monthly charge, from the options or else
 *     energy/rates.js;
 *   - this month's kWh per circuit, and each circuit's watts now.
 *
 * Statistics are read again at most every 5 minutes; watts on every render.
 */
const { rateAt } = require("../energy/rates");
const { billAt, addDays, daysBetween } = require("../energy/billing");

const MINUTE = 60 * 1000;
const REFRESH = 5 * MINUTE;
const TIMEOUT = 20 * 1000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Send a command on the module's homeassistant-ws connection, the way that
// library does its own: its client matches results to ids in resultMap.
function wsCommand(hassWs, args) {
	const client = hassWs && hassWs.rawClient;
	if (!client || !client.ws || client.ws.readyState !== 1) {
		return Promise.reject(new Error("websocket not connected"));
	}
	return new Promise((resolve, reject) => {
		const id = client.seq++;
		const timer = setTimeout(() => {
			delete client.resultMap[id];
			reject(new Error(`no answer to ${args.type}`));
		}, TIMEOUT);
		client.resultMap[id] = (msg) => {
			clearTimeout(timer);
			delete client.resultMap[id];
			if (msg.success) {
				resolve(msg.result);
			} else {
				reject(new Error(msg.error ? msg.error.message : `${args.type} failed`));
			}
		};
		client.ws.send(JSON.stringify({ ...args, id }));
	});
}

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const ms = (t) => (typeof t === "number" ? t : Date.parse(t));
const shortDate = (d) => `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
// "Water Heater Energy This Month" -> "Water heater".
const circuitName = (s) => {
	const n = String(s.attributes.friendly_name || s.entity_id.split(".")[1])
		.replace(/\s*energy\s*this\s*month\s*$/i, "")
		.replace(/_/g, " ")
		.trim();
	return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase().replace(/\b(\d)(st|nd|rd|th)\b/g, "$1$2");
};

class EnergyStats {
	// options: see ENERGY in energy/energy.js.
	constructor(hassWs, options) {
		this.ws = hassWs;
		this.o = options || {};
		this.stats = null;
		this.loaded = 0;
		this.loading = null;
	}

	async load() {
		const o = this.o;
		const [prefs, states] = await Promise.all([
			wsCommand(this.ws, { type: "energy/get_prefs" }).catch(() => ({})),
			wsCommand(this.ws, { type: "get_states" })
		]);
		const grid = (prefs.energy_sources || []).find((s) => s.type === "grid") || {};
		const homeStat = o.stat || grid.stat_energy_from || (grid.flow_from && grid.flow_from[0] && grid.flow_from[0].stat_energy_from);
		if (!homeStat) {
			throw new Error("no grid energy in the Energy dashboard; set energy.stat");
		}
		// What a kWh and a bill's fixed charge cost on a date. The last bill may have had
		// other prices than this one.
		const costAt = (date) => {
			const rate = rateAt(date);
			const set = (v) => v !== null && v !== undefined && v !== "" && !Number.isNaN(Number(v));
			return {
				price: set(o.price) ? Number(o.price) : rate.price,
				fixed: set(o.fixedCharge) ? Number(o.fixedCharge) : rate.fixed
			};
		};

		// Circuits: configured, or every "<name>_energy_this_month" sensor
		// (Emporia Vue), except the whole house and its unmeasured balance.
		let circuits = o.circuits;
		if (!Array.isArray(circuits)) {
			const skip = (o.skipCircuits || []).map((x) => String(x).toLowerCase());
			circuits = states
				.filter((s) => /^sensor\..+_energy_this_month$/.test(s.entity_id))
				.filter((s) => !/^sensor\.(home|balance)_energy_this_month(_\d+)?$/.test(s.entity_id))
				.filter((s) => !skip.includes(s.entity_id) && !skip.includes(circuitName(s).toLowerCase()))
				.map((s) => ({
					name: circuitName(s),
					energy: s.entity_id,
					power: s.entity_id.replace(/_energy_this_month$/, "_power_minute_average")
				}));
		}

		const now = new Date();
		const today = startOfDay(now);
		const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
		const billing = billAt(o.billStart, now);
		if (o.billStart && !billing) {
			console.error(`MMM-HomeAssistantDisplay: energy.billStart is not a day of the month or a date like "2026-12-21": ${o.billStart}`);
		}
		const { prev, start, next } = billing || {
			prev: new Date(now.getFullYear(), now.getMonth() - 1, 1),
			start: monthStart,
			next: new Date(now.getFullYear(), now.getMonth() + 1, 1)
		};
		const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
		const from = new Date(Math.min(weekStart, monthStart, prev));
		const stat = (ids, period, start) => wsCommand(this.ws, {
			type: "recorder/statistics_during_period",
			start_time: start.toISOString(),
			statistic_ids: ids,
			period,
			types: ["change"]
		});
		const [days, five, circ] = await Promise.all([
			stat([homeStat], "day", from),
			stat([homeStat], "5minute", today),
			circuits.length ? stat(circuits.map((c) => c.energy), "month", monthStart) : {}
		]);

		// Whole days before today, by local midnight.
		const byDay = {};
		for (const r of days[homeStat] || []) {
			const t = ms(r.start);
			if (t < today.getTime()) {
				byDay[startOfDay(new Date(t)).getTime()] = r.change || 0;
			}
		}
		// Today from 5-minute statistics, which lag minutes instead of an hour.
		const todayKwh = (five[homeStat] || []).reduce((a, r) => a + (r.change || 0), 0);
		const week = [];
		for (let i = 6; i >= 1; i--) {
			const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
			const v = byDay[d.getTime()];
			week.push([DAYS[d.getDay()], v === undefined ? null : round(v)]);
		}
		const since = (a, b = today) => Object.entries(byDay)
			.reduce((sum, [t, v]) => (Number(t) >= a.getTime() && Number(t) < b.getTime() ? sum + v : sum), 0);
		// No comparison when the statistics start after the last bill did.
		const last = byDay[prev.getTime()] === undefined ? null : round(since(prev, start));

		const cost = costAt(now);
		const lastCost = costAt(addDays(prev, 14));
		this.stats = {
			price: cost.price,
			fixed: cost.fixed,
			lastPrice: lastCost.price,
			lastFixed: lastCost.fixed,
			week,
			today: round(todayKwh),
			// "month" is this bill; the circuits count calendar months.
			month: round(since(start) + todayKwh),
			calendarMonth: round(since(monthStart) + todayKwh),
			last,
			monthName: MONTHS[start.getMonth()],
			lastName: MONTHS[prev.getMonth()],
			day: daysBetween(start, today) + 1,
			daysInMonth: daysBetween(start, next),
			bill: billing ? { from: shortDate(start), to: shortDate(addDays(next, -1)), billed: shortDate(billing.billed) } : null,
			// The days the top circuits cover: "Dec 1 – 21".
			topPeriod: shortDate(monthStart) + (today.getDate() > 1 ? ` – ${today.getDate()}` : ""),
			dayStart: today.getTime(),
			circuits: circuits.map((c) => ({
				...c,
				kwh: round(((circ[c.energy] || []).find((r) => ms(r.start) >= monthStart.getTime()) || {}).change || 0, 1)
			}))
		};
		this.loaded = Date.now();
	}

	async refresh() {
		const stale = !this.stats || Date.now() - this.loaded >= REFRESH || new Date().getDate() !== new Date(this.loaded).getDate();
		if (stale && !this.loading) {
			this.loading = this.load().finally(() => { this.loading = null; });
		}
		if (!this.stats) {
			await this.loading;
		} else if (this.loading) {
			// Keep showing the last numbers; failures are logged next time.
			this.loading.catch(() => {});
		}
	}

	// Jinja that sets `energy` for the display's template.
	async jinja() {
		await this.refresh();
		const s = this.stats;
		const o = this.o;
		const states = await wsCommand(this.ws, { type: "get_states" });
		const watts = (id) => {
			const st = id && states.find((x) => x.entity_id === id);
			const v = st ? parseFloat(st.state) : NaN;
			return Number.isNaN(v) ? null : Math.round(v);
		};
		const top = s.circuits
			.filter((c) => c.kwh > 0)
			.sort((a, b) => b.kwh - a.kwh)
			.slice(0, Number(o.top) || 5)
			.map((c) => [c.name, c.kwh, watts(c.power)]);
		const data = {
			w: watts(o.power),
			price: s.price,
			fixed: s.fixed,
			lastPrice: s.lastPrice,
			lastFixed: s.lastFixed,
			week: s.week,
			today: s.today,
			month: s.month,
			calendarMonth: s.calendarMonth,
			bill: s.bill,
			last: s.last,
			monthName: s.monthName,
			lastName: s.lastName,
			day: s.day,
			daysInMonth: s.daysInMonth,
			dayFrac: round((Date.now() - s.dayStart) / (24 * 60 * MINUTE), 3),
			top,
			topPeriod: s.topPeriod,
			liveWatts: Number(o.liveWatts) || 50
		};
		// JSON numbers, strings, lists and objects are also Jinja literals;
		// null is not, so write none.
		return `{%- set energy = ${JSON.stringify(data).replace(/\bnull\b/g, "none")} -%}`;
	}
}

module.exports = { EnergyStats, wsCommand };
