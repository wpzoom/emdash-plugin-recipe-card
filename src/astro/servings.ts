/** Changes the amounts on a card when a reader changes the number of servings. The number stays until the browser is closed. */
import { countServings, scale, servingsAfter, splitAmount } from "../amounts.ts";
import { CARD, keep, language, load, onClick, onPage, recipeOf } from "./card.ts";

const COUNT = ".recipe-block__count input";
/** What was in the page before anything changed, so amounts are never worked out from rounded ones. */
const originals = new WeakMap<Element, string>();
const original = (element: Element) => {
	if (!originals.has(element)) originals.set(element, element.textContent ?? "");
	return originals.get(element)!;
};

function change(input: HTMLInputElement, count: number) {
	const card = input.closest<HTMLElement>(CARD);
	const factor = count / Number(input.defaultValue);
	if (!card || !(factor > 0)) return;
	const locale = language(card);
	for (const item of card.querySelectorAll(".recipe-block__item")) {
		const [amount, rest] = splitAmount(scale(original(item), factor, locale));
		const strong = document.createElement("strong");
		strong.textContent = amount;
		item.replaceChildren(...(amount ? [strong] : []), rest);
	}
	const total = card.querySelector(".recipe-block__servings");
	const parts = total && countServings(original(total));
	if (parts) total.textContent = `${parts.before}${count}${servingsAfter(parts.after, factor)}`;
	const badge = card.querySelector<HTMLElement>(".recipe-block__factor");
	if (badge) {
		badge.hidden = factor === 1;
		badge.textContent = `×${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(factor)}`;
	}
	keep("session", `servings:${recipeOf(card)}`, factor === 1 ? null : count);
}

const isCount = (target: EventTarget | null): target is HTMLInputElement => target instanceof HTMLInputElement && target.matches(COUNT);

onPage(() => {
	for (const input of document.querySelectorAll<HTMLInputElement>(COUNT)) {
		const count = load<number>("session", `servings:${recipeOf(input)}`);
		if (typeof count !== "number" || !(count >= 1 && count <= Number(input.max))) continue;
		input.value = String(Math.round(count));
		change(input, Math.round(count));
	}
});
onClick(".recipe-block__count button", (button) => {
	const input = button.parentElement!.querySelector("input")!;
	const now = input.validity.valid && input.value ? Number(input.value) : Number(input.defaultValue);
	input.value = String(Math.min(Number(input.max), Math.max(1, now + Number(button.value))));
	change(input, Number(input.value));
});
document.addEventListener("input", ({ target }) => {
	// A field that is empty for a moment changes nothing.
	if (isCount(target) && target.value && target.validity.valid) change(target, Number(target.value));
});
document.addEventListener("change", ({ target }) => {
	if (!isCount(target) || (target.value && target.validity.valid)) return;
	target.value = target.defaultValue;
	change(target, Number(target.value));
});
