import assert from "node:assert/strict";
import { test } from "node:test";
import { siteStyle } from "../src/settings.ts";

/** Settings with one saved style, and what was written to them. */
function site(value) {
	const done = [];
	return {
		done,
		getVersioned: async () => (value === undefined ? null : { value, revision: "r1" }),
		compareAndSet: async (...args) => void done.push(["set", ...args]),
		compareAndDelete: async (...args) => void done.push(["delete", ...args]),
	};
}

test("a saved style that is gone does not stay in the settings", async () => {
	for (const [value, style, done] of [
		[undefined, "base", []],
		["mint", "mint", []],
		["onyx", "base", [["delete", "style", "r1"]]],
		["slate", "base", [["delete", "style", "r1"]]],
		["photo", "modern", [["set", "style", "r1", "modern"]]],
		[5, "base", [["delete", "style", "r1"]]],
	]) {
		const settings = site(value);
		assert.equal(await siteStyle(settings), style);
		assert.deepEqual(settings.done, done);
	}
	const closed = { ...site("onyx"), compareAndDelete: async () => Promise.reject(new Error("read only")) };
	assert.equal(await siteStyle(closed), "base");
});
