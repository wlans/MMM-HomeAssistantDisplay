#!/usr/bin/env node
/* Laundry debug: shows what the mirror sees.
 *
 *   cd ~/MagicMirror/modules/MMM-HomeAssistantDisplay && node laundry/debug.js
 *
 * Reads MagicMirror's config.js (or the path given as the first argument),
 * finds the MMM-HomeAssistantDisplay entries with `laundry` set, and for each
 * one asks Home Assistant, with that entry's own connection settings, for:
 *   - the current state and unit of every laundry entity, and
 *   - the result of every laundry section template, exactly as the module
 *     requests it.
 * The token and host are never printed, so the output is safe to share.
 */
"use strict";

const path = require("node:path");
const HomeAssistant = require("homeassistant");
const { laundrySections } = require("./laundry.js");

const configPath = path.resolve(process.argv[2] || path.join(__dirname, "../../../config/config.js"));

function short (value, max = 160) {
	const text = typeof value === "string"
		? value.replace(/<svg[\s\S]*?<\/svg>/g, "<svg…>").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
		: JSON.stringify(value);
	return text.length > max ? `${text.slice(0, max)}…` : text;
}

async function debugEntry (entry, index) {
	const c = entry.config;
	console.log(`\n=== Laundry entry ${index + 1} (title: ${JSON.stringify(c.title)}) ===`);

	// Same connection settings as node_helper.js.
	const hass = new HomeAssistant({
		host: `${c.useTLS ? "https" : "http"}://${c.host || "hassio.local"}`,
		port: c.port || "8123",
		token: c.token,
		ignoreCert: c.ignoreCert === undefined ? true : c.ignoreCert,
		useTLS: c.useTLS
	});

	const sections = laundrySections(c.laundry);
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

	console.log("\nSection templates (type: result):");
	for (const s of sections) {
		try {
			const out = await hass.templates.render(s.displayTemplate);
			const type = out !== null && typeof out === "object" ? "ERROR" : typeof out;
			console.log(`  ${s.class}: ${type}: ${short(out)}`);
		} catch (err) {
			console.log(`  ${s.class}: REQUEST FAILED: ${err.message}`);
		}
	}

	const threshold = c.laundry && typeof c.laundry === "object" && "dryerPowerThreshold" in c.laundry ? c.laundry.dryerPowerThreshold : 0;
	console.log(`\nDryer rule: running when Math.trunc(power) > ${threshold}.`);
}

async function main () {
	console.log(`Config: ${configPath}`);
	const config = require(configPath);
	const entries = (config.modules || []).filter((m) => m.module === "MMM-HomeAssistantDisplay" && m.config && m.config.laundry);
	if (entries.length === 0) {
		console.log("No MMM-HomeAssistantDisplay entry with `laundry` set was found in that config.");
		return;
	}
	for (const [i, entry] of entries.entries()) {
		await debugEntry(entry, i);
	}
}

main().catch((err) => {
	console.error(`Debug failed: ${err.message}`);
	process.exitCode = 1;
});
