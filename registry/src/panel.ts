/** The Recipe panel beside the editor. EmDash draws it from the blocks this returns. */
import type { BlockResponse, ContentEditorPanelInteraction, EditorDraftSnapshot, PluginUiContext } from "@emdash-cms/blocks/server";
import type { PluginContext } from "emdash";
import { check, duration, readRecipe } from "../../src/recipe.ts";
import { find, mark, postPhoto, readForm, WORDS, write, type Saved, type Words } from "./text.ts";

type UiBlock = BlockResponse["blocks"][number];
type Values = Record<string, unknown>;

/** The post's own title and photo, which are used where the recipe has none. */
interface Post {
	title: string;
	photo: string;
}

const text = (value: unknown) => (typeof value === "string" ? value : "");
const number = (value: unknown) => (typeof value === "number" ? value : undefined);

export async function readWords(ctx: PluginContext): Promise<Words> {
	const saved = new Map((await ctx.settings.list()).map(({ key, value }) => [key, value]));
	return Object.fromEntries(Object.entries(WORDS).map(([name, usual]) => [name, text(saved.get(name)).trim() || usual])) as Words;
}

function form(values: Values): UiBlock[] {
	return [
		{
			type: "form",
			block_id: "recipe",
			fields: [
				{ type: "text_input", action_id: "title", label: "Name of the dish", initial_value: text(values.title) },
				{ type: "text_input", action_id: "summary", label: "Summary", multiline: true, initial_value: text(values.summary) },
				{ type: "number_input", action_id: "prepTime", label: "Prep time in minutes", min: 0, initial_value: number(values.prepTime) },
				{ type: "number_input", action_id: "cookTime", label: "Cook time in minutes", min: 0, initial_value: number(values.cookTime) },
				{ type: "number_input", action_id: "restTime", label: "Rest time in minutes, for cooling or rising", min: 0, initial_value: number(values.restTime) },
				{ type: "number_input", action_id: "totalTime", label: "Total time in minutes", min: 0, initial_value: number(values.totalTime) },
				{ type: "text_input", action_id: "servings", label: "Servings", placeholder: "4, or 12 cookies", initial_value: text(values.servings) },
				{
					type: "text_input",
					action_id: "ingredients",
					label: "Ingredients, one per line. End a line with a colon to make it a heading.",
					placeholder: "For the dough:\n2 cups flour\n1 tsp salt",
					multiline: true,
					initial_value: text(values.ingredients),
				},
				{ type: "text_input", action_id: "steps", label: "Steps, one per line. A colon at the end makes a heading here too.", placeholder: "Mix the flour and the salt.\nAdd the water.", multiline: true, initial_value: text(values.steps) },
				{ type: "text_input", action_id: "notes", label: "Notes, one per line", multiline: true, initial_value: text(values.notes) },
				{ type: "text_input", action_id: "course", label: "Course", placeholder: "Dessert", initial_value: text(values.course) },
				{ type: "text_input", action_id: "cuisine", label: "Cuisine", placeholder: "Italian", initial_value: text(values.cuisine) },
				{ type: "number_input", action_id: "calories", label: "Calories in one serving", min: 0, initial_value: number(values.calories) },
			],
			submit: { label: "Add to the post", action_id: "add" },
		},
	];
}

const start = (values: Values): UiBlock[] => [
	{ type: "context", text: "Fill in what the recipe has. It is added at the end of the post as normal text, and Google gets it as recipe data." },
	...form(values),
	{ type: "divider" },
	{ type: "context", text: "Is the recipe already in the text? It needs a heading for the ingredients and one for the steps, with a list under each." },
	{ type: "actions", elements: [{ type: "button", action_id: "use", label: "Use the recipe in the text" }] },
];

/** After a change was proposed. EmDash shows it and asks, and only then is it in the post. The next autosave loads the panel again. */
const proposed = (values: Values): UiBlock[] => [
	{ type: "section", text: "Choose Apply changes in the window, then publish the post. EmDash shows headings and lists as code in that window. In the post they are normal text." },
	{ type: "actions", elements: [{ type: "button", action_id: "back", label: "Back to the form", value: values }] },
];

function status(saved: Saved, words: Words, post: Post, locale?: string): UiBlock[] {
	const recipe = readRecipe({ ...saved, title: saved.title || post.title });
	const missing = check({ ...saved, title: saved.title || post.title, photo: saved.photo || post.photo });
	// There is no place for keywords in the text.
	const useful = missing.useful.filter((name) => name !== "Keywords");
	const steps = recipe.steps.flatMap((group) => group.items).filter((step) => step.text).length;
	const ingredients = recipe.ingredients.flatMap((group) => group.items).length;
	const calories = recipe.nutrition.find(({ name }) => name === "calories");
	const rows: Array<[string, string | number | false | undefined]> = [
		["Name", recipe.title],
		["Photo", saved.photo ? "In the recipe" : post.photo ? "The post's photo" : false],
		[words.ingredients, ingredients],
		[words.steps, steps],
		...(["prepTime", "cookTime", "totalTime"] as const).map((name): [string, string | false] => [words[name], recipe[name] > 0 && duration(recipe[name], locale)]),
		[words.servings, recipe.servings],
		[words.course, recipe.course],
		[words.cuisine, recipe.cuisine],
		// Google takes them for one serving only.
		[words.calories, recipe.servings ? calories?.amount : undefined],
	];
	return [
		...(missing.needed.length
			? [{ type: "banner" as const, variant: "alert" as const, title: `Google needs: ${missing.needed.join(", ").toLowerCase()}`, description: missing.needed.includes("Photo") ? "Add a photo above the ingredients, or give the post a featured image." : "Give the recipe or the post a title." }]
			: [{ type: "context" as const, text: "This is what Google gets from the recipe in this post." }]),
		{ type: "fields", fields: rows.flatMap(([label, value]) => (value || value === 0 ? [{ label, value: String(value) }] : [])) },
		...(useful.length ? [{ type: "context" as const, text: `Worth adding: ${useful.join(", ").toLowerCase()}.` }] : []),
		{ type: "context", text: `To change the recipe, edit it in the post. Details go in the list above the ingredients, such as "${words.cuisine}: Italian".` },
		{ type: "actions", elements: [{ type: "button", action_id: "check", label: "Check again" }] },
	];
}

/** The post as it is in the editor's last save. */
async function savedPost(ctx: PluginContext, collection: string, id: string) {
	const entry = await ctx.content?.get(collection, id);
	// Edits that are not published yet are kept apart from the entry.
	const draft = entry?.draftRevisionId ? await ctx.content?.getRevision?.(collection, id, entry.draftRevisionId) : null;
	return { ...entry?.data, ...draft?.data } as Record<string, unknown>;
}

export async function panel(ctx: PluginContext, ui: PluginUiContext | undefined, input: unknown): Promise<BlockResponse> {
	if (ui?.surface !== "content-editor-panel") return { blocks: [] };
	const { collection, id, locale } = ui.entry;
	const event = input as ContentEditorPanelInteraction;
	const [words, data] = await Promise.all([readWords(ctx), savedPost(ctx, collection, id)]);
	const post: Post = { title: text(data.title), photo: postPhoto(data) };
	const show = (content: unknown, values: Values = { title: post.title }): UiBlock[] => {
		const saved = find(content, words);
		return saved ? status(saved, words, post, locale ?? undefined) : start(values);
	};
	if (event.type === "panel_load") return { blocks: show(data.content) };

	const draft = event.draft as EditorDraftSnapshot | undefined;
	const content = draft?.fields.content;
	const failed = (message: string, values?: Values): BlockResponse => ({ blocks: show(content, values), toast: { message, type: "error" } });
	const propose = (value: unknown[], values: Values): BlockResponse => ({ blocks: proposed(values), patch: { type: "editor-draft-patch", operations: [{ op: "set", field: "content", value }] } });

	if (event.type === "form_submit") {
		const { values } = event;
		if (draft?.fieldDefinitions.find((field) => field.slug === "content")?.type !== "portableText") return failed("A recipe can only go in a text field that is called content.", values);
		if (find(content, words)) return failed("This post already has a recipe. Edit it in the text.");
		const recipe = readForm(values);
		if (!recipe.ingredients.some((group) => group.items.length) && !recipe.steps.some((group) => group.items.length)) return failed("Add the ingredients or the steps first.", values);
		recipe.title ||= post.title || "Recipe";
		return propose([...((content as unknown[] | null) ?? []), ...write(recipe, words, locale ?? undefined)], values);
	}
	if (event.action_id === "use") {
		const next = mark(content, words);
		return next ? propose(next, { title: post.title }) : failed(`No recipe found. It needs the headings "${words.ingredients}" and "${words.steps}", with a list under each.`);
	}
	return { blocks: show(content, event.action_id === "back" ? (event.value as Values) : undefined) };
}
