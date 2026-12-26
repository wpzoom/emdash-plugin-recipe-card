import assert from "node:assert/strict";
import { test } from "node:test";
import { safeJsonLdSerialize } from "emdash/page";
import { createPlugin } from "../src/plugin.ts";
import { check, DATA_VERSION, duration, findRecipes, isEmpty, LABELS, labels, look, readRecipe, recipeData, stampVersion } from "../src/recipe.ts";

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
		diets: [],
		nutrition: [],
		video: null,
	});
});

test("diets and nutrition", async () => {
	const more = { ...full, vegetarian: true, vegan: false, dairyFree: true, calories: 380, fat: "12.5", saturatedFat: "6,5 g", carbs: " 56 g ", sugar: 0, protein: "a lot", sodium: "1,200 mg", fiber: "4 mg" };
	const recipe = readRecipe(more);
	assert.deepEqual(recipe.diets, ["vegetarian", "dairyFree"]);
	assert.deepEqual(recipe.nutrition.map(({ name, amount }) => [name, amount]), [["calories", 380], ["fat", 12.5], ["saturatedFat", 6.5], ["carbs", 56], ["sugar", 0], ["sodium", 1200]]);
	const data = await recipeData(recipe, { image });
	assert.deepEqual(data.suitableForDiet, ["https://schema.org/VegetarianDiet"]);
	assert.deepEqual(data.nutrition, { "@type": "NutritionInformation", calories: "380 calories", fatContent: "12.5 g", saturatedFatContent: "6.5 g", carbohydrateContent: "56 g", sugarContent: "0 g", sodiumContent: "1200 mg" });
	assert.equal((await recipeData(readRecipe({ ...more, servings: "" }), { image })).nutrition, undefined);
	assert.equal((await recipeData(readRecipe({ ...full, dairyFree: true }), { image })).suitableForDiet, undefined);
	assert.deepEqual(check(more).useful, ["Fiber as a number", "Protein as a number"]);
});

test("videos", async () => {
	const player = (video) => readRecipe({ video }).video?.player;
	const youtube = "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ";
	for (const address of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s", "youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?si=abc", "https://m.youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube.com/embed/dQw4w9WgXcQ", "http://youtube.com/live/dQw4w9WgXcQ"]) assert.equal(player(address), youtube, address);
	assert.equal(player("https://vimeo.com/76979871"), "https://player.vimeo.com/video/76979871?dnt=1");
	assert.equal(player("https://vimeo.com/76979871/ab12cd34ef"), "https://player.vimeo.com/video/76979871?h=ab12cd34ef&dnt=1");
	for (const address of ["https://vimeo.com/showcase/1234567/video/76979871", "https://vimeo.com/groups/12345/videos/76979871", "https://vimeo.com/channels/staffpicks/76979871"]) assert.equal(player(address), "https://player.vimeo.com/video/76979871?dnt=1", address);
	assert.equal(player("https://player.vimeo.com/video/76979871?h=ab12"), "https://player.vimeo.com/video/76979871?h=ab12&dnt=1");
	for (const bad of ["", "soup", "https://youtube.com/", "https://youtube.com/@name", "https://youtube.com/watch?v=\"><script>", "https://evil.example/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.example/embed/dQw4w9WgXcQ", "javascript:alert(1)", "https://vimeo.com/about", {}]) assert.equal(player(bad), undefined, String(bad));

	const link = "https://youtu.be/dQw4w9WgXcQ";
	const data = async (more) => (await recipeData(readRecipe({ ...full, ...more }), { image })).video;
	assert.deepEqual(await data({ video: link, videoDate: "2026-02-28" }), { "@type": "VideoObject", name: "Lemon cake", description: "A soft cake.", thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg", uploadDate: "2026-02-28", embedUrl: youtube });
	assert.equal((await data({ video: "https://vimeo.com/76979871", videoDate: "2026-02-28" })).thumbnailUrl, "https://example.com/_emdash/api/media/file/cake.jpg");
	for (const videoDate of [undefined, "", "2026-02-30", "28.02.2026", "2026-13-01", "soon"]) assert.equal(await data({ video: link, videoDate }), undefined, videoDate);
	assert.deepEqual(check({ ...full, calories: 1, video: link }).useful, ["Date of the video"]);
	assert.deepEqual(check({ ...full, calories: 1, video: "soup" }).useful, ["Video address that works"]);
});

test("what a recipe lacks", () => {
	assert.deepEqual(check({ ...full, calories: 200 }), { needed: [], useful: [] });
	const empty = check({});
	assert.deepEqual(empty.needed, ["Title", "Photo"]);
	assert.deepEqual(empty.useful, ["Ingredients", "Steps", "Summary", "Total time", "Servings", "Course", "Cuisine", "Keywords", "Calories"]);
	assert.ok(!check({ prepTime: 5, cookTime: 5 }).useful.includes("Total time"));
	assert.ok(check({ prepTime: 5 }).useful.includes("Total time"));
	assert.deepEqual(check(null), empty);
});

test("the look of the card", () => {
	assert.deepEqual(look({}), { style: "simple", accent: null, servingsButtons: true, ingredientCheckboxes: true, cookMode: true });
	assert.equal(look({ style: "panel" }).style, "panel");
	assert.equal(look({ style: "panel" }, "photo").style, "photo");
	assert.equal(look({ style: "panel" }, "same").style, "panel");
	assert.equal(look({ style: "toString" }, {}).style, "simple");
	assert.equal(look({ cookMode: false }).cookMode, false);
	assert.deepEqual(look({ accentColor: "#B3402E" }).accent, { color: "#b3402e", text: "#fff" });
	assert.deepEqual(look({ accentColor: "fc0" }).accent, { color: "#ffcc00", text: "#000" });
	for (const bad of ["red", "#12", "#12345678", "url(x)", "#fff;color:red", 5]) assert.equal(look({ accentColor: bad }).accent, null, String(bad));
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
