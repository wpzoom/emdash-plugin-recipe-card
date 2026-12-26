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
	vegetarian?: boolean;
	vegan?: boolean;
	glutenFree?: boolean;
	dairyFree?: boolean;
	/** For one serving. Text, because EmDash's number field takes no decimals: "2.5". Sodium in milligrams, the rest in grams. */
	calories?: number;
	fat?: string;
	saturatedFat?: string;
	carbs?: string;
	fiber?: string;
	sugar?: string;
	protein?: string;
	sodium?: string;
	/** Address of a YouTube or Vimeo page. */
	video?: string;
	/** "2026-12-31". */
	videoDate?: string;
	/** One of STYLES, or "same" for the one in the settings. */
	style?: string;
}

/** Schema.org has no diet for dairy-free, so that one is only shown. */
export const DIETS = { vegetarian: "VegetarianDiet", vegan: "VeganDiet", glutenFree: "GlutenFreeDiet", dairyFree: "" };
/** Unit, and the name at schema.org. */
export const NUTRIENTS = {
	calories: ["kcal", "calories"],
	fat: ["g", "fatContent"],
	saturatedFat: ["g", "saturatedFatContent"],
	carbs: ["g", "carbohydrateContent"],
	fiber: ["g", "fiberContent"],
	sugar: ["g", "sugarContent"],
	protein: ["g", "proteinContent"],
	sodium: ["mg", "sodiumContent"],
} as const;
export type Diet = keyof typeof DIETS;
export type Nutrient = keyof typeof NUTRIENTS;
const keys = <T extends object>(of: T) => Object.keys(of) as Array<keyof T>;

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
	diets: Diet[];
	nutrition: Array<{ name: Nutrient; amount: number }>;
	/** Address for the player, of the still image if it is known, and the day it was put online. */
	video: { player: string; image: string; date: string } | null;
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

/** "12", "2.5 g" or "1,200 mg", or null for anything else. Zero counts: "0 g sugar" says something. */
const amount = (value: unknown, unit: string) => {
	const [, number] = new RegExp(`^(\\d{1,6}(?:[.,]\\d{1,3})?)\\s*(?:${unit})?$`, "i").exec(text(value)) ?? [];
	if (!number) return null;
	return Number(/^[1-9]\d{0,2},\d{3}$/.test(number) ? number.replace(",", "") : number.replace(",", "."));
};

const day = (value: unknown) => {
	const date = text(value);
	return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date) ? date : "";
};

/** The player for a video's address, as people copy it from the browser or the share button. */
function video(address: unknown, date: unknown): Recipe["video"] {
	const typed = text(address);
	const full = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
	if (!typed || !URL.canParse(full)) return null;
	const url = new URL(full);
	const host = url.hostname.replace(/^(?:www|m|music|player)\./, "");
	const path = url.pathname.split("/").filter(Boolean);
	if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
		const id = host === "youtu.be" ? path[0] : path[0] === "watch" ? url.searchParams.get("v") : ["embed", "shorts", "live", "v"].includes(path[0]!) ? path[1] : "";
		if (!id || !/^[\w-]{11}$/.test(id)) return null;
		return { player: `https://www.youtube-nocookie.com/embed/${id}`, image: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, date: day(date) };
	}
	if (host === "vimeo.com") {
		// In "/showcase/123456/video/987654" and "/groups/name/videos/987654" the first number is not the video's.
		const from = path.findIndex((part) => /^videos?$/.test(part)) + 1;
		const at = path.findIndex((part, i) => i >= from && /^\d{5,}$/.test(part));
		if (at < 0) return null;
		// Unlisted videos have a second code.
		const code = url.searchParams.get("h") ?? path[at + 1] ?? "";
		return { player: `https://player.vimeo.com/video/${path[at]}?${/^[\da-f]+$/i.test(code) ? `h=${code}&` : ""}dnt=1`, image: "", date: day(date) };
	}
	return null;
}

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
		diets: keys(DIETS).filter((diet) => block[diet] === true),
		nutrition: keys(NUTRIENTS).flatMap((name) => {
			const found = amount(block[name], name === "calories" ? "k?cal|calories" : NUTRIENTS[name][0]);
			return found === null ? [] : [{ name, amount: found }];
		}),
		video: video(block.video, block.videoDate),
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
	const diets = recipe.diets.filter((diet) => DIETS[diet]).map((diet) => `https://schema.org/${DIETS[diet]}`);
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
		...(diets.length && { suitableForDiet: diets }),
		// Google does not accept values for one serving without the number of servings.
		...(recipe.nutrition.length &&
			recipe.servings && {
				nutrition: {
					"@type": "NutritionInformation",
					...Object.fromEntries(recipe.nutrition.map(({ name, amount }) => [NUTRIENTS[name][1], `${amount} ${name === "calories" ? "calories" : NUTRIENTS[name][0]}`])),
				},
			}),
		// Google requires the date, and only the owner knows it.
		...(recipe.video?.date && {
			video: {
				"@type": "VideoObject",
				name: recipe.title,
				...(recipe.summary && { description: recipe.summary }),
				thumbnailUrl: recipe.video.image || photos[0],
				uploadDate: recipe.video.date,
				embedUrl: recipe.video.player,
			},
		}),
	};
}

/** What a saved recipe lacks for a full result in Google: `needed` keeps it out, `useful` makes it better. In words for the admin. */
export function check(saved: unknown) {
	const recipe = readRecipe(saved);
	const block = isObject(saved) ? saved : {};
	const pick = (list: Array<[missing: unknown, words: string]>) => list.filter(([missing]) => missing).map(([, words]) => words);
	const unread = (key: string) => line(block[key]) !== "";
	return {
		needed: pick([
			[!recipe.title, "Title"],
			[!recipe.photo, "Photo"],
		]),
		useful: pick([
			[!recipe.ingredients.some((group) => group.items.length), "Ingredients"],
			[!recipe.steps.some((group) => group.items.some((step) => step.text)), "Steps"],
			[!recipe.summary, "Summary"],
			[!recipe.totalTime && !(recipe.prepTime && recipe.cookTime), "Total time"],
			[!recipe.servings, "Servings"],
			[!recipe.course, "Course"],
			[!recipe.cuisine, "Cuisine"],
			[!recipe.keywords.length, "Keywords"],
			[!recipe.nutrition.some(({ name }) => name === "calories"), "Calories"],
			[recipe.video && !recipe.video.date, "Date of the video"],
			[!recipe.video && unread("video"), "Video address that works"],
			...keys(NUTRIENTS).map((name): [unknown, string] => [name !== "calories" && unread(name) && !recipe.nutrition.some((entry) => entry.name === name), `${LABELS[`${name}Label`]} as a number`]),
		]),
	};
}

/** The looks a card can have. The first one is used when nothing was chosen. */
export const STYLES = { simple: "Simple", panel: "Ingredients on a panel", photo: "Large photo on top" };
export type Style = keyof typeof STYLES;

/** What the settings page can switch off. */
export const TOOLS = {
	servingsButtons: "Readers can change the servings",
	ingredientCheckboxes: "Readers can tick off ingredients",
	cookMode: "Readers can keep the screen on while they cook",
};

/** The saved settings, with the usual one where nothing was saved. */
export function look(saved: Json, recipeStyle?: unknown) {
	const style = [recipeStyle, saved.style].find((name): name is Style => typeof name === "string" && Object.hasOwn(STYLES, name)) ?? "simple";
	const [, hex] = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(text(saved.accentColor)) ?? [];
	const long = hex?.length === 3 ? hex.replace(/./g, "$&$&") : hex;
	// Black or white on the accent colour, whichever stands out more.
	const light = (long?.match(/../g) ?? [])
		.map((part) => parseInt(part, 16) / 255)
		.map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
		.reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i]!, 0);
	return {
		style,
		accent: long ? { color: `#${long.toLowerCase()}`, text: light > 0.179 ? "#000" : "#fff" } : null,
		...(Object.fromEntries(keys(TOOLS).map((tool) => [tool, saved[tool] !== false])) as Record<keyof typeof TOOLS, boolean>),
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
	cookModeLabel: "Keep the screen on",
	moreLabel: "More servings",
	lessLabel: "Fewer servings",
	dietLabel: "Diet",
	vegetarianLabel: "Vegetarian",
	veganLabel: "Vegan",
	glutenFreeLabel: "Gluten-free",
	dairyFreeLabel: "Dairy-free",
	videoLabel: "Video",
	nutritionLabel: "Nutrition per serving",
	caloriesLabel: "Calories",
	fatLabel: "Fat",
	saturatedFatLabel: "Saturated fat",
	carbsLabel: "Carbohydrates",
	fiberLabel: "Fiber",
	sugarLabel: "Sugar",
	proteinLabel: "Protein",
	sodiumLabel: "Sodium",
};

/** The saved words, with the usual one where nothing was saved. */
export const labels = (saved: Json) =>
	Object.fromEntries(Object.entries(LABELS).map(([key, usual]) => [key, text(saved[key]) || usual])) as typeof LABELS;
