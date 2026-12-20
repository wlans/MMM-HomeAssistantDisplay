/* Works out when an appliance last started and stopped, from one sensor:
 *
 *   { entity, threshold, pause }  power; runs while whole watts > threshold.
 *                              Power back within `pause` minutes is the same run.
 *   { entity, working, done }  stage; runs while it is one of `working`. The run
 *                              counts as finished, not cancelled, if its last
 *                              stage or the one after it is in `done`.
 *
 * Loads the sensor's last 24 hours from Home Assistant once, so a mirror
 * restart loses nothing, then follows its live state changes.
 */
const MINUTE = 60 * 1000;
const WINDOW = 24 * 60 * MINUTE;
// A finished run shorter than this (drum light, a button press) is ignored.
const MIN_RUN = 3 * MINUTE;
const RETRY = MINUTE;

// The latest run in samples [{ time, on, state }], oldest first, as
// { start, end, last, next }: ms, with end null while running, and the states
// just before and after the end. Null without a run.
function latestRun(samples, maxPause) {
	const runs = [];
	for (const { time, on, state } of samples) {
		const run = runs[runs.length - 1];
		if (on) {
			if (run && run.end !== null && time - run.end <= maxPause) {
				run.end = null;
			} else if (!run || run.end !== null) {
				runs.push({ start: time, end: null });
			}
			runs[runs.length - 1].last = state;
		} else if (run && run.end === null) {
			run.end = time;
			run.next = state;
		}
	}
	return runs.reverse().find((r) => r.end === null || r.end - r.start >= MIN_RUN) || null;
}

class RunTracker {
	constructor(hass, options) {
		this.hass = hass;
		this.entity = options.entity;
		this.threshold = Number(options.threshold) || 0;
		this.pause = (Number(options.pause) || 0) * MINUTE;
		this.working = options.working;
		this.done = options.done;
		this.samples = [];
		this.loading = null;
	}

	// Add a Home Assistant state. Unknown and unavailable are skipped.
	add(entry) {
		const time = entry ? Date.parse(entry.last_changed) : NaN;
		if (Number.isNaN(time) || this.samples.some((s) => s.time === time)) {
			return;
		}
		const state = String(entry.state).toLowerCase();
		if (this.working) {
			if (!["unknown", "unavailable", "none", ""].includes(state)) {
				this.samples.push({ time, on: this.working.includes(state), state });
			}
		} else if (!Number.isNaN(parseFloat(state))) {
			this.samples.push({ time, on: Math.trunc(parseFloat(state)) > this.threshold, state });
		}
	}

	async load() {
		// Home Assistant returns one day from the given time. The extra minute
		// allows for clocks that differ a little.
		const from = new Date(Date.now() - WINDOW + MINUTE).toISOString().replace(/\.\d+Z$/, "Z");
		// Called directly because history.state() cannot ask for the short form.
		const history = await this.hass.history._get(`/history/period/${from}`, {
			filter_entity_id: this.entity,
			minimal_response: "1",
			no_attributes: "1"
		});
		if (!Array.isArray(history)) {
			throw new Error(`no history for ${this.entity}`);
		}
		(history[0] || []).forEach((state) => this.add(state));
	}

	async latest() {
		if (!this.loading) {
			this.loading = this.load();
			// Try again later, for example while Home Assistant is starting.
			this.loading.catch(() => setTimeout(() => { this.loading = null; }, RETRY).unref());
		}
		await this.loading;
		// The latest change can be missing from both the history and the live
		// changes, for example just after a restart, so read it every time.
		this.add(await this.hass.states.get(this.entity.split(".")[0], this.entity).catch(() => null));
		const oldest = Date.now() - WINDOW;
		this.samples = this.samples.filter((s) => s.time >= oldest).sort((a, b) => a.time - b.time);
		return latestRun(this.samples, this.pause);
	}

	// Jinja that sets run_start and run_end (none while running).
	async jinja() {
		const run = await this.latest();
		const cancelled = run && run.end !== null && this.done && !this.done.includes(run.last) && !this.done.includes(run.next);
		if (!run || cancelled) {
			return "";
		}
		const date = (ms) => ms === null ? "none" : `as_datetime('${new Date(ms).toISOString()}')`;
		return `{%- set run_start = ${date(run.start)} -%}{%- set run_end = ${date(run.end)} -%}`;
	}
}

module.exports = { RunTracker };
