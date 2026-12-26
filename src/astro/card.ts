/** What the card's scripts share. */
import { ENTRY_TAG } from "../recipe.ts";

export const CARD = ".recipe-block";

/** Runs now and after each change of page on a site that does not reload, so `run` has to bear being called twice. */
export function onPage(run: () => void) {
	run();
	document.addEventListener("astro:page-load", run);
}

/** The element of this kind that was clicked, on the document, so it goes on working when a site changes pages without reloading. */
export function onClick<T extends HTMLElement = HTMLButtonElement>(selector: string, run: (element: T, event: MouseEvent) => void) {
	document.addEventListener("click", (event) => {
		const element = event.target instanceof Element && event.target.closest<T>(selector);
		if (element) run(element, event);
	});
}

/** The card's words that scripts write. */
export type Words = Record<
	"step" | "back" | "next" | "finish" | "close" | "ingredients" | "start" | "pause" | "resume" | "done" | "copied" | "rate" | "vote" | "votes" | "thanks" | "failed" | "scan",
	string
>;
export const words = (card: Element | null) => JSON.parse(card?.closest<HTMLElement>("[data-words]")?.dataset.words ?? "{}") as Words;

/** The language of the page around an element. */
export const language = (element: Element) => element.closest<HTMLElement>("[lang]")?.lang || undefined;

/** The entry the page is about, as in the votes: "posts/01ABC". */
export const entry = () => document.querySelector<HTMLMetaElement>(`meta[name="${ENTRY_TAG}"]`)?.content;

/** The recipe's own id, which a copy of the post has too. */
export const idOf = (element: Element) => element.closest<HTMLElement>("[data-recipe]")?.dataset.recipe ?? "";

/** Which recipe a card, or the window for cooking it, is about: the name for what the browser keeps. */
export const recipeOf = (element: Element) => `${entry() ?? location.pathname} ${idOf(element)}`;

// A browser can refuse to keep anything, for example in a private window.
export function load<T>(kind: "local" | "session", key: string): T | null {
	try {
		return JSON.parse(window[`${kind}Storage`].getItem(`recipe-card:${key}`) ?? "null") as T | null;
	} catch {
		return null;
	}
}
export function keep(kind: "local" | "session", key: string, value: unknown) {
	try {
		if (value === null) window[`${kind}Storage`].removeItem(`recipe-card:${key}`);
		else window[`${kind}Storage`].setItem(`recipe-card:${key}`, JSON.stringify(value));
	} catch {}
}

/** The page's own address, without what a campaign or a search added to it. */
export function pageAddress() {
	const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
	return canonical && URL.canParse(canonical) ? canonical : `${location.origin}${location.pathname}`;
}

export function make<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, ...inside: Array<Node | string>): HTMLElementTagNameMap[K] {
	const element = document.createElement(tag);
	if (name) element.className = name;
	element.append(...inside);
	return element;
}
export function makeButton(name: string, text: string, ...inside: Array<Node | string>) {
	const button = make("button", name, ...(inside.length ? inside : [text]));
	button.type = "button";
	if (inside.length) button.setAttribute("aria-label", text);
	return button;
}
