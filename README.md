# Recipe card for EmDash

A recipe card for posts and pages on an [EmDash](https://emdashcms.com) site. Readers get a clear card they can cook from and print. Search engines get the recipe as data.

![A recipe card with a photo, times, ingredients and directions](screenshots/card.png)

Needs EmDash 1.8 or newer.

## What it does

- A block in the editor: type `/recipe` and choose Recipe card. Nothing to add to the site's templates.
- Title, photo, summary, prep, cook and total time, servings, ingredients, steps with photos, notes, course, cuisine, keywords, diets, nutrition and a YouTube or Vimeo video. Fill in what the recipe has. Empty fields are left out.
- Headings inside the ingredients and the steps, such as "For the sauce".
- Readers can change the servings, and the amounts in the ingredients change along.
- Readers can tick off ingredients, and keep the screen on while they cook.
- Three card styles: Simple, Ingredients on a panel, and Large photo on top. Choose one for the site, or for a single recipe.
- Fonts and colours come from the site, in light and dark mode. An accent colour is optional.
- A print button that prints the recipe and nothing else on the page. It prints the servings the reader chose. Step photos and the video are left out to save paper.
- Recipe data for Google (schema.org JSON-LD) in the page's head. It holds only what was filled in. No ratings are made up.
- The words on the card can be changed in the plugin's settings, for a site in another language.

<img src="screenshots/panel.png" width="400" alt="The card with the ingredients on a panel and a green accent colour"> <img src="screenshots/photo.png" width="400" alt="The card with a large photo on top">

The Recipes page in the admin lists every recipe and what it still lacks for Google. Published recipes have a link to Google's own test.

<img src="screenshots/recipes.png" width="820" alt="The Recipes page in the EmDash admin">

<img src="screenshots/form.png" width="560" alt="The recipe form in the EmDash editor">

<img src="screenshots/phone.png" width="300" alt="The recipe card on a phone"> <img src="screenshots/print.png" width="440" alt="The printed recipe">

## Install

```bash
npm install emdash-plugin-recipe-card
```

Add it to `astro.config.mjs`:

```js
import recipeCard from "emdash-plugin-recipe-card";

export default defineConfig({
	integrations: [
		emdash({
			// ...the site's own settings
			plugins: [recipeCard()],
		}),
	],
});
```

Restart or deploy the site.

## Writing a recipe

- **Ingredients**: one per line. A line that ends with a colon becomes a heading.
- **Steps**: add one at a time, or paste them all into one step. Every line becomes a step, and numbers in front are removed. A step with only a photo gets no number.
- **Photo**: Google shows recipes only with a photo. Without a title and a photo the card still works, but no recipe data is added. A photo at least 1200 pixels wide is best.
- **Total time**: fill it in when the recipe needs resting or cooling. It is not calculated from the other two.
- **Servings**: start with a number, such as "6 bowls". Without a number readers cannot change it.
- **Amounts**: whole numbers, decimals, fractions and ranges change with the servings: "1 1/2 cups", "2-3 cloves", "200 g". Amounts written in the steps do not change.
- **Nutrition**: for one serving. Google gets it only when the servings are filled in.
- **Diets**: dairy-free is shown on the card, but Google has no name for it.
- **Video**: Google gets it only with the day it was put online.

The author in the recipe data is the post's byline.

## Changing the look

The card style, the accent colour, the tools for readers and the words are in the plugin's settings: Plugins, then Recipe card.

The card uses the site's own headings, text and colours. Every part has a class that starts with `recipe-block`, for the site's CSS:

```css
section.recipe-block {
	border-color: #ccc;
	border-radius: 0;
}
```

## What it can reach

EmDash's one-click registry takes sandboxed plugins only, and those cannot bring their own block. This one is a native plugin, installed with npm. Native plugins run with the same access as the site itself. It collects nothing. A recipe with a video loads the player from YouTube (its no-cookie address) or Vimeo. Without a video the card connects to no other service.

| Permission | Why |
| --- | --- |
| `content:read` | To read the recipe on the page and make the recipe data. |
| `content:write` | To write the version of the recipe format into the block when a post is saved. |
| `content:revisions:read` | To read the latest version of a draft, for the Recipes page. |
| `bylines:read` | To name the author in the recipe data. |
| `schema:read` | To find the content types that can hold recipes, for the Recipes page. |

## Good to know

- Tested on Node.js with SQLite, and in the Cloudflare Workers runtime with D1 and R2 on our own computer. Not tested on a live Cloudflare site yet.
- EmDash's media library does not count photos inside plugin blocks as used. Check your recipes before you delete a photo.
- The Recipes page is for everyone who can read drafts. The settings are for administrators.
- Keeping the screen on needs https and a browser that can do it. The switch is hidden in others.
- Good recipe data does not promise a recipe result in Google. Check a page with the [Rich Results Test](https://search.google.com/test/rich-results).

## Not in this version

A recipe index with filters, import from WordPress recipe plugins, unit conversion, timers and ratings.

## Development

```bash
npm install
npm test
npm run typecheck
npm run build
```

Photos in the screenshots: Monika Grabkowska and Nathalie Jolie on Unsplash.

This plugin is made by [WPZOOM](https://www.wpzoom.com). It is not affiliated with EmDash, Cloudflare or Google.
