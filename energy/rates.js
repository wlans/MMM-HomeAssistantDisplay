/* United Illuminating's prices for a home on Rate R with UI's own supply.
 *
 * To update: add a block on top with the date the new prices start, and copy
 * the numbers from UI's sheets, linked from
 * https://www.uinet.com/account/understandyourbill/pricing ("Residential Rate"
 * and "Decoupling Rider"). Amounts in (parentheses) there are credits: write
 * them as negative. Keep the older blocks: last month is priced with the one
 * in force then. A block can be added before it starts.
 */
const RATES = [
	{
		from: "2026-09-01",
		monthly: 13.02, // $ per month
		cents: { // per kWh
			generation: 11.9865,
			bypassableFmcc: -0.0392,
			energyAssistance: 0.8131,
			energyEfficiency: 0.6,
			renewableEnergy: 0.1,
			gridOperator: 0.1542,
			stateMandatedPurchases: -3.4064,
			customerProducedEnergy: 0.3214,
			miscMandates: 0.103,
			transmission: 4.8722,
			distribution: 11.3469,
			decoupling: -0.3078
		}
	}
];

// The prices in force at a Date, as { price: $ per kWh, fixed: $ per month }.
// Before the oldest block, the oldest.
function rateAt (date, rates = RATES) {
	const pad = (n) => String(n).padStart(2, "0");
	const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	const newestFirst = [...rates].sort((a, b) => b.from.localeCompare(a.from));
	const rate = newestFirst.find((r) => r.from <= day) || newestFirst[newestFirst.length - 1];
	const cents = Object.values(rate.cents).reduce((sum, c) => sum + c, 0);
	return { price: Math.round(cents * 1e4) / 1e6, fixed: rate.monthly };
}

module.exports = { RATES, rateAt };
