#!/usr/bin/env node
/* Laundry debug: shows what the mirror sees.
 *
 *   cd ~/MagicMirror/modules/MMM-HomeAssistantDisplay && node laundry/debug.js
 *
 * Reads MagicMirror's config.js (or the path given as the first argument),
 * finds the MMM-HomeAssistantDisplay entries with `laundry`, `makeupAir`, `printer`
 * or `dishwasher` set, and for each one asks Home Assistant, with that entry's own connection settings, for:
 *   - the current state and unit of every laundry entity, and
 *   - the result of every laundry section template, exactly as the module
 *     requests it.
 * The token and host are never printed, so the output is safe to share.
 *
 *   node laundry/debug.js --watch
 *
 * also stays connected and prints every laundry state change as Home
 * Assistant sends it, with the time since that entity's previous change.
 * That shows how often the integration really updates (the LG SmartThinQ
 * integration polls every 300 s by default) and that the mirror's
 * connection receives the changes straight away. Stop it with Ctrl+C.
 */
"use strict";

const path = require("node:path");
const HomeAssistant = require("homeassistant");
const { laundrySections } = require("./laundry.js");
const { RunTracker, typicalError, MAX_ERROR } = require("../helpers/RunTracker.js");
const { haVisualSections } = require("../visuals/visuals.js");

const args = process.argv.slice(2);
const watch = args.includes("--watch");
const configArg = args.find((a) => !a.startsWith("--"));
const configPath = path.resolve(configArg || path.join(__dirname, "../../../config/config.js"));

function short (value, max = 160) {
	const text = typeof value === "string"
		? value.replace(/<svg[\s\S]*?<\/svg>/g, "<svg…>").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
		: JSON.stringify(value);
	return text.length > max ? `${text.slice(0, max)}…` : text;
}

// The loads the time-left estimate is based on, and how well it does on them.
async function printLoads (tracker) {
	const runs = await tracker.runs();
	const past = tracker.past(runs);
	console.log(`\nPast loads (${tracker.entity}, last 10 days): ${past.length}`);
	for (const p of past) {
		const average = Math.round(p.power.reduce((sum, w) => sum + w, 0) / p.power.length);
		console.log(`  ${new Date(p.start).toLocaleString()}: ${p.minutes} min, average ${average} W, highest ${Math.round(Math.max(...p.power))} W`);
	}
	for (const minute of [10, 30, 50]) {
		const error = typicalError(minute, past);
		console.log(`  Estimate after ${minute} min: ${error === null ? "too few loads" : `usually within ${Math.round(error)} min${error > MAX_ERROR ? " (not shown: too far off)" : ""}`}`);
	}
}

async function debugEntry (entry, index) {
	const c = entry.config;
	console.log(`\n=== Entry ${index + 1} (title: ${JSON.stringify(c.title)}) ===`);

	// Same connection settings as node_helper.js.
	const hass = new HomeAssistant({
		host: `${c.useTLS ? "https" : "http"}://${c.host || "hassio.local"}`,
		port: c.port || "8123",
		token: c.token,
		ignoreCert: c.ignoreCert === undefined ? true : c.ignoreCert,
		useTLS: c.useTLS
	});

	const sections = [...(c.laundry ? laundrySections(c.laundry) : []), ...haVisualSections(c)];
	const entities = [...new Set(sections.flatMap((s) => s.triggerEntities))];

	console.log("\nEntities (state, unit, last changed):");
	for (const id of entities) {
		try {
			const st = await hass.states.get(id.split(".")[0], id);
			if (!st || typeof st !== "object" || !("state" in st)) {
				console.log(`  ${id}: NOT FOUND (${short(st, 80)})`);
				continue;
			}
			const unit = st.attributes && st.attributes.unit_of_measurement ? ` ${st.attributes.unit_of_measurement}` : "";
			console.log(`  ${id}: ${JSON.stringify(st.state)}${unit}  (changed ${st.last_changed})`);
		} catch (err) {
			console.log(`  ${id}: REQUEST FAILED: ${err.message}`);
		}
	}

	let tracker = null;
	console.log("\nSection templates (type: result):");
	for (const s of sections) {
		try {
			let run = "";
			if (s.run) {
				tracker = new RunTracker(hass, s.run.entity, s.run.threshold);
				run = await tracker.jinja().catch((err) => {
					console.log(`  ${s.class}: NO RUN TIMES: ${err.message}`);
					tracker = null;
					return "";
				});
			}
			const out = await hass.templates.render(run + s.displayTemplate);
			const type = out !== null && typeof out === "object" ? "ERROR" : typeof out;
			console.log(`  ${s.visual || s.class}: ${type}: ${short(out)}`);
		} catch (err) {
			console.log(`  ${s.class}: REQUEST FAILED: ${err.message}`);
		}
	}

	if (tracker) {
		await printLoads(tracker);
	}

	const threshold = c.laundry && typeof c.laundry === "object" && "dryerPowerThreshold" in c.laundry ? c.laundry.dryerPowerThreshold : 0;
	if (c.laundry) console.log(`\nDryer rule: running when Math.trunc(power) > ${threshold}.`);
	return entities;
}

// Print laundry state changes as they arrive over the same websocket API
// the module uses.
async function watchEntry (entry, entities) {
	const HomeAssistantWS = require("homeassistant-ws");
	const c = entry.config;
	const ws = await HomeAssistantWS.default({
		host: c.host || "hassio.local",
		port: c.port || "8123",
		token: c.token,
		ignoreCert: c.ignoreCert === undefined ? true : c.ignoreCert,
		useTLS: c.useTLS,
		protocol: c.useTLS ? "wss" : "ws"
	});
	const last = {};
	const clock = (d) => d.toLocaleTimeString([], { hour12: false });
	console.log(`\nWatching ${entities.length} entities. Ctrl+C to stop.`);
	ws.on("state_changed", (event) => {
		const id = event.data.entity_id;
		if (!entities.includes(id)) {
			return;
		}
		const now = new Date();
		const st = event.data.new_state;
		const changed = st && st.last_updated ? new Date(st.last_updated) : now;
		const since = last[id] ? `${Math.round((changed - last[id]) / 1000)} s after its previous update` : "first update seen";
		last[id] = changed;
		const lag = Math.max(0, Math.round((now - changed) / 1000));
		console.log(`${clock(now)}  ${id} = ${JSON.stringify(st ? st.state : null)}  (${since}; reached the mirror ${lag} s after Home Assistant changed it)`);
	});
}

async function main () {
	console.log(`Config: ${configPath}`);
	const config = require(configPath);
	const entries = (config.modules || []).filter((m) => m.module === "MMM-HomeAssistantDisplay" && m.config && (m.config.laundry || m.config.makeupAir || m.config.printer || m.config.dishwasher));
	if (entries.length === 0) {
		console.log("No MMM-HomeAssistantDisplay entry with `laundry`, `makeupAir`, `printer` or `dishwasher` set was found in that config.");
		return;
	}
	for (const [i, entry] of entries.entries()) {
		const entities = await debugEntry(entry, i);
		if (watch) {
			await watchEntry(entry, entities);
		}
	}
}

main().catch((err) => {
	console.error(`Debug failed: ${err.message}`);
	process.exitCode = 1;
});
