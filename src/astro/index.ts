// @ts-ignore: plain TypeScript does not know .astro files, Astro does
import JumpToRecipe from "./JumpToRecipe.astro";
// @ts-ignore
import RecipeCard from "./RecipeCard.astro";

export { JumpToRecipe, RecipeCard };

/** EmDash draws these inside any text on the site. */
export const blockComponents = { recipeCard: RecipeCard, recipeJump: JumpToRecipe };
