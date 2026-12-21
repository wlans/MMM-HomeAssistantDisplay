/* Magic Mirror
 * Module: MMM-HomeAssistantDisplay
 *
 * By Brian Towles <brian@towles.com>
 * MIT Licensed.
 */

Module.register("MMM-HomeAssistantDisplay", {
	result: {},
	defaults: {
		title: "Home Assistant",
		host: "hassio.local",
		port: "8123",
		useTLS: false,
		ignoreCert: true,
		token: "",
		debuglogging: false,
		useModuleTrigger: false, // Corrected typo: useModuleTigger -> useModuleTrigger
		useModuleTigger: false, // For backwards compatibility
		moduleTriggerTemplate: "",
		moduleTriggerEntities: false,
		animationSpeed: 3000,
		sections: [],
		class: "",
		// true, or an options object, to show the animated washer and dryer.
		// See laundry/laundry.js for the options.
		laundry: false,
		// true, or an options object, to show the animated make-up air vent,
		// 3D printer and dishwasher. See visuals/visuals.js for the options.
		makeupAir: false,
		printer: false,
		dishwasher: false,
		// true, or an options object, to show energy use, the month's
		// estimated bill and top circuits. See energy/energy.js.
		energy: false,
		// Free key from https://apps.openei.org/services/api/signup/, to price
		// `energy` at the utility's current rate. Only used with `energy` on.
		openeiApiKey: ""
	},
	requiresVersion: "2.1.0", // Required version of MagicMirror
	start: function () {
		var self = this;
		//Flag for check if module is loaded
		this.loaded = false;
		this.displayModule = false;
		this.config.identifier = this.identifier;
		this.setupVisuals();
		this.sendSocketNotification("CONNECT", this.config);

		// Setup the watched entity for the module display
		if ((this.config.useModuleTrigger || this.config.useModuleTigger) && this.config.moduleTriggerEntities) { 
			for (const entity in this.config.moduleTriggerEntities) {
				this.sendSocketNotification("SET_WATCHED_ENTITY", {
					identifier: this.identifier,
					entity: this.config.moduleTriggerEntities[entity]
				});
			}
		} else {
			this.displayModule = true;
		}

		if (this.config.sections) {
			for (const sectioid in this.config.sections) {
				const section = this.config.sections[sectioid];
				for (const entity in section.triggerEntities) {
					this.sendSocketNotification("SET_WATCHED_ENTITY", {
						identifier: this.identifier,
						entity: section.triggerEntities[entity]
					});
				}
				// Set up a timer to trigger re-rendering outside of any entity state update
				if (section.refreshTimer) {
					// The rendered result updates the DOM, and only if it changed.
					setInterval(() => {
						this.renderTemplates("timeout");
					}, section.refreshTimer * 1000);
				}
			}
		}
		this.renderTemplates("foo");
		self.updateDom(self.config.animationSpeed);
	},
	// Built-in displays: show only the ones enabled by `laundry`, `makeupAir`, `energy`,
	// `printer` and `dishwasher`. Any configured sections are then ignored.
	setupVisuals: function () {
		const sections = [];
		const classes = this.config.class ? [this.config.class] : [];
		if (this.config.laundry) {
			if (typeof laundrySections === "function") {
				sections.push(...laundrySections(this.config.laundry));
				classes.push("laundry");
			} else {
				Log.error(`${this.name}: laundry/laundry.js did not load; laundry display disabled.`);
			}
		}
		if (this.config.makeupAir || this.config.printer || this.config.dishwasher) {
			if (typeof haVisualSections === "function") {
				sections.push(...haVisualSections(this.config));
			} else {
				Log.error(`${this.name}: visuals/visuals.js did not load; make-up air, printer and dishwasher displays disabled.`);
			}
		}
		if (this.config.energy) {
			if (typeof energySection === "function") {
				sections.push(energySection(this.config.energy, this.config.openeiApiKey));
			} else {
				Log.error(`${this.name}: energy/energy.js did not load; energy display disabled.`);
			}
		}
		if (sections.length > 0) {
			this.config.sections = sections;
			this.config.class = classes.join(" ");
		}
	},
	// Markup for a section's rendered template.
	sectionHtml: function (section) {
		if (section.laundryArt) {
			return laundryArtHtml(section.laundryArt, section.render);
		}
		if (section.visual) {
			return haVisualHtml(section.visual, section.render);
		}
		if (section.energyDisplay) {
			return energyHtml(section, section.render);
		}
		return section.render;
	},
	isEmpty: function (obj) {
		for (var key in obj) {
			if (obj.hasOwnProperty(key)) {
				return false;
			}
		}
		return true;
	},
	getDom: function () {
		var self = this;
		var wrapper = document.createElement("div");
		// Section elements currently in the DOM, so a changed section can be
		// updated in place without rebuilding (and restarting animations in)
		// the other sections.
		this.sectionElements = {};
		if (this.config.class) {
			wrapper.className += this.config.class;
		}

		if (!this.displayModule) {
			this.hide();
			return wrapper;
		}
		this.show();

		for (const section in this.config.sections) {
			if (this.config.sections[section].render) {
				var sectionWrapper = document.createElement("div");
				sectionWrapper.className += " section_" + section;
				if (this.config.sections[section].class) {
					sectionWrapper.className += " " + this.config.sections[section].class;
				}
				sectionWrapper.innerHTML = this.sectionHtml(this.config.sections[section]);
				wrapper.appendChild(sectionWrapper);
				this.sectionElements[section] = sectionWrapper;
			}
		}
		return wrapper;
	},

	getHeader: function () {
		// If the module is configured to use a trigger to control its visibility,
		// and the trigger currently indicates the module should be hidden,
		// then do not return a title, so no header is rendered.
		if ((this.config.useModuleTrigger || this.config.useModuleTigger) && !this.displayModule) {
			return null;
		}
		// Otherwise, return the configured title.
		return this.config.title;
	},

	getScripts: function () {
		const scripts = [];
		if (this.config.laundry) {
			scripts.push(this.file("laundry/laundry.js"));
		}
		if (this.config.makeupAir || this.config.printer || this.config.dishwasher) {
			scripts.push(this.file("visuals/visuals.js"));
		}
		if (this.config.energy) {
			scripts.push(this.file("energy/energy.js"));
		}
		return scripts;
	},

	getStyles: function () {
		const styles = ["modules/MMM-HomeAssistantDisplay/node_modules/@mdi/font/css/materialdesignicons.min.css"];
		if (this.config.laundry) {
			styles.push(this.file("laundry/laundry.css"));
		}
		if (this.config.makeupAir || this.config.printer || this.config.dishwasher) {
			styles.push(this.file("visuals/visuals.css"));
		}
		if (this.config.energy) {
			styles.push(this.file("energy/energy.css"));
		}
		return styles;
	},

	// Load translations files
	getTranslations: function () {
		//FIXME: This can be load a one file javascript definition
		return {
			en: "translations/en.json",
			es: "translations/es.json"
		};
	},

	updateState: function (state) {
		if (this.entities.hasOwnProperty(state.entity_id)) {
			this.entities[state.entity_id].updateState(state);
		}
	},

	renderTemplates: function (causingEntity) {
		if ((this.config.useModuleTrigger || this.config.useModuleTigger) && this.config.moduleTriggerTemplate) { 
			this.sendSocketNotification("RENDER_MODULE_DISPLAY_TEMPLATE", {
				identifier: this.identifier,
				template: this.config.moduleTriggerTemplate
			});
		}
		for (const sectionId in this.config.sections) {
			this.sendSocketNotification("RENDER_SECTION_DISPLAY_TEMPLATE", {
				identifier: this.identifier,
				section: sectionId,
				run: this.config.sections[sectionId].run,
				energy: this.config.sections[sectionId].energy,
				template: this.config.sections[sectionId].displayTemplate
			});
		}
	},

	// socketNotificationReceived from helper
	socketNotificationReceived: function (notification, payload) {
		if (payload.identifier === this.identifier) {
			switch (notification) {
				case "MODULE_DISPLAY_RENDERED": {
					const render = String(payload.render).trim().toLowerCase();
					const display = render === "true" || render === "on";
					if (display === this.displayModule) {
						break;
					}
					this.displayModule = display;
					this.updateDom();
					break;
				}
				case "CHANGED_STATE":
					// Each rendered template updates the DOM when its result arrives.
					this.renderTemplates(payload.cause);
					break;
				case "SECTION_DISPLAY_RENDERED": {
					const section = this.config.sections[payload.section];
					// Results go to every open page. Skip those requested by a
					// page still running another version or config.
					if (!section || (payload.template !== undefined && payload.template !== section.displayTemplate)) {
						break;
					}
					// The REST client parses responses as JSON, so a template
					// error arrives as an object ({ message }) instead of text.
					if (payload.render !== null && typeof payload.render === "object") {
						Log.error(`${this.name}: template error in section ${payload.section}${section.class ? ` (${section.class})` : ""}: ${payload.render.message || JSON.stringify(payload.render)}`);
						break;
					}
					const render = payload.render === undefined || payload.render === null ? "" : String(payload.render).trim();
					if (render === section.render) {
						// Unchanged: leave the DOM, and any running CSS animation, alone.
						break;
					}
					if (section.visual && section.render !== undefined && haVisualHolds(render)) {
						break;
					}
					const hadContent = Boolean(section.render);
					section.render = render;
					const el = this.sectionElements && this.sectionElements[payload.section];
					if (render && hadContent && el && el.isConnected && this.displayModule) {
						// Replace only this section's markup. A built-in drawing
						// stays in place and only changes its state.
						if (section.laundryArt) {
							laundryArtUpdate(el, section.laundryArt, render);
						} else if (section.visual) {
							haVisualUpdate(el, section.visual, render);
						} else if (section.energyDisplay) {
							energyUpdate(el, section, render);
						} else {
							el.innerHTML = render;
						}
						break;
					}
					this.updateDom();
					break;
				}
				case "HASSWS_DISCONNECTED":
					this.sendSocketNotification("RECONNECT_WS", this.config);
					break;
				default:
					break;
			}
		}
	}
});
