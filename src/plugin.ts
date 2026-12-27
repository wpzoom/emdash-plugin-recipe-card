import { definePlugin, type PluginContext } from "emdash";
import manifest from "../package.json" with { type: "json" };
import { listRecipes } from "./page.ts";
import { average, entryKey, readRatings, vote } from "./ratings.ts";
import { BLOCK, CORNERS, DIETS, ENTRY_TAG, EXTRAS, findRecipes, IMAGE_WIDTH, JUMP, LABELS, NUTRIENTS, readRecipe, recipeData, stampVersion, STYLES, TOOLS, type Diet, type Nutrient } from "./recipe.ts";
import { siteStyle } from "./settings.ts";

/**
 * Full address of a photo, cut to a size for search engines.
 * Uploaded files live under /_emdash/, which EmDash's robots.txt closes, so this asks for the site's resized copy instead.
 */
async function imageFor(photo: string, height: number, siteUrl: string) {
	const { href: src, origin: host, pathname } = new URL(photo, siteUrl);
	// The image endpoint looks up media files in this site's own storage, whatever site the address names.
	if (host !== siteUrl && pathname.startsWith("/_emdash/")) return src;
	try {
		// Not getImage: for a page that is built ahead it fetches the photo from the live site, and a failure stops the build.
		const { getConfiguredImageService, imageConfig } = await import("astro:assets");
		const service = await getConfiguredImageService();
		// Astro's own types for the last two do not agree with each other.
		const rest = [imageConfig, console] as unknown as [Parameters<typeof service.getURL>[1], Parameters<typeof service.getURL>[2]];
		const url = await service.getURL({ src, width: IMAGE_WIDTH, height, fit: "cover", format: "jpeg" }, ...rest);
		return new URL(url, siteUrl).href;
	} catch {
		// A site without an image service.
		return src;
	}
}

const origin = (url?: string | null) => (url && URL.canParse(url) && /^https?:/i.test(url) ? new URL(url).origin : undefined);

const LOCAL = /^(?:localhost|127\.0\.0\.1|\[::1\])$/;

const options = (names: Record<string, string>) => Object.entries(names).map(([value, label]) => ({ value, label }));

export function createPlugin() {
	return definePlugin({
		id: "recipe-card",
		version: manifest.version,
		capabilities: ["content:read", "content:write", "content:revisions:read", "bylines:read", "schema:read"],
		storage: { ratings: { indexes: [] } },
		hooks: {
			"content:beforeSave": async ({ content }) => {
				const stamped = stampVersion(content);
				return stamped === content ? undefined : stamped;
			},
			"page:metadata": async ({ page }, ctx) => {
				if (page.kind !== "content" || !page.content) return null;
				const { collection, id } = page.content;
				const entry = await (ctx as PluginContext).content?.get(collection, id);
				const found = findRecipes(entry?.data).map(readRecipe);
				if (!entry || !found.length) return null;

				const key = entryKey(collection, entry.id);
				const [[credits], rated] = await Promise.all([
					ctx.bylines?.getEntriesBylines(collection, [entry.id]).then((all) => all ?? []) ?? [],
					ctx.settings.get<boolean>("ratings").then((on) => on !== false),
					// Only to replace an old name. The card has its own way to the settings.
					siteStyle(ctx.settings).catch(() => {}),
				]);
				// A page without its votes is better than no recipe data.
				const votes = rated ? await ctx.storage.ratings!.get(key).catch(() => null) : null;
				const authors = (credits?.bylines ?? []).map(({ byline }) => ({ name: byline.displayName, url: byline.websiteUrl }));
				if (!authors.length && page.articleMeta?.author) authors.push({ name: page.articleMeta.author, url: null });
				const siteUrl = origin(ctx.site.url) ?? origin(page.siteUrl) ?? new URL(page.url).origin;
				// Behind a proxy the page can have an address that only the server knows. Otherwise its own is
				// right: the site's can still be the one it was set up with.
				const { hostname, pathname, search } = new URL(page.url);
				const here = LOCAL.test(hostname) ? `${siteUrl}${pathname}${search}` : page.url;
				const address = URL.canParse(page.canonical ?? "") ? page.canonical! : here;

				const graphs = await Promise.all(
					found.map((recipe) =>
						recipeData(recipe, {
							authors,
							published: page.articleMeta?.publishedTime ?? entry.publishedAt,
							image: (photo, height) => imageFor(photo, height, siteUrl),
							url: address,
							rating: recipe.id ? average(votes, recipe.id) : null,
						}),
					),
				);
				return [
					...graphs.filter((graph) => graph !== null).map((graph) => ({ kind: "jsonld" as const, graph })),
					...(rated ? [{ kind: "meta" as const, name: ENTRY_TAG, content: key }] : []),
				];
			},
			"content:afterDelete": async ({ id, collection, permanent }, ctx) => {
				// From the trash an entry can come back.
				if (permanent) await ctx.storage.ratings!.delete(entryKey(collection, id));
			},
		},
		routes: {
			// The list names drafts, so it is for people who may read those.
			recipes: { methods: ["POST"], permission: "content:read_drafts", handler: (ctx) => listRecipes(ctx) },
			// For readers, so without signing in. They give numbers of votes and nothing about voters.
			ratings: { methods: ["GET"], public: true, handler: (ctx) => readRatings(ctx) },
			vote: { methods: ["POST"], public: true, handler: (ctx) => vote(ctx) },
			// For the previews. Writers see them too, and EmDash gives the settings only to people who may change them.
			look: {
				methods: ["GET"],
				permission: "content:read_drafts",
				handler: async (ctx) => {
					const [style, accentColor, corners] = await Promise.all([siteStyle(ctx.settings), ctx.settings.get("accentColor"), ctx.settings.get("corners")]);
					return { style, accentColor: typeof accentColor === "string" ? accentColor : "", corners: typeof corners === "string" && Object.hasOwn(CORNERS, corners) ? corners : "rounded" };
				},
			},
		},
		admin: {
			pages: [
				{ path: "/", label: "Recipes", icon: "cooking-pot" },
				{ path: "/style", label: "Card style", icon: "palette" },
			],
			settingsSchema: {
				style: { type: "select", label: "Card style", description: "To see them, open Card style in the menu under Plugins. A recipe can have its own.", options: options(STYLES), default: "base" },
				accentColor: { type: "string", label: "Accent colour", description: "For buttons, ticked boxes and numbers, such as #b3402e. Leave it empty for the usual colours of the style, or of the site. There is a colour picker under Card style in the menu." },
				corners: { type: "select", label: "Corners", options: options(CORNERS), default: "rounded" },
				...Object.fromEntries(Object.entries(TOOLS).map(([key, label]) => [key, { type: "boolean" as const, label, default: true }])),
				...Object.fromEntries(Object.entries(EXTRAS).map(([key, label]) => [key, { type: "boolean" as const, label, default: false }])),
				amazonTag: { type: "string", label: "Amazon partner tag", description: "Added to links to Amazon in the equipment, such as mysite-20. Only if you are in their programme." },
				...Object.fromEntries(
					Object.entries(LABELS).map(([key, usual], i) => [
						key,
						{
							type: "string" as const,
							label: `Your word for "${usual}"`,
							...(!i && { description: "The words on the card, for example for a site in another language. Leave a field empty for the usual word." }),
						},
					]),
				),
			},
			portableTextBlocks: [
				{
					type: BLOCK,
					label: "Recipe card",
					icon: "form",
					category: "Recipes",
					description: "Ingredients, steps, times and nutrition, for cooking and for printing",
					fields: [
						{ type: "text_input", action_id: "title", label: "Recipe title" },
						{ type: "media_picker", action_id: "photo", label: "Photo (Google needs one)", mime_type_filter: "image/" },
						{ type: "text_input", action_id: "summary", label: "Summary", multiline: true },
						{ type: "number_input", action_id: "prepTime", label: "Prep time in minutes", min: 0 },
						{ type: "number_input", action_id: "cookTime", label: "Cook time in minutes", min: 0 },
						{ type: "number_input", action_id: "restTime", label: "Rest time in minutes, for cooling or rising", min: 0 },
						{ type: "number_input", action_id: "totalTime", label: "Total time in minutes", min: 0 },
						{ type: "text_input", action_id: "servings", label: "Servings", placeholder: "4, or 12 cookies" },
						{
							type: "text_input",
							action_id: "ingredients",
							label: "Ingredients, one per line. End a line with a colon to make it a heading.",
							placeholder: "For the dough:\n2 cups flour\n1 tsp salt",
							multiline: true,
						},
						{
							type: "repeater",
							action_id: "steps",
							label: "Steps",
							item_label: "step",
							fields: [
								// First, because EmDash titles the row with the first text, and a long one stretches the form past its edge.
								{ type: "text_input", action_id: "heading", label: "Heading above these steps, if they need one", placeholder: "For the sauce" },
								{ type: "text_input", action_id: "text", label: "What to do. Several lines make several steps. Add [clip 1:05-1:40] for a moment in the video, or [timer 25 min] for your own timer.", multiline: true },
								{ type: "media_picker", action_id: "photo", label: "Photo", mime_type_filter: "image/" },
							],
						},
						{ type: "text_input", action_id: "notes", label: "Notes", multiline: true },
						{
							type: "repeater",
							action_id: "equipment",
							label: "Equipment",
							item_label: "item",
							fields: [
								{ type: "text_input", action_id: "name", label: "Name", placeholder: "Cast iron pan" },
								{ type: "text_input", action_id: "link", label: "Address of a shop page, if you have one", placeholder: "https://" },
								{ type: "media_picker", action_id: "photo", label: "Photo", mime_type_filter: "image/" },
							],
						},
						{ type: "text_input", action_id: "difficulty", label: "Difficulty", placeholder: "Easy" },
						{ type: "text_input", action_id: "course", label: "Course", placeholder: "Dessert" },
						{ type: "text_input", action_id: "cuisine", label: "Cuisine", placeholder: "Italian" },
						{
							type: "text_input",
							action_id: "keywords",
							label: "Keywords for search engines, separated by commas. Not shown on the card.",
							placeholder: "quick, summer",
						},
						...(Object.keys(DIETS) as Diet[]).map((diet) => ({ type: "toggle" as const, action_id: diet, label: LABELS[`${diet}Label`] })),
						// Text for the grams: this form's number field refuses decimals.
						...(Object.keys(NUTRIENTS) as Nutrient[]).map((name) =>
							name === "calories"
								? { type: "number_input" as const, action_id: name, label: "Calories in one serving", min: 0 }
								: { type: "text_input" as const, action_id: name, label: `${LABELS[`${name}Label`]} in one serving, in ${NUTRIENTS[name][0] === "mg" ? "milligrams" : "grams"}` },
						),
						{ type: "text_input", action_id: "video", label: "Video, the address of its YouTube or Vimeo page", placeholder: "https://www.youtube.com/watch?v=..." },
						{ type: "text_input", action_id: "videoDate", label: "Day the video was put online (Google needs it)", placeholder: "2026-12-31" },
						{ type: "text_input", action_id: "social", label: "This recipe on Instagram, TikTok, YouTube, Facebook or Pinterest, one address per line", multiline: true },
						{ type: "select", action_id: "style", label: "Card style for this recipe. For pictures, close this and see Recipe card beside the text.", options: [{ label: "Same as in the settings", value: "same" }, ...options(STYLES)] },
					],
				},
				{
					type: JUMP,
					label: "Jump to recipe",
					icon: "link",
					category: "Recipes",
					description: "A button for the top of the post, down to the recipe card",
					fields: [{ type: "text_input", action_id: "label", label: "Text on the button, if not the usual one", placeholder: LABELS.jumpLabel }],
				},
			],
		},
	});
}
