import type { PluginContext } from "emdash";
import { STYLES, styleNamed } from "./recipe.ts";

/**
 * Replaces a saved style whose name is gone, and gives the one in use.
 * EmDash's settings page sends every setting back, and saves nothing when one of them is not in its list.
 * EmDash runs no hook after an update, so this is called where the plugin works anyway.
 */
export async function siteStyle(settings: Pick<PluginContext["settings"], "getVersioned" | "compareAndSet" | "compareAndDelete">) {
	const saved = await settings.getVersioned<unknown>("style");
	const style = styleNamed(saved?.value);
	if (saved && !(typeof saved.value === "string" && Object.hasOwn(STYLES, saved.value))) {
		// The revision keeps a choice that somebody makes at the same moment. A failure is tried again next time.
		await (style ? settings.compareAndSet("style", saved.revision, style) : settings.compareAndDelete("style", saved.revision)).catch(() => {});
	}
	return style ?? "base";
}
