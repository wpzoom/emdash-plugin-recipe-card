/** For the Recipes page in the admin: every recipe, and what it lacks for Google. `src/admin/Recipes.tsx` draws it. */
import type { RouteContext } from "emdash";
import { average, entryKey } from "./ratings.ts";
import { check, findRecipes, readRecipe } from "./recipe.ts";

/** Few enough for one request, on Cloudflare too. A button brings the next ones. */
const ROWS = 25;
const ENTRIES = 50;
const MOST_ENTRIES = 500;
/** Field types a block can be in. */
const HOLDS_BLOCKS = ["portableText", "blocks", "json", "repeater"];
const GOOGLE_TEST = "https://search.google.com/test/rich-results";

type Item = Awaited<ReturnType<NonNullable<RouteContext["content"]>["list"]>>["items"][number];

/** Where the next page starts: a collection, and EmDash's own mark inside it. */
export interface Place {
	collection: string;
	cursor?: string;
}
function readPlace(input: unknown): Place | null {
	const from = (input as { from?: Partial<Place> | null } | null | undefined)?.from;
	return typeof from?.collection === "string" ? { collection: from.collection, cursor: typeof from.cursor === "string" ? from.cursor : undefined } : null;
}

export type Listed = Awaited<ReturnType<typeof listRecipes>>;

export async function listRecipes(ctx: Pick<RouteContext, "input" | "content" | "schema" | "storage">) {
	const collections = ((await ctx.schema?.listCollections()) ?? []).filter(({ fields }) => fields.some((field) => HOLDS_BLOCKS.includes(field.type)));
	const start = readPlace(ctx.input);
	const first = start ? collections.findIndex(({ slug }) => slug === start.collection) : 0;

	// EmDash keeps the later edits of a draft apart from the entry, so whether one has a recipe is known only after the next step.
	const entries: Array<{ collection: string; titleField?: string | null; item: Item; draft: string | null }> = [];
	let found = 0;
	let next: Place | null = null;
	let read = 0;
	for (let i = Math.max(0, first); i < collections.length && !next; i++) {
		const { slug, titleField } = collections[i]!;
		let cursor = i === first ? start?.cursor : undefined;
		do {
			const { items, cursor: following } = await ctx.content!.list(slug, { limit: ENTRIES, cursor });
			for (const item of items) {
				const recipes = findRecipes(item.data).length;
				const draft = (item.status !== "published" && item.draftRevisionId) || null;
				if (!recipes && !draft) continue;
				entries.push({ collection: slug, titleField, item, draft });
				found += recipes || 1;
			}
			cursor = following;
			read += items.length;
			if (found >= ROWS || read >= MOST_ENTRIES) {
				const after = collections[i + 1];
				next = cursor ? { collection: slug, cursor } : after ? { collection: after.slug } : null;
				if (next) break;
			}
		} while (cursor);
	}

	// One question for all of them, so before the many that follow.
	const votes = entries.length ? await ctx.storage.ratings!.getMany(entries.map(({ collection, item }) => entryKey(collection, item.id))).catch(() => null) : null;
	// Last, because Cloudflare's free plan allows few questions to the database. One that is refused here costs a detail, not the page.
	const drafts = await Promise.all(entries.map(({ collection, item, draft }) => (draft ? ctx.content!.getRevision?.(collection, item.id, draft).catch(() => null) : null)));
	const listed = entries.map((entry, i) => ({ ...entry, data: drafts[i]?.data ?? entry.item.data })).filter(({ data }) => findRecipes(data).length);
	// Only a published page has an address that Google can open.
	const addresses = await Promise.all(listed.map(({ collection, item }) => (item.status === "published" ? ctx.content!.getPublicUrl?.(collection, item.id).catch(() => null) : null)));
	const rows = listed.flatMap(({ collection, titleField, item: { id, slug, status, locale }, data }, i) => {
		const address = addresses[i];
		const entry = String(data[titleField ?? "title"] ?? data.title ?? data.name ?? slug ?? id);
		return findRecipes(data).map((recipe) => {
			const { needed, useful } = check(recipe);
			const { id: block, title } = readRecipe(recipe);
			const rating = average(votes?.get(entryKey(collection, id)), block);
			return {
				recipe: title || "No title",
				entry,
				status,
				needed,
				useful,
				rating: rating ? `${rating.value} (${rating.count})` : votes ? "None" : "Not known",
				collection,
				id,
				locale: locale ?? null,
				test: address && !/^https?:\/\/(?:localhost|127\.|\[::1\])/.test(address) ? `${GOOGLE_TEST}?url=${encodeURIComponent(address)}` : null,
			};
		});
	});
	return { rows, next };
}
