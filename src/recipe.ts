/** The recipe as it is saved, read and handed to search engines. No imports, so the site, the server and the tests share it. */

/** The block's name in people's posts. Never change it. */
export const BLOCK = "recipeCard";
/** Goes up only when a saved field changes its meaning, not when a field is added. */
export const DATA_VERSION = 1;

/** A block as EmDash saves it. Anything can be missing or of another type: content also comes from imports and the API. */
export interface SavedRecipe {
	_type: typeof BLOCK;
	_key?: string;
	dataVersion?: number;
	title?: string;
	photo?: string;
	summary?: string;
	/** Minutes. */
	prepTime?: number;
	cookTime?: number;
	totalTime?: number;
	/** "4" or "12 cookies". */
	servings?: string;
	/** One per line. A line that ends with a colon is a heading. */
	ingredients?: string;
	/** Each line of the text is a step. The heading stands above them and holds until the next one. */
	steps?: Array<{ heading?: string; text?: string; photo?: string }>;
	/** One per line. */
	notes?: string;
	course?: string;
	cuisine?: string;
	/** Separated by commas. */
	keywords?: string;
}

export interface Recipe {
	title: string;
	photo: string;
	summary: string;
	prepTime: number;
	cookTime: number;
	totalTime: number;
	servings: string;
	ingredients: Array<{ heading: string; items: string[] }>;
	steps: Array<{ heading: string; items: Array<{ text: string; photo: string }> }>;
	notes: string[];
	course: string;
	cuisine: string;
	keywords: string[];
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown) =>
	typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
const line = (value: unknown) => text(value).replace(/\s+/g, " ");
const lines = (value: unknown) =>
	text(value)
		.split(/[\n\r\u2028\u2029]+/)
		.map(line)
		.filter(Boolean);

/** Whole minutes above zero, or 0 for "not filled in". */
const minutes = (value: unknown) => {
	const number = Math.round(Number(text(value)));
	return Number.isSafeInteger(number) && number > 0 ? number : 0;
};

/** Photos come from the media library ("/...") or the web. */
const photo = (value: unknown) => {
	const url = text(value);
	return /^(https?:\/\/|\/(?![/\\]))[^\s\\]+$/i.test(url) && URL.canParse(url, "https://site.example") ? url : "";
};

/** Lists are often pasted with their bullets and numbers. */
const BULLET = /^(?:[-*•▢☐◦‣·]|\[[ x]?\])\s+/i;
const NUMBER = /^(?:step\s+\d{1,2}\s*[:.)]|\d{1,2}[.)])\s+/i;

const filled = (group: { heading: string; items: unknown[] }) => group.heading || group.items.length;

export function readRecipe(saved: unknown): Recipe {
	const block = isObject(saved) ? saved : {};

	const ingredients: Recipe["ingredients"] = [];
	for (const entry of lines(block.ingredients)) {
		const item = entry.replace(BULLET, "");
		if (/[:：]$/.test(item)) ingredients.push({ heading: item.slice(0, -1).trim(), items: [] });
		else {
			if (!ingredients.length) ingredients.push({ heading: "", items: [] });
			ingredients.at(-1)!.items.push(item);
		}
	}

	const steps: Recipe["steps"] = [];
	for (const row of Array.isArray(block.steps) ? block.steps : []) {
		if (!isObject(row)) continue;
		const added = lines(row.text).map((entry) => ({ text: entry.replace(BULLET, "").replace(NUMBER, ""), photo: "" }));
		const heading = line(row.heading).replace(/[:：]$/, "");
		if (heading || !steps.length) steps.push({ heading, items: [] });
		const picture = photo(row.photo);
		if (picture) {
			// The photo belongs to the last line of its row.
			if (!added.length) added.push({ text: "", photo: "" });
			added.at(-1)!.photo = picture;
		}
		steps.at(-1)!.items.push(...added);
	}

	const keywords = new Map<string, string>();
	for (const word of lines(block.keywords).flatMap((entry) => entry.split(","))) {
		const keyword = word.trim();
		if (keyword && !keywords.has(keyword.toLowerCase())) keywords.set(keyword.toLowerCase(), keyword);
	}

	return {
		title: line(block.title),
		photo: photo(block.photo),
		summary: line(block.summary),
		prepTime: minutes(block.prepTime),
		cookTime: minutes(block.cookTime),
		totalTime: minutes(block.totalTime),
		servings: line(block.servings),
		ingredients: ingredients.filter(filled),
		steps: steps.filter(filled),
		notes: lines(block.notes).map((entry) => entry.replace(BULLET, "")),
		course: line(block.course),
		cuisine: line(block.cuisine),
		keywords: [...keywords.values()],
	};
}

/** Whether there is nothing to show. Keywords are not on the card. */
export const isEmpty = ({ keywords, ...shown }: Recipe) =>
	Object.values(shown).every((value) => (Array.isArray(value) ? !value.length : !value));

/** "1 hr 15 min", in the words of the page's language. */
export function duration(total: number, locale?: string) {
	const part = (value: number, unit: "hour" | "minute") => {
		const options = { style: "unit", unit, unitDisplay: "short" } as const;
		try {
			return new Intl.NumberFormat(locale, options).format(value);
		} catch {
			return new Intl.NumberFormat("en", options).format(value);
		}
	};
	const hours = Math.floor(total / 60);
	return [hours && part(hours, "hour"), total % 60 && part(total % 60, "minute")].filter(Boolean).join(" ");
}

const iso = (total: number) =>
	`PT${total >= 60 ? `${Math.floor(total / 60)}H` : ""}${total % 60 ? `${total % 60}M` : ""}`;

/** Every recipe block in an entry's fields, also inside other blocks. */
export function findRecipes(value: unknown): Json[] {
	if (Array.isArray(value)) return value.flatMap(findRecipes);
	if (!isObject(value)) return [];
	return value._type === BLOCK ? [value] : Object.values(value).flatMap(findRecipes);
}

/** The same content with the version written into recipes that lack one. The same object when there is nothing to add. */
export function stampVersion<T>(value: T): T {
	if (Array.isArray(value)) {
		const next = value.map(stampVersion);
		return next.some((entry, i) => entry !== value[i]) ? (next as T) : value;
	}
	if (!isObject(value)) return value;
	if (value._type === BLOCK) return value.dataVersion === undefined ? { ...value, dataVersion: DATA_VERSION } : value;
	const next = Object.entries(value).map(([key, entry]) => [key, stampVersion(entry)] as const);
	return next.some(([key, entry]) => entry !== value[key]) ? (Object.fromEntries(next) as T) : value;
}

/** Google asks for the photo as a square, 4:3 and 16:9. */
export const IMAGE_WIDTH = 1200;
const IMAGE_HEIGHTS = [1200, 900, 675];

/** What the page knows and the recipe does not. */
export interface Page {
	authors?: Array<{ name: string; url?: string | null }>;
	published?: string | null;
	/** Full address of a photo that search engines may open, IMAGE_WIDTH wide and this high where the site can cut it. */
	image: (photo: string, height: number) => string | Promise<string>;
}

/**
 * schema.org/Recipe with only what was filled in.
 * Null without a title or a photo: Google requires both and reports a recipe that lacks one as an error.
 */
export async function recipeData(recipe: Recipe, page: Page): Promise<Json | null> {
	if (!recipe.title || !recipe.photo) return null;
	const authors = (page.authors ?? [])
		.filter((author) => author.name)
		.map(({ name, url }) => ({ "@type": "Person", name, ...(/^https?:\/\//i.test(url ?? "") && { url }) }));
	const ingredients = recipe.ingredients.flatMap((group) => group.items);
	const steps = await Promise.all(
		recipe.steps.map(async (group) => {
			const items = await Promise.all(
				group.items
					.filter((step) => step.text)
					.map(async (step) => ({
						"@type": "HowToStep",
						text: step.text,
						...(step.photo && { image: await page.image(step.photo, 900) }),
					})),
			);
			return group.heading && items.length ? [{ "@type": "HowToSection", name: group.heading, itemListElement: items }] : items;
		}),
	);
	const photos = await Promise.all(IMAGE_HEIGHTS.map((height) => page.image(recipe.photo, height)));
	return {
		"@context": "https://schema.org",
		"@type": "Recipe",
		name: recipe.title,
		image: [...new Set(photos)],
		...(recipe.summary && { description: recipe.summary }),
		...(authors.length && { author: authors.length > 1 ? authors : authors[0] }),
		...(page.published && { datePublished: page.published }),
		...(recipe.prepTime && { prepTime: iso(recipe.prepTime) }),
		...(recipe.cookTime && { cookTime: iso(recipe.cookTime) }),
		...(recipe.totalTime && { totalTime: iso(recipe.totalTime) }),
		...(recipe.servings && { recipeYield: recipe.servings }),
		...(recipe.course && { recipeCategory: recipe.course }),
		...(recipe.cuisine && { recipeCuisine: recipe.cuisine }),
		...(recipe.keywords.length && { keywords: recipe.keywords.join(", ") }),
		...(ingredients.length && { recipeIngredient: ingredients }),
		...(steps.flat().length && { recipeInstructions: steps.flat() }),
	};
}

/** The card's own words. Each can be changed on the plugin's settings page, for sites in other languages. */
export const LABELS = {
	ingredientsLabel: "Ingredients",
	stepsLabel: "Directions",
	notesLabel: "Notes",
	prepTimeLabel: "Prep time",
	cookTimeLabel: "Cook time",
	totalTimeLabel: "Total time",
	servingsLabel: "Servings",
	courseLabel: "Course",
	cuisineLabel: "Cuisine",
	printLabel: "Print recipe",
};

/** The saved words, with the usual one where nothing was saved. */
export const labels = (saved: Json) =>
	Object.fromEntries(Object.entries(LABELS).map(([key, usual]) => [key, text(saved[key]) || usual])) as typeof LABELS;
