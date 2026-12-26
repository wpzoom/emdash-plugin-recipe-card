/** Finds the amounts in what people type, and changes them for another number of servings. No imports, so the page, the server and the tests share it. */

const FRACTIONS: Record<string, number> = { "½": 1 / 2, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 1 / 4, "¾": 3 / 4, "⅕": 1 / 5, "⅖": 2 / 5, "⅗": 3 / 5, "⅘": 4 / 5, "⅙": 1 / 6, "⅚": 5 / 6, "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8 };
const SIGNS = Object.keys(FRACTIONS).join("");

/** "2", "1.5", "1/2", "1 1/2", "1½". Not a size, a temperature, a time, a percentage or the start of "14-ounce". */
const NUMBER =
	`(?<![\\d.,/⁄\\p{L}#-])(?:\\d+\\s+\\d+[/⁄]\\d+|\\d+\\s*[${SIGNS}]|\\d+[/⁄]\\d+|[${SIGNS}]|\\d+(?:[.,]\\d+)?)` +
	`(?![\\d/⁄]|[.,]\\d|\\s*[${SIGNS}]|\\s+\\d+[/⁄]|[-–]\\p{L}|\\s*(?:[%°"″]|(?:cm|mm|inch|inches|min|mins|minutes?|hours?|hrs?|seconds?)(?!\\p{L})))`;
const RANGE = "\\s*[-–—]\\s*|\\s+(?:to|or|bis|oder|à|ou|a|o|sau|până la|tot)\\s+";
const AMOUNT = new RegExp(`(${NUMBER})(?:(${RANGE})(${NUMBER.replace("#-", "#")}))?`, "giu");

const word = (list: string) => new RegExp(`^\\s*(?:${list})(?!\\p{L})`, "iu");
const FINE = word("g|gr|grams?|grammes?|mg|ml");
const METRIC = word("g|gr|grams?|grammes?|mg|kg|ml|cl|dl|l|lit(?:er|re)s?");
const MEASURE = word(
	"g|gr|grams?|grammes?|mg|kg|ml|cl|dl|l|lit(?:er|re)s?|(?:fl\\.? )?oz|ounces?|lbs?|pounds?|cups?|tbsps?|tbs|tablespoons?|tsps?|teaspoons?|quarts?|qt|pints?|pt|sticks?|EL|TL|linguri?|lingură|lingurițe|linguriță|căni|cană",
);
const CONTAINERS = "cans?|tins?|jars?|packages?|packets?|pkgs?|packs?|boxe?s?|bags?|bottles?|cartons?|tubs?|containers?|blocks?|envelopes?|sachets?|dosen?|gläser|glas|packung(?:en)?|päckchen|becher|flaschen?|conserv[ăe]|cutii|cutie|plicuri|plic|borcane?|boîtes?|latas?|barattol[oi]";
const CONTAINER = word(CONTAINERS);
const IN_CONTAINER = new RegExp(`(?<!\\p{L})(?:${CONTAINERS})(?!\\p{L})`, "iu");
const EACH = /(?<!\p{L})(?:each|apiece|per|je|jeweils|chacune?|cada|fiecare)(?!\p{L})/iu;
const AND = /[+&]|(?<!\p{L})(?:plus|and|und|et|e|y|și)(?!\p{L})/iu;
/** What may stand before the amount that counts: nothing, "about", "juice of", "Butter:". */
const LEADS = /^\s*(?:(?:about|approx\.?|approximately|around|scant|heaping|generous|ca\.?|circa|cca\.?|etwa|environ|aprox\.?)\s*|[~≈=]\s*|or\s+)?$/iu;
const OF = /(?:(?<!\p{L})(?:of|von|de|de la|di|van)|[:–-])\s*$/iu;

/** The number, or 0 for something that is not an amount or can be read in two ways. */
function value(text: string): number {
	const [, whole = "", top, bottom] = /^(?:(\d+)\s+)?(\d+)[/⁄](\d+)$/.exec(text) ?? [];
	// "80/20 beef" is not a fraction.
	if (top) return +top < +bottom! ? +whole + +top / +bottom! : 0;
	const sign = FRACTIONS[text.at(-1)!];
	if (sign) return Number(text.slice(0, -1)) + sign;
	if (/^[1-9]\d{0,2},\d{3}$/.test(text)) return Number(text.replace(",", ""));
	// 1.500 is one and a half in English and fifteen hundred in German.
	if (/^[1-9]\d{0,2}\.\d{3}$/.test(text)) return 0;
	return Number(text.replace(",", "."));
}

/** A number in the way the page's language writes it. */
export function decimal(number: number, digits: number, locale?: string) {
	const options = { maximumFractionDigits: digits, useGrouping: false, numberingSystem: "latn" };
	try {
		return new Intl.NumberFormat(locale, options).format(number);
	} catch {
		return new Intl.NumberFormat("en", options).format(number);
	}
}

const NICE = [0, 1 / 8, 1 / 6, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 7 / 8, 1];

/** An amount a cook can measure: 1½ cups, but 37.5 g. */
function write(number: number, original: string, after: string, locale?: string) {
	if (FINE.test(after)) return decimal(number, number >= 10 ? 0 : number >= 1 ? 1 : 2, locale);
	if (METRIC.test(after) || /\d[.,]\d/.test(original)) return decimal(number, number >= 100 ? 0 : number >= 10 ? 1 : 2, locale);
	if (number < 1 / 16) return decimal(number, 2, locale);
	if (number >= 20) return String(Math.round(number));
	const steps = number >= 10 ? [0, 1 / 2, 1] : NICE;
	const whole = Math.floor(number);
	let part = steps.reduce((best, step) => (Math.abs(number - whole - step) < Math.abs(number - whole - best) ? step : best));
	if (!whole && !part) part = 1 / 8;
	if (part === 0 || part === 1) return String(whole + part);
	return `${whole || ""}${Object.keys(FRACTIONS).find((sign) => FRACTIONS[sign] === part)}`;
}

/** English only: "1 cup" becomes "2 cups". Names of food only where nothing follows, because of "1 egg yolk". */
const UNIT = /^(\s*)(cup|tablespoon|teaspoon|ounce|pound|quart|pint|stick|clove|slice|piece|sprig|can|tin|jar|package|packet|bag|bottle|gram|liter|litre)(s?)(?!\p{L})/iu;
const FOOD = /^(\s*(?:(?:small|medium|large|big|ripe|fresh)\s+)*)(egg|onion|shallot|carrot|lemon|lime|orange|apple|banana|cucumber|zucchini|avocado|scallion)(s?)(?=\s*(?:$|[,(;]))/iu;
/** The ingredient for `factor` times as many servings. The same text when there is no amount in it that surely counts. */
export function scale(line: string, factor: number, locale?: string): string {
	if (factor === 1 || !(factor > 0) || !Number.isFinite(factor)) return line;
	const english = !locale || /^en\b/i.test(locale);
	let result = "";
	let at = 0;
	let counted = false;
	// "1 (400 g) can" and "2 steaks, 200 g each": the size of one stays the same.
	const each = EACH.test(line);
	let sizes = each;
	for (const match of line.matchAll(AMOUNT)) {
		const [text, first = "", between = "", second = ""] = match;
		const before = line.slice(0, match.index);
		const after = line.slice(match.index + text.length);
		const inside = before.lastIndexOf("(") > before.lastIndexOf(")") ? before.slice(before.lastIndexOf("(") + 1) : null;

		if (!each && inside === null && AND.test(line.slice(at, match.index))) sizes = false;
		const leads = inside === null && !counted && (LEADS.test(before) || OF.test(before) || CONTAINER.test(after));
		const follows = !sizes && (MEASURE.test(after) || (inside !== null && counted && LEADS.test(inside)));
		if (!leads && !follows) continue;
		const numbers = [first, second].filter(Boolean).map(value);
		if (!numbers.every((number) => number > 0)) continue;

		counted = true;
		if (/^\s*(?:\(|[x×]?\s*\d)/i.test(after) || IN_CONTAINER.test(after)) sizes = true;
		result += line.slice(at, match.index) + numbers.map((number, i) => write(number * factor, i ? second : first, after, locale)).join(between);
		at = match.index + text.length;
		const name = english && (UNIT.exec(after) ?? FOOD.exec(after));
		if (name) {
			result += `${name[1]}${name[2]}${Math.max(...numbers) * factor > 1 ? "s" : ""}`;
			at += name[0].length;
		}
	}
	return result + line.slice(at);
}

const START = new RegExp(`^(?:${AMOUNT.source})\\s*(?:(?:${MEASURE.source.slice(1)})|(?:${CONTAINER.source.slice(1)}))?`, "iu");
/** The amount an ingredient starts with and the rest of it: "2 cups" and " flour". */
export function splitAmount(line: string): [amount: string, rest: string] {
	const [found = "", first = ""] = START.exec(line) ?? [];
	const amount = first && value(first) ? found.trimEnd() : "";
	return [amount, line.slice(amount.length)];
}

/** Whether the ingredient changes with the servings. */
export const scales = (line: string) => scale(line, 2) !== line;

const COUNT = new RegExp(`(?<![\\d.,/⁄\\p{L}-])([1-9]\\d{0,3})(?![\\d/⁄]|[.,]\\d|\\s*[${SIGNS}]|\\s+\\d+[/⁄]|\\s*[x×]\\s*\\d|-\\p{L}|\\s*(?:[%°"″]|(?:cm|mm|inch|inches|g|kg|ml|l|oz|lbs?)(?!\\p{L})))`, "u");

/** "Makes 12 cookies" as the number and the words around it. Null without a whole number to count with. */
export function countServings(text: string) {
	const match = COUNT.exec(text);
	return match && { before: text.slice(0, match.index), count: Number(match[1]), after: text.slice(match.index + match[1]!.length) };
}

/** The words after the number of servings: in "4-6 people" the second number goes along. */
export const servingsAfter = (after: string, factor: number) =>
	after.replace(new RegExp(`^(${RANGE})(\\d{1,4})(?![\\d.,/])`, "iu"), (_, between, number) => `${between}${Math.max(1, Math.round(number * factor))}`);
