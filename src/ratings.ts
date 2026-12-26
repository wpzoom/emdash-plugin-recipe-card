/** The readers' votes. One record for each entry, with the votes of every recipe in it. */
import { PluginRouteError, type RouteContext } from "emdash";
import { findRecipes, readRecipe, type Rating } from "./recipe.ts";

export interface Votes {
	recipes: Record<string, { sum: number; count: number }>;
	/** Scrambled addresses of today's voters and how often each voted. The next day's first vote replaces them. */
	today?: { day: string; salt: string; voters: Record<string, number> };
}
/** The part of EmDash's storage that is used here. */
export interface VoteStore {
	get(id: string): Promise<unknown>;
	getVersioned(id: string): Promise<{ value: unknown; revision: string } | null>;
	compareAndSet(id: string, revision: string | null, data: Votes): Promise<{ applied: boolean }>;
}

/** Homes and offices share an address, so one is too few. */
const VOTES_A_DAY = 5;
const VOTERS_KEPT = 2000;
const ENTRY = /^([a-z][a-z\d_]{0,62})\/([\w-]{1,64})$/;

export const entryKey = (collection: string, id: string) => `${collection}/${id}`;

const read = (saved: unknown): Votes => {
	const recipes = (saved as Votes | null)?.recipes;
	return typeof recipes === "object" && recipes !== null ? (saved as Votes) : { recipes: {} };
};

/** The average of one recipe, with one decimal. Null without votes. */
export function average(saved: unknown, recipe: string): Rating | null {
	const votes = read(saved).recipes;
	const { sum, count } = (Object.hasOwn(votes, recipe) && votes[recipe]) || { sum: 0, count: 0 };
	return count > 0 ? { value: Math.round((sum / count) * 10) / 10, count } : null;
}

const scramble = async (words: string) =>
	[...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(words)))].slice(0, 9).map((byte) => byte.toString(16).padStart(2, "0")).join("");

export async function addVote(store: VoteStore, entry: string, recipe: string, stars: number, address: string | null, now = new Date()): Promise<Rating> {
	const day = now.toISOString().slice(0, 10);
	// Somebody else can vote between reading and writing. Then it starts over.
	for (let tries = 0; tries < 6; tries++) {
		const found = await store.getVersioned(entry);
		const votes = structuredClone(read(found?.value));
		if (address) {
			if (votes.today?.day !== day) votes.today = { day, salt: crypto.randomUUID(), voters: {} };
			const { salt, voters } = votes.today;
			const voter = await scramble(`${salt} ${recipe} ${address}`);
			const before = voters[voter] ?? 0;
			if (before >= VOTES_A_DAY) throw new PluginRouteError("RATE_LIMITED", "Too many votes from this address today", 429);
			if (before || Object.keys(voters).length < VOTERS_KEPT) voters[voter] = before + 1;
		} else delete votes.today;
		const { sum, count } = (Object.hasOwn(votes.recipes, recipe) && votes.recipes[recipe]) || { sum: 0, count: 0 };
		votes.recipes[recipe] = { sum: sum + stars, count: count + 1 };
		if ((await store.compareAndSet(entry, found?.revision ?? null, votes)).applied) return average(votes, recipe)!;
	}
	throw new PluginRouteError("BUSY", "Too many votes at once", 503);
}

type Context = Pick<RouteContext, "content" | "storage" | "request" | "requestMeta" | "input">;
const store = (ctx: Context) => ctx.storage.ratings as unknown as VoteStore;

/** GET ?entry=posts/01ABC: the average of each recipe in a post. */
export async function readRatings(ctx: Context) {
	const entry = new URL(ctx.request.url).searchParams.get("entry") ?? "";
	if (!ENTRY.test(entry)) throw PluginRouteError.badRequest("Which entry?");
	const saved = await store(ctx).get(entry);
	return { ratings: Object.fromEntries(Object.keys(read(saved).recipes).map((recipe) => [recipe, average(saved, recipe)])) };
}

/** POST { entry, recipe, stars }. Only for a recipe that readers can see. */
export async function vote(ctx: Context) {
	const { entry, recipe, stars } = (typeof ctx.input === "object" && ctx.input !== null ? ctx.input : {}) as Record<string, unknown>;
	const [, collection, id] = (typeof entry === "string" && ENTRY.exec(entry)) || [];
	if (!collection || !id || typeof recipe !== "string" || !Number.isInteger(stars) || Number(stars) < 1 || Number(stars) > 5) throw PluginRouteError.badRequest("A vote needs an entry, a recipe and 1 to 5 stars");
	const found = await ctx.content?.get(collection, id).catch(() => null);
	const known = recipe && found?.status === "published" && findRecipes(found.data).some((block) => readRecipe(block).id === recipe);
	if (!known) throw PluginRouteError.notFound("There is no such recipe");
	return addVote(store(ctx), entryKey(collection, found.id), recipe, Number(stars), ctx.requestMeta?.ip ?? null);
}
