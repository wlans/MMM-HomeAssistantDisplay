/* Works out when an appliance that only reports power last started and stopped.
 *
 * Loads the sensor's last 24 hours from Home Assistant once, so a mirror
 * restart loses nothing, then follows its live state changes.
 */
const MINUTE = 60 * 1000;
const WINDOW = 24 * 60 * MINUTE;
// Power back within this long (door opened, clothes added) is the same run.
const MAX_PAUSE = 5 * MINUTE;
// A finished run shorter than this (drum light, a button press) is ignored.
const MIN_RUN = 3 * MINUTE;
const RETRY = MINUTE;

// The latest run in samples [{ time, watts }], oldest first, as
// { start, end } in ms; end is null while running. Null without a run.
function latestRun(samples, threshold) {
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
	return runs.reverse().find((r) => r.end === null || r.end - r.start >= MIN_RUN) || null;
}

class RunTracker {
	constructor(hass, entity, threshold) {
		this.hass = hass;
		this.entity = entity;
		this.threshold = Number(threshold) || 0;
		this.samples = [];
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
		const oldest = Date.now() - WINDOW;
		this.samples = this.samples.filter((s) => s.time >= oldest).sort((a, b) => a.time - b.time);
		return latestRun(this.samples, this.threshold);
	}

	// Jinja that sets run_start and run_end (none while running).
	async jinja() {
		const run = await this.latest();
		if (!run) {
			return "";
		}
		const date = (ms) => ms === null ? "none" : `as_datetime('${new Date(ms).toISOString()}')`;
		return `{%- set run_start = ${date(run.start)} -%}{%- set run_end = ${date(run.end)} -%}`;
	}
}

module.exports = { RunTracker, latestRun };
