/** Keeps the screen on while a reader cooks: with the switch on the card, and as long as the window for cooking is open. The switch is shown only in browsers that can do it. */
import { onPage } from "./card.ts";

const SWITCH = ".recipe-block__awake";
let lock: WakeLockSentinel | null = null;

const switches = () => [...document.querySelectorAll<HTMLInputElement>(`${SWITCH} input`)];
const wanted = () => document.visibilityState === "visible" && (switches().some((input) => input.checked) || document.querySelector(".recipe-cook[open]") !== null);

export async function keepAwake() {
	if (!("wakeLock" in navigator)) return;
	if (!wanted()) {
		await lock?.release();
		lock = null;
		return;
	}
	if (lock && !lock.released) return;
	try {
		const next = await navigator.wakeLock.request("screen");
		// Two quick clicks ask twice.
		await lock?.release();
		lock = next;
		if (!wanted()) await keepAwake();
	} catch {
		// Refused, for example to save the battery. The switch has to say so.
		if (wanted()) for (const input of switches()) input.checked = false;
	}
}

function show() {
	for (const label of document.querySelectorAll<HTMLElement>(SWITCH)) label.hidden = false;
	void keepAwake();
}

if ("wakeLock" in navigator) {
	onPage(show);
	// Browsers let go of the screen when the page is left.
	document.addEventListener("visibilitychange", keepAwake);
	document.addEventListener("change", ({ target }) => {
		if (!(target instanceof HTMLInputElement) || !target.matches(`${SWITCH} input`)) return;
		for (const input of switches()) input.checked = target.checked;
		void keepAwake();
	});
}
