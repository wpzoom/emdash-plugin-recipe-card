/** Changes the amounts on a card when a reader changes the number of servings. */
import { scale, servingsAfter } from "../amounts.ts";

/** What was in the page before anything changed, so amounts are never worked out from rounded ones. */
const originals = new WeakMap<Element, string>();
const original = (element: Element) => {
	if (!originals.has(element)) originals.set(element, element.textContent ?? "");
	return originals.get(element)!;
};

function change(input: HTMLInputElement, count: number) {
	const card = input.closest(".recipe-block");
	const factor = count / Number(input.defaultValue);
	if (!card || !(factor > 0)) return;
	const locale = card.closest<HTMLElement>("[lang]")?.lang || undefined;
	for (const item of card.querySelectorAll(".recipe-block__item")) item.textContent = scale(original(item), factor, locale);
	const after = card.querySelector(".recipe-block__after");
	if (after) after.textContent = servingsAfter(original(after), factor);
}

const isCount = (target: EventTarget | null): target is HTMLInputElement => target instanceof HTMLInputElement && target.matches(".recipe-block__count input");

// On the document, so it goes on working when a site changes pages without reloading.
document.addEventListener("click", (event) => {
	const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>(".recipe-block__count button");
	const input = button && button.parentElement?.querySelector("input");
	if (!input) return;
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
