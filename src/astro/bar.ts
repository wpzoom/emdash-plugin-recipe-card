/** The bar on phones stays over the text, so it needs a background. That is the page's own, whatever it is. */
import { onPage } from "./card.ts";

const color = () => {
	for (const bar of document.querySelectorAll<HTMLElement>(".recipe-block__bar")) {
		let behind: Element | null = bar.parentElement;
		while (behind && /^(?:transparent|rgba\(.*, 0\))$/.test(getComputedStyle(behind).backgroundColor)) behind = behind.parentElement;
		bar.style.setProperty("--behind", behind ? getComputedStyle(behind).backgroundColor : "Canvas");
	}
};
onPage(color);
// Sites that turn dark do it with a class on the page, or with the system.
new MutationObserver(color).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", color);
