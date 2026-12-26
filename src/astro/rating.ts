/** Star ratings. The page's meta tag says which entry they belong to; where it is missing, as on a page with many posts, there are no stars. */
import { ENTRY_TAG } from "../recipe.ts";
import { keep, language, load, onClick, onPage, recipeOf, words } from "./card.ts";

const API = "/_emdash/api/plugins/recipe-card";
interface Rating {
	value: number;
	count: number;
}

const entry = () => document.querySelector<HTMLMetaElement>(`meta[name="${ENTRY_TAG}"]`)?.content;

async function ask<T>(address: string, options?: RequestInit): Promise<T> {
	const answer = await fetch(`${API}/${address}`, options);
	if (!answer.ok) throw new Error(String(answer.status));
	return ((await answer.json()) as { data: T }).data;
}

function show(box: HTMLElement, rating: Rating | null, message?: string) {
	const word = words(box);
	const locale = language(box);
	box.querySelectorAll<HTMLButtonElement>("button").forEach((star, i) => star.style.setProperty("--fill", `${Math.min(1, Math.max(0, (rating?.value ?? 0) - i)) * 100}%`));
	const count = rating && `${rating.value.toLocaleString(locale)} (${rating.count.toLocaleString(locale)} ${rating.count === 1 ? word.vote : word.votes})`;
	box.querySelector(".recipe-block__score")!.textContent = [count, message].filter(Boolean).join(". ") || word.rate;
	const voted = load<number>("local", `voted:${recipeOf(box)}`) !== null;
	for (const star of box.querySelectorAll("button")) star.disabled = voted;
	delete box.dataset.waiting;
}

const shown = new WeakMap<Element, Rating | null>();

onPage(async () => {
	const boxes = [...document.querySelectorAll<HTMLElement>(".recipe-block__rating[data-waiting]")];
	const id = entry();
	if (!boxes.length) return;
	if (!id) return boxes.forEach((box) => (box.hidden = true));
	let ratings: Record<string, Rating | null> = {};
	try {
		({ ratings } = await ask<{ ratings: typeof ratings }>(`ratings?entry=${encodeURIComponent(id)}`));
	} catch {
		// Without an answer a vote would not arrive either.
		return boxes.forEach((box) => (box.hidden = true));
	}
	for (const box of boxes) {
		shown.set(box, ratings[recipeOf(box)] ?? null);
		show(box, ratings[recipeOf(box)] ?? null);
	}
});

onClick(".recipe-block__rating button", async (star) => {
	const box = star.closest<HTMLElement>(".recipe-block__rating")!;
	const recipe = recipeOf(box);
	const buttons = box.querySelectorAll("button");
	buttons.forEach((button) => (button.disabled = true));
	try {
		const rating = await ask<Rating>("vote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entry: entry(), recipe, stars: Number(star.value) }) });
		keep("local", `voted:${recipe}`, Number(star.value));
		shown.set(box, rating);
		show(box, rating, words(box).thanks);
		buttons.forEach((button) => (button.disabled = true));
	} catch {
		show(box, shown.get(box) ?? null, words(box).failed);
	}
});
