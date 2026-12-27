/** The plugin's own parts of the admin: the "Card style" page, and the panel beside a post. EmDash finds them by the names exported here. */
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { useEffect, useState } from "react";
import { CORNERS, look, styleNamed } from "../recipe.ts";
import { ADDRESS, css, reason } from "./shared.ts";
import { Recipes } from "./Recipes.tsx";
import { recipesIn, withStyle, type Found } from "./draft.ts";
import { Styles } from "./Styles.tsx";

/** The settings this page changes. */
type Saved = Record<"style" | "accentColor" | "corners", string>;

const SETTINGS = "/_emdash/api/admin/plugins/recipe-card/settings";
const readLook = async () => parseApiResponse<Saved>(await apiFetch("/_emdash/api/plugins/recipe-card/look"), "The settings could not be read.");
const isColour = (value: string) => /^#?(?:[\da-f]{3}|[\da-f]{6})$/i.test(value.trim());

function StylePage() {
	const [saved, setSaved] = useState<Saved | null>(null);
	const [now, setNow] = useState<Saved | null>(null);
	const [message, setMessage] = useState("");
	const [busy, setBusy] = useState(false);
	const [mayChange, setMayChange] = useState(true);
	useEffect(() => {
		readLook().then(
			(settings) => {
				setSaved(settings);
				setNow(settings);
			},
			(problem) => setMessage(reason(problem)),
		);
		// Writers can open this page, and only administrators may change settings.
		apiFetch(SETTINGS).then(({ status }) => setMayChange(status !== 403), () => {});
	}, []);

	const change = (part: Partial<Saved>) => {
		setMessage("");
		setNow((before) => before && { ...before, ...part });
	};
	const typed = now?.accentColor.trim() ?? "";
	const wrong = typed !== "" && !isColour(typed);
	const changes = now && saved ? Object.fromEntries(Object.entries({ ...now, accentColor: typed }).filter(([key, value]) => value !== saved[key as keyof Saved])) : {};
	const changed = Object.keys(changes).length > 0;
	const save = async () => {
		setBusy(true);
		try {
			// Only what was changed here, so that a change made elsewhere in the meantime stays.
			await parseApiResponse(
				await apiFetch(SETTINGS, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ values: changes }) }),
				"The settings could not be saved.",
			);
			// What was picked while this was on its way is still in `now`, and not saved yet.
			setSaved((before) => before && { ...before, ...changes });
			setMessage("Saved");
		} catch (problem) {
			setMessage(reason(problem));
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="recipe-admin">
			<style>{css}</style>
			<header>
				<h1>Card style</h1>
				<p>
					For every recipe on the site. One recipe can have its own style: open its post and look for "Recipe card" beside the text. The other options are in the{" "}
					<a href={ADDRESS.settings}>settings</a>.
				</p>
			</header>
			{now && (
				<>
					<section>
						<h2>Accent colour</h2>
						<p>For buttons, ticked boxes and numbers. Without one, a style has its own colour, or the site's.</p>
						<div className="recipe-admin__row">
							{/* It needs a colour to start from, and takes no short ones. */}
							<input type="color" aria-label="Pick a colour" value={look(now, now.style).accent?.color ?? "#1c1c1c"} onChange={(event) => change({ accentColor: event.target.value })} />
							<input type="text" aria-label="Colour code" placeholder="#b3402e" spellCheck={false} value={now.accentColor} aria-invalid={wrong} onChange={(event) => change({ accentColor: event.target.value })} />
							<button type="button" disabled={!now.accentColor} onClick={() => change({ accentColor: "" })}>
								No accent colour
							</button>
							{wrong && <span role="alert">Write it like #b3402e.</span>}
						</div>
					</section>
					<fieldset>
						<legend>Corners</legend>
						<div className="recipe-admin__row">
							{Object.entries(CORNERS).map(([value, label]) => (
								<label key={value}>
									<input type="radio" name="recipe-corners" checked={now.corners === value} onChange={() => change({ corners: value })} />
									{label}
								</label>
							))}
						</div>
					</fieldset>
					<Styles label="Style" chosen={now.style} onChoose={(style) => change({ style })} saved={now} />
				</>
			)}
			<div className="recipe-admin__bar">
				{now && (
					<button type="button" className="recipe-admin__save" disabled={!changed || wrong || busy || !mayChange} onClick={save}>
						{busy ? "Saving" : "Save"}
					</button>
				)}
				<span role="status">{(message === "Saved" && changed ? "" : message) || (!mayChange ? "Only an administrator can save this." : changed ? "Not saved yet" : now ? "" : "Loading")}</span>
			</div>
		</div>
	);
}

/** The part of EmDash's own type that is used here. */
interface PanelProps {
	entry: { data: Record<string, unknown> };
	editorDraft?: {
		get(): { revision: string; readOnly: boolean; fields: Record<string, unknown> };
		patch(operations: Array<{ op: "set"; field: string; value: unknown }>, options: { expectedRevision: string }): { ok: true } | { ok: false; code: string };
	};
}

function StylePanel({ editorDraft }: PanelProps) {
	const [saved, setSaved] = useState<Saved | null>(null);
	const [recipes, setRecipes] = useState<Found[]>([]);
	const [readOnly, setReadOnly] = useState(false);
	const [message, setMessage] = useState("");
	useEffect(() => {
		readLook().then(setSaved, (problem) => setMessage(reason(problem)));
	}, []);
	// EmDash does not tell when the text changes, so this looks from time to time.
	useEffect(() => {
		if (!editorDraft) return;
		const read = () => {
			const draft = editorDraft.get();
			const found = recipesIn(draft.fields);
			setReadOnly(draft.readOnly);
			setRecipes((before) => (JSON.stringify(before) === JSON.stringify(found) ? before : found));
		};
		read();
		const timer = setInterval(() => document.visibilityState === "visible" && read(), 1500);
		return () => clearInterval(timer);
	}, [editorDraft]);

	const choose = (recipe: Found, style: string) => {
		const draft = editorDraft!.get();
		const value = withStyle(draft.fields[recipe.field], recipe, style);
		const result = value ? editorDraft!.patch([{ op: "set", field: recipe.field, value }], { expectedRevision: draft.revision }) : null;
		setRecipes(recipesIn(editorDraft!.get().fields));
		setMessage(
			result?.ok
				? "Changed. Readers see it when the post is published."
				: result?.code === "EDITOR_DRAFT_INVALID"
					? "EmDash cannot change this text from here. Open the recipe in the text and choose the style in its form."
					: "The text has just changed. Choose the style again.",
		);
	};

	return (
		<div className="recipe-admin recipe-admin--panel">
			<style>{css}</style>
			{saved &&
				recipes.map((recipe, i) => (
					<Styles
						key={`${recipe.field} ${recipe.index}`}
						label={recipes.length > 1 ? recipe.title || `Recipe ${i + 1}` : "Card style"}
						// A name from 0.2 is shown as what it is called now. A style that is gone looks like the site's.
						chosen={styleNamed(recipe.style) ?? "same"}
						onChoose={(style) => choose(recipe, style)}
						saved={saved}
						disabled={readOnly}
						usual={look(saved).style}
					/>
				))}
			<span role="status">{message}</span>
		</div>
	);
}

// "/" has to be here too: EmDash shows the first of these for a page that is missing.
export const pages = { "/": Recipes, "/style": StylePage };

export const contentEditorPanels = [
	{
		id: "style",
		title: "Recipe card",
		component: StylePanel,
		isVisible: ({ entry, editorDraft }: PanelProps) => !!editorDraft && (recipesIn(entry.data).length > 0 || recipesIn(editorDraft.get().fields).length > 0),
	},
];
