/** Recipes in a post that is open in the editor, before it is saved. */
import { findRecipes } from "../recipe.ts";

export interface Found {
	/** The field of the post, and which of the recipes in it. */
	field: string;
	index: number;
	title: string;
	style: string;
}

export const recipesIn = (fields: Record<string, unknown>): Found[] =>
	Object.entries(fields).flatMap(([field, value]) =>
		findRecipes(value).map(({ title, style }, index) => ({
			field,
			index,
			title: typeof title === "string" ? title.trim() : "",
			style: typeof style === "string" && style ? style : "same",
		})),
	);

/** The field's value with another style for one recipe. The value that comes in stays as it is. */
export function withStyle(value: unknown, index: number, style: string): unknown {
	const copy = structuredClone(value);
	const recipe = findRecipes(copy)[index];
	if (recipe) recipe.style = style;
	return copy;
}
