/** Finds the times in a step, for its timers. No imports, so the page, the server and the tests share it. */

const HOURS = "h|hrs?|hours?|std|stunden?|heures?|horas?|or[ae]|oră|uur|uren";
const MINUTES = "min|mins|minutes?|minuten?|minutos?|minut[io]";
const SECONDS = "secs?|seconds?|sek|sekunden?|secondes?|segundos?|second[io]|secund[eă]";
const NUMBER = "\\d{1,2}\\s+[13]/[24]|[13]/[24]|\\d{1,3}(?:[.,]\\d)?|\\d{0,2}\\s?[½¼¾]";
const PART: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };

/** "1h30", as people write it in French. */
const SHORT = /(?<![\d.,/⁄:\p{L}])(\d{1,2})\s?h\s?([0-5]\d)(?![\d\p{L}]|\s*(?:min|m)(?!\p{L}))/giu;
const inWords = (text: string) => text.replace(SHORT, "$1 h $2 min");

/** "40 minutes", "2 to 3 minutes", "1 hour and 30 minutes". Not "every 10 minutes" and not "10 minutes ago". */
const TIME = new RegExp(
	`(?<![\\d.,/⁄:\\p{L}])(${NUMBER})(?:\\s*(?:-|–|—|to|or|bis|oder|à|ou|a|o|sau|până la|tot)\\s*(?:${NUMBER}))?[\\s-]*(?:de\\s+)?(?:(${HOURS})|(${MINUTES})|(${SECONDS}))(?!\\p{L})(?:\\.?\\s*(?:and|und|et|y|e|și|en)?\\s*(\\d{1,2})\\s*(?:${MINUTES})(?!\\p{L}))?`,
	"giu",
);
const REPEATED = /(?<!\p{L})(?:every|each|per|alle|jede|toutes les|chaque|cada|ogni|la fiecare|elke|om de)\s*$/iu;
const LONGEST = 48 * 3600;

const number = (text: string) => {
	const [, whole = 0, top, bottom] = /^(?:(\d+)\s+)?(\d)\/(\d)$/.exec(text) ?? [];
	if (top) return Number(whole) + Number(top) / Number(bottom);
	const sign = PART[text.at(-1)!];
	return sign ? Number(text.slice(0, -1).trim() || 0) + sign : Number(text.replace(",", "."));
};
const allowed = (seconds: number) => (seconds >= 1 && seconds <= LONGEST ? Math.round(seconds) : 0);

/** The times in a sentence in seconds, each once and three at most. Of "2 to 3 minutes" it is the 2: a cook looks early. */
export function timesIn(sentence: string): number[] {
	const text = inWords(sentence);
	const found = new Set<number>();
	for (const match of text.matchAll(TIME)) {
		if (REPEATED.test(text.slice(0, match.index))) continue;
		const [, first = "", hours, minutes, , rest] = match;
		const seconds = allowed(number(first) * (hours ? 3600 : minutes ? 60 : 1) + (hours && rest ? Number(rest) * 60 : 0));
		if (seconds >= 20) found.add(seconds);
	}
	return [...found].slice(0, 3);
}

/** What somebody typed in "[timer 1h 30m]": seconds, or 0 for something else. A bare number is minutes. */
export function timerLength(text: string): number {
	if (/^\d{1,4}$/.test(text)) return allowed(Number(text) * 60);
	const [, hours, minutes, seconds] =
		new RegExp(`^(?:(${NUMBER})\\s*(?:${HOURS}))?\\s*(?:(${NUMBER})\\s*(?:m|${MINUTES}))?\\s*(?:(${NUMBER})\\s*(?:s|${SECONDS}))?$`, "iu").exec(inWords(text.trim())) ?? [];
	return allowed([hours, minutes, seconds].reduce((sum, part, i) => sum + (part ? number(part) * [3600, 60, 1][i]! : 0), 0));
}

/** "1:05", "1:02:03", "1m30s" or "65" in seconds. Null for something else, because a clip can start at 0. */
export function moment(text: string): number | null {
	const typed = text.trim();
	if (/^\d{1,5}$/.test(typed)) return Number(typed);
	if (/^(?:\d{1,2}:)?\d{1,2}:\d{2}$/.test(typed)) return typed.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
	return timerLength(typed) || null;
}

/** 65 as "1:05". */
export function clock(seconds: number): string {
	const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60];
	return (parts[0] ? parts : parts.slice(1)).map((part, i) => (i ? String(part).padStart(2, "0") : part)).join(":");
}

export interface Clip {
	start: number;
	end: number | null;
}
export interface Timer {
	seconds: number;
	name: string;
}

const MARK = /\s*\[\s*(timer|clip|video)\b\s*([^\]"“”]*?)\s*(?:["“”]([^"“”\]]*)["“”]?)?\s*\]/giu;

/** A step without its marks: "[timer 25 min]", "[timer 45 min "Simmer the sauce"]", "[timer off]" and "[clip 1:05-1:40]". */
export function readMarks(typed: string): { text: string; timers: Timer[]; clip: Clip | null } {
	const timers: Timer[] = [];
	let clip: Clip | null = null;
	let own = false;
	const text = typed
		.replace(MARK, (whole, kind: string, what: string, name: string | undefined) => {
			if (kind.toLowerCase() === "timer") {
				const seconds = timerLength(what);
				if (!seconds && !/^(?:off|no|none)$/i.test(what)) return whole;
				own = true;
				if (seconds) timers.push({ seconds, name: name?.trim() ?? "" });
				return "";
			}
			const [from = "", to] = what.split(/\s*(?:[-–—]|\bto\b)\s*/);
			const start = moment(from);
			if (start === null) return whole;
			const end = to ? moment(to) : null;
			clip ??= { start, end: end !== null && end > start ? end : null };
			return "";
		})
		.replace(/\s+([.,;:!?])/g, "$1")
		.trim();
	// The step's first words, to tell two timers apart.
	const opening = text.split(/[,.;:!?(]\s|[,.;:!?(]$/)[0]!.trim();
	const short = opening.length > 44 ? `${opening.slice(0, 44).replace(/\s+\S*$/, "")}…` : opening;
	const all = own ? timers : timesIn(text).map((seconds) => ({ seconds, name: "" }));
	return { text, timers: all.map((timer) => ({ ...timer, name: timer.name || short })), clip };
}
