/** Recipes in a post that is open in the editor, before it is saved. */
import { findRecipes } from "../recipe.ts";

export interface Found {
	/** The field of the post, which of the recipes in it, and the block's own key. */
	field: string;
	index: number;
	block: string;
	title: string;
	style: string;
}

export const recipesIn = (fields: Record<string, unknown>): Found[] =>
	Object.entries(fields).flatMap(([field, value]) =>
		findRecipes(value).map(({ _key, title, style }, index) => ({
			field,
			index,
			block: typeof _key === "string" ? _key : "",
			title: typeof title === "string" ? title.trim() : "",
			style: typeof style === "string" && style ? style : "same",
		})),
	);

/**
 * The field's value with another style for one recipe. The value that comes in stays as it is.
 * Null when the recipe is no longer there: the text can have changed since it was found.
 */
export function withStyle(value: unknown, { index, block }: Pick<Found, "index" | "block">, style: string): unknown {
	const copy = structuredClone(value);
	const recipes = findRecipes(copy);
	const same = recipes.filter(({ _key }) => block && _key === block);
	// A copied block can have the key of the first one. Then the place decides.
	const recipe = same.length === 1 ? same[0] : [recipes[index]].find((one) => one && (one._key ?? "") === block);
	if (!recipe) return null;
	recipe.style = style;
	return copy;
}
