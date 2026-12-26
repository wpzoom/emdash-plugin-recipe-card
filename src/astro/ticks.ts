/** Remembers what a reader ticked, for each recipe, in their own browser. */
import { CARD, keep, load, onClick, onPage, recipeOf } from "./card.ts";

const TICK = "input[data-tick]";
/** The mark and its text, so a recipe that was changed since does not come back with the wrong lines ticked. */
const nameOf = (input: HTMLInputElement) => `${input.dataset.tick} ${input.dataset.text}`;

const all = (recipe: string) => [...document.querySelectorAll<HTMLInputElement>(TICK)].filter((input) => recipeOf(input) === recipe);

function show(card: HTMLElement) {
	for (const part of ["ingredients", "steps"]) {
		const inputs = [...card.querySelectorAll<HTMLInputElement>(`.recipe-block__${part} ${TICK}`)];
		const done = inputs.filter((input) => input.checked).length;
		const count = card.querySelector(`.recipe-block__bar [data-part="${part}"]`);
		if (count) count.textContent = done ? `${done}/${inputs.length}` : "";
		const again = card.querySelector<HTMLElement>(`.recipe-block__${part} .recipe-block__again`);
		if (again) again.hidden = !done;
	}
}

function save(recipe: string) {
	const inputs = all(recipe).filter((input) => input.closest(CARD));
	const ticked = inputs.filter((input) => input.checked).map(nameOf);
	keep("local", `ticks:${recipe}`, ticked.length ? ticked : null);
	for (const card of new Set(inputs.map((input) => input.closest<HTMLElement>(CARD)!))) show(card);
}

/** Ticks a line everywhere it is: on the card and in the window for cooking. */
export function tick(recipe: string, mark: string, checked: boolean) {
	for (const input of all(recipe)) if (input.dataset.tick === mark) input.checked = checked;
	save(recipe);
}

onPage(() => {
	for (const card of document.querySelectorAll<HTMLElement>(CARD)) {
		const saved = load<string[]>("local", `ticks:${recipeOf(card)}`);
		const ticked = new Set(Array.isArray(saved) ? saved : []);
		for (const input of card.querySelectorAll<HTMLInputElement>(TICK)) input.checked = ticked.has(nameOf(input));
		show(card);
	}
});
document.addEventListener("change", ({ target }) => {
	if (target instanceof HTMLInputElement && target.matches(TICK)) tick(recipeOf(target), target.dataset.tick!, target.checked);
});
onClick(".recipe-block__again", (button) => {
	const part = button.closest(".recipe-block__ingredients, .recipe-block__steps")!;
	for (const input of part.querySelectorAll<HTMLInputElement>(TICK)) input.checked = false;
	// The button goes, so the keyboard needs another place to be.
	part.querySelector<HTMLInputElement>(TICK)?.focus({ preventScroll: true });
	save(recipeOf(part));
});
