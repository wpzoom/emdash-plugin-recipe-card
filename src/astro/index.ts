// @ts-ignore: plain TypeScript does not know .astro files, Astro does
import RecipeCard from "./RecipeCard.astro";

export { RecipeCard };

/** EmDash draws these inside any text on the site. */
export const blockComponents = { recipeCard: RecipeCard };
