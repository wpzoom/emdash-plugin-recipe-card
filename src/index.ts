import type { PluginDescriptor } from "emdash";
import manifest from "../package.json" with { type: "json" };

/** Register in astro.config.mjs: `emdash({ plugins: [recipeCard()] })`. */
export default function recipeCard(): PluginDescriptor {
	return {
		id: "recipe-card",
		displayName: "Recipe card",
		description: "Adds a recipe card to posts and pages, with adjustable servings, timers, star ratings, printing and recipe data for search engines.",
		version: manifest.version,
		format: "native",
		entrypoint: "emdash-plugin-recipe-card/plugin",
		componentsEntry: "emdash-plugin-recipe-card/astro",
		adminEntry: "emdash-plugin-recipe-card/admin",
		options: {},
	};
}
