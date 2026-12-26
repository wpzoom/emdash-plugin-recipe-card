/** Prints one card and nothing else of the page. The rules for it are in RecipeCard.astro. */
const PAGE = "recipe-block-printing";
const CARD = "recipe-block--printing";

const done = () => {
	document.documentElement.classList.remove(PAGE);
	document.querySelectorAll(`.${CARD}`).forEach((card) => card.classList.remove(CARD));
};
window.addEventListener("afterprint", done);

// On the document, so it goes on working when a site changes pages without reloading.
document.addEventListener("click", async (event) => {
	const card = event.target instanceof Element && event.target.closest(".recipe-block__print")?.closest(".recipe-block");
	if (!card) return;
	// The photo may not have been loaded yet. Wait for it, but not for long.
	const photo = card.querySelector<HTMLImageElement>(".recipe-block__photo img");
	if (photo && !photo.complete) {
		photo.loading = "eager";
		await Promise.race([photo.decode().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 2000))]);
	}
	done();
	document.documentElement.classList.add(PAGE);
	card.classList.add(CARD);
	window.print();
});
