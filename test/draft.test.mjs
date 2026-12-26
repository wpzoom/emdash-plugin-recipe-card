import assert from "node:assert/strict";
import { test } from "node:test";
import { recipesIn, withStyle } from "../src/admin/draft.ts";

const text = { _type: "block", _key: "t", children: [{ _type: "span", text: "Hello" }] };
const recipe = (key, more = {}) => ({ _type: "recipeCard", _key: key, title: ` ${key} `, dataVersion: 1, ...more });

test("finds every recipe in every field of a post", () => {
	const found = recipesIn({ title: "Soup", content: [text, recipe("a"), recipe("b", { style: "mint" })], extra: [recipe("c")], photo: null });
	assert.deepEqual(found, [
		{ field: "content", index: 0, title: "a", style: "same" },
		{ field: "content", index: 1, title: "b", style: "mint" },
		{ field: "extra", index: 0, title: "c", style: "same" },
	]);
	assert.deepEqual(recipesIn({}), []);
});

test("changes the style of one recipe and nothing else", () => {
	const before = [text, recipe("a"), recipe("b", { style: "mint" })];
	const copy = structuredClone(before);
	assert.deepEqual(withStyle(before, 1, "onyx"), [text, recipe("a"), recipe("b", { style: "onyx" })]);
	assert.deepEqual(before, copy);
	assert.deepEqual(withStyle(before, 7, "onyx"), copy);
});
