# Recipe Card Plugin for EmDash

A plugin that adds a recipe card to posts and pages on an [EmDash](https://emdashcms.com) site. Readers cook from it step by step, with timers, and print it. Search engines get the recipe as data.

From [WPZOOM](https://www.wpzoom.com), the makers of [Recipe Card Blocks](https://recipecard.io), a recipe plugin for WordPress. The card and its styles are based on that plugin.

![A recipe card with a photo, stars, times and ingredients](screenshots/card.png)

## Install

Needs EmDash 1.8 or newer.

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

## For readers

- Change the servings, and the amounts in the ingredients change along.
- Tick off ingredients and steps. The ticks are still there after a reload.
- **Start cooking** shows one step at a time on the whole screen, in large type, with the ingredients beside it.
- Timers for the times in the steps. Several can run at once, and they go on after a reload or on another recipe.
- Watch a single step in the recipe's video.
- Rate the recipe with stars.
- Copy the ingredients as a shopping list.
- Print the recipe and nothing else, on as little paper as possible, with a QR code back to the page.
- Share buttons, and an option to ask ChatGPT about the recipe.
- Keep the screen on while cooking.

![One step of a recipe on the whole screen, with a running timer](screenshots/cooking.png)

## Six styles

Base, Modern, Mint, Clean, Amber and Vibrant. Choose one for the site, or for a single recipe. Fonts and text colours come from the site, in light and dark mode. You pick the style, the accent colour and the corners from previews in the admin.

![The six card styles](screenshots/styles.png)

<img src="screenshots/phone.png" width="420" alt="The recipe card on a phone"> <img src="screenshots/print.png" width="310" alt="The printed recipe">

## For writers

- A block in the editor: type `/recipe` and choose Recipe card. Nothing to add to the site's templates.
- Title, photo, summary, prep, cook, rest and total time, servings, ingredients, steps with photos, equipment with links, notes, difficulty, course, cuisine, keywords, 11 diets, nutrition, a YouTube or Vimeo video and social links. Fill in what the recipe has. Empty fields are left out.
- Headings inside the ingredients and the steps, such as "For the sauce".
- A second block, **Jump to recipe**, for a link at the top of a long post.
- Recipe data for Google (schema.org JSON-LD) in the page's head. It holds only what was filled in, and only votes that readers gave.
- Every word on the card can be changed in the settings, for a site in another language.
- The Recipes page in the admin lists every recipe with its votes, and what it still lacks for Google. Published recipes have a link to Google's own test.

<img src="screenshots/recipes.png" width="820" alt="The Recipes page in the EmDash admin">

<img src="screenshots/form.png" width="480" alt="The recipe form in the EmDash editor">

## Writing a recipe

- **Ingredients**: one per line. A line that ends with a colon becomes a heading.
- **Steps**: add one at a time, or paste them all into one step. Every line becomes a step, and numbers in front are removed. A step with only a photo gets no number.
- **Photo**: Google shows recipes only with a photo. Without a title and a photo the card still works, but no recipe data is added. A photo at least 1200 pixels wide is best.
- **Total time**: fill it in when the recipe needs resting or cooling. It is not calculated from the others.
- **Servings**: start with a number, such as "6 bowls". Without a number readers cannot change it.
- **Amounts**: whole numbers, decimals, fractions and ranges change with the servings: "1 1/2 cups", "2-3 cloves", "200 g". Amounts written in the steps do not change.
- **Nutrition**: for one serving. Google gets it only when the servings are filled in.
- **Diets**: some, such as dairy-free, are shown on the card, but Google has no name for them.
- **Video**: Google gets it only with the day it was put online.
- **Equipment**: links are marked as sponsored for search engines. With an Amazon partner tag in the settings, links to Amazon get it, and the card says so to readers.

The author in the recipe data is the post's byline.

Google's test lists optional things as "non-critical issues". Photos for the steps, a video with its date, a byline and votes from readers each take some away. The test also asks for a short name for every step. The card has no field for that.

### Timers and video moments in a step

A time in a step, such as "Bake for 25 minutes", becomes a timer by itself. This works in English, German, French, Spanish, Italian, Portuguese, Dutch and Romanian. To choose it yourself, add a mark to the step's text. Readers do not see the mark.

| In the step | What it does |
| --- | --- |
| `[timer 25 min]` | A timer for 25 minutes, in place of the ones found in the text |
| `[timer 1 h 30 min "Dough"]` | A timer with a name |
| `[timer off]` | No timer for this step |
| `[clip 1:05-1:40]` | "Watch this step" plays this part of the recipe's video |

## Votes

- One vote per browser, and five a day from one address on a recipe.
- The limit per address works on Cloudflare. On your own server EmDash has to know which header holds the visitor's address: set `trustedProxyHeaders` in `emdash()`, for example `["x-real-ip"]`, if your proxy sets that header itself. Without it anyone with a script can vote as often as they like.
- The plugin stores the number of votes and stars. For the limit of five it also keeps a scrambled form of each voter's address, which the first vote on a later day replaces.
- Votes stay when a post goes to the trash, and are removed when it is deleted for good.
- Votes belong to the recipe block. If you delete the block and add a new one, it starts at zero.
- Switch the stars off in the settings if you do not want them.

## Changing the look

Open **Card style** in the admin's menu, under Plugins. It shows all six styles, with your accent colour and corners as you pick them.

<img src="screenshots/style.png" width="820" alt="The Card style page, with a preview of every style">

One recipe can have its own style. Open its post and look for **Recipe card** beside the text. It is there once the post with the recipe has been saved.

<img src="screenshots/panel.png" width="820" alt="A post in the EmDash editor, with the card styles to choose from beside it">

The tools for readers and the words are in the plugin's settings: Plugins, then Recipe card. The Recipes page links to them.

For more, set these in the site's CSS:

```css
.recipe-block {
	--recipe-heading-font: Georgia, serif;
	--recipe-border: #ccc;
	--recipe-padding: 24px;
}
```

| Property | For |
| --- | --- |
| `--recipe-background`, `--recipe-panel`, `--recipe-border` | The card, the grey panels and the border |
| `--recipe-header`, `--recipe-on-header` | The coloured top of Mint and Vibrant, and the text on it |
| `--recipe-heading-font`, `--recipe-title-size` | Headings |
| `--recipe-radius`, `--recipe-padding` | Corners and space |
| `--recipe-star` | Stars |
| `--recipe-sticky-top` | How far from the top the bar on phones stays, for a site with a fixed header |

Set the accent colour on the Card style page, where the text on it is chosen to stay readable. Every part also has a class that starts with `recipe-block`.

A theme can place the link to the recipe itself:

```astro
---
import { JumpToRecipe } from "emdash-plugin-recipe-card/astro";
---
<JumpToRecipe />
```

## What it can reach

EmDash's one-click registry takes sandboxed plugins only, and those cannot bring their own block. This one is a native plugin, installed with npm. The folder `registry/` has a simpler version for the registry, which adds a recipe to a post as normal text. Native plugins run with the same access as the site itself.

The card connects to no other service, except for a recipe with a video: that loads the player from YouTube (its no-cookie address) or Vimeo. The share buttons are plain links. Ticks and timers stay in the reader's browser.

| Permission | Why |
| --- | --- |
| `content:read` | To read the recipe on the page and make the recipe data. |
| `content:write` | To write the version of the recipe format into the block when a post is saved. |
| `content:revisions:read` | To read the latest version of a draft, for the Recipes page. |
| `bylines:read` | To name the author in the recipe data. |
| `schema:read` | To find the content types that can hold recipes, for the Recipes page. |

## Good to know

- Tested on Node.js with SQLite, and in the Cloudflare Workers runtime with D1 and R2 on our own computer. Not tested on a live Cloudflare site yet.
- A timer rings only while a page with a recipe is open in the browser. On a phone, keep the screen on.
- On a page built ahead of time or kept in a cache, the stars on the card are current, but Google sees the votes from when the page was made.
- EmDash's media library does not count photos inside plugin blocks as used. Check your recipes before you delete a photo.
- The Recipes page is for everyone who can read drafts. Only administrators can change the card style of the site and the settings.
- Keeping the screen on needs https and a browser that can do it. The switch is hidden in others.
- Good recipe data does not promise a recipe result in Google. Check a page with the [Rich Results Test](https://search.google.com/test/rich-results).

## Not in this version

A recipe index with filters, import from WordPress recipe plugins, and a switch between US and metric units.

## Development

```bash
npm install
npm test
npm run typecheck
npm run build
```

Photos in the screenshots: Monika Grabkowska and Nathalie Jolie on Unsplash. The logos of the share buttons are from [Simple Icons](https://simpleicons.org) and belong to their owners.

This plugin is made by [WPZOOM](https://www.wpzoom.com). For WordPress we make [Recipe Card Blocks](https://recipecard.io), also [on WordPress.org](https://wordpress.org/plugins/recipe-card-blocks-by-wpzoom/). This plugin is not affiliated with EmDash, Cloudflare or Google.
