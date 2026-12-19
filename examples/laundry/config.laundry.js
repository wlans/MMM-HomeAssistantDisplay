/* Add this entry to the `modules: [ ... ]` array in MagicMirror/config/config.js.
 * laundry-appliances.js must be pasted above `let config = {` first.
 *
 * Copy host, port, useTLS, ignoreCert and token from your existing
 * MMM-HomeAssistantDisplay entry so the connection stays exactly as it is.
 * Or, to keep one connection, add `class: "laundry"` and
 * `...laundrySections()` to that entry's own config instead.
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
		title: "Laundry",
		class: "laundry",
		animationSpeed: 0,
		sections: laundrySections()
	}
},
