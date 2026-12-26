/** Goes to a step's moment in the video, and marks the step that is playing. Talks to the players by message, without loading anything of YouTube's or Vimeo's. */
import { MOMENT } from "../recipe.ts";
import { CARD, onClick, onPage } from "./card.ts";

interface Player {
	frame: HTMLIFrameElement;
	/** Whether it has answered, so it can be asked things. */
	ready: boolean;
	/** Where to stop, after "Watch this step". */
	stop: { from: number; to: number; begun: boolean } | null;
	playing: boolean;
}
const PLAYING = "recipe-block__playing";
const players = new Map<HTMLIFrameElement, Player>();

const isVimeo = (frame: HTMLIFrameElement) => new URL(frame.src).hostname === "player.vimeo.com";
const send = (frame: HTMLIFrameElement, message: object) => frame.contentWindow?.postMessage(JSON.stringify(message), new URL(frame.src).origin);
/** What Vimeo is asked to tell. YouTube tells everything once it is listened to. */
const follow = (frame: HTMLIFrameElement) => {
	for (const value of ["timeupdate", "pause", "ended"]) send(frame, { method: "addEventListener", value });
};
const command = (frame: HTMLIFrameElement, name: "play" | "pause" | "seek", seconds = 0) => {
	if (isVimeo(frame)) send(frame, name === "seek" ? { method: "setCurrentTime", value: seconds } : { method: name });
	else send(frame, { event: "command", func: { play: "playVideo", pause: "pauseVideo", seek: "seekTo" }[name], args: name === "seek" ? [seconds, true] : [] });
};

function player(frame: HTMLIFrameElement) {
	let known = players.get(frame);
	if (!known) {
		known = { frame, ready: false, stop: null, playing: false };
		players.set(frame, known);
		frame.addEventListener("load", () => (isVimeo(frame) ? follow(frame) : send(frame, { event: "listening", id: 1, channel: "widget" })));
	}
	return known;
}

function mark(frame: HTMLIFrameElement, time: number | null) {
	const buttons = [...(frame.closest(CARD)?.querySelectorAll<HTMLElement>(".recipe-block__watch") ?? [])];
	// Of clips that overlap, the one that began last.
	const now = time === null ? undefined : buttons.filter(({ dataset }) => time >= Number(dataset.start) && (!dataset.end || time < Number(dataset.end))).sort((a, b) => Number(b.dataset.start) - Number(a.dataset.start))[0];
	for (const button of buttons) button.closest("li")?.classList.toggle(PLAYING, button === now);
}

function heard(known: Player, time: number) {
	known.ready = true;
	mark(known.frame, known.playing ? time : null);
	const { stop } = known;
	if (!stop || !known.playing) return;
	if (time < stop.to) {
		// Until the jump is done, the player still tells the time from before it.
		if (time >= stop.from - 1) stop.begun = true;
	} else if (stop.begun) {
		known.stop = null;
		// Much later means that the reader went on to another part.
		if (time < stop.to + 2) command(known.frame, "pause");
	}
}

window.addEventListener("message", ({ source, data, origin }) => {
	const known = [...players.values()].find(({ frame }) => frame.contentWindow === source);
	if (!known || origin !== new URL(known.frame.src).origin) return;
	try {
		const message = typeof data === "string" ? JSON.parse(data) : data;
		if (isVimeo(known.frame)) {
			known.ready = true;
			if (message.event === "ready") follow(known.frame);
			// It answers to today's names with its old ones.
			if (message.event === "playProgress" || message.event === "timeupdate") {
				known.playing = true;
				heard(known, message.data.seconds);
			} else if (["pause", "finish", "ended"].includes(message.event)) {
				known.playing = false;
				mark(known.frame, null);
			}
		} else {
			const { playerState, currentTime } = message.info ?? {};
			if (typeof playerState === "number") known.playing = playerState === 1;
			if (typeof currentTime === "number") heard(known, currentTime);
			else if (typeof playerState === "number" && !known.playing) mark(known.frame, null);
		}
	} catch {
		// Something else that the player says.
	}
});

function start(frame: HTMLIFrameElement, from: number, to: number | null) {
	const known = player(frame);
	known.stop = to === null ? null : { from, to, begun: false };
	if (known.ready) {
		command(frame, "seek", from);
		command(frame, "play");
	} else {
		const url = new URL(frame.src);
		url.searchParams.set("autoplay", "1");
		if (isVimeo(frame)) url.hash = `t=${from}s`;
		else url.searchParams.set("start", String(from));
		frame.loading = "eager";
		frame.src = url.href;
	}
}

onPage(() => {
	for (const frame of players.keys()) if (!frame.isConnected) players.delete(frame);
	const frames = [...document.querySelectorAll<HTMLIFrameElement>(".recipe-block__video iframe")];
	for (const frame of frames) player(frame);
	// Google links straight to a moment.
	const moment = new URL(location.href).searchParams.get(MOMENT);
	const button = moment && /^\d+$/.test(moment) ? document.querySelector<HTMLElement>(`.recipe-block__watch[data-start="${moment}"]`) : null;
	const frame = button?.closest(CARD)?.querySelector<HTMLIFrameElement>(".recipe-block__video iframe");
	if (!frame || frame.dataset.opened) return;
	frame.dataset.opened = "yes";
	frame.scrollIntoView({ block: "center" });
	start(frame, Number(moment), null);
});
onClick(".recipe-block__watch", (button) => {
	const frame = button.closest(CARD)?.querySelector<HTMLIFrameElement>(".recipe-block__video iframe");
	if (!frame) return;
	start(frame, Number(button.dataset.start), button.dataset.end ? Number(button.dataset.end) : null);
	frame.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
});
