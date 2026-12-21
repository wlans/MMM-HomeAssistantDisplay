/* A utility's fixed (not time-of-use) electricity rate, from the U.S. Utility
 * Rate Database: https://openei.org/wiki/Utility_Rate_Database
 *
 * Only called for a module entry with `energy` on and an `openeiApiKey`.
 * Read once a day, and shared by every entry asking for the same rate.
 */
const API = "https://api.openei.org/utility_rates";
const HOUR = 60 * 60 * 1000;
const FRESH = 24 * HOUR;
const RETRY = HOUR / 4;
const TIMEOUT = 15 * 1000;
const cache = new Map();

// The rate in force at `time` (ms) among the database's entries, as
// { price: $ per kWh, fixed: $ per month }, or null. A rate stays in force until
// a newer one starts: the database is often updated some time after a change.
function rateAt(items, o, time) {
	const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
	const rate = items
		.filter((r) => same(r.name, o.rateName) && same(r.servicetype, o.service))
		.filter((r) => (r.startdate || 0) * 1000 <= time)
		.sort((a, b) => (b.startdate || 0) - (a.startdate || 0))[0];
	const periods = rate && rate.energyratestructure;
	// One period with one tier: the same price for every kWh.
	if (!periods || periods.length !== 1 || periods[0].length !== 1) {
		return null;
	}
	const price = Number(periods[0][0].rate) + (Number(periods[0][0].adj) || 0);
	const monthly = !rate.fixedchargeunits || rate.fixedchargeunits === "$/month";
	return price > 0 ? { price, fixed: monthly ? Number(rate.fixedchargefirstmeter) || 0 : 0 } : null;
}

async function fetchItems(o) {
	const query = new URLSearchParams({
		version: "8", format: "json", detail: "full", limit: "500",
		sector: "Residential", eia: String(o.utility), api_key: o.apiKey
	});
	const response = await fetch(`${API}?${query}`, { signal: AbortSignal.timeout(TIMEOUT) });
	// Never put the address in an error: it holds the key.
	if (!response.ok) {
		throw new Error(`OpenEI answered ${response.status}${response.status === 403 ? "; check openeiApiKey" : ""}`);
	}
	const body = await response.json();
	if (!Array.isArray(body.items)) {
		throw new Error(`OpenEI: ${(body.error && body.error.message) || body.message || "no rates in the answer"}`);
	}
	return body.items;
}

// The utility's rates, or the last ones read if OpenEI cannot be reached.
// Null without an API key, or before the first answer.
async function utilityRates(o, onError) {
	if (!o || !o.apiKey) {
		return null;
	}
	const key = `${o.utility}|${o.apiKey}`;
	const entry = cache.get(key) || { items: null, next: 0, loading: null };
	cache.set(key, entry);
	if (Date.now() >= entry.next && !entry.loading) {
		entry.loading = fetchItems(o).then((items) => {
			entry.items = items;
			entry.next = Date.now() + FRESH;
		}).catch((err) => {
			entry.next = Date.now() + RETRY;
			onError(`Unable to read the electricity rate: ${err.message}`);
		}).finally(() => { entry.loading = null; });
	}
	await entry.loading;
	return entry.items;
}

module.exports = { utilityRates, rateAt };
