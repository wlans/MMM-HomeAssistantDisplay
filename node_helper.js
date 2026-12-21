/* Magic Mirror
 * Node Helper: MMM-HomeAssistantDisplay
 *
 * By Brian Towles
 * MIT Licensed.
 */
var backoff = require('backoff')
const NodeHelper = require("node_helper");
const HomeAssistant = require("homeassistant");
const HomeAssistantWS = require("homeassistant-ws");
const Logger = require("./helpers/Logger");
const { RunTracker } = require("./helpers/RunTracker");
const { EnergyStats } = require("./helpers/EnergyStats");
util = require('util'),


module.exports = NodeHelper.create({
	start,
	stop,
	socketNotificationReceived,
	connect,
	reconnectWebsocket,
	connectWebsocket,
	buildHttpUrl,
	onStateChangedEvent,
	evaluateTemplate,
	runJinja,
	energyJinja,
	onWebsocketCloseEvent,
	backoffWSConnection,
});

function start() {
	this.logger = new Logger(this.name);
	if (config.debuglogging) {
		this.logger.debug("MMM-HomeAssistantDisplay helper started...");
	}
	this.connections = {};
}

function stop() {
	for (const connection in this.connections) {
		// homeassistant-ws has no unsubscribe; close the socket instead.
		closeWebsocket(this.connections[connection]);
	}
}

function socketNotificationReceived(notification, payload) {
	if (config.debuglogging) {
		this.logger.debug(`Recieved notification ${notification}`, payload);
	}
	if (notification !== "CONNECT" && (!payload.identifier || !this.connections[payload.identifier])) {
		this.logger.error(`No connection for ${payload.identifier} found`);
		return;
	}
	switch (notification) {
		case "CONNECT":
			this.connect(payload);
			break;
		case "RECONNECT_WS":
			this.reconnectWebsocket(payload);
			break;
		case "SET_WATCHED_ENTITY":
			if (!this.connections[payload.identifier].entities.includes(payload.entity)) {
				if (config.debuglogging) {
					this.logger.debug(`Registering entity ${payload.entity}`);
				}
				this.connections[payload.identifier].entities.push(payload.entity);
			}
			break;
		case "RENDER_MODULE_DISPLAY_TEMPLATE":
			this.evaluateTemplate(payload).then((ret) => {
				this.sendSocketNotification("MODULE_DISPLAY_RENDERED", ret);
			}).catch((err) => {
				this.logger.error(
					"Unable to evaluate template",
					err
				);
			});
			break;
		case "RENDER_SECTION_DISPLAY_TEMPLATE":
			this.evaluateTemplate(payload).then((ret) => {
				// Every open page gets this. The template lets a page skip
				// results another page asked for with a different version.
				this.sendSocketNotification("SECTION_DISPLAY_RENDERED", {
					...ret, 
					section: payload.section,
					template: payload.template
				});
			}).catch((err) => {
				this.logger.error(
					"unable to evaluate section template",
					err
				);
			});
			break;			
	}
}

async function evaluateTemplate(payload) {
	if (config.debuglogging) {
		this.logger.debug(`Evaluating template for ${payload.template}`);
	}
	const hass = this.connections[payload.identifier].hass;
	const response = await hass.templates.render(await this.runJinja(payload) + await this.energyJinja(payload) + payload.template);
	return {
		identifier: payload.identifier,
		render: response
	}
}

// For a section with `run` (see helpers/RunTracker.js): Jinja giving its template the
// start and end of the appliance's latest run. Empty if they are not known.
async function runJinja({ identifier, run }) {
	if (!run || !run.entity) {
		return "";
	}
	const connection = this.connections[identifier];
	const key = JSON.stringify(run);
	if (!connection.runs[key]) {
		connection.runs[key] = new RunTracker(connection.hass, run);
	}
	try {
		return await connection.runs[key].jinja();
	} catch (err) {
		this.logger.error(`Unable to read the history of ${run.entity}: ${err.message}`);
		return "";
	}
}

// For the energy display (energy/energy.js): Jinja setting `energy`, from
// statistics read over the websocket. If they cannot be read, the last numbers
// are kept; empty until the first ones arrive.
async function energyJinja({ identifier, energy }) {
	if (!energy) {
		return "";
	}
	const connection = this.connections[identifier];
	const key = JSON.stringify(energy);
	try {
		// A page renders as soon as it opens, often before the websocket is up.
		for (let i = 0; i < 20 && !(rawSocket(connection) && rawSocket(connection).readyState === 1); i++) {
			await new Promise((resolve) => setTimeout(resolve, 500));
		}
		if (!connection.energy || connection.energy.key !== key || connection.energy.ws !== connection.websocket) {
			connection.energy = new EnergyStats(connection.websocket, energy, (message) => this.logger.error(message));
			connection.energy.key = key;
		}
		connection.energyJinja = { key, jinja: await connection.energy.jinja() };
	} catch (err) {
		this.logger.error(`Unable to read energy statistics: ${err.message}`);
	}
	return connection.energyJinja && connection.energyJinja.key === key ? connection.energyJinja.jinja : "";
}

function buildHttpUrl(config) {
	if (config.useTLS){
		schema = "https"
	}
	else {
		schema = "http"
	}
	var url = `${schema}://${config.host}`;
	return url;
}


async function connect(payload) {
	const connectionConfig = {
		host: payload.host,
		port: payload.port,
		token: payload.token,
		ignoreCert: payload.ignoreCert,
		useTLS: payload.useTLS,
	};
	// Every page load sends CONNECT. Share one connection per module entry;
	// otherwise each load adds a websocket that repeats every state change.
	const key = JSON.stringify(connectionConfig);
	const existing = this.connections[payload.identifier];
	if (existing && existing.key === key) {
		await this.backoffWSConnection(payload.identifier, connectionConfig);
		return;
	}
	const hass = new HomeAssistant({...connectionConfig, host: this.buildHttpUrl(connectionConfig)});
	this.logger.info(`HomeAssistant connected for ${payload.identifier}`);
	this.connections[payload.identifier] = {
		hass,
		key,
		settings: connectionConfig,
		runs: {},
		entities: existing ? existing.entities : []
	};
	if (existing) {
		closeWebsocket(existing);
	}

	await this.backoffWSConnection(payload.identifier, connectionConfig)
}

function rawSocket(connection) {
	const ws = connection && connection.websocket;
	return ws && ws.rawClient && ws.rawClient.ws;
}

function closeWebsocket(connection) {
	const raw = rawSocket(connection);
	if (raw && typeof raw.terminate === "function") {
		raw.terminate();
	}
}

async function backoffWSConnection(identifier, connectionConfig) {
	const self = this;
	const connection = this.connections[identifier];
	// Already connected, or on its way: every open page asks to reconnect.
	const raw = rawSocket(connection);
	if (connection.connecting || (raw && raw.readyState === 1)) {
		return;
	}
	connection.connecting = true;
	var call = backoff.call(this.connectWebsocket, this, identifier, connectionConfig, function(err, res) {
		connection.connecting = false;
		if (err) {
			self.logger.info(`Unable to connect to Home Assistant for ${identifier}: ` + err.message);
		} else {
			self.logger.info(`Conected to Home Assistant for ${identifier} after ${call.getNumRetries()} retries`);	
		}
	});

	call.retryIf(function(err) {
		 return true; 
	});

	call.setStrategy(new backoff.ExponentialStrategy({
		initialDelay: 10,
		maxDelay: 10000
	}));

	call.start();
}

function connectWebsocket(obj, identifier, connectionConfig, callback) {
	var self = obj;
	const connection = self.connections[identifier];
	HomeAssistantWS.default({
		...connectionConfig,
		protocol: ((connectionConfig.useTLS) ? "wss" : "ws")
	})
		.then((hassWs) => {
			if (self.connections[identifier] !== connection) {
				// Replaced by a connection with other settings meanwhile.
				closeWebsocket({ websocket: hassWs });
				callback(null, hassWs);
				return;
			}
			self.connections[identifier].websocket = hassWs;
			// Changes were missed while disconnected: read the history again.
			connection.runs = {};
			hassWs.on("state_changed", onStateChangedEvent.bind(self));
			hassWs.on("ws_close", onWebsocketCloseEvent.bind(self));
			// Ping the server periodically. A connection that drops without a close
			// (e.g. over Wi-Fi) is otherwise never noticed, and updates silently stop.
			// Terminating the socket fires the close handler, which reconnects.
			const raw = hassWs.rawClient && hassWs.rawClient.ws;
			if (raw && typeof raw.ping === "function") {
				let alive = true;
				raw.on("pong", () => { alive = true; });
				const timer = setInterval(() => {
					if (raw.readyState !== 1) { clearInterval(timer); return; }
					if (!alive) {
						self.logger.info(`No pong from Home Assistant for ${identifier}; reconnecting`);
						clearInterval(timer);
						raw.terminate();
						return;
					}
					alive = false;
					raw.ping();
				}, 30000);
				raw.on("close", () => clearInterval(timer));
			}
			callback(null, hassWs);
		})
		.catch((err) => {
			self.logger.error(
				`Unable to connect to Home Assistant for module ${identifier} failed with message: `,
				err.message
			);
			callback(err, null);
		});
	return;
}

async function reconnectWebsocket(payload) {
	// Unknown identifiers were already rejected. Use the settings the entry is
	// connected with, as the page asking may still have older ones.
	this.logger.info(`Reconnecting to Home Assistant websocket for ${payload.identifier}`);
	await this.backoffWSConnection(payload.identifier, this.connections[payload.identifier].settings);
}

function onStateChangedEvent(event) {
	if (config.debuglogging) {
		this.logger.debug(`Got state change for ${event.data.entity_id}`);
	}
	for (const connection in this.connections) {
		for (const tracker of Object.values(this.connections[connection].runs)) {
			if (tracker.entity === event.data.entity_id) {
				tracker.add(event.data.new_state);
			}
		}
		// A watched entry matches the entity_id, or "device_class:<class>" matches
		// any entity whose old or new state has that device class.
		const keys = [event.data.entity_id];
		for (const st of [event.data.new_state, event.data.old_state]) {
			if (st && st.attributes && st.attributes.device_class) {
				keys.push("device_class:" + st.attributes.device_class);
			}
		}
		if (this.connections[connection].entities.some((e) => keys.includes(e))) {
			this.logger.debug(`Found listening connection (${connection}) for entity ${event.data.entity_id}`);
			this.sendSocketNotification("CHANGED_STATE", {
				identifier: connection,
				cause: event.data.entity_id,
			});
		}
	}
}

function onWebsocketCloseEvent(event) {
	for (const connection in this.connections) {
		if (event.target && event.target === rawSocket(this.connections[connection])) {
			this.logger.debug(`Hass WS Disconnected (${connection})`);
			this.sendSocketNotification("HASSWS_DISCONNECTED", {
				identifier: connection,
			});
		}
	}
}
