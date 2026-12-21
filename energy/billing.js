/* Billing periods from the `billStart` option of the energy display: roughly
 * the day of the month bills start, as 20, or for closer estimates the date a
 * bill starts, or a list of them, as "2026-12-21" or "12/21/26".
 *
 * Start dates that were not given are estimated. Utilities read a meter on
 * about the same working day of each month, so an estimate is the same weekday
 * number (the 15th weekday of the month, say) as the nearest given start.
 */
const DAY = 24 * 60 * 60 * 1000;
const isWeekday = (d) => d.getDay() % 6 !== 0;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const daysBetween = (a, b) => Math.round((b - a) / DAY); // rounded for DST

function parseDay (text) {
	const s = String(text).trim();
	const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
	const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/);
	if (!iso && !us) {
		return null;
	}
	const [y, m, d] = (iso ? [iso[1], iso[2], iso[3]] : [us[3], us[1], us[2]]).map(Number);
	const date = new Date(y < 100 ? 2000 + y : y, m - 1, d);
	return date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

// The start `months` after (or before) a start.
function estimateStart (start, months) {
	let n = 0;
	for (let d = 1; d <= start.getDate(); d++) {
		n += isWeekday(new Date(start.getFullYear(), start.getMonth(), d)) ? 1 : 0;
	}
	const month = new Date(start.getFullYear(), start.getMonth() + months, 1);
	let found = month;
	for (let d = month; d.getMonth() === month.getMonth() && n > 0; d = addDays(d, 1)) {
		if (isWeekday(d)) {
			found = d;
			n--;
		}
	}
	return found;
}

// Starts on the same day of each month around a Date; the last day of shorter
// months. null when it is not a day of the month.
function monthlyStarts (day, now) {
	const n = /^\d{1,2}$/.test(String(day).trim()) ? Number(day) : 0;
	if (n < 1 || n > 31) {
		return null;
	}
	return [-2, -1, 0, 1].map((i) => {
		const end = new Date(now.getFullYear(), now.getMonth() + i + 1, 0);
		return new Date(end.getFullYear(), end.getMonth(), Math.min(n, end.getDate()));
	});
}

// The bill running on a Date: { prev, start, next, billed }, the starts of the
// last, this and the next bill, and the day this one should be made out: the
// first weekday after its last meter reading. null without a usable date.
function billAt (billStart, now) {
	const monthly = monthlyStarts(billStart, now);
	const given = monthly || [].concat(billStart || []).map(parseDay).filter(Boolean).sort((a, b) => a - b);
	if (!given.length) {
		return null;
	}
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const starts = [];
	given.forEach((g, i) => {
		// Estimate the months skipped since the given start before this one.
		for (let n = 1; i > 0 && !monthly; n++) {
			const est = estimateStart(given[i - 1], n);
			if (daysBetween(est, g) < 15) {
				break;
			}
			starts.push(est);
		}
		starts.push(g);
	});
	const newest = given[given.length - 1];
	for (let n = 1; starts[starts.length - 1] <= today; n++) {
		starts.push(estimateStart(newest, n));
	}
	for (let n = 1; starts.length < 3 || starts[1] > today; n++) {
		starts.unshift(estimateStart(given[0], -n));
	}
	const i = starts.findIndex((s) => s > today);
	let billed = addDays(starts[i], 1);
	while (!isWeekday(billed)) {
		billed = addDays(billed, 1);
	}
	return { prev: starts[i - 2], start: starts[i - 1], next: starts[i], billed };
}

module.exports = { billAt, addDays, daysBetween };
