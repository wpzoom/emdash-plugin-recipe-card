/** The steps one by one, in large letters, with the screen kept on. Made from what is on the card when the reader opens it. */
import { keepAwake } from "./awake.ts";
import { CARD, idOf, make, makeButton, onClick, recipeOf, words } from "./card.ts";
import { icon } from "./icons.ts";
import { tick } from "./ticks.ts";
import { refreshTimers } from "./timers.ts";

function open(card: HTMLElement) {
	const word = words(card);
	const steps = [...card.querySelectorAll<HTMLElement>(".recipe-block__steps li")];
	if (!steps.length) return;
	const recipe = recipeOf(card);

	const close = makeButton("recipe-cook__close", word.close, "");
	close.innerHTML = icon("close");
	const name = card.querySelector(".recipe-block__title")?.textContent ?? "";
	const count = make("p", "recipe-cook__count");
	const bar = make("div", "recipe-cook__progress", make("span", ""));
	const step = make("div", "recipe-cook__step");
	step.tabIndex = -1;
	const back = makeButton("recipe-cook__back", word.back);
	const next = makeButton("recipe-cook__next", word.next);

	const dialog = make("dialog", "recipe-cook", make("div", "recipe-cook__head", make("p", "recipe-cook__name", name), close), bar);
	dialog.setAttribute("aria-label", name || word.step);
	dialog.dataset.recipe = idOf(card);
	dialog.dataset.words = card.dataset.words;
	dialog.lang = card.closest<HTMLElement>("[lang]")?.lang ?? "";
	for (const property of ["--recipe-accent", "--recipe-on-accent"]) dialog.style.setProperty(property, getComputedStyle(card).getPropertyValue(property));

	const body = make("div", "recipe-cook__body", make("div", "recipe-cook__main", count, step));
	const lists = card.querySelector(".recipe-block__ingredients .recipe-block__lists");
	if (lists) {
		const aside = make("details", "recipe-cook__ingredients", make("summary", "", word.ingredients), lists.cloneNode(true));
		// Beside the step where there is room for both, folded where there is not.
		aside.open = window.innerWidth >= 860;
		body.append(aside);
	}
	dialog.append(body, make("div", "recipe-cook__foot", back, next));

	// Opens at the first step that is not done.
	let at = Math.max(0, steps.findIndex((item) => item.querySelector<HTMLInputElement>("input[data-tick]")?.checked === false));
	const show = (to: number, focus = true) => {
		at = to;
		const item = steps[at]!;
		count.textContent = `${word.step} ${at + 1} / ${steps.length}`;
		(bar.firstElementChild as HTMLElement).style.width = `${((at + 1) / steps.length) * 100}%`;
		const heading = item.closest("ol")?.previousElementSibling;
		const inside = item.querySelector(".recipe-block__step")!.cloneNode(true) as HTMLElement;
		// The video is on the page, behind this window.
		inside.querySelector(".recipe-block__watch")?.remove();
		step.replaceChildren(...(heading?.matches(".recipe-block__group") ? [make("p", "recipe-cook__group", heading.textContent ?? "")] : []), inside);
		back.disabled = at === 0;
		next.textContent = at === steps.length - 1 ? word.finish : word.next;
		refreshTimers();
		if (focus) step.focus();
		body.scrollTop = 0;
	};
	const forward = () => {
		const mark = steps[at]!.querySelector<HTMLInputElement>("input[data-tick]")?.dataset.tick;
		if (mark) tick(recipe, mark, true);
		if (at === steps.length - 1) dialog.close();
		else show(at + 1);
	};
	back.addEventListener("click", () => show(at - 1));
	next.addEventListener("click", forward);
	close.addEventListener("click", () => dialog.close());
	dialog.addEventListener("keydown", (event) => {
		if (event.target instanceof HTMLInputElement) return;
		const forwards = getComputedStyle(dialog).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
		if (event.key === forwards && at < steps.length - 1) forward();
		else if (/^Arrow(?:Left|Right)$/.test(event.key) && event.key !== forwards && at > 0) show(at - 1);
	});
	dialog.addEventListener("close", () => {
		// The timers move back to the page before the window goes.
		refreshTimers();
		dialog.remove();
		void keepAwake();
	});
	document.body.append(dialog);
	dialog.showModal();
	show(at);
	void keepAwake();
}

onClick(".recipe-block__cook", (button) => open(button.closest<HTMLElement>(CARD)!));
// A site that changes pages without reloading would leave it open over the next page.
document.addEventListener("astro:before-swap", () => document.querySelector<HTMLDialogElement>(".recipe-cook[open]")?.close());
