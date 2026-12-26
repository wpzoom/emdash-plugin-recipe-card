import assert from "node:assert/strict";
import { test } from "node:test";
import { addVote, average, readRatings, vote } from "../src/ratings.ts";

/** Storage like EmDash's: a write only counts when nobody else wrote since. */
function memory() {
	const rows = new Map();
	return {
		rows,
		get: async (id) => rows.get(id)?.value ?? null,
		getVersioned: async (id) => structuredClone(rows.get(id) ?? null),
		compareAndSet: async (id, revision, value) => {
			if ((rows.get(id)?.revision ?? null) !== revision) return { applied: false };
			rows.set(id, { value: structuredClone(value), revision: String(Number(revision ?? 0) + 1) });
			return { applied: true };
		},
	};
}
const code = (expected) => (error) => error.code === expected;

test("votes add up, for each recipe on its own", async () => {
	const store = memory();
	assert.deepEqual(await addVote(store, "posts/1", "a", 5, null), { value: 5, count: 1 });
	assert.deepEqual(await addVote(store, "posts/1", "a", 4, null), { value: 4.5, count: 2 });
	assert.deepEqual(await addVote(store, "posts/1", "constructor", 1, null), { value: 1, count: 1 });
	assert.equal(average(await store.get("posts/1"), "b"), null);
	for (const saved of [null, undefined, "x", {}, { recipes: null }]) assert.equal(average(saved, "toString"), null);
});

test("votes at the same moment are all counted", async () => {
	const store = memory();
	await Promise.all([5, 4, 3, 2].map((stars) => addVote(store, "posts/1", "a", stars, null)));
	assert.deepEqual(average(await store.get("posts/1"), "a"), { value: 3.5, count: 4 });
	await assert.rejects(addVote({ ...store, compareAndSet: async () => ({ applied: false }) }, "posts/1", "a", 5, null), code("BUSY"));
});

test("one address votes a few times a day, and is not kept", async () => {
	const store = memory();
	const day = new Date("2026-12-26T10:00:00Z");
	for (let i = 0; i < 5; i++) await addVote(store, "posts/1", "a", 5, "203.0.113.7", day);
	await assert.rejects(addVote(store, "posts/1", "a", 5, "203.0.113.7", day), code("RATE_LIMITED"));
	await addVote(store, "posts/1", "b", 5, "203.0.113.7", day);
	await addVote(store, "posts/1", "a", 5, "203.0.113.8", day);
	assert.doesNotMatch(JSON.stringify([...store.rows.values()]), /203\.0/);
	await addVote(store, "posts/1", "a", 5, "203.0.113.7", new Date("2026-12-27T10:00:00Z"));
	assert.equal(Object.keys((await store.get("posts/1")).today.voters).length, 1);
});

test("only for a recipe that readers can see", async () => {
	const store = memory();
	const entries = { 1: { id: "1", status: "published", data: { content: [{ _type: "recipeCard", _key: "a", title: "Soup" }] } }, 2: { id: "2", status: "draft", data: { content: [{ _type: "recipeCard", _key: "a" }] } } };
	const send = (input) => vote({ input, storage: { ratings: store }, content: { get: async (_collection, id) => entries[id] ?? null } });
	assert.deepEqual(await send({ entry: "posts/1", recipe: "a", stars: 4 }), { value: 4, count: 1 });
	for (const input of [{ entry: "posts/1", recipe: "b", stars: 4 }, { entry: "posts/2", recipe: "a", stars: 4 }, { entry: "posts/3", recipe: "a", stars: 4 }]) await assert.rejects(send(input), code("NOT_FOUND"));
	for (const input of [null, "x", {}, { entry: "posts/1", recipe: "a", stars: 6 }, { entry: "posts/1", recipe: "a", stars: 0 }, { entry: "posts/1", recipe: "a", stars: 4.5 }, { entry: "posts/1", recipe: "a", stars: "4" }, { entry: "../1", recipe: "a", stars: 4 }]) await assert.rejects(send(input), code("BAD_REQUEST"));
	const ask = (address) => readRatings({ request: { url: `https://example.com/x${address}` }, storage: { ratings: store } });
	assert.deepEqual(await ask("?entry=posts%2F1"), { ratings: { a: { value: 4, count: 1 } } });
	assert.deepEqual(await ask("?entry=posts%2F2"), { ratings: {} });
	await assert.rejects(ask(""), code("BAD_REQUEST"));
});
