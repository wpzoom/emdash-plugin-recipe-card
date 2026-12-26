import type { PluginDescriptor } from "emdash";
import manifest from "../package.json" with { type: "json" };

/** Register in astro.config.mjs: `emdash({ plugins: [recipes()] })`. */
export default function recipes(): PluginDescriptor {
	return {
		id: "recipes",
		displayName: "Recipes",
		description: "Adds a recipe card to posts and pages, with a print button and recipe data for search engines.",
		version: manifest.version,
		format: "native",
		entrypoint: "emdash-plugin-recipes/plugin",
		componentsEntry: "emdash-plugin-recipes/astro",
		options: {},
	};
}
