import { useId } from "react";
import { STYLES, type Style } from "../recipe.ts";
import { Preview } from "./Preview.tsx";

export const NAMES = Object.entries(STYLES).map(([style, label]) => {
	const [name = "", about = ""] = label.split(": ");
	return { style: style as Style, name, about };
});

interface Props {
	label: string;
	chosen: string;
	onChoose(style: string): void;
	saved: Record<string, unknown>;
	disabled?: boolean;
	/** The style in the settings, for a recipe that can also follow it. */
	usual?: Style;
}

/** The eight styles as pictures, to pick one. */
export function Styles({ label, chosen, onChoose, saved, disabled, usual }: Props) {
	const group = useId();
	const choices = [...(usual ? [{ value: "same", style: usual, name: "Same as the site", about: NAMES.find(({ style }) => style === usual)!.name }] : []), ...NAMES.map((name) => ({ ...name, value: name.style as string }))];
	return (
		<fieldset className="recipe-admin__styles" disabled={disabled}>
			<legend>{label}</legend>
			{choices.map(({ value, style, name, about }) => (
				<label key={value}>
					<input type="radio" name={group} value={value} checked={chosen === value} onChange={() => onChoose(value)} />
					<Preview style={style} saved={saved} />
					<strong>{name}</strong>
					<small>{about}</small>
				</label>
			))}
		</fieldset>
	);
}
