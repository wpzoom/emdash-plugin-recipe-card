/** Timers for the steps. They run on when the reader goes to another page or closes the browser, and show in a corner wherever there is a recipe. */
import { clock } from "../time.ts";
import { keep, load, make, makeButton, onClick, onPage, recipeOf, words, type Words } from "./card.ts";
import { icon } from "./icons.ts";

interface Running {
	key: string;
	name: string;
	/** When it is up, in the clock's milliseconds. Null while it is paused. */
	end: number | null;
	/** Seconds left when it was paused. */
	left: number;
	rung?: boolean;
	words: Pick<Words, "pause" | "resume" | "done" | "close">;
}

const BUTTON = ".recipe-block__timer";
/** A timer that nobody stopped goes away by itself. */
const FORGOTTEN = 3 * 3600 * 1000;

let timers: Running[] = [];
let ticking: ReturnType<typeof setInterval> | undefined;
let sound: AudioContext | undefined;
/** The page's own title, and the one that was written over it. */
let title = "";
let written = "";
/** Browsers slow down what repeats in a tab nobody looks at, but not something that is set once. */
const alarms = new Map<string, ReturnType<typeof setTimeout>>();

const left = (timer: Running) => (timer.end === null ? timer.left : Math.max(0, Math.ceil((timer.end - Date.now()) / 1000)));
const read = () => {
	const saved = load<Running[]>("local", "timers");
	timers = (Array.isArray(saved) ? saved : []).filter((timer) => timer.end === null || Date.now() - timer.end < FORGOTTEN);
};
const write = () => keep("local", "timers", timers.length ? timers : null);
const keyOf = (button: HTMLElement) => `${recipeOf(button)} ${button.dataset.timer}`;

function chime() {
	navigator.vibrate?.([300, 150, 300]);
	if (!sound) return;
	for (let i = 0; i < 6; i++) {
		const at = sound.currentTime + i * 0.35 + (i > 2 ? 0.6 : 0);
		const tone = sound.createOscillator();
		const volume = sound.createGain();
		tone.frequency.value = i % 3 === 2 ? 1175 : 880;
		volume.gain.setValueAtTime(0.0001, at);
		volume.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
		volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
		tone.connect(volume).connect(sound.destination);
		tone.start(at);
		tone.stop(at + 0.35);
	}
}

function ring(timer: Running) {
	timer.rung = true;
	write();
	chime();
	if ("Notification" in window && Notification.permission === "granted") {
		try {
			new Notification(timer.words.done, { body: timer.name, tag: timer.key });
		} catch {
			// Android allows these from service workers only.
		}
	}
}

function panel(): HTMLElement {
	// While the window for cooking is open, nothing outside it can be clicked.
	const place = document.querySelector<HTMLElement>(".recipe-cook[open]") ?? document.body;
	const found = document.querySelector<HTMLElement>(".recipe-timers");
	if (found?.parentElement === place) return found;
	const list = found ?? make("div", "recipe-timers");
	place.append(list);
	return list;
}

function draw() {
	for (const button of document.querySelectorAll<HTMLElement>(BUTTON)) {
		const timer = timers.find(({ key }) => key === keyOf(button));
		const text = button.querySelector("span")!;
		button.dataset.usual ??= text.textContent ?? "";
		text.textContent = timer ? (left(timer) ? clock(left(timer)) : timer.words.done) : button.dataset.usual;
		button.dataset.state = timer ? (!left(timer) ? "done" : timer.end === null ? "paused" : "running") : "";
		const { start, pause, resume, close } = words(button);
		button.setAttribute("aria-label", `${timer ? (!left(timer) ? close : timer.end === null ? resume : pause) : start}: ${button.dataset.usual}, ${button.dataset.name}`);
	}
	if (!timers.length) {
		document.querySelector(".recipe-timers")?.remove();
	} else {
		const list = panel();
		const rows = [...list.children] as HTMLElement[];
		for (const row of rows) if (!timers.some(({ key }) => key === row.dataset.key)) row.remove();
		for (const timer of timers) {
			let row = rows.find(({ dataset }) => dataset.key === timer.key);
			if (!row) {
				const close = makeButton("recipe-timers__close", `${timer.words.close}: ${timer.name}`, "");
				close.innerHTML = icon("close");
				row = make("div", "recipe-timers__row", make("span", "recipe-timers__name", timer.name), make("span", "recipe-timers__time"), make("span", "recipe-timers__done"), makeButton("recipe-timers__pause", ""), close);
				row.dataset.key = timer.key;
				row.querySelector(".recipe-timers__done")!.setAttribute("role", "alert");
				list.append(row);
			}
			const over = !left(timer);
			row.classList.toggle("recipe-timers__row--over", over);
			row.querySelector<HTMLElement>(".recipe-timers__time")!.textContent = over ? "" : clock(left(timer));
			const done = row.querySelector(".recipe-timers__done")!;
			// Only when it changes, so a screen reader says it once.
			if (done.textContent !== (over ? timer.words.done : "")) done.textContent = over ? timer.words.done : "";
			const pause = row.querySelector<HTMLElement>(".recipe-timers__pause")!;
			pause.hidden = over;
			const label = timer.end === null ? timer.words.resume : timer.words.pause;
			if (pause.textContent !== label) pause.textContent = label;
		}
	}
	const over = timers.find((timer) => !left(timer));
	if (over) {
		if (document.title !== written) title = document.title;
		document.title = `${over.words.done}: ${over.name}`;
		written = document.title;
	} else if (written) {
		if (document.title === written) document.title = title;
		written = "";
	}
}

function setAlarms() {
	alarms.forEach(clearTimeout);
	alarms.clear();
	for (const { key, end } of timers) if (end !== null && end > Date.now()) alarms.set(key, setTimeout(run, end - Date.now() + 20));
}

function run() {
	draw();
	for (const timer of timers) if (!timer.rung && timer.end !== null && !left(timer)) ring(timer);
	const running = timers.some((timer) => timer.end !== null && left(timer));
	if (running) ticking ??= setInterval(run, 250);
	else {
		clearInterval(ticking);
		ticking = undefined;
	}
}

function change(action: () => void) {
	// Another tab may have changed them.
	read();
	action();
	write();
	setAlarms();
	run();
}
const stop = (key: string) => change(() => (timers = timers.filter((timer) => timer.key !== key)));
const pause = (key: string) =>
	change(() => {
		const timer = timers.find((one) => one.key === key);
		if (!timer) return;
		const rest = left(timer);
		timer.end = timer.end === null ? Date.now() + timer.left * 1000 : null;
		timer.left = rest;
	});

/** Draws the timers again, for when the window for cooking opens, closes or changes. */
export const refreshTimers = run;

onPage(() => {
	read();
	setAlarms();
	run();
});
window.addEventListener("storage", ({ key }) => {
	if (key && key !== "recipe-card:timers") return;
	read();
	setAlarms();
	run();
});

/** Browsers let a page make a sound only after a click or a key. */
function allowSound() {
	if (!("AudioContext" in window)) return;
	sound ??= new AudioContext();
	if (sound.state !== "running") void sound.resume();
}
// Also for a timer that was started before the page was loaded again.
for (const kind of ["click", "keydown"]) document.addEventListener(kind, () => timers.length && allowSound());

onClick(BUTTON, (button) => {
	allowSound();
	const key = keyOf(button);
	const timer = timers.find((one) => one.key === key);
	if (timer) return left(timer) ? pause(key) : stop(key);
	const { pause: pauseWord, resume, done, close } = words(button);
	const seconds = Number(button.dataset.seconds);
	change(() => timers.push({ key, name: button.dataset.name || button.dataset.usual || "", end: Date.now() + seconds * 1000, left: seconds, words: { pause: pauseWord, resume, done, close } }));
});
onClick(".recipe-timers__pause", (button) => pause(button.closest<HTMLElement>("[data-key]")!.dataset.key!));
onClick(".recipe-timers__close", (button) => stop(button.closest<HTMLElement>("[data-key]")!.dataset.key!));
