/** Prints one card and nothing else of the page. The rules for it are in print.css. */
import { CARD, make, onClick, pageAddress, words } from "./card.ts";

const PAGE = "recipe-block-printing";
const PRINTED = "recipe-block--printing";

const done = () => {
	document.documentElement.classList.remove(PAGE);
	document.querySelectorAll(`.${PRINTED}`).forEach((card) => card.classList.remove(PRINTED));
	document.querySelectorAll(".recipe-block__scan").forEach((code) => code.remove());
};
window.addEventListener("afterprint", done);

async function addCode(card: HTMLElement) {
	const { renderSVG } = await import("uqr");
	const address = pageAddress();
	const code = make("div", "recipe-block__scan");
	code.innerHTML = renderSVG(address, { border: 0 });
	code.append(make("p", "", words(card).scan, document.createElement("br"), address.replace(/^https?:\/\/(?:www\.)?/, "").replace(/\/$/, "")));
	// Two quick clicks make two.
	card.querySelector(".recipe-block__scan")?.remove();
	card.append(code);
}

onClick(".recipe-block__print", async (button) => {
	const card = button.closest<HTMLElement>(CARD);
	if (!card) return;
	done();
	// The photo may not have been loaded yet. Wait for it, but not for long.
	const photo = card.querySelector<HTMLImageElement>(".recipe-block__photo img");
	const tasks: Array<Promise<unknown>> = [];
	if (photo && !photo.complete) {
		photo.loading = "eager";
		tasks.push(photo.decode());
	}
	if ("code" in card.dataset) tasks.push(addCode(card));
	await Promise.race([Promise.allSettled(tasks), new Promise((resolve) => setTimeout(resolve, 2000))]);
	document.documentElement.classList.add(PAGE);
	card.classList.add(PRINTED);
	window.print();
});
