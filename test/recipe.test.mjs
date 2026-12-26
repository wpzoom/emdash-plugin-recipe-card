import assert from "node:assert/strict";
import { test } from "node:test";
import { safeJsonLdSerialize } from "emdash/page";
import { createPlugin } from "../src/plugin.ts";
import { DATA_VERSION, duration, findRecipes, isEmpty, LABELS, labels, readRecipe, recipeData, stampVersion } from "../src/recipe.ts";

const image = (photo) => new URL(photo, "https://example.com").href;
const full = {
	_type: "recipeCard",
	_key: "a",
	title: "Lemon cake",
	photo: "/_emdash/api/media/file/cake.jpg",
	summary: "A soft cake.",
	prepTime: 20,
	cookTime: 45,
	totalTime: 65,
	servings: "8 slices",
	ingredients: "For the cake:\n2 cups flour\n3 eggs\n\nFor the glaze:\n1 cup sugar",
	steps: [{ text: "Mix it all." }, { text: "Bake it.\nLet it cool.", photo: "https://cdn.example.com/bake.jpg" }],
	notes: "Keeps for 3 days.\nFreezes well.",
	course: "Dessert",
	cuisine: "French",
	keywords: "lemon, easy, Lemon,",
};

test("reads a full recipe", () => {
	assert.deepEqual(readRecipe(full), {
		title: "Lemon cake",
		photo: "/_emdash/api/media/file/cake.jpg",
		summary: "A soft cake.",
		prepTime: 20,
		cookTime: 45,
		totalTime: 65,
		servings: "8 slices",
		ingredients: [
			{ heading: "For the cake", items: ["2 cups flour", "3 eggs"] },
			{ heading: "For the glaze", items: ["1 cup sugar"] },
		],
		steps: [
			{
				heading: "",
				items: [
					{ text: "Mix it all.", photo: "" },
					{ text: "Bake it.", photo: "" },
					{ text: "Let it cool.", photo: "https://cdn.example.com/bake.jpg" },
				],
			},
		],
		notes: ["Keeps for 3 days.", "Freezes well."],
		course: "Dessert",
		cuisine: "French",
		keywords: ["lemon", "easy"],
	});
});

test("anything missing or of the wrong type reads as not filled in", () => {
	const empty = readRecipe({});
	assert.ok(isEmpty(empty));
	for (const value of [undefined, null, "", 0, [], "text", { title: "   ", steps: [{}], ingredients: "\n \n" }]) assert.deepEqual(readRecipe(value), empty);
	for (const value of [null, {}, [], [null], true, Number.NaN, Symbol.iterator]) {
		const wrong = Object.fromEntries(Object.keys(full).map((key) => [key, value]));
		assert.deepEqual(readRecipe(wrong), empty, String(value));
	}
	assert.ok(isEmpty(readRecipe({ keywords: "only, keywords" })));
	assert.ok(!isEmpty(readRecipe({ notes: "Just a note" })));
});

test("times are whole minutes above zero", () => {
	const time = (prepTime) => readRecipe({ prepTime }).prepTime;
	assert.deepEqual([15, "15", 15.4, " 15 "].map(time), [15, 15, 15, 15]);
	assert.deepEqual([0, -5, "", "soon", Infinity, 1e300, {}].map(time), [0, 0, 0, 0, 0, 0, 0]);
	assert.equal(readRecipe({ servings: 4 }).servings, "4");
});

test("pasted bullets, numbers and line ends are cleaned", () => {
	const recipe = readRecipe({
		ingredients: "• 2 eggs\r\n- 1 cup milk\r☐ salt\n* For the top:\n[ ] 2. thing\n1/2 lemon\n1.5 cups water",
		steps: [{ text: "1. Mix\n2) Bake\nStep 3: Cool\n12 minutes later, serve\n1.5 litres go in" }],
	});
	assert.deepEqual(recipe.ingredients, [
		{ heading: "", items: ["2 eggs", "1 cup milk", "salt"] },
		{ heading: "For the top", items: ["2. thing", "1/2 lemon", "1.5 cups water"] },
	]);
	assert.deepEqual(recipe.steps[0].items.map((step) => step.text), ["Mix", "Bake", "Cool", "12 minutes later, serve", "1.5 litres go in"]);
});

test("a heading holds until the next one", async () => {
	const recipe = readRecipe({ title: "Pie", photo: "/a.jpg", steps: [{ text: "Heat the oven." }, { heading: "For the sauce:", text: "Mix." }, { text: "Boil.", photo: "/b.jpg" }, { heading: "To serve" }] });
	assert.deepEqual(recipe.steps, [
		{ heading: "", items: [{ text: "Heat the oven.", photo: "" }] },
		{ heading: "For the sauce", items: [{ text: "Mix.", photo: "" }, { text: "Boil.", photo: "/b.jpg" }] },
		{ heading: "To serve", items: [] },
	]);
	assert.deepEqual((await recipeData(recipe, { image })).recipeInstructions, [
		{ "@type": "HowToStep", text: "Heat the oven." },
		{
			"@type": "HowToSection",
			name: "For the sauce",
			itemListElement: [{ "@type": "HowToStep", text: "Mix." }, { "@type": "HowToStep", text: "Boil.", image: "https://example.com/b.jpg" }],
		},
	]);
});

test("a photo is a web address or a file of the site", () => {
	const photo = (value) => readRecipe({ photo: value }).photo;
	for (const good of ["/a.jpg", "https://a.example/b.jpg?w=1", "http://a.example/b.jpg"]) assert.equal(photo(good), good);
	for (const bad of ["javascript:alert(1)", "data:image/svg+xml,x", "//evil.example/a.jpg", "/\\evil.example/a.jpg", "a.jpg", "https://a b", "https://%", { src: "/a.jpg" }]) assert.equal(photo(bad), "", String(bad));
	assert.deepEqual(readRecipe({ steps: [{ photo: "/a.jpg" }] }).steps, [{ heading: "", items: [{ text: "", photo: "/a.jpg" }] }]);
});

test("very long values are read quickly and kept whole", async () => {
	const long = "x".repeat(200_000);
	const started = performance.now();
	const recipe = readRecipe({ ...full, title: long, summary: `${" ".repeat(200_000)}a${" ".repeat(200_000)}b`, ingredients: "1 egg\n".repeat(20_000), keywords: ",".repeat(200_000) });
	const data = await recipeData(recipe, { image });
	assert.ok(performance.now() - started < 1000);
	assert.equal(data.name.length, 200_000);
	assert.equal(data.description, "a b");
	assert.equal(data.recipeIngredient.length, 20_000);
	assert.equal(data.keywords, undefined);
});

test("recipe data for search engines", async () => {
	const authors = [{ name: "Ana", url: "https://ana.example" }];
	assert.deepEqual(await recipeData(readRecipe(full), { image, authors, published: "2026-12-26T10:00:00.000Z" }), {
		"@context": "https://schema.org",
		"@type": "Recipe",
		name: "Lemon cake",
		image: ["https://example.com/_emdash/api/media/file/cake.jpg"],
		description: "A soft cake.",
		author: { "@type": "Person", name: "Ana", url: "https://ana.example" },
		datePublished: "2026-12-26T10:00:00.000Z",
		prepTime: "PT20M",
		cookTime: "PT45M",
		totalTime: "PT1H5M",
		recipeYield: "8 slices",
		recipeCategory: "Dessert",
		recipeCuisine: "French",
		keywords: "lemon, easy",
		recipeIngredient: ["2 cups flour", "3 eggs", "1 cup sugar"],
		recipeInstructions: [
			{ "@type": "HowToStep", text: "Mix it all." },
			{ "@type": "HowToStep", text: "Bake it." },
			{ "@type": "HowToStep", text: "Let it cool.", image: "https://cdn.example.com/bake.jpg" },
		],
	});
});

test("only what was filled in goes to search engines", async () => {
	const least = { title: "Toast", photo: "/toast.jpg" };
	assert.deepEqual(await recipeData(readRecipe(least), { image, authors: [{ name: "" }], published: null }), {
		"@context": "https://schema.org",
		"@type": "Recipe",
		name: "Toast",
		image: ["https://example.com/toast.jpg"],
	});
	assert.equal(await recipeData(readRecipe({ ...full, photo: "" }), { image }), null);
	assert.equal(await recipeData(readRecipe({ ...full, title: " " }), { image }), null);
	const two = await recipeData(readRecipe(least), { image, authors: [{ name: "Ana", url: "javascript:alert(1)" }, { name: "Bo", url: null }] });
	assert.deepEqual(two.author, [{ "@type": "Person", name: "Ana" }, { "@type": "Person", name: "Bo" }]);
	const times = await recipeData(readRecipe({ ...least, prepTime: 60, cookTime: 5, totalTime: 1500 }), { image });
	assert.deepEqual([times.prepTime, times.cookTime, times.totalTime], ["PT1H", "PT5M", "PT25H"]);
});

test("nothing typed in a recipe can leave the JSON", async () => {
	const nasty = `</script><script>alert("1")</script><!-- \u2028 & ' \\`;
	const data = await recipeData(readRecipe({ ...full, title: nasty, summary: nasty, ingredients: nasty, steps: [{ text: nasty }], course: nasty }), { image, authors: [{ name: nasty }] });
	const json = safeJsonLdSerialize(data);
	assert.doesNotMatch(json, /[<>\u2028\u2029]/);
	assert.deepEqual(JSON.parse(json), data);
});

test("recipes are found inside other blocks and get a version once", () => {
	const content = { title: "Post", content: [{ _type: "block" }, full, { _type: "columns", columns: [{ content: [{ _type: "recipeCard", title: "Two" }] }] }], n: null };
	assert.deepEqual(findRecipes(content).map((recipe) => recipe.title), ["Lemon cake", "Two"]);
	const stamped = stampVersion(content);
	assert.deepEqual(findRecipes(stamped).map((recipe) => recipe.dataVersion), [DATA_VERSION, DATA_VERSION]);
	assert.equal(content.content[1].dataVersion, undefined);
	assert.equal(stampVersion(stamped), stamped);
	assert.equal(stamped.content[0], content.content[0]);
	const date = new Date();
	const newer = { date, recipe: { _type: "recipeCard", dataVersion: 7 } };
	assert.equal(stampVersion(newer), newer);
	for (const value of [null, undefined, "", 1, []]) assert.equal(stampVersion(value), value);
});

test("times in words", () => {
	assert.equal(duration(45), "45 min");
	assert.equal(duration(60, "en"), "1 hr");
	assert.equal(duration(135, "en"), "2 hr 15 min");
	assert.match(duration(75, "de"), /^1 Std\. 15 Min\.$/);
	assert.equal(duration(5, "not a locale"), "5 min");
});

test("the card's words", () => {
	assert.deepEqual(labels({}), LABELS);
	assert.equal(labels({ notesLabel: " Tipps ", printLabel: "" }).notesLabel, "Tipps");
	assert.equal(labels({ printLabel: " " }).printLabel, LABELS.printLabel);
});

test("the plugin adds the data to pages with a recipe only", async () => {
	const plugin = createPlugin();
	const run = async (data, page = {}, bylines = []) => {
		const ctx = {
			site: { url: "https://example.com/" },
			content: { get: async () => data && { id: "1", data, publishedAt: "2026-01-02T00:00:00.000Z" } },
			bylines: { getEntriesBylines: async () => [{ entryId: "1", bylines }] },
		};
		const event = { page: { kind: "content", url: "http://localhost:4321/post", content: { collection: "posts", id: "1" }, ...page } };
		return plugin.hooks["page:metadata"].handler(event, ctx);
	};
	const [one, ...rest] = await run({ content: [full] }, {}, [{ byline: { displayName: "Ana", websiteUrl: null } }]);
	assert.equal(rest.length, 0);
	assert.equal(one.kind, "jsonld");
	assert.equal(one.graph.author.name, "Ana");
	assert.equal(one.graph.datePublished, "2026-01-02T00:00:00.000Z");
	// No image service here, so the photo's own address on the site's public domain.
	assert.deepEqual(one.graph.image, ["https://example.com/_emdash/api/media/file/cake.jpg"]);
	const other = "https://other.example/_emdash/api/media/file/a.jpg";
	assert.deepEqual((await run({ content: [{ ...full, photo: other }] }))[0].graph.image, [other]);
	assert.equal((await run({ content: [full] }, { articleMeta: { author: "Bo" } }))[0].graph.author.name, "Bo");
	assert.equal((await run({ content: [full, full] })).length, 2);
	assert.deepEqual(await run({ content: [{ ...full, photo: "" }] }), []);
	assert.equal(await run({ content: [] }), null);
	assert.equal(await run(null), null);
	assert.equal(await run({ content: [full] }, { kind: "custom" }), null);

	const saved = await plugin.hooks["content:beforeSave"].handler({ content: { title: "Post", content: [full] } });
	assert.equal(saved.title, "Post");
	assert.equal(saved.content[0].dataVersion, DATA_VERSION);
	assert.equal(await plugin.hooks["content:beforeSave"].handler({ content: { title: "Post" } }), undefined);
});
