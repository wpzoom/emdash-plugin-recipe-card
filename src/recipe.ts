/** The recipe as it is saved, read and handed to search engines. Nothing of EmDash or Astro, so the site, the server and the tests share it. */
import { readMarks, type Clip, type Timer } from "./time.ts";

/** The block's name in people's posts. Never change it. */
export const BLOCK = "recipeCard";
/** The button to put at the top of a post. */
export const JUMP = "recipeJump";
/** Name of the page's meta tag that says which entry the readers' votes belong to. */
export const ENTRY_TAG = "recipe-card-entry";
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
	/** Resting, cooling or rising. */
	restTime?: number;
	totalTime?: number;
	/** "4" or "12 cookies". */
	servings?: string;
	/** One per line. A line that ends with a colon is a heading. */
	ingredients?: string;
	/** Each line of the text is a step, and can hold marks: "[timer 25 min]" and "[clip 1:05-1:40]". The heading stands above them and holds until the next one. */
	steps?: Array<{ heading?: string; text?: string; photo?: string }>;
	/** One per line. */
	notes?: string;
	equipment?: Array<{ name?: string; link?: string; photo?: string }>;
	difficulty?: string;
	course?: string;
	cuisine?: string;
	/** Separated by commas. */
	keywords?: string;
	vegetarian?: boolean;
	vegan?: boolean;
	glutenFree?: boolean;
	dairyFree?: boolean;
	lowLactose?: boolean;
	lowFat?: boolean;
	lowCalorie?: boolean;
	lowSalt?: boolean;
	halal?: boolean;
	kosher?: boolean;
	hindu?: boolean;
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
	/** This recipe on Instagram, TikTok and so on, one address per line. */
	social?: string;
	/** One of STYLES, or "same" for the one in the settings. */
	style?: string;
}

/** Schema.org has no diet for dairy-free, so that one is only shown. */
export const DIETS = { vegetarian: "VegetarianDiet", vegan: "VeganDiet", glutenFree: "GlutenFreeDiet", dairyFree: "", lowLactose: "LowLactoseDiet", lowFat: "LowFatDiet", lowCalorie: "LowCalorieDiet", lowSalt: "LowSaltDiet", halal: "HalalDiet", kosher: "KosherDiet", hindu: "HinduDiet" };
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

/** Where a recipe can be posted too, and the sites that belong to it. */
export const NETWORKS = {
	instagram: ["Instagram", "instagram.com"],
	tiktok: ["TikTok", "tiktok.com"],
	youtube: ["YouTube", "youtube.com", "youtu.be"],
	facebook: ["Facebook", "facebook.com", "fb.watch"],
	pinterest: ["Pinterest", "pinterest.com", "pin.it"],
} as const;
export type Network = keyof typeof NETWORKS;

export interface Step {
	text: string;
	photo: string;
	timers: Timer[];
	clip: Clip | null;
}

export interface Recipe {
	/** Tells the recipes of a page apart, for votes and links. The same as long as the block is there. */
	id: string;
	title: string;
	photo: string;
	summary: string;
	prepTime: number;
	cookTime: number;
	restTime: number;
	totalTime: number;
	servings: string;
	ingredients: Array<{ heading: string; items: string[] }>;
	steps: Array<{ heading: string; items: Step[] }>;
	notes: string[];
	equipment: Array<{ name: string; link: string; photo: string }>;
	difficulty: string;
	course: string;
	cuisine: string;
	keywords: string[];
	diets: Diet[];
	nutrition: Array<{ name: Nutrient; amount: number }>;
	/** Address for the player, of the still image if it is known, and the day it was put online. */
	video: { player: string; image: string; date: string } | null;
	social: Array<{ network: Network; url: string }>;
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

/** An address of a web page, also without the https:// that people leave out. */
const web = (value: unknown) => {
	const typed = text(value);
	const full = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
	return /^[^\s"<>\\]+\.[^\s"<>\\]+$/.test(typed) && URL.canParse(full) && !/^[a-z][a-z\d+.-]*:(?!\d)/i.test(typed.replace(/^https?:/i, "")) ? full : "";
};

const network = (url: string) => {
	const host = new URL(url).hostname;
	return keys(NETWORKS).find((name) => NETWORKS[name].slice(1).some((site) => host === site || host.endsWith(`.${site}`)) || (name === "pinterest" && /(?:^|\.)pinterest\.[a-z.]{2,6}$/.test(host)));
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

/** "[timer 25 min]" on a line of its own, below the step it is for. */
const MARKS_ALONE = /\s*[\n\r\u2028\u2029]\s*((?:\[\s*(?:timer|clip|video)\b[^\]\n\r]*\][^\S\n\r]*)+)(?=[\n\r\u2028\u2029]|$)/giu;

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
		const added = lines(text(row.text).replace(MARKS_ALONE, " $1")).map((entry) => ({ ...readMarks(entry.replace(BULLET, "").replace(NUMBER, "")), photo: "" }));
		const heading = line(row.heading).replace(/[:：]$/, "");
		if (heading || !steps.length) steps.push({ heading, items: [] });
		const picture = photo(row.photo);
		if (picture) {
			// The photo belongs to the last line of its row.
			if (!added.length) added.push({ text: "", photo: "", timers: [], clip: null });
			added.at(-1)!.photo = picture;
		}
		steps.at(-1)!.items.push(...added);
	}

	const keywords = new Map<string, string>();
	for (const word of lines(block.keywords).flatMap((entry) => entry.split(","))) {
		const keyword = word.trim();
		if (keyword && !keywords.has(keyword.toLowerCase())) keywords.set(keyword.toLowerCase(), keyword);
	}

	const id = text(block._key);
	const links = [...new Set(lines(block.social).flatMap((entry) => entry.split(/\s+/)).map(web))].filter(Boolean);
	return {
		id: /^[\w-]{1,64}$/.test(id) ? id : "",
		title: line(block.title),
		photo: photo(block.photo),
		summary: line(block.summary),
		prepTime: minutes(block.prepTime),
		cookTime: minutes(block.cookTime),
		restTime: minutes(block.restTime),
		totalTime: minutes(block.totalTime),
		servings: line(block.servings),
		ingredients: ingredients.filter(filled),
		steps: steps.filter(filled),
		notes: lines(block.notes).map((entry) => entry.replace(BULLET, "")),
		equipment: (Array.isArray(block.equipment) ? block.equipment : [])
			.filter(isObject)
			.map((tool) => ({ name: line(tool.name), link: web(tool.link), photo: photo(tool.photo) }))
			.filter((tool) => tool.name),
		difficulty: line(block.difficulty),
		course: line(block.course),
		cuisine: line(block.cuisine),
		keywords: [...keywords.values()],
		diets: keys(DIETS).filter((diet) => block[diet] === true),
		nutrition: keys(NUTRIENTS).flatMap((name) => {
			const found = amount(block[name], name === "calories" ? "k?cal|calories" : NUTRIENTS[name][0]);
			return found === null ? [] : [{ name, amount: found }];
		}),
		video: video(block.video, block.videoDate),
		social: links.flatMap((url) => {
			const name = network(url);
			return name ? [{ network: name, url }] : [];
		}),
	};
}

/** Whether there is nothing to show. Keywords are not on the card. */
export const isEmpty = ({ id, keywords, ...shown }: Recipe) =>
	Object.values(shown).every((value) => (Array.isArray(value) ? !value.length : !value));

/** 75 minutes as "1 hr 15 min", in the words of the page's language. */
export function duration(total: number, locale?: string) {
	const part = (value: number, unit: "hour" | "minute" | "second") => {
		const options = { style: "unit", unit, unitDisplay: "short" } as const;
		try {
			return new Intl.NumberFormat(locale, options).format(value);
		} catch {
			return new Intl.NumberFormat("en", options).format(value);
		}
	};
	const seconds = Math.round(total * 60);
	const [hours, minutes, rest] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
	return [hours && part(hours, "hour"), minutes && part(minutes, "minute"), rest && part(rest, "second")].filter(Boolean).join(" ");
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

export interface Rating {
	/** The average, from 1 to 5. */
	value: number;
	count: number;
}

/** The page's own parameter for a moment in the video. Astro's script on the card reads it. */
export const MOMENT = "recipe-video";

/** The id of a step on the page. It does not depend on which card is the first, so the card and the recipe data always agree. */
export const stepAnchor = (recipe: Pick<Recipe, "id">, number: number) => `${recipe.id ? `recipe-${recipe.id}` : "recipe"}-step-${number}`;

/** What the page knows and the recipe does not. */
export interface Page {
	authors?: Array<{ name: string; url?: string | null }>;
	published?: string | null;
	/** Address of the page the card is on, for the links to its steps and to moments in the video. */
	url?: string;
	rating?: Rating | null;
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
	const stepUrl = (number: number) => {
		const url = new URL(page.url!);
		url.hash = stepAnchor(recipe, number);
		return url.href;
	};
	// Counted as on the card, where a step with only a photo has no number.
	const numbers = new Map(recipe.steps.flatMap((group) => group.items.filter((step) => step.text)).map((step, i) => [step, i + 1]));
	const steps = await Promise.all(
		recipe.steps.map(async (group) => {
			const items = await Promise.all(
				group.items
					.filter((step) => step.text)
					.map(async (step) => ({
						"@type": "HowToStep",
						text: step.text,
						...(page.url && { url: stepUrl(numbers.get(step)!) }),
						...(step.photo && { image: await page.image(step.photo, 900) }),
					})),
			);
			return group.heading && items.length ? [{ "@type": "HowToSection", name: group.heading, itemListElement: items }] : items;
		}),
	);
	const photos = await Promise.all(IMAGE_HEIGHTS.map((height) => page.image(recipe.photo, height)));
	const clips = recipe.steps.flatMap((group) => group.items).filter((step) => step.clip && step.text);
	const clipUrl = (start: number) => {
		const url = new URL(page.url!);
		url.searchParams.set(MOMENT, String(start));
		return url.href;
	};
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
		...(recipe.equipment.length && { tool: recipe.equipment.map(({ name }) => ({ "@type": "HowToTool", name })) }),
		...(diets.length && { suitableForDiet: diets }),
		...(page.rating?.count && { aggregateRating: { "@type": "AggregateRating", ratingValue: page.rating.value, ratingCount: page.rating.count } }),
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
				// Google shows these as key moments. Each address has to be on this page.
				...(clips.length &&
					page.url && {
						hasPart: clips.map(({ text, clip }) => ({
							"@type": "Clip",
							name: text.length > 100 ? `${text.slice(0, 99).trimEnd()}…` : text,
							startOffset: clip!.start,
							...(clip!.end && { endOffset: clip!.end }),
							url: clipUrl(clip!.start),
						})),
					}),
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
			[!recipe.video && recipe.steps.some((group) => group.items.some((step) => step.clip)), "Video for the steps with a clip"],
			[recipe.steps.some((group) => group.items.some((step) => /\[\s*(?:timer|clip)\b/i.test(step.text))), "Timer or clip in a step that can be read"],
			[Array.isArray(block.equipment) && block.equipment.some((tool) => isObject(tool) && text(tool.link) && !web(tool.link)), "Equipment link that works"],
			[lines(block.social).flatMap((entry) => entry.split(/\s+/)).length > recipe.social.length, "Social address that can be read"],
			...keys(NUTRIENTS).map((name): [unknown, string] => [name !== "calories" && unread(name) && !recipe.nutrition.some((entry) => entry.name === name), `${LABELS[`${name}Label`]} as a number`]),
		]),
	};
}

/** The looks a card can have, with the same names as in our WordPress plugin. The first one is used when nothing was chosen. */
export const STYLES = {
	base: "Base: clean and neutral",
	modern: "Modern: large photo on top",
	mint: "Mint: soft colour header, round photo",
	clean: "Clean: compact, small photo",
	amber: "Amber: large photo, round buttons",
	vibrant: "Vibrant: bold block of colour",
};
export type Style = keyof typeof STYLES;
/** What the styles were called before 0.3. */
const OLD_STYLES: Record<string, Style> = { simple: "base", photo: "modern" };
/** The style with this name, if there is one. Recipes can still have the name of a style that is gone. */
export function styleNamed(name: unknown): Style | undefined {
	if (typeof name !== "string") return undefined;
	return Object.hasOwn(OLD_STYLES, name) ? OLD_STYLES[name] : Object.hasOwn(STYLES, name) ? (name as Style) : undefined;
}
/** The colour of a style that has one, when the settings have none. */
const COLOURS: Partial<Record<Style, string>> = { mint: "1b7a6c", amber: "b45309", vibrant: "1f7a6b" };

export const CORNERS = { rounded: "Rounded", square: "Square", round: "Very round" };
const RADIUS: Record<string, string> = { rounded: "8px", square: "0px", round: "18px" };

/** What the settings page can switch off. */
export const TOOLS = {
	servingsButtons: "Readers can change the servings",
	ingredientCheckboxes: "Readers can tick off ingredients and steps",
	cookMode: "Readers can keep the screen on while they cook",
	startCooking: "Readers can open the steps one by one, full screen",
	timers: "Timers for the times in the steps",
	ratings: "Readers can rate a recipe with stars",
	copyIngredients: "Readers can copy the ingredients as a shopping list",
	shareButtons: "Share buttons",
	printCode: "QR code to the page on the printed recipe",
};
/** What is off until somebody switches it on. */
export const EXTRAS = { askButton: "Readers can ask ChatGPT about the recipe", printLines: "Empty lines for notes on the printed recipe" };

/** The saved settings, with the usual one where nothing was saved. */
export function look(saved: Json, recipeStyle?: unknown) {
	const style = styleNamed(recipeStyle) ?? styleNamed(saved.style) ?? "base";
	const [, chosen] = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(text(saved.accentColor)) ?? [];
	const hex = chosen ?? COLOURS[style];
	const long = hex?.length === 3 ? hex.replace(/./g, "$&$&") : hex;
	// Black or white on the accent colour, whichever stands out more.
	const light = (long?.match(/../g) ?? [])
		.map((part) => parseInt(part, 16) / 255)
		.map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
		.reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i]!, 0);
	return {
		style,
		accent: long ? { color: `#${long.toLowerCase()}`, text: light > 0.179 ? "#000" : "#fff" } : null,
		radius: RADIUS[text(saved.corners)] ?? RADIUS.rounded!,
		amazonTag: /^[\w-]{3,40}$/.test(text(saved.amazonTag)) ? text(saved.amazonTag) : "",
		...(Object.fromEntries(keys(EXTRAS).map((extra) => [extra, saved[extra] === true])) as Record<keyof typeof EXTRAS, boolean>),
		...(Object.fromEntries(keys(TOOLS).map((tool) => [tool, saved[tool] !== false])) as Record<keyof typeof TOOLS, boolean>),
	};
}

const AMAZON = /(?:^|\.)(?:amazon\.[a-z.]{2,6}|amzn\.to|a\.co)$/;
export const isAmazon = (link: string) => URL.canParse(link) && AMAZON.test(new URL(link).hostname);
/** A link to a product with the owner's partner tag, if it is one of Amazon's long links and has none. */
export function shopLink(link: string, tag: string) {
	if (!tag || !isAmazon(link)) return link;
	const url = new URL(link);
	if (!/(?:^|\.)amazon\./.test(url.hostname) || url.searchParams.has("tag")) return link;
	url.searchParams.set("tag", tag);
	return url.href;
}

/** Whether the owner earns from it, so the card has to say so. Amazon makes amzn.to links for partners only, and a.co links for everybody. */
export const isPartnerLink = (link: string) => isAmazon(link) && (/^https?:\/\/amzn\.to\//i.test(link) || new URL(link).searchParams.has("tag"));

/** The card's own words. Each can be changed on the plugin's settings page, for sites in other languages. */
export const LABELS = {
	ingredientsLabel: "Ingredients",
	stepsLabel: "Directions",
	notesLabel: "Notes",
	prepTimeLabel: "Prep time",
	cookTimeLabel: "Cook time",
	restTimeLabel: "Rest time",
	totalTimeLabel: "Total time",
	servingsLabel: "Servings",
	difficultyLabel: "Difficulty",
	courseLabel: "Course",
	cuisineLabel: "Cuisine",
	jumpLabel: "Jump to recipe",
	printLabel: "Print recipe",
	cookModeLabel: "Keep the screen on",
	moreLabel: "More servings",
	lessLabel: "Fewer servings",
	dietLabel: "Diet",
	vegetarianLabel: "Vegetarian",
	veganLabel: "Vegan",
	glutenFreeLabel: "Gluten-free",
	dairyFreeLabel: "Dairy-free",
	lowLactoseLabel: "Low in lactose",
	lowFatLabel: "Low in fat",
	lowCalorieLabel: "Low in calories",
	lowSaltLabel: "Low in salt",
	halalLabel: "Halal",
	kosherLabel: "Kosher",
	hinduLabel: "Hindu diet",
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
	equipmentLabel: "Equipment",
	disclosureLabel: "As an Amazon Associate we earn from qualifying purchases.",
	startCookingLabel: "Start cooking",
	stepLabel: "Step",
	backLabel: "Back",
	nextLabel: "Next",
	finishLabel: "Finish",
	closeLabel: "Close",
	startAgainLabel: "Start again",
	startTimerLabel: "Start timer",
	pauseLabel: "Pause",
	resumeLabel: "Resume",
	timerDoneLabel: "Time is up",
	watchLabel: "Watch this step",
	copyIngredientsLabel: "Copy the ingredients",
	copiedLabel: "Copied",
	askLabel: "Ask ChatGPT",
	shareLabel: "Share",
	copyLinkLabel: "Copy link",
	emailLabel: "Email",
	seeItOnLabel: "See it on",
	rateLabel: "Rate this recipe",
	votesLabel: "votes",
	voteLabel: "vote",
	thanksLabel: "Thanks for your vote",
	voteFailedLabel: "Your vote was not saved. Try again later.",
	scanLabel: "Scan for the recipe online",
};

/** The saved words, with the usual one where nothing was saved. */
export const labels = (saved: Json) =>
	Object.fromEntries(Object.entries(LABELS).map(([key, usual]) => [key, text(saved[key]) || usual])) as typeof LABELS;
