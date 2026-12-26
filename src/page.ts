/** The Recipes page in the admin: every recipe, and what it lacks for Google. EmDash draws it from the blocks this returns. */
import type { RouteContext } from "emdash";
import { check, findRecipes, readRecipe } from "./recipe.ts";

/** Few enough for one request, on Cloudflare too. A button brings the next ones. */
const ROWS = 25;
const ENTRIES = 50;
const MOST_ENTRIES = 500;
/** Field types a block can be in. */
const HOLDS_BLOCKS = ["portableText", "blocks", "json", "repeater"];
const GOOGLE_TEST = "https://search.google.com/test/rich-results";

/** Where the next page starts: a collection, and EmDash's own mark inside it. */
interface Place {
	collection: string;
	cursor?: string;
}
function readPlace(input: unknown): Place | null {
	try {
		const { type, value } = input as { type?: string; value?: { cursor?: string } };
		const place = type === "block_action" && value?.cursor ? JSON.parse(value.cursor) : null;
		return typeof place?.collection === "string" ? { collection: place.collection, cursor: typeof place.cursor === "string" ? place.cursor : undefined } : null;
	} catch {
		return null;
	}
}

export async function recipesPage(ctx: Pick<RouteContext, "input" | "content" | "schema">) {
	const collections = ((await ctx.schema?.listCollections()) ?? []).filter(({ fields }) => fields.some((field) => HOLDS_BLOCKS.includes(field.type)));
	const start = readPlace(ctx.input);
	const first = start ? collections.findIndex(({ slug }) => slug === start.collection) : 0;

	const rows: Array<Record<string, unknown>> = [];
	let next: Place | null = null;
	let read = 0;
	for (let i = Math.max(0, first); i < collections.length && !next; i++) {
		const { slug, titleField } = collections[i]!;
		let cursor = i === first ? start?.cursor : undefined;
		do {
			const { items, cursor: following } = await ctx.content!.list(slug, { limit: ENTRIES, cursor });
			for (const { id, data, status, locale, slug: name } of items) {
				const recipes = findRecipes(data);
				if (!recipes.length) continue;
				// Only a published page has an address that Google can open.
				const address = status === "published" ? await ctx.content!.getPublicUrl?.(slug, id).catch(() => null) : null;
				const entry = String(data[titleField ?? "title"] ?? data.title ?? data.name ?? name ?? id);
				for (const recipe of recipes) {
					const { needed, useful } = check(recipe);
					rows.push({
						recipe: readRecipe(recipe).title || "No title",
						entry,
						status,
						needed: needed.join(", ") || "Nothing",
						useful: useful.join(", ") || "Nothing",
						edit: { type: "link", label: "Edit", target: { kind: "content", collection: slug, id, ...(locale && { locale }) } },
						...(address &&
							!/^https?:\/\/(?:localhost|127\.|\[::1\])/.test(address) && {
								test: { type: "link", label: "Test in Google", target: { kind: "external", url: `${GOOGLE_TEST}?url=${encodeURIComponent(address)}` } },
							}),
					});
				}
			}
			cursor = following;
			read += items.length;
			if (rows.length >= ROWS || read >= MOST_ENTRIES) {
				const after = collections[i + 1];
				next = cursor ? { collection: slug, cursor } : after ? { collection: after.slug } : null;
				if (next) break;
			}
		} while (cursor);
	}

	return {
		blocks: [
			{ type: "header", text: "Recipes" },
			{
				type: "section",
				text: "What each recipe lacks for Google. Without a title and a photo it cannot show up as a recipe. The rest helps, and you can leave out what does not fit. A published recipe with changes that are not published yet is listed as readers see it.",
			},
			{
				type: "table",
				page_action_id: "more",
				columns: [
					{ key: "recipe", label: "Recipe" },
					{ key: "entry", label: "In" },
					{ key: "status", label: "Status", format: "badge" },
					{ key: "needed", label: "Google needs" },
					{ key: "useful", label: "Worth adding" },
					{ key: "edit", label: "", format: "element" },
					{ key: "test", label: "", format: "element" },
				],
				rows,
				...(next && { next_cursor: JSON.stringify(next) }),
				empty_text: next ? undefined : start ? "No more recipes." : "No recipes yet. Open a post, type /recipe and choose Recipe card.",
			},
		],
	};
}
