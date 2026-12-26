import assert from "node:assert/strict";
import { test } from "node:test";
import { countServings, scale, scales, servingsAfter } from "../src/amounts.ts";

/** Every line twice: as typed, and for the given number of times as many servings. */
const check = (factor, pairs, locale = "en") => {
	for (const [line, expected] of Object.entries(pairs)) assert.equal(scale(line, factor, locale), expected, line);
};

test("amounts at the start", () => {
	check(2, {
		"2 cups flour": "4 cups flour",
		"1 cup milk": "2 cups milk",
		"1/2 cup sugar": "1 cup sugar",
		"½ cup sugar": "1 cup sugar",
		"1 1/2 cups water": "3 cups water",
		"1½ tsp salt": "3 tsp salt",
		"1/3 cup oil": "⅔ cup oil",
		"1-2 cloves garlic": "2-4 cloves garlic",
		"1 to 2 tbsp honey": "2 to 4 tbsp honey",
		"250g butter": "500g butter",
		"1.5 kg pumpkin": "3 kg pumpkin",
		"1,500 g flour": "3000 g flour",
		"about 200 g rice": "about 400 g rice",
		"3 eggs": "6 eggs",
		"1 egg": "2 eggs",
		"1 egg, beaten": "2 eggs, beaten",
		"1 egg yolk": "2 egg yolk",
		"1 large onion": "2 large onions",
	});
});

test("fewer servings", () => {
	check(0.5, {
		"2 cups flour": "1 cup flour",
		"1 cup milk": "½ cup milk",
		"3 eggs": "1½ eggs",
		"1 tsp salt": "½ tsp salt",
		"75 g sugar": "38 g sugar",
		"5 g yeast": "2.5 g yeast",
		"1 kg flour": "0.5 kg flour",
		"1/8 tsp nutmeg": "⅛ tsp nutmeg",
	});
	check(1.5, { "1 cup rice": "1½ cups rice", "24 olives": "36 olives", "25 olives": "38 olives", "7 dates": "10½ dates" });
	check(1 / 6, { "1 large onion": "⅙ large onion", "3 cloves garlic": "½ clove garlic", "1/4 tsp salt": "0.04 tsp salt" });
});

test("a second amount goes along", () => {
	check(2, {
		"1 lb (450 g) beef": "2 lb (900 g) beef",
		"1 cup (2 sticks) butter": "2 cups (4 sticks) butter",
		"1 cup / 240 ml milk": "2 cups / 480 ml milk",
		"1 cup plus 2 tbsp flour": "2 cups plus 4 tbsp flour",
		"2 onions (about 300 g)": "4 onions (about 600 g)",
		"1 can (400 g) tomatoes plus 2 tbsp paste": "2 cans (400 g) tomatoes plus 4 tbsp paste",
	});
});

test("the size of one stays", () => {
	check(2, {
		"1 (28 oz) can tomatoes": "2 (28 oz) can tomatoes",
		"1 can (14 oz) coconut milk": "2 cans (14 oz) coconut milk",
		"1 14-ounce can beans": "2 14-ounce can beans",
		"2 x 400g tins chickpeas": "4 x 400g tins chickpeas",
		"2 steaks, 200 g each": "4 steaks, 200 g each",
		"2 chicken breasts (200 g each)": "4 chicken breasts (200 g each)",
		"2 potatoes, in 2 cm pieces": "4 potatoes, in 2 cm pieces",
		"1 9-inch pie crust": "2 9-inch pie crust",
	});
});

test("amounts further on", () => {
	check(2, { "Juice of 1 lemon": "Juice of 2 lemons", "Butter: 100 g": "Butter: 200 g", "Butter, 100 g": "Butter, 200 g", "Eggs - 3": "Eggs - 6" });
});

test("what is not an amount stays", () => {
	const lines = ["Salt and pepper", "9-inch pie crust", "14-ounce can beans", "70% chocolate", "2% milk", "00 flour", "Flour type 550", "Salt (see note 2)", "80/20 ground beef", "1.500 g Mehl", "A pinch of salt", "1 1/2-inch piece ginger", "", "   ", "7-Up"];
	for (const line of lines) {
		assert.equal(scale(line, 2, "en"), line);
		assert.ok(!scales(line), line);
	}
	assert.ok(scales("2 eggs"));
	for (const factor of [1, 0, -1, Number.NaN, Infinity]) assert.equal(scale("1/2 cup", factor), "1/2 cup");
});

test("other languages keep their words and their decimals", () => {
	check(2, { "1 EL Öl": "2 EL Öl", "1,5 kg Kürbis": "3 kg Kürbis", "1 Ei": "2 Ei", "2 bis 3 Zehen": "4 bis 6 Zehen", "1 Dose (400 g) Tomaten": "2 Dose (400 g) Tomaten", "Saft von 1 Zitrone": "Saft von 2 Zitrone" }, "de");
	check(0.25, { "1 kg Mehl": "0,25 kg Mehl", "1 cup": "¼ cup" }, "de");
	check(2, { "2 linguri ulei": "4 linguri ulei", "1 can apă": "2 can apă" }, "ro");
	assert.equal(scale("1 kg", 0.5, "not a locale"), "0.5 kg");
});

test("long lines are quick", () => {
	const started = performance.now();
	for (const line of ["1 ".repeat(20_000), "(".repeat(50_000), `${"a".repeat(50_000)} 1 cup`, "1/".repeat(20_000), " ".repeat(50_000)]) scale(line, 2, "en");
	assert.ok(performance.now() - started < 2000, String(performance.now() - started));
});

test("servings", () => {
	assert.deepEqual(countServings("4"), { before: "", count: 4, after: "" });
	assert.deepEqual(countServings("Makes 12 cookies"), { before: "Makes ", count: 12, after: " cookies" });
	assert.deepEqual(countServings("4-6 people"), { before: "", count: 4, after: "-6 people" });
	assert.deepEqual(countServings("1 (9-inch) cake"), { before: "", count: 1, after: " (9-inch) cake" });
	for (const none of ["", "One loaf", "1 1/2 loaves", "1.5 l", "500 g", "9-inch cake", "0"]) assert.equal(countServings(none), null, none);
	assert.equal(servingsAfter("-6 people", 2), "-12 people");
	assert.equal(servingsAfter(" to 6 people", 1.5), " to 9 people");
	assert.equal(servingsAfter(" slices", 2), " slices");
});
