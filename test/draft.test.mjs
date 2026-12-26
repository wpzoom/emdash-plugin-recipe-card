import assert from "node:assert/strict";
import { test } from "node:test";
import { recipesIn, withStyle } from "../src/admin/draft.ts";

const text = { _type: "block", _key: "t", children: [{ _type: "span", text: "Hello" }] };
const recipe = (key, more = {}) => ({ _type: "recipeCard", _key: key, title: ` ${key} `, dataVersion: 1, ...more });

test("finds every recipe in every field of a post", () => {
	const found = recipesIn({ title: "Soup", content: [text, recipe("a"), recipe("b", { style: "mint" })], extra: [recipe("c")], photo: null });
	assert.deepEqual(found, [
		{ field: "content", index: 0, block: "a", title: "a", style: "same" },
		{ field: "content", index: 1, block: "b", title: "b", style: "mint" },
		{ field: "extra", index: 0, block: "c", title: "c", style: "same" },
	]);
	assert.deepEqual(recipesIn({}), []);
});

test("changes the style of one recipe and nothing else", () => {
	const before = [text, recipe("a"), recipe("b", { style: "mint" })];
	const copy = structuredClone(before);
	assert.deepEqual(withStyle(before, { index: 1, block: "b" }, "onyx"), [text, recipe("a"), recipe("b", { style: "onyx" })]);
	assert.deepEqual(before, copy);
});

test("finds the recipe again after the text has changed", () => {
	const [, b] = recipesIn({ content: [recipe("a"), recipe("b"), recipe("c")] });
	assert.deepEqual(withStyle([recipe("b"), recipe("c")], b, "onyx"), [recipe("b", { style: "onyx" }), recipe("c")]);
	assert.equal(withStyle([recipe("a"), recipe("c")], b, "onyx"), null);
	// Copies with the same key, and blocks without one.
	assert.deepEqual(withStyle([recipe("b"), recipe("b")], b, "onyx"), [recipe("b"), recipe("b", { style: "onyx" })]);
	const bare = { _type: "recipeCard", title: "x" };
	assert.deepEqual(withStyle([bare, { ...bare }], { index: 0, block: "" }, "onyx"), [{ ...bare, style: "onyx" }, bare]);
});
