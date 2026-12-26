// The built plugin in EmDash's sandbox.
import { createPluginRuntimeTestHost, type PluginRuntimeTestHost } from "@emdash-cms/plugin-test";
import { afterAll, beforeAll, expect, test } from "vitest";
import { find, mark, postPhoto, readForm, WORDS, write, type Block } from "../src/text.ts";

const SITE = "https://food.example";
const FORM = {
	title: "Pumpkin soup",
	summary: "Smooth and warm.",
	prepTime: 15,
	cookTime: 60,
	totalTime: 75,
	servings: "6 bowls",
	ingredients: "- 1 kg pumpkin\n- 1 onion\nFor the topping:\n2 tbsp seeds",
	steps: "1. Cut the pumpkin.\n2. Cook for 25 minutes.\nFor the topping:\nRoast the seeds.",
	notes: "Keeps for three days.",
	course: "Soup",
	cuisine: "French",
	calories: 180,
};

let host: PluginRuntimeTestHost;
beforeAll(async () => {
	host = await createPluginRuntimeTestHost();
	await host.fixtures.site({ name: "Food", url: SITE });
	await host.fixtures.collection({
		slug: "posts",
		label: "Posts",
		supports: ["drafts", "revisions"],
		fields: [
			{ slug: "title", label: "Title", type: "string" },
			{ slug: "featured_image", label: "Photo", type: "image" },
			{ slug: "content", label: "Content", type: "portableText" },
		],
	} as never);
});
afterAll(() => host.dispose());

const span = (text: string) => ({ _type: "span", _key: "s", text, marks: [] });
const p = (text: string, more: Partial<Block> = {}): Block => ({ _type: "block", _key: crypto.randomUUID().slice(0, 8), style: "normal", markDefs: [], children: [span(text)], ...more });
const li = (text: string, listItem = "bullet") => p(text, { listItem, level: 1 });
const image = (url: string): Block => ({ _type: "image", _key: crypto.randomUUID().slice(0, 8), asset: { _ref: "x", url } });
const lines = (blocks: Block[]) => blocks.map((b) => `${b.listItem ?? b.style} ${b.children?.[0]?.text}`);
const json = (value: unknown) => JSON.stringify(value);

const post = (content: Block[], data = {}) => host.fixtures.content("posts", { slug: crypto.randomUUID(), status: "published", data: { title: "Autumn", content, ...data } } as never);
/** What the editor does: sends the unsaved text along, and puts the answer's change in it. */
async function add(id: string, content: Block[], values: Record<string, unknown> = FORM) {
	const draft = await host.admin.captureEditorDraft("posts", id, { content });
	const answer = await host.admin.submitEditorPanel("recipe", "posts", id, "add", values, { draft });
	return { answer, draft };
}
async function act(id: string, content: Block[], action: string, value?: unknown) {
	const draft = await host.admin.captureEditorDraft("posts", id, { content });
	const answer = await host.admin.actEditorPanel("recipe", "posts", id, action, { draft, value });
	return { answer, draft };
}
async function apply({ answer, draft }: Awaited<ReturnType<typeof add>>, content: Block[]) {
	const { entryId, locale, generation, invocationId } = draft;
	const next = await host.admin.applyEditorDraftPatch("panel", "recipe", draft, answer as never, { entryId, locale, generation, invocationId }, { content });
	return next.content as Block[];
}
const page = (id: string, more = {}) => ({ url: `${SITE}/posts/autumn`, path: "/posts/autumn", locale: "en", kind: "content", pageType: "article", title: "Autumn", pageTitle: "Autumn", description: null, canonical: null, image: null, siteUrl: SITE, content: { collection: "posts", id, slug: "autumn" }, ...more });
const google = async (id: string, more = {}) => ((await host.transport.invokeHook("page:metadata", { page: page(id, more) })) as { graph: Record<string, any> } | null)?.graph ?? null;

test("the form becomes text at the end of the post, and Google gets the same", async () => {
	const before = [p("It is cold outside.")];
	const { id } = await post(before);
	expect(json(await host.admin.loadEditorPanel("recipe", "posts", id))).toContain('"initial_value":"Autumn"');
	const added = await add(id, before);
	const content = await apply(added, before);
	expect(lines(content)).toEqual([
		"normal It is cold outside.",
		"h2 Pumpkin soup",
		"normal Smooth and warm.",
		"bullet Prep time: 15 min",
		"bullet Cook time: 1 hr",
		"bullet Total time: 1 hr 15 min",
		"bullet Servings: 6 bowls",
		"bullet Course: Soup",
		"bullet Cuisine: French",
		"bullet Calories per serving: 180",
		"h3 Ingredients",
		"bullet 1 kg pumpkin",
		"bullet 1 onion",
		"h4 For the topping",
		"bullet 2 tbsp seeds",
		"h3 Directions",
		"number Cut the pumpkin.",
		"number Cook for 25 minutes.",
		"h4 For the topping",
		"number Roast the seeds.",
		"h3 Notes",
		"bullet Keeps for three days.",
	]);
	expect(new Set(content.map((b) => b._key)).size).toBe(content.length);

	const saved = await post(content);
	const image = `${SITE}/_emdash/api/media/file/soup.jpg`;
	const cut = (h: number) => `${SITE}/_image?href=%2F_emdash%2Fapi%2Fmedia%2Ffile%2Fsoup.jpg&w=1200&h=${h}&f=jpeg&fit=cover`;
	expect(await google(saved.id, { image, articleMeta: { author: "Ana", publishedTime: "2026-12-01T00:00:00.000Z" } })).toEqual({
		"@context": "https://schema.org",
		"@type": "Recipe",
		name: "Pumpkin soup",
		image: [cut(1200), cut(900), cut(675)],
		description: "Smooth and warm.",
		author: { "@type": "Person", name: "Ana" },
		datePublished: "2026-12-01T00:00:00.000Z",
		prepTime: "PT15M",
		cookTime: "PT1H",
		totalTime: "PT1H15M",
		recipeYield: "6 bowls",
		recipeCategory: "Soup",
		recipeCuisine: "French",
		recipeIngredient: ["1 kg pumpkin", "1 onion", "2 tbsp seeds"],
		recipeInstructions: [
			{ "@type": "HowToStep", text: "Cut the pumpkin." },
			{ "@type": "HowToStep", text: "Cook for 25 minutes." },
			{ "@type": "HowToSection", name: "For the topping", itemListElement: [{ "@type": "HowToStep", text: "Roast the seeds." }] },
		],
		nutrition: { "@type": "NutritionInformation", calories: "180 calories" },
	});
});

test("a post without a recipe, a photo or an entry adds nothing to the page", async () => {
	const plain = await post([p("Ingredients"), li("not a recipe")]);
	expect(await google(plain.id, { image: `${SITE}/a.jpg` })).toBeNull();
	const noPhoto = await post(write(readForm(FORM), WORDS));
	expect(await google(noPhoto.id)).toBeNull();
	expect(await google("missing", { image: `${SITE}/a.jpg` })).toBeNull();
	expect(await google(noPhoto.id, { kind: "custom", content: undefined })).toBeNull();
});

test("edits in the text reach Google, with a photo of the recipe and of a step", async () => {
	const content = write(readForm(FORM), WORDS);
	content[0]!.children = [span("Best "), span("soup")] as never;
	content.splice(2, 0, image("https://cdn.example/soup.jpg"));
	const steps = content.findIndex((b) => b.children?.[0]?.text === "Cut the pumpkin.");
	content.splice(steps + 1, 0, image("/_emdash/api/media/file/cut.jpg"), li("Add water.", "number"));
	content.push(p("Enjoy!"), p("More soups", { style: "h2" }), li("Tomato soup"));
	const { id } = await post(content);
	const data = (await google(id))!;
	expect(data.name).toBe("Best soup");
	expect(data.image).toEqual(["https://cdn.example/soup.jpg"]);
	expect(data.recipeInstructions[0].image).toContain("/_image?href=%2F_emdash%2Fapi%2Fmedia%2Ffile%2Fcut.jpg");
	expect(data.recipeInstructions[1].text).toBe("Add water.");
	expect(json(data)).not.toContain("Tomato");
});

test("the panel says what is missing", async () => {
	const { id } = await post(write(readForm({ title: "Toast", ingredients: "Bread", steps: "Toast it." }), WORDS));
	const answer = json(await host.admin.loadEditorPanel("recipe", "posts", id));
	expect(answer).toContain("Google needs: photo");
	const rest = await post(write(readForm({ ...FORM, servings: "", restTime: 30 }), WORDS));
	const shown = json(await host.admin.loadEditorPanel("recipe", "posts", rest.id));
	expect(shown).not.toMatch(/"label":"(Rest time|Calories per serving)"/);
	expect(answer).toContain("Worth adding: summary, total time, servings, course, cuisine, calories.");
	const whole = await post(write(readForm(FORM), WORDS), { featured_image: { id: "x", src: "/x.jpg", alt: "" } });
	const good = json(await host.admin.loadEditorPanel("recipe", "posts", whole.id));
	expect(good).toContain("This is what Google gets");
	expect(good).not.toContain("Worth adding");
	expect(good).toContain('{"label":"Ingredients","value":"3"},{"label":"Directions","value":"3"}');
});

test("the panel reads the draft, not the published post", async () => {
	const { id } = await post([p("Hello")]);
	const updated = await host.actions.content.update("posts", id, { data: { content: write(readForm(FORM), WORDS) } } as never);
	expect(updated.success).toBe(true);
	expect(json(await host.admin.loadEditorPanel("recipe", "posts", id))).toContain("Pumpkin soup");
});

test("the form refuses an empty recipe and a second one, and keeps what was typed", async () => {
	const { id } = await post([]);
	const empty = (await add(id, [], { title: "Tea", summary: "Hot" })).answer;
	expect(empty.toast?.type).toBe("error");
	expect(empty.patch).toBeUndefined();
	expect(json(empty)).toContain('"initial_value":"Hot"');
	const second = (await add(id, write(readForm(FORM), WORDS))).answer;
	expect(second.toast?.message).toContain("already has a recipe");
	expect(second.patch).toBeUndefined();
	const back = (await act(id, [], "back", { title: "Tea", summary: "Hot" })).answer;
	expect(json(back)).toContain('"initial_value":"Hot"');
});

test("a recipe that somebody typed can be used", async () => {
	const typed = [
		p("My grandmother made this."),
		p("Ingredients", { style: "h2" }),
		p("Serves: 4\nPrep: 10 minutes"),
		li("2 eggs"),
		li("Milk"),
		p("Method:", { style: "h2" }),
		li("Beat the eggs.", "number"),
		li("Fry them.", "number"),
	];
	const { id } = await post(typed);
	expect(await google(id, { image: `${SITE}/a.jpg` })).toBeNull();
	const content = await apply(await act(id, typed, "use"), typed);
	expect(lines(content)).toEqual(lines(typed));
	const data = await google((await post(content)).id, { image: `${SITE}/a.jpg` });
	expect(data).toMatchObject({ name: "Autumn", recipeIngredient: ["2 eggs", "Milk"], recipeInstructions: [{ text: "Beat the eggs." }, { text: "Fry them." }] });
	expect((await act(id, [p("Nothing here")], "use")).answer.toast?.type).toBe("error");
});

test("a site can use its own words, and old recipes keep working after a change", async () => {
	await host.fixtures.plugin.setting("ingredients", "Zutaten");
	await host.fixtures.plugin.setting("totalTime", "Gesamtzeit");
	const { id } = await post([]);
	const content = await apply(await add(id, []), []);
	expect(lines(content)).toContain("h3 Zutaten");
	expect(lines(content)).toContain("bullet Gesamtzeit: 1 hr 15 min");
	await host.fixtures.plugin.setting("ingredients", "");
	await host.fixtures.plugin.setting("totalTime", "");
	const saved = await post(content);
	expect(await google(saved.id, { image: `${SITE}/a.jpg` })).toMatchObject({ totalTime: "PT1H15M", recipeIngredient: ["1 kg pumpkin", "1 onion", "2 tbsp seeds"] });
});

test("a heading that was deleted and typed again is still found", () => {
	const content = write(readForm(FORM), WORDS);
	const at = content.findIndex((b) => b._key?.startsWith("recipe-ingredients-"));
	content[at] = p("Ingredients:", { style: "h3" });
	expect(find(content, WORDS)).toMatchObject({ title: "Pumpkin soup", totalTime: 75, ingredients: "1 kg pumpkin\n1 onion\nFor the topping:\n2 tbsp seeds", steps: [{}, {}, {}] });
	const steps = content.findIndex((b) => b._key?.startsWith("recipe-steps-"));
	const smaller = content.map((b, i) => (i === steps ? p("Directions", { style: "h4" }) : i === at ? { ...b, _key: "recipe-ingredients-1" } : b.listItem ? { ...b, listItem: "bullet" } : b));
	expect(find(smaller, WORDS)).toMatchObject({ ingredients: "1 kg pumpkin\n1 onion\nFor the topping:\n2 tbsp seeds", steps: [{}, {}, {}] });
	content.splice(at, 5);
	expect(find(content, WORDS)).not.toHaveProperty("ingredients");
	expect(find(content, WORDS)!.steps).toHaveLength(3);
});

test("headings of the same size are groups, and a section can mix bullets and numbers", () => {
	const h = (text: string) => p(text, { style: "h3" });
	const read = (...content: Block[]) => find(mark(content, WORDS), WORDS);
	const steps = [h("Directions"), li("Preheat"), li("Mix", "number"), li("Bake", "number")];
	expect(read(h("Ingredients"), h("Dough"), li("flour"), h("Sauce"), li("tomato"), h("Equipment"), li("pan"), ...steps, h("More recipes"), li("Soup"))).toMatchObject({
		ingredients: "Dough:\nflour\nSauce:\ntomato",
		steps: [{ text: "Preheat" }, { text: "Mix" }, { text: "Bake" }],
	});
	expect(read(...steps, h("Ingredients"), li("flour"), h("Notes"), li("Keep cold"))).toMatchObject({ ingredients: "flour", steps: [{}, {}, {}] });
});

test("the label of a detail counts, not what it was before", () => {
	const content = write(readForm({ ...FORM, cookTime: undefined }), WORDS);
	const prep = content.find((b) => b._key?.startsWith("recipe-prepTime-"))!;
	prep.children![0]!.text = "Cook time: 15 min";
	expect(find(content, WORDS)).toMatchObject({ cookTime: 15 });
	expect(find(content, WORDS)).not.toHaveProperty("prepTime");
	prep.children![0]!.text = "Vorbereitung: 15 min";
	expect(find(content, WORDS)).toMatchObject({ prepTime: 15 });
});

test("the post's own photo is used, also when the theme does not pass it on", async () => {
	const featured = { provider: "local", id: "x", mimeType: "image/jpeg", meta: { storageKey: "soup.jpg" } };
	const { id } = await post(write(readForm(FORM), WORDS), { featured_image: featured });
	expect((await google(id))!.image[0]).toContain("%2Ffile%2Fsoup.jpg");
	expect(postPhoto({ file: { mimeType: "application/pdf", src: "/a.pdf" }, cover: featured })).toBe("/_emdash/api/media/file/soup.jpg");
	expect(postPhoto({ title: "a", content: [], other: { src: "" }, none: null })).toBe("");
});

test("times are read back in every language", () => {
	for (const locale of ["en", "de", "fr", "es", "it", "pt-BR", "nl", "ro", "ru", "pl", "ja", "zh", "ar", "hi", "tr", "sv", "xx-bad-"])
		for (const minutes of [1, 5, 59, 60, 61, 75, 90, 120, 725, 1440, 4320, 4325])
			expect(find(write(readForm({ ...FORM, totalTime: minutes }), WORDS, locale), WORDS)?.totalTime, `${locale} ${minutes}`).toBe(minutes);
});

test("odd content does not break anything", () => {
	for (const content of [null, undefined, "text", 5, {}, [null, 1, "x"], [{}], [{ _type: "block" }], [{ _type: "block", style: "h3", _key: "recipe-ingredients-1" }], [{ _type: "block", style: "h3", _key: "recipe-steps-1", children: "x" }, { _type: "image" }]]) {
		find(content, WORDS);
		mark(content, WORDS);
	}
});

test("the sandbox of a Node site has no URL.canParse", async () => {
	const own = URL.canParse;
	(URL as { canParse?: unknown }).canParse = undefined;
	await import("../src/polyfill.ts");
	expect(URL.canParse).not.toBe(own);
	expect([URL.canParse("https://a.example"), URL.canParse("/a"), URL.canParse("/a", "https://a.example")]).toEqual([true, false, true]);
	URL.canParse = own;
});
