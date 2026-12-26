import "./polyfill.ts";
import type { PluginContext } from "emdash";
import type { SandboxedPlugin } from "emdash/plugin";
import { IMAGE_WIDTH, readRecipe, recipeData } from "../../src/recipe.ts";
import { panel, readWords } from "./panel.ts";
import { find, hasMarks, postPhoto } from "./text.ts";

const MEDIA = "/_emdash/api/media/file/";

/**
 * Full address of a photo for search engines, cut to a size.
 * EmDash's robots.txt closes /_emdash/, where uploads are, so this asks for the site's own resized copy.
 */
function imageFor(photo: string, height: number, site: string, page: string) {
	const url = new URL(photo, site);
	if (![site, new URL(page).origin].includes(url.origin) || !url.pathname.startsWith(MEDIA)) return url.href;
	return `${site}/_image?${new URLSearchParams({ href: url.pathname, w: String(IMAGE_WIDTH), h: String(height), f: "jpeg", fit: "cover" })}`;
}

const plugin: SandboxedPlugin = {
	hooks: {
		"page:metadata": async ({ page }, context) => {
			const ctx = context as PluginContext;
			if (page.kind !== "content" || !page.content) return null;
			const { collection, id } = page.content;
			const entry = await ctx.content?.get(collection, id);
			if (!entry) return null;
			const content = Object.values(entry.data).find(hasMarks);
			const saved = content ? find(content, await readWords(ctx)) : null;
			if (!saved) return null;

			const [credits] = (await ctx.bylines?.getEntriesBylines(collection, [entry.id])) ?? [];
			const authors = (credits?.bylines ?? []).map(({ byline }) => ({ name: byline.displayName, url: byline.websiteUrl }));
			if (!authors.length && page.articleMeta?.author) authors.push({ name: page.articleMeta.author, url: null });

			const site = new URL(page.siteUrl && URL.canParse(page.siteUrl) ? page.siteUrl : page.url).origin;
			const title = saved.title || page.pageTitle || (typeof entry.data.title === "string" ? entry.data.title : "");
			const graph = await recipeData(readRecipe({ ...saved, title, photo: saved.photo || page.image || postPhoto(entry.data) }), {
				authors,
				published: page.articleMeta?.publishedTime ?? entry.publishedAt,
				image: (photo, height) => imageFor(photo, height, site, page.url),
			});
			return graph && { kind: "jsonld", id: "recipe-card", graph };
		},
	},
	routes: {
		// For everybody who may edit the post. EmDash checks that before it asks the plugin.
		panel: { permission: "content:edit_own_drafts", handler: (route, ctx) => panel(ctx as unknown as PluginContext, route.ui, route.input) },
	},
};

export default plugin;
