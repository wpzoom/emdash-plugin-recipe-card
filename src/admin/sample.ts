/** A short recipe in the markup of RecipeCard.astro, for the previews. */
import { icon } from "../astro/icons.ts";
import { look } from "../recipe.ts";
import photo from "./soup.webp";

const times = [["Prep time", "15 min"], ["Cook time", "50 min"], ["Servings", "6 bowls"]];
const ingredients = [["1 kg", " pumpkin, in wedges"], ["1", " large onion"], ["3 cloves", " garlic"], ["750 ml", " vegetable stock"], ["100 ml", " cream"]];
const steps = ["Roast the pumpkin, onion and garlic until soft and brown at the edges.", "Put everything in a pot with the stock and simmer.", "Blend until smooth and stir in the cream."];

/** What the settings `accentColor` and `corners` in `saved` change on the card. */
export function dress(style: string, saved: Record<string, unknown>) {
	const { accent, radius } = look(saved, style);
	const colours = accent ? `;--recipe-accent:${accent.color};--recipe-on-accent:${accent.text}` : "";
	return { class: `recipe-block recipe-block--${style}${accent ? " recipe-block--accent" : ""}`, style: `--_corner:${radius}${colours}` };
}

export const SAMPLE = `<section>
	<div class="recipe-block__top">
		<div class="recipe-block__photo"><img src="${photo}" alt=""></div>
		<div class="recipe-block__intro">
			<h2 class="recipe-block__title">Roasted pumpkin soup</h2>
			<div class="recipe-block__rating"><span class="recipe-block__stars">${'<button type="button" style="--fill:100%"></button>'.repeat(5)}</span></div>
			<p class="recipe-block__summary">A smooth soup with roasted pumpkin, a little ginger and cream.</p>
			<div class="recipe-block__tools">
				<button type="button" class="recipe-block__button recipe-block__cook">${icon("play")}Start cooking</button>
				<button type="button" class="recipe-block__button recipe-block__print">${icon("print")}Print recipe</button>
			</div>
		</div>
	</div>
	<dl class="recipe-block__times">${times.map(([name, value]) => `<div><dt>${name}</dt> <dd>${value}</dd></div>`).join("")}</dl>
	<div class="recipe-block__main">
		<div class="recipe-block__side"><div class="recipe-block__ingredients">
			<div class="recipe-block__row"><h3 class="recipe-block__heading">Ingredients</h3></div>
			<div class="recipe-block__lists"><ul class="recipe-block__checks">${ingredients
				.map(([amount, rest], i) => `<li><label><input type="checkbox"${i ? "" : " checked"}><span class="recipe-block__item"><strong>${amount}</strong>${rest}</span></label></li>`)
				.join("")}</ul></div>
		</div></div>
		<div class="recipe-block__steps">
			<div class="recipe-block__row"><h3 class="recipe-block__heading">Directions</h3></div>
			<ol>${steps.map((step, i) => `<li><span class="recipe-block__number"><span>${i + 1}</span></span><div class="recipe-block__step"><p>${step}</p></div></li>`).join("")}</ol>
		</div>
	</div>
</section>`;
