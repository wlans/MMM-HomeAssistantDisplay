/* 1. At the top of MagicMirror/config/config.js, above `let config = {`: */

const { laundrySections } = require(`${__dirname}/../modules/MMM-HomeAssistantDisplay/examples/laundry/laundry-appliances.js`);

/* 2. In the `modules: [ ... ]` array. Copy host, port, useTLS, ignoreCert and
 * token from your existing MMM-HomeAssistantDisplay entry.
 *
 * laundrySections() takes optional overrides, for example:
 *   laundrySections({
 *     hideWasherWhenOff: false,
 *     hideDryerWhenOff: true,
 *     dryerPowerThreshold: 0,
 *     washer: { eta: "sensor.washer_eta" },
 *     dryer: { power: "sensor.dryer_power_minute_average" }
 *   })
 */
{
	module: "MMM-HomeAssistantDisplay",
	position: "top_left",
	config: {
		host: "YOUR_EXISTING_HOST",
		port: 8123,
		useTLS: false,
		ignoreCert: true,
		token: "YOUR_EXISTING_TOKEN",
		title: "Laundry Status",
		class: "laundry",
		animationSpeed: 0,
		sections: laundrySections()
	}
},
