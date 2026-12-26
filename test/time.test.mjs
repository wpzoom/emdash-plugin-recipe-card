import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, moment, readMarks, timerLength, timesIn } from "../src/time.ts";

test("times in a sentence", () => {
	const times = {
		"Roast for 40 minutes, until soft": ["40:00"],
		"Cook for 2 to 3 minutes, then flip and cook 1-2 minutes more": ["2:00", "1:00"],
		"Bake 1 hour and 30 minutes": ["1:30:00"],
		"Bake for 1 1/2 hours": ["1:30:00"],
		"Bake 1½ hours": ["1:30:00"],
		"A 10-minute rest": ["10:00"],
		"Rest 30 sec": ["0:30"],
		"1h 15 min im Ofen": ["1:15:00"],
		"30 Minuten backen, alle 10 Minuten wenden": ["30:00"],
		"Stir every 5 minutes for 1 hour": ["1:00:00"],
		"Se fierbe 20 de minute": ["20:00"],
		"Cuire 25 min à feu doux": ["25:00"],
		"Cuire 1h30, puis 1 h 05.": ["1:30:00", "1:05:00"],
		"Pour 1h30min": ["1:30:00"],
		"Laisser 2h 200 g": ["2:00:00"],
		"Heat to 200 °C with 400 g in 5 parts": [],
		"Cut in 2 cm pieces, 10 min. each": ["10:00"],
	};
	for (const [text, found] of Object.entries(times)) assert.deepEqual(timesIn(text).map(clock), found, text);
	const started = performance.now();
	timesIn("1 ".repeat(50_000));
	timesIn("10 to ".repeat(20_000));
	assert.ok(performance.now() - started < 1000);
});

test("a timer or a moment as somebody types it", () => {
	assert.deepEqual(["25 min", "1h30", "1h 30m", "90 sec", "12", "1.5 h", "", "soon", "99999", "0"].map(timerLength), [1500, 5400, 5400, 90, 720, 5400, 0, 0, 0, 0]);
	assert.deepEqual(["1:05", "1:02:03", "1m30s", "65", "0:00", "x", ""].map(moment), [65, 3723, 90, 65, 0, null, null]);
});

test("marks in a step", () => {
	const read = (text) => {
		const { text: rest, timers, clip } = readMarks(text);
		return [rest, timers.map(({ seconds, name }) => [seconds, name]), clip && [clip.start, clip.end]];
	};
	assert.deepEqual(read("Simmer the rice, lid on. [timer 25 min]"), ["Simmer the rice, lid on.", [[1500, "Simmer the rice"]], null]);
	assert.deepEqual(read("Lower the heat [timer 45 min “The sauce”], and wait."), ["Lower the heat, and wait.", [[2700, "The sauce"]], null]);
	assert.deepEqual(read("Rest 5 minutes. [timer off]"), ["Rest 5 minutes.", [], null]);
	assert.deepEqual(read("[Clip 1:05 - 1:40] Whisk."), ["Whisk.", [], [65, 100]]);
	assert.deepEqual(read("Whisk. [clip 1:40-1:05]"), ["Whisk.", [], [100, null]]);
	for (const same of ["Odd [timer soon]", "[timer", "Add [optional] salt", "[clip here]"]) assert.deepEqual(read(same), [same, [], null]);
});
