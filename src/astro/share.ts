/** Share links, and the buttons that copy something. */
import { CARD, onClick, onPage, pageAddress, words } from "./card.ts";

const titleOf = (card: Element) => card.querySelector(".recipe-block__title")?.textContent?.trim() || document.title;

const LINKS: Record<string, (url: string, title: string, photo: string) => [address: string, parts: Record<string, string>]> = {
	pinterest: (url, title, photo) => ["https://www.pinterest.com/pin/create/button/", { url, description: title, ...(photo && { media: photo }) }],
	facebook: (url) => ["https://www.facebook.com/sharer/sharer.php", { u: url }],
	x: (url, title) => ["https://x.com/intent/post", { url, text: title }],
	whatsapp: (url, title) => ["https://wa.me/", { text: `${title} ${url}` }],
	email: (url, title) => ["mailto:", { subject: title, body: url }],
	chat: (url, title) => ["https://chatgpt.com/", { q: `Help me cook this recipe: ${title}, ${url}` }],
};

onPage(() => {
	for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-share]")) {
		const card = link.closest(CARD)!;
		const photo = card.querySelector<HTMLImageElement>(".recipe-block__photo img")?.src ?? "";
		const [address, parts] = LINKS[link.dataset.share!]!(pageAddress(), titleOf(card), photo);
		// Not URLSearchParams: mail programs show its plus signs.
		link.href = `${address}?${Object.entries(parts).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")}`;
	}
});

async function copy(button: HTMLElement, text: string) {
	try {
		await navigator.clipboard.writeText(text);
	} catch {
		// Pages without https have no clipboard, only this older way.
		const field = document.createElement("textarea");
		field.value = text;
		field.style.cssText = "position:fixed;opacity:0";
		button.after(field);
		field.select();
		const worked = document.execCommand("copy");
		field.remove();
		button.focus();
		if (!worked) return;
	}
	const said = button.parentElement!.querySelector<HTMLElement>(".recipe-block__copied")!;
	said.textContent = words(button).copied;
	setTimeout(() => (said.textContent = ""), 2500);
}

onClick(".recipe-block__link", (button) => copy(button, pageAddress()));
onClick(".recipe-block__shopping", (button) => {
	const card = button.closest(CARD)!;
	const items = [...card.querySelectorAll(".recipe-block__ingredients li")];
	// What is ticked is in the kitchen already.
	const needed = items.filter((item) => !item.querySelector<HTMLInputElement>("input")?.checked);
	const list = (needed.length ? needed : items).map((item) => item.querySelector(".recipe-block__item")!.textContent!.trim());
	void copy(button, [titleOf(card), "", ...list, "", pageAddress()].join("\n"));
});
