import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { useCallback, useEffect, useState } from "react";
import type { Listed, Place } from "../page.ts";
import { ADDRESS, css, reason } from "./shared.ts";

const read = async (from: Place | null) =>
	parseApiResponse<Listed>(
		await apiFetch("/_emdash/api/plugins/recipe-card/recipes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from }) }),
		"The recipes could not be read.",
	);

/** The Recipes page: every recipe, and what it lacks for Google. */
export function Recipes() {
	const [rows, setRows] = useState<Listed["rows"]>([]);
	/** Undefined until the first answer. */
	const [next, setNext] = useState<Place | null>();
	const [busy, setBusy] = useState(true);
	const [message, setMessage] = useState("");
	const load = useCallback(async (from: Place | null) => {
		setBusy(true);
		setMessage("");
		try {
			const more = await read(from);
			setRows((before) => (from ? [...before, ...more.rows] : more.rows));
			setNext(more.next);
		} catch (problem) {
			setMessage(reason(problem));
		} finally {
			setBusy(false);
		}
	}, []);
	useEffect(() => void load(null), [load]);

	return (
		<div className="recipe-admin">
			<style>{css}</style>
			<header>
				<h1>Recipes</h1>
				<p>
					What each recipe lacks for Google. Without a title and a photo it cannot show up as a recipe. The rest helps, and you can leave out what does not fit. A published recipe with changes that are not published yet is listed as
					readers see it.
				</p>
				<div className="recipe-admin__row">
					<a className="recipe-admin__button" href={ADDRESS.style}>
						Card style
					</a>
					<a className="recipe-admin__button" href={ADDRESS.settings}>
						Settings
					</a>
				</div>
			</header>
			{rows.length > 0 && (
				<div className="recipe-admin__table">
					<table>
						<thead>
							<tr>
								{["Recipe", "In", "Status", "Votes", "Google needs", "Worth adding"].map((name) => (
									<th key={name} scope="col">
										{name}
									</th>
								))}
								<td />
							</tr>
						</thead>
						<tbody>
							{rows.map((row, i) => (
								<tr key={i}>
									<th scope="row">{row.recipe}</th>
									<td>{row.entry}</td>
									<td>{row.status}</td>
									<td>{row.rating}</td>
									<td>{row.needed.join(", ") || "Nothing"}</td>
									<td>{row.useful.join(", ") || "Nothing"}</td>
									<td>
										<a href={`/_emdash/admin/content/${encodeURIComponent(row.collection)}/${encodeURIComponent(row.id)}${row.locale ? `?locale=${encodeURIComponent(row.locale)}` : ""}`}>Edit</a>
										{row.test && (
											<a href={row.test} target="_blank" rel="noreferrer">
												Test in Google
											</a>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
			{next === null && !rows.length && <p>No recipes yet. Open a post, type /recipe and choose Recipe card.</p>}
			<div className="recipe-admin__row">
				{(next || (message && next === undefined)) && (
					<button type="button" disabled={busy} onClick={() => load(next ?? null)}>
						{next ? "Load more" : "Try again"}
					</button>
				)}
				<span role="status">{busy ? "Loading" : message}</span>
			</div>
		</div>
	);
}
