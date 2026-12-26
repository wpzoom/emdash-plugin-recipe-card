import assert from "node:assert/strict";
import { test } from "node:test";
import { recipesPage } from "../src/page.ts";
import { createPlugin } from "../src/plugin.ts";

const recipe = (title, more) => ({ _type: "recipeCard", title, ...more });
const entry = (id, blocks, more) => ({ id, slug: id, status: "published", locale: "en", data: { title: `Post ${id}`, content: blocks }, ...more });
const field = (type) => ({ fields: [{ type }], titleField: null });

/** A site with these entries, listed in pages like EmDash does. */
function site(entries, collections = [{ slug: "posts", ...field("portableText") }], revisions = {}, votes = {}) {
	const asked = [];
	const content = {
		list: async (slug, { limit, cursor = "0" }) => {
			asked.push(slug);
			const all = entries[slug] ?? [];
			const end = Number(cursor) + limit;
			return { items: all.slice(Number(cursor), end), cursor: end < all.length ? String(end) : undefined };
		},
		getRevision: async (_slug, _id, revision) => {
			if (!revisions[revision]) throw new Error("no revision");
			return { data: revisions[revision] };
		},
		getPublicUrl: async (slug, id) => {
			if (id === "broken") throw new Error("no address");
			return `https://example.com/${slug}/${id}?a=1&b=2`;
		},
	};
	const open = async (input) => (await recipesPage({ input, content, storage: { ratings: { getMany: async (keys) => new Map(keys.filter((key) => votes[key]).map((key) => [key, votes[key]])) } }, schema: { listCollections: async () => collections } })).blocks.at(-1);
	return { open, asked };
}

test("lists every recipe and what it lacks", async () => {
	const { open, asked } = site(
		{ posts: [entry("a", [recipe("Soup", { photo: "/a.jpg" }), recipe("")]), entry("b", [{ _type: "block" }]), entry("c", [recipe("Cake")], { status: "draft" }), entry("broken", [recipe("Pie")])], notes: [entry("n", [recipe("Hidden")])] },
		[{ slug: "posts", ...field("portableText") }, { slug: "notes", ...field("string") }],
	);
	const table = await open({ type: "page_load", page: "/" });
	assert.deepEqual(table.rows.map((row) => [row.recipe, row.entry, row.status, row.needed]), [
		["Soup", "Post a", "published", "Nothing"],
		["No title", "Post a", "published", "Title, Photo"],
		["Cake", "Post c", "draft", "Photo"],
		["Pie", "Post broken", "published", "Photo"],
	]);
	assert.deepEqual(table.rows[0].edit.target, { kind: "content", collection: "posts", id: "a", locale: "en" });
	assert.equal(table.rows[0].test.target.url, "https://search.google.com/test/rich-results?url=https%3A%2F%2Fexample.com%2Fposts%2Fa%3Fa%3D1%26b%3D2");
	assert.equal(table.rows[2].test, undefined);
	assert.equal(table.rows[3].test, undefined);
	assert.equal(table.next_cursor, undefined);
	assert.deepEqual(asked, ["posts"]);
});

test("a draft is read as it was last edited, a published entry as readers see it", async () => {
	const { open } = site(
		{ posts: [entry("a", [], { status: "draft", draftRevisionId: "r1" }), entry("b", [recipe("Old")], { status: "draft", draftRevisionId: "gone" }), entry("c", [recipe("Live")], { draftRevisionId: "r2" }), entry("d", [recipe("Removed")], { status: "draft", draftRevisionId: "r3" })] },
		undefined,
		{ r1: { title: "New post", content: [recipe("New", { photo: "/a.jpg" })] }, r2: { title: "x", content: [recipe("Later")] }, r3: { title: "y", content: [] } },
	);
	assert.deepEqual((await open({ type: "page_load" })).rows.map((row) => [row.recipe, row.entry, row.needed]), [["New", "New post", "Nothing"], ["Old", "Post b", "Photo"], ["Live", "Post c", "Photo"]]);
});

test("many recipes come in parts, each one once", async () => {
	const many = (name, count) => Array.from({ length: count }, (_, i) => entry(`${name}${i}`, i % 3 ? [] : [recipe(`${name}${i}`, { photo: "/a.jpg" })]));
	const collections = ["posts", "pages", "empty"].map((slug) => ({ slug, ...field("portableText") }));
	const { open } = site({ posts: many("p", 700), pages: many("q", 130) }, collections);
	const seen = [];
	let input = { type: "page_load" };
	for (let i = 0; input && i < 100; i++) {
		const { rows, next_cursor } = await open(input);
		assert.ok(rows.length < 75);
		seen.push(...rows.map((row) => row.recipe));
		input = next_cursor && { type: "block_action", action_id: "more", value: { cursor: next_cursor } };
	}
	assert.equal(seen.length, 234 + 44);
	assert.equal(new Set(seen).size, seen.length);
});

test("an empty site, and requests that make no sense", async () => {
	const { open } = site({});
	assert.match((await open({ type: "page_load" })).empty_text, /No recipes yet/);
	for (const input of [undefined, null, "", { type: "block_action" }, ...["x", "{}", "null", '{"collection":5}', '{"collection":"gone"}'].map((cursor) => ({ type: "block_action", value: { cursor } }))]) assert.deepEqual((await open(input)).rows, []);
	const { routes } = createPlugin();
	assert.equal(routes.admin.permission, "content:read_drafts");
	assert.ok(!routes.admin.public);
});

test("shows the votes", async () => {
	const { open } = site({ posts: [entry("a", [recipe("Soup", { _key: "k1" }), recipe("Cake", { _key: "k2" })])] }, undefined, undefined, { "posts/a": { recipes: { k1: { sum: 14, count: 3 } } } });
	assert.deepEqual((await open({ type: "page_load", page: "/" })).rows.map((row) => row.rating), ["4.7 (3)", "None"]);
});
