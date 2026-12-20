/* Works out when an appliance that only reports power last started and stopped,
 * and estimates when it will finish from how long its recent runs took.
 *
 * Loads the sensor's last 10 days (what Home Assistant keeps by default) once,
 * so a mirror restart loses nothing, then follows its live state changes.
 */
const MINUTE = 60 * 1000;
const WINDOW = 10 * 24 * 60 * MINUTE;
// Power back within this long (door opened, clothes added) is the same run.
const MAX_PAUSE = 5 * MINUTE;
// A finished run shorter than this (drum light, a button press) is ignored.
const MIN_RUN = 3 * MINUTE;
const RETRY = MINUTE;
// Estimates: leave out short touch-up runs, and need this many past runs that
// lasted longer than the current one has.
const MIN_PAST = 10;
const MIN_SIMILAR = 3;
// Show no estimate if past runs, predicted from each other, are typically
// further off than this many minutes.
const MAX_ERROR = 15;

// All runs in samples [{ time, watts }], oldest first, as { start, end } in
// ms. end is null while running.
function findRuns(samples, threshold) {
	const runs = [];
	for (const { time, watts } of samples) {
		const run = runs[runs.length - 1];
		if (Math.trunc(watts) > threshold) {
			if (run && run.end !== null && time - run.end <= MAX_PAUSE) {
				run.end = null;
			} else if (!run || run.end !== null) {
				runs.push({ start: time, end: null });
			}
		} else if (run && run.end === null) {
			run.end = time;
		}
	}
	return runs.filter((r) => r.end === null || r.end - r.start >= MIN_RUN);
}

// Power at each minute of a run, up to `until` (ms).
function powerByMinute(samples, start, until) {
	const power = [];
	let i = samples.findIndex((s) => s.time >= start);
	for (let t = start; t < until; t += MINUTE) {
		while (i + 1 < samples.length && samples[i + 1].time <= t) {
			i++;
		}
		power.push(samples[i].watts);
	}
	return power;
}

function median(values) {
	const v = [...values].sort((a, b) => a - b);
	const mid = v.length >> 1;
	return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

// Expected total minutes of a run with this power so far, from past runs
// [{ minutes, power }]. Only runs that lasted longer than this can tell. Those
// that used power most like it count: the closest half, but at least 3.
function expectedMinutes(power, past) {
	const elapsed = power.length;
	const longer = past.filter((p) => p.minutes > elapsed);
	if (longer.length < MIN_SIMILAR) {
		return null;
	}
	const difference = (p) => power.reduce((sum, w, i) => sum + Math.abs(w - p.power[i]), 0);
	const closest = longer
		.map((p) => ({ minutes: p.minutes, difference: difference(p) }))
		.sort((a, b) => a.difference - b.difference)
		.slice(0, Math.max(MIN_SIMILAR, Math.ceil(longer.length / 2)));
	return median(closest.map((p) => p.minutes));
}

// How far off, in minutes, the estimate typically is at this point of a run:
// predict each past run from the others. Null with too few runs to tell.
function typicalError(elapsed, past) {
	const errors = [];
	for (const p of past.filter((r) => r.minutes > elapsed)) {
		const expected = expectedMinutes(p.power.slice(0, elapsed), past.filter((other) => other !== p));
		if (expected !== null) {
			errors.push(Math.abs(expected - p.minutes));
		}
	}
	return errors.length ? median(errors) : null;
}

class RunTracker {
	constructor(hass, entity, threshold) {
		this.hass = hass;
		this.entity = entity;
		this.threshold = Number(threshold) || 0;
		this.samples = [];
		this.reload();
	}

	// Read what was missed, after a lost connection, on next use.
	reload() {
		const newest = this.samples[this.samples.length - 1];
		this.from = newest ? newest.time : null;
		this.loading = null;
	}

	// Add a Home Assistant state. Unknown and unavailable are skipped.
	add(state) {
		const time = state ? Date.parse(state.last_changed) : NaN;
		const watts = state ? parseFloat(state.state) : NaN;
		if (!Number.isNaN(time) && !Number.isNaN(watts)) {
			this.samples.push({ time, watts });
		}
	}

	async load() {
		const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
		const from = Math.max(this.from || 0, Date.now() - WINDOW);
		// Called directly because history.state() cannot set an end time or ask
		// for the short form.
		const history = await this.hass.history._get(`/history/period/${iso(from)}`, {
			filter_entity_id: this.entity,
			// The extra minute allows for clocks that differ a little.
			end_time: iso(Date.now() + MINUTE),
			minimal_response: "1",
			no_attributes: "1"
		});
		if (!Array.isArray(history)) {
			throw new Error(`no history for ${this.entity}`);
		}
		(history[0] || []).forEach((state) => this.add(state));
	}

	async runs() {
		if (!this.loading) {
			const loading = this.load();
			this.loading = loading;
			// Try again later, for example while Home Assistant is starting.
			loading.catch(() => setTimeout(() => {
				if (this.loading === loading) {
					this.loading = null;
				}
			}, RETRY).unref());
		}
		await this.loading;
		const oldest = Date.now() - WINDOW;
		this.samples = this.samples.filter((s) => s.time >= oldest).sort((a, b) => a.time - b.time);
		return findRuns(this.samples, this.threshold);
	}

	// Finished runs to estimate from, as { start, minutes, power }.
	past(runs) {
		return runs
			// A run already going at the first sample started before it.
			.filter((r) => r.end !== null && r.start !== this.samples[0].time)
			.map((r) => ({
				start: r.start,
				minutes: Math.round((r.end - r.start) / MINUTE),
				power: powerByMinute(this.samples, r.start, r.end)
			}))
			.filter((r) => r.minutes >= MIN_PAST);
	}

	// Minutes left in the run, or null without a good enough estimate.
	minutesLeft(run, past) {
		const power = powerByMinute(this.samples, run.start, Date.now());
		// Near the usual finish, few past runs lasted longer. Then keep to the
		// last point of this run that enough of them can tell about.
		let expected = null;
		let error = null;
		for (let at = power.length; at > 0 && error === null; at--) {
			expected = expectedMinutes(power.slice(0, at), past);
			error = expected === null ? null : typicalError(at, past);
		}
		if (error === null || error > MAX_ERROR) {
			return null;
		}
		const left = expected - (Date.now() - run.start) / MINUTE;
		// Running well over: no longer a guess worth showing.
		return left < -Math.max(5, error) ? null : Math.max(1, Math.round(left));
	}

	// Jinja that sets run_start, run_end (none while running) and run_left
	// (estimated minutes, or none).
	async jinja() {
		const runs = await this.runs();
		const run = runs[runs.length - 1];
		if (!run) {
			return "";
		}
		const date = (ms) => ms === null ? "none" : `as_datetime('${new Date(ms).toISOString()}')`;
		const left = run.end === null ? this.minutesLeft(run, this.past(runs)) : null;
		return `{%- set run_start = ${date(run.start)} -%}{%- set run_end = ${date(run.end)} -%}{%- set run_left = ${left === null ? "none" : left} -%}`;
	}
}

module.exports = { RunTracker, typicalError, MAX_ERROR };
