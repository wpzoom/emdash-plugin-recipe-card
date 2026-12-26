/**
 * The recipe as ordinary text in a post: writing it there, and reading it back.
 * The text is the only copy, so what readers see and what Google gets are always the same.
 */
import { duration, readRecipe, type Recipe } from "../../src/recipe.ts";
import { timerLength } from "../../src/time.ts";

/** A block of Portable Text, as far as a recipe needs it. Anything can be missing: content also comes from imports. */
export interface Block {
	_type?: string;
	_key?: string;
	style?: string;
	listItem?: string;
	level?: number;
	children?: Array<{ _type?: string; _key?: string; text?: string; marks?: string[] }>;
	markDefs?: unknown[];
	asset?: { _ref?: string; url?: string };
	[key: string]: unknown;
}

/** The words the plugin writes, which the settings can change. */
export const WORDS = {
	ingredients: "Ingredients",
	steps: "Directions",
	notes: "Notes",
	prepTime: "Prep time",
	cookTime: "Cook time",
	restTime: "Rest time",
	totalTime: "Total time",
	servings: "Servings",
	course: "Course",
	cuisine: "Cuisine",
	calories: "Calories per serving",
};
export type Words = typeof WORDS;
type Word = keyof Words;

const DETAILS = ["prepTime", "cookTime", "restTime", "totalTime", "servings", "course", "cuisine", "calories"] as const;
type Detail = (typeof DETAILS)[number];
const isTime = (detail: Detail) => detail.endsWith("Time");

/** Other words people write themselves. */
const ALSO: Partial<Record<Word, string[]>> = {
	steps: ["Instructions", "Method", "Steps", "Preparation"],
	prepTime: ["Prep", "Preparation time"],
	cookTime: ["Cook", "Cooking time", "Baking time"],
	restTime: ["Resting time"],
	totalTime: ["Total"],
	servings: ["Serves", "Yield", "Makes"],
	course: ["Category"],
	calories: ["Calories"],
};

const plain = (text: string) => text.trim().replace(/\s*[:：]$/, "").replace(/\s+/g, " ").toLowerCase();
const means = (text: string, word: Word, words: Words) => [words[word], WORDS[word], ...(ALSO[word] ?? [])].some((known) => plain(known) === plain(text));

// The start of a block's key says which part of the recipe it is. EmDash keeps keys while people edit,
// so a heading can be reworded or translated. These are in the posts of every site: never change them.
const key = (part: string) => `recipe-${part}-${crypto.randomUUID().slice(0, 8)}`;
const isPart = (block: Block, part: string) => typeof block._key === "string" && block._key.startsWith(`recipe-${part}-`);

const textOf = (block: Block) =>
	(Array.isArray(block.children) ? block.children : [])
		.map((span) => (typeof span?.text === "string" ? span.text : ""))
		.join("");
const level = (block: Block) => (block._type === "block" && /^h[1-6]$/.test(block.style ?? "") && !block.listItem ? Number(block.style![1]) : 0);

// ── Writing ─────────────────────────────────────────────────────

const block = (part: string, text: string, more: Partial<Block> = {}): Block => ({
	_type: "block",
	_key: key(part),
	style: "normal",
	markDefs: [],
	children: [{ _type: "span", _key: crypto.randomUUID().slice(0, 8), text, marks: [] }],
	...more,
});

/** "1 hr 15 min" in the language of the post, or "1 h 15 min" where the plugin could not read that back. */
function time(minutes: number, locale?: string) {
	const written = duration(minutes, locale);
	const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
	return readTime(written) === minutes ? written : [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ");
}

/** The recipe as headings and lists, for the end of a post. */
export function write(recipe: Recipe, words: Words, locale?: string): Block[] {
	const list = (part: string, items: string[], listItem = "bullet") => items.map((item) => block(part, item, { listItem, level: 1 }));
	const calories = recipe.nutrition.find(({ name }) => name === "calories");
	const details = DETAILS.flatMap((detail) => {
		const value = detail === "calories" ? calories && String(calories.amount) : isTime(detail) ? recipe[detail as "prepTime"] && time(recipe[detail as "prepTime"], locale) : recipe[detail as "servings"];
		return value ? [block(detail, `${words[detail]}: ${value}`, { listItem: "bullet", level: 1 })] : [];
	});
	const groups = (part: "ingredients" | "steps", listItem: string, all: Array<{ heading: string; items: string[] }>) =>
		all.length
			? [
					block(part, words[part], { style: "h3" }),
					...all.flatMap(({ heading, items }) => [...(heading ? [block("group", heading, { style: "h4" })] : []), ...list("item", items, listItem)]),
				]
			: [];
	return [
		block("title", recipe.title, { style: "h2" }),
		...(recipe.summary ? [block("summary", recipe.summary)] : []),
		...details,
		...groups("ingredients", "bullet", recipe.ingredients),
		...groups(
			"steps",
			"number",
			recipe.steps.map(({ heading, items }) => ({ heading, items: items.map((step) => step.text) })),
		),
		...(recipe.notes.length ? [block("notes", words.notes, { style: "h3" }), ...list("item", recipe.notes)] : []),
	];
}

/** What was typed in the form, cleaned of pasted bullets and numbers. */
export function readForm(values: Record<string, unknown>): Recipe {
	const rows: Array<{ heading: string; text: string }> = [];
	for (const typed of String(values.steps ?? "").split(/[\r\n]+/)) {
		const line = typed.trim();
		if (/[:：]$/.test(line)) rows.push({ heading: line, text: "" });
		else if (line) rows.push({ heading: "", text: line });
	}
	return readRecipe({ ...values, steps: rows });
}

// ── Reading ─────────────────────────────────────────────────────

/** "1 hr 15 min", "1 Std. 15 Min." or "75" in minutes, or 0. */
function readTime(typed: string) {
	const text = typed.replace(/(\p{L})\./gu, "$1").replace(/,\s+/g, " ").trim();
	// Dough and pickles can take longer than any timer.
	const [, hours = 0, minutes = 0] = /^(?:(\d{1,4})\s*h\p{L}*)?\s*(?:(\d{1,5})\s*m\p{L}*)?$/iu.exec(text) ?? [];
	return Number(hours) * 60 + Number(minutes) || Math.round(timerLength(text) / 60);
}

/** The address of a photo in the text. */
const photoOf = ({ asset }: Block) => {
	if (typeof asset?.url === "string" && asset.url) return asset.url;
	// Without an address there is only the name of the file, or an id that says nothing.
	return typeof asset?._ref === "string" && /^[\w-]+\.\w+$/.test(asset._ref) ? `/_emdash/api/media/file/${asset._ref}` : "";
};

/** The post's own photo: its featured image, or the first image in another field. */
export function postPhoto(data: Record<string, unknown>) {
	for (const field of [data.featured_image, ...Object.values(data)]) {
		if (typeof field !== "object" || field === null || Array.isArray(field)) continue;
		const { src, mimeType, meta } = field as { src?: unknown; mimeType?: unknown; meta?: { storageKey?: unknown } | null };
		if (typeof mimeType === "string" && !mimeType.startsWith("image/")) continue;
		if (typeof src === "string" && src) return src;
		if (typeof mimeType === "string" && typeof meta?.storageKey === "string") return `/_emdash/api/media/file/${meta.storageKey}`;
	}
	return "";
}

interface Place {
	title: number;
	ingredients: number;
	steps: number;
}

/** Where the first heading with this meaning is that has a list under it. */
function named(blocks: Block[], word: "ingredients" | "steps", words: Words) {
	const second = word === "steps" ? "ingredients" : "steps";
	const is = (entry: Block, part: typeof word) => level(entry) > 0 && (isPart(entry, part) || means(textOf(entry), part, words));
	return blocks.findIndex((entry, i) => is(entry, word) && section(blocks, i, words, blocks.findIndex((later, at) => at > i && is(later, second))).some((under) => under.listItem));
}

/** Where the recipe is that this plugin wrote, or that somebody told it to use. */
function marked(blocks: Block[], words: Words): Place | null {
	const at = (part: string) => blocks.findIndex((entry) => level(entry) && isPart(entry, part));
	const place = { title: at("title"), ingredients: at("ingredients"), steps: at("steps") };
	if (place.ingredients < 0 && place.steps < 0) return null;
	// Somebody may have deleted one of the headings and typed it again.
	if (place.ingredients < 0) place.ingredients = named(blocks, "ingredients", words);
	if (place.steps < 0) place.steps = named(blocks, "steps", words);
	return place;
}

/** Where a recipe is that somebody typed or imported: both headings, with a list under each. */
function unmarked(blocks: Block[], words: Words): Place | null {
	const place = { title: -1, ingredients: named(blocks, "ingredients", words), steps: named(blocks, "steps", words) };
	if (place.ingredients < 0 || place.steps < 0) return null;
	// The heading they are both under is the recipe's name.
	const first = Math.min(place.ingredients, place.steps);
	const own = Math.min(level(blocks[place.ingredients]!), level(blocks[place.steps]!));
	for (let i = first - 1; i >= 0 && place.title < 0; i--) if (level(blocks[i]!) && level(blocks[i]!) < own) place.title = i;
	return place;
}

/** Headings that people put between the ingredients and the steps, and that are not a group of either. */
const APART = ["Notes", "Tips", "Equipment", "Nutrition"].map(plain);

/**
 * What is under a heading, up to the next one that is as important, or that starts another part of the recipe.
 * Before the `other` part, headings of the same size are groups, such as "For the sauce".
 */
function section(blocks: Block[], heading: number, words: Words, other = -1) {
	const own = level(blocks[heading]!);
	const rest = blocks.slice(heading + 1);
	const end = rest.findIndex((entry, i) => {
		const size = level(entry);
		if (!size) return false;
		if (size < own || heading + 1 + i === other || ["title", "ingredients", "steps", "notes"].some((part) => isPart(entry, part))) return true;
		if (size > own || isPart(entry, "group")) return false;
		return other < heading || [plain(words.notes), ...APART].includes(plain(textOf(entry)));
	});
	return end < 0 ? rest : rest.slice(0, end);
}

interface Group {
	heading: string;
	items: Array<{ text: string; photo: string }>;
}
/** The lists under a heading. Where there is no list, each paragraph counts as an item. */
function groups(under: Block[]): Group[] {
	const listed = under.some((entry) => entry.listItem);
	const found: Group[] = [{ heading: "", items: [] }];
	for (const [i, entry] of under.entries()) {
		const text = textOf(entry).replace(/\s+/g, " ").trim();
		if (entry._type === "image") {
			const step = found.at(-1)!.items.at(-1);
			if (step && !step.photo) step.photo = photoOf(entry);
		} else if (entry._type !== "block" || !text) continue;
		else if (level(entry) || (listed && !entry.listItem && /[:：]$/.test(text) && under[i + 1]?.listItem)) found.push({ heading: text.replace(/\s*[:：]$/, ""), items: [] });
		else if (entry.listItem || !listed) found.at(-1)!.items.push({ text, photo: "" });
	}
	return found.filter((group) => group.items.length);
}

/** A recipe in the shape the full plugin saves, which its code turns into data for Google. */
export type Saved = Record<string, unknown> & { title: string; photo: string };

function read(blocks: Block[], place: Place, words: Words): Saved {
	const first = Math.min(...[place.ingredients, place.steps].filter((at) => at >= 0));
	const top = blocks.slice(place.title < first ? Math.max(0, place.title + 1) : 0, first);
	const saved: Saved = { title: place.title >= 0 ? textOf(blocks[place.title]!) : "", photo: "" };
	for (const entry of top) {
		if (entry._type === "image") saved.photo ||= photoOf(entry);
		if (entry._type !== "block" || level(entry)) continue;
		if (isPart(entry, "summary")) saved.summary = textOf(entry);
		// One detail on a line, whether the lines are a list or a paragraph.
		for (const line of textOf(entry).split("\n")) {
			const [, name, value] = /^([^:：]{1,60})[:：]\s*(.+)$/.exec(line.trim()) ?? [];
			if (!name || !value) continue;
			// The label is what readers see. The key is for labels in words that the settings no longer have.
			const detail = DETAILS.find((known) => means(name, known, words)) ?? DETAILS.find((known) => isPart(entry, known));
			if (detail) saved[detail] ??= isTime(detail) ? readTime(value) : value;
		}
	}
	if (place.ingredients >= 0) saved.ingredients = groups(section(blocks, place.ingredients, words, place.steps)).flatMap(({ heading, items }) => [...(heading ? [`${heading}:`] : []), ...items.map(({ text }) => text)]).join("\n");
	if (place.steps >= 0) saved.steps = groups(section(blocks, place.steps, words, place.ingredients)).flatMap(({ heading, items }) => items.map((item, i) => ({ ...item, heading: i ? "" : heading })));
	return saved;
}

const blocksIn = (value: unknown) => (Array.isArray(value) ? value.filter((entry): entry is Block => typeof entry === "object" && entry !== null) : []);

/** Whether there can be a recipe in a text. It needs no settings, so posts without one cost nothing. */
export const hasMarks = (content: unknown) => blocksIn(content).some((entry) => isPart(entry, "ingredients") || isPart(entry, "steps"));

/** The recipe in a post's text, or null. */
export function find(content: unknown, words: Words): Saved | null {
	const blocks = blocksIn(content);
	const place = marked(blocks, words);
	return place && read(blocks, place, words);
}

/** The text with its headings marked, so that a recipe somebody typed or imported counts as one. Null when there is none. */
export function mark(content: unknown, words: Words): Block[] | null {
	const blocks = blocksIn(content);
	const place = marked(blocks, words) ? null : unmarked(blocks, words);
	return place && blocks.map((entry, i) => {
		const part = (Object.keys(place) as Array<keyof Place>).find((name) => place[name] === i);
		return part ? { ...entry, _key: key(part) } : entry;
	});
}
