# Recipe card for EmDash

A recipe card for posts and pages on an [EmDash](https://emdashcms.com) site. Readers get a clear card they can print. Search engines get the recipe as data.

![A recipe card with a photo, times, ingredients and directions](screenshots/card.png)

Needs EmDash 1.8 or newer.

## What it does

- A block in the editor: type `/recipe` and choose Recipe card. Nothing to add to the site's templates.
- Title, photo, summary, prep, cook and total time, servings, ingredients, steps with photos, notes, course, cuisine and keywords. Fill in what the recipe has. Empty fields are left out.
- Headings inside the ingredients and the steps, such as "For the sauce".
- Fonts and colours come from the site, in light and dark mode.
- A print button that prints the recipe and nothing else on the page. Step photos are left out to save paper.
- Recipe data for Google (schema.org JSON-LD) in the page's head. It holds only what was filled in. No ratings are made up.
- The words on the card can be changed in the plugin's settings, for a site in another language.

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

The author in the recipe data is the post's byline.

## Changing the look

The card uses the site's own headings, text and colours. Every part has a class that starts with `recipe-block`, for the site's CSS:

```css
section.recipe-block {
	border-color: #ccc;
	border-radius: 0;
}
```

## What it can reach

EmDash's one-click registry takes sandboxed plugins only, and those cannot bring their own block. This one is a native plugin, installed with npm. Native plugins run with the same access as the site itself. It connects to no other service and collects nothing.

| Permission | Why |
| --- | --- |
| `content:read` | To read the recipe on the page and make the recipe data. |
| `content:write` | To write the version of the recipe format into the block when a post is saved. |
| `bylines:read` | To name the author in the recipe data. |

## Good to know

- Tested on Node.js with SQLite, and in the Cloudflare Workers runtime with D1 and R2 on our own computer. Not tested on a live Cloudflare site yet.
- EmDash's media library does not count photos inside plugin blocks as used. Check your recipes before you delete a photo.
- Good recipe data does not promise a recipe result in Google. Check a page with the [Rich Results Test](https://search.google.com/test/rich-results).

## Not in this version

Changing the servings, unit conversion, ratings, nutrition, a cook mode, and import from WordPress recipe plugins.

## Development

```bash
npm install
npm test
npm run typecheck
npm run build
```

Photos in the screenshots: Monika Grabkowska and Nathalie Jolie on Unsplash.

This plugin is made by [WPZOOM](https://www.wpzoom.com). It is not affiliated with EmDash, Cloudflare or Google.
