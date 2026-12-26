import { useEffect, useRef } from "react";
import card from "../astro/card.css";
import styles from "../astro/styles.css";
import { sample } from "./sample.ts";

/** The card is drawn as wide as on a page and made smaller, so its layout is the one readers see. */
const WIDTH = 770;
const HEIGHT = 840;
const FRAME = `
	:host { display: block; position: relative; overflow: hidden; aspect-ratio: ${WIDTH} / ${HEIGHT}; background: #fff; }
	.page { position: absolute; inset: 0 auto auto 0; box-sizing: border-box; width: ${WIDTH}px; padding: 20px; transform-origin: 0 0; color: #1c1c1c; color-scheme: only light; font: 400 16px/1.6 system-ui, sans-serif; text-align: start; }
	.page .recipe-block.recipe-block { margin: 0; }
	img { max-width: 100%; }
`;

/** What a style looks like. In a shadow root, so the card's CSS and the admin's do not mix. */
export function Preview({ style, saved }: { style: string; saved: Record<string, unknown> }) {
	const host = useRef<HTMLSpanElement>(null);
	const html = sample(style, saved);
	useEffect(() => {
		const root = host.current!.shadowRoot ?? host.current!.attachShadow({ mode: "open" });
		root.innerHTML = `<style>${card}${styles}${FRAME}</style><div class="page">${html}</div>`;
		host.current!.inert = true;
		const page = root.querySelector<HTMLElement>(".page")!;
		const fit = () => (page.style.transform = `scale(${host.current!.clientWidth / WIDTH})`);
		const size = new ResizeObserver(fit);
		size.observe(host.current!);
		fit();
		return () => size.disconnect();
	}, [html]);
	return <span ref={host} aria-hidden="true" />;
}
