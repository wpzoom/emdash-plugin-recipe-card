# Recipe card for EmDash

A native EmDash plugin, published as the npm package `emdash-plugin-recipe-card`. What it does and how a site uses it is in `README.md`.

## Build and test

- `npm install`, then `npm test`, `npm run typecheck`, `npm run build`.
- `npm pack` runs all three and makes the same file that goes to npm. Install that file in a fresh EmDash site (`npm create emdash@latest`) to check a change. A linked folder brings a second copy of EmDash and does not work.
- After installing a new file with the same version number, uninstall first, or npm keeps the old one. Restart the site.
- Astro needs the Node version in `.nvmrc`.
- Check in the test site: add and edit a recipe in the admin, the card at desktop, 390 and 320 px, the print button, and the JSON-LD in the page source. Also run `astro build`, with one page that has `prerender = true`.
- For Cloudflare: `npm create emdash@latest cf-site -- --template cloudflare:blog --pm npm --yes`. Set the site up in `astro dev`, where the local login works, then run `astro build` and `astro preview` on the same port, because EmDash saves the address. Both run in the Workers runtime with a local D1 and R2. No Cloudflare account needed. 0.2.0 passed on 2026-12-26.

## How it is put together

- `src/index.ts` is what goes in `astro.config.mjs`. `src/plugin.ts` holds the block's form, the settings, the two hooks and the route for the Recipes page, which is in `src/page.ts`. Both are built into `dist`.
- `src/astro` (the card) goes out as source, because the site compiles it. It uses `src/recipe.ts` and `src/amounts.ts`, which go out as source too, so both are in `files` in `package.json`.
- `src/recipe.ts` has no EmDash or Astro in it: reading a saved block, and making the recipe data. That is what the tests cover.
- `src/amounts.ts` changes the amounts in an ingredient line. It runs in the reader's browser, always from the line as it was written, never from a rounded one.
- The Recipes page has no code of its own in the admin. EmDash posts to the route named `admin` and draws the blocks it returns. "Load more" replaces the list. Edits of a draft are in a revision, not in the entry, so the page reads that one. It lists first and looks up drafts and addresses last, because Cloudflare's free plan allows 50 database queries in a request. EmDash reads the site's address when it starts, so a local site shows no link to Google's test.
- The card and the recipe data both go through `readRecipe`, so they always say the same.
- EmDash escapes the JSON-LD it is given. Do not print JSON-LD from the card.
- Photo addresses in the recipe data go through the site's image service, because EmDash's `robots.txt` closes `/_emdash/`, where uploads live. Do not use Astro's `getImage` there: on a page built ahead it fetches the photo from the live site and can stop the build.
- EmDash's block form has no help texts, required fields or hidden fields, so the hints are in the labels. Its number field refuses decimals, so grams are text. It has no date field either.
- The style select in the form has no preset value. EmDash does not insert a block with every field empty, and a preset would make an empty recipe look filled in.
- `getPluginSettings` returns only what was saved, so a switch that was never saved counts as on.

## Decisions

- **A block, not a content type.** It works in any post or page right after installing, with no template to change. If a recipe list or index is wanted later, a content type can use the same fields and the same `readRecipe`.
- **Native only.** The registry takes sandboxed plugins, and those cannot bring a block or draw it in the page. An isolated frame would lose the site's fonts, printing and the recipe data. If that changes, the name there would be `@wpzoom.com/recipe-card`.
- **No recipe data without a title and a photo.** Google requires both, and incomplete data shows up as errors in Search Console.
- **Three styles, not eight.** Each one has to work in print, on phones, in dark mode and in any site's fonts. The accent colour is only used as a fill, never for text, so it stays readable on any background.
- **Ticks are not stored.** A reader who comes back starts with a clean list.
- **Total time is not calculated.** Prep plus cook is wrong for anything that rests or cools.

## Stored names

These are in the content of every site that uses the plugin. Do not rename them.

| Name | Why |
| --- | --- |
| Plugin id `recipe-card` | Settings are stored under it. Short, and it matches the package name. |
| Block type `recipeCard` | Says what it is, and leaves `recipe` free for a content type. |
| `dataVersion: 1` | Added on every save. Raise it only when old data has to be read differently, and keep reading the old one in `readRecipe`. |
| `title`, `photo`, `summary`, `servings`, `notes`, `course`, `cuisine`, `keywords` | Plain words, the same as in the form. `servings` is text, so "12 cookies" works. |
| `prepTime`, `cookTime`, `totalTime` | Whole minutes. |
| `ingredients` | Text, one per line, a colon at the end makes a heading. It can be pasted in one go, and split into amount and unit later. |
| `steps` | A list of `heading`, `text` and `photo`. |
| `vegetarian`, `vegan`, `glutenFree`, `dairyFree` | True or false. |
| `calories`, `fat`, `saturatedFat`, `carbs`, `fiber`, `sugar`, `protein`, `sodium` | For one serving. Calories is a number, the rest is text in grams, sodium in milligrams. |
| `video`, `videoDate` | The address of the YouTube or Vimeo page, and a date as `2026-12-31`. |
| `style`: `simple`, `panel`, `photo`, `same` | The recipe's own card style. `same` or nothing means the one in the settings. |
| Settings `style`, `accentColor`, `servingsButtons`, `ingredientCheckboxes`, `cookMode` | |
| Settings `ingredientsLabel`, `stepsLabel` and so on | The words on the card. An empty one means the usual word. |
| CSS classes `recipe-block`, `recipe-block__...` | Sites style them. |

New fields are fine without raising `dataVersion`.

## Release

1. Raise `version` (`npm version <x.y.z> --no-git-tag-version`). Nothing else holds the number.
2. `npm pack`, and test the file in a fresh site.
3. Commit on `main`, then stop. Pavel pushes and runs `npm publish`.

Screenshots are in `screenshots/`. They are not in the package; npm shows them from GitHub. No customer photos.
