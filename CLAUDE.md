# Recipe Card Plugin for EmDash

A native EmDash plugin, published as the npm package `emdash-plugin-recipe-card`. What it does and how a site uses it is in `README.md`.

## Build and test

- `npm install`, then `npm test`, `npm run typecheck`, `npm run build`.
- `npm pack` runs all three and makes the same file that goes to npm. Install that file in a fresh EmDash site (`npm create emdash@latest`) to check a change. A linked folder brings a second copy of EmDash and does not work.
- After installing a new file with the same version number, uninstall first, or npm keeps the old one. Restart the site.
- Astro needs the Node version in `.nvmrc`.
- Check in the test site: add and edit a recipe in the admin, the card at desktop, 390 and 320 px, the print button, the stars, and the JSON-LD in the page source. Open the site at the address it was started with: EmDash refuses votes from another one, and `127.0.0.1` is not `localhost`. Also run `astro build`, with one page that has `prerender = true`.
- For Cloudflare: `npm create emdash@latest cf-site -- --template cloudflare:blog --pm npm --yes`. Set the site up in `astro dev`, where the local login works, then run `astro build` and `astro preview` on the same port, because EmDash saves the address. Both run in the Workers runtime with a local D1 and R2. No Cloudflare account needed. 0.3.0 passed on 2026-12-26.

## How it is put together

- `src/index.ts` is what goes in `astro.config.mjs`. `src/plugin.ts` holds the block's form, the settings, the hooks and the routes. The list for the Recipes page is in `src/page.ts`, the votes are in `src/ratings.ts`. Both are built into `dist`.
- `src/admin` is what the plugin brings to the admin as React: the pages "Recipes" and "Card style", and the panel beside a post. EmDash's own settings page and block form cannot show pictures or a colour picker. With an `adminEntry`, EmDash no longer draws pages from blocks: they leave the menu, and "/" shows the first React page. The page saves to the same settings. The previews are the card's own CSS on a short sample (`sample.ts`, which repeats the markup of `RecipeCard.astro`: change both), in a shadow root. `tsdown.config.ts` puts the CSS and the photo into the script as text.
- The panel writes to the open post through `editorDraft.patch`. EmDash asks `isVisible` again only when the post is saved.
- `src/astro` (the card) goes out as source, because the site compiles it. It uses `src/recipe.ts`, `src/amounts.ts` and `src/time.ts`, which go out as source too, so they are in `files` in `package.json`.
- `src/recipe.ts` has no EmDash or Astro in it: reading a saved block, and making the recipe data. That is what the tests cover.
- `src/amounts.ts` changes the amounts in an ingredient line. It runs in the reader's browser, always from the line as it was written, never from a rounded one.
- `src/time.ts` finds the times in a step, and reads the marks `[timer ...]` and `[clip ...]`. The marks are in the text because EmDash's list of steps has no list inside it.
- Each tool for readers has its own file in `src/astro`. `card.ts` holds what they share. They work on the page as it is drawn, so a card without scripts is still a full recipe. `print.ts` loads the QR code (`uqr`) only when somebody prints.
- CSS: `card.css` is what all styles share, `styles.css` the six styles, `print.css` the paper. Rules repeat `.recipe-block` to win over a theme's rules for text.
- Votes: one record per entry in the plugin's storage, written with `compareAndSet` so that two at once both count. The page's `recipe-card-entry` meta tag tells the script which entry it is on. The average on the card is asked for in the browser, so it is right on cached pages. The one in the recipe data is from when the page was made.
- `content:afterDelete` also runs when an entry goes to the trash. Only `permanent` removes its votes.
- `video.ts` talks to the YouTube and Vimeo players by message, without their scripts. Vimeo answers with its old names (`playProgress`, not `timeupdate`). Some Vimeo samples are copy-protected and do not play in every browser. Test with `https://vimeo.com/1084537`.
- The Recipes page asks the route `recipes`. Edits of a draft are in a revision, not in the entry, so the page reads that one. It lists first and looks up drafts and addresses last, because Cloudflare's free plan allows 50 database queries in a request. EmDash reads the site's address when it starts, so a local site shows no link to Google's test.
- The card and the recipe data both go through `readRecipe`, so they always say the same.
- EmDash escapes the JSON-LD it is given. Do not print JSON-LD from the card.
- Photo addresses in the recipe data go through the site's image service, because EmDash's `robots.txt` closes `/_emdash/`, where uploads live. Do not use Astro's `getImage` there: on a page built ahead it fetches the photo from the live site and can stop the build.
- EmDash's block form has no help texts, required fields or hidden fields, so the hints are in the labels. Its number field refuses decimals, so grams are text. It has no date field either.
- The style select in the form has no preset value. EmDash does not insert a block with every field empty, and a preset would make an empty recipe look filled in.
- `getPluginSettings` returns only what was saved, so a switch that was never saved counts as on.

## Decisions

- **A block, not a content type.** It works in any post or page right after installing, with no template to change. If a recipe list or index is wanted later, a content type can use the same fields and the same `readRecipe`.
- **The card is native only.** EmDash's registry takes sandboxed plugins, and those cannot bring a block or draw it in the page. An isolated frame would lose the site's fonts, printing and the recipe data. `registry/` holds a simpler plugin for the registry, see below.
- **No recipe data without a title and a photo.** Google requires both, and incomplete data shows up as errors in Search Console.
- **Six styles, after our WordPress plugin.** The first three of 0.2 were not enough next to other plugins. Slate and Onyx were in 0.3.0 and are kept for a PRO version. Their code is in commit `e1e1848`. They share one markup and one print sheet, so a new field is added once. The accent colour is used as a fill, not for text, so it stays readable on any background.
- **Ticks and timers stay in the reader's browser.** A reload in the middle of cooking must not lose them. "Start again" clears them.
- **No made-up ratings.** Only votes that readers gave reach Google. There is no field to type a rating in.
- **No buttons for shops.** Walmart and Kroger are only in the US and need partner accounts. Copying the ingredients works everywhere.
- **No question about notifications.** A timer uses them only if the reader already allowed them for the site.
- **Total time is not calculated.** Prep plus cook is wrong for anything that rests or cools.

## The registry version

`registry/` is a plugin of its own, for `@wpzoom.com/recipe-card` on plugins.emdashcms.com. A panel beside the editor puts the recipe in the post as normal headings and lists, and the page gets the recipe data that is read back from that text. It has its own `package.json`, version and tests, and is not in the npm package.

- It uses `src/recipe.ts` and `src/time.ts` from here. After a change in those, run its tests too.
- `src/text.ts` writes and reads the text, `src/panel.ts` is the panel, `src/plugin.ts` the recipe data.
- The keys of the blocks, `recipe-<part>-...`, are in the posts of every site. Do not rename them.
- EmDash's sandbox on Node sites has no `URL.canParse`, but the test sandbox has. That is what `src/polyfill.ts` is for. Check a change in a real site as well: install the packed file and add it to `sandboxed` in the site's config.
- The panel loads again after every autosave. EmDash's window for a change shows headings and lists as code, which a plugin cannot change.
- Release: in `registry/`, raise `version` in `package.json`, run `npm run typecheck` and `npm test`, commit, then stop. Pavel runs `npm run login -- wpzoom.com` and `npm run release`. The texts and pictures in `listing/` belong to a release, so changing them needs a new version.

## Stored names

These are in the content of every site that uses the plugin. Do not rename them.

| Name | Why |
| --- | --- |
| Plugin id `recipe-card` | Settings are stored under it. Short, and it matches the package name. |
| Block type `recipeCard` | Says what it is, and leaves `recipe` free for a content type. |
| `dataVersion: 1` | Added on every save. Raise it only when old data has to be read differently, and keep reading the old one in `readRecipe`. |
| Block type `recipeJump` | The "Jump to recipe" link. Its field is `label`. |
| The block's `_key` | EmDash's own. Votes and ticks are stored under the entry and this key, because a duplicated post keeps its keys. |
| Storage `ratings`, key `posts/<id>` | `recipes`: sum and count for each block key. `today`: scrambled addresses for the daily limit. |
| Page `/style`, panel `style`, routes `look` and `recipes` | The admin's own. Nothing is stored under them. |
| Routes `ratings` and `vote`, meta tag `recipe-card-entry` | Cached pages keep using them. |
| `title`, `photo`, `summary`, `servings`, `notes`, `difficulty`, `course`, `cuisine`, `keywords` | Plain words, the same as in the form. `servings` is text, so "12 cookies" works. |
| `prepTime`, `cookTime`, `restTime`, `totalTime` | Whole minutes. |
| `ingredients` | Text, one per line, a colon at the end makes a heading. It can be pasted in one go, and split into amount and unit later. |
| `steps` | A list of `heading`, `text` and `photo`. The text can hold the marks `[timer ...]` and `[clip ...]`. |
| `equipment` | A list of `name`, `link` and `photo`. |
| `social` | Text, one address per line. |
| `vegetarian`, `vegan`, `glutenFree`, `dairyFree`, `lowLactose`, `lowFat`, `lowCalorie`, `lowSalt`, `halal`, `kosher`, `hindu` | True or false. |
| `calories`, `fat`, `saturatedFat`, `carbs`, `fiber`, `sugar`, `protein`, `sodium` | For one serving. Calories is a number, the rest is text in grams, sodium in milligrams. |
| `video`, `videoDate` | The address of the YouTube or Vimeo page, and a date as `2026-12-31`. |
| `style`: `base`, `modern`, `mint`, `clean`, `amber`, `vibrant`, `same` | The recipe's own card style. `same` or nothing means the one in the settings. `simple` and `photo` are names of 0.2, and still work. `slate`, `onyx` and `panel` (the name of Slate in 0.2) can still be in recipes: they look like the site's style until PRO brings them back. In the site's settings such a name is removed (`src/settings.ts`), because EmDash's settings page saves nothing while it is there. Do not use these names for anything else. |
| Settings `style`, `accentColor`, `corners`, `amazonTag`, and the switches in `TOOLS` and `EXTRAS` in `src/recipe.ts` | |
| In the reader's browser, `recipe-card:...` | Ticks, timers, servings, and which recipes somebody voted on. |
| Settings `ingredientsLabel`, `stepsLabel` and so on | The words on the card. An empty one means the usual word. |
| CSS classes `recipe-block`, `recipe-block__...`, the properties `--recipe-...` in `README.md`, and the id `recipe` | Sites style them. |
| Ids of the steps, `recipe-<_key>-step-<number>` | They are in the recipe data that Google has read. |

New fields are fine without raising `dataVersion`.

## Release

1. Raise `version` (`npm version <x.y.z> --no-git-tag-version`). Nothing else holds the number.
2. `npm pack`, and test the file in a fresh site.
3. Commit on `main`, then stop. Pavel pushes and runs `npm publish`.

Screenshots are in `screenshots/`. They are not in the package; npm shows them from GitHub. No customer photos.
