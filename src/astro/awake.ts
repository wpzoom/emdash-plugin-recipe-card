/** Keeps the screen on while a reader cooks. The switch is shown only in browsers that can do it. */
const SWITCH = ".recipe-block__awake";
let lock: WakeLockSentinel | null = null;

const switches = () => [...document.querySelectorAll<HTMLInputElement>(`${SWITCH} input`)];
const wanted = () => document.visibilityState === "visible" && switches().some((input) => input.checked);

async function update() {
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
		if (!wanted()) await update();
	} catch {
		// Refused, for example to save the battery. The switch has to say so.
		if (wanted()) for (const input of switches()) input.checked = false;
	}
}

function show() {
	for (const label of document.querySelectorAll<HTMLElement>(SWITCH)) label.hidden = false;
	void update();
}

if ("wakeLock" in navigator) {
	show();
	document.addEventListener("astro:page-load", show);
	// Browsers let go of the screen when the page is left.
	document.addEventListener("visibilitychange", update);
	document.addEventListener("change", ({ target }) => {
		if (!(target instanceof HTMLInputElement) || !target.matches(`${SWITCH} input`)) return;
		for (const input of switches()) input.checked = target.checked;
		void update();
	});
}
