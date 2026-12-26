import css from "./admin.css";

export { css };
export const ADDRESS = { style: "/_emdash/admin/plugins/recipe-card/style", settings: "/_emdash/admin/plugins-manager/recipe-card/settings" };
export const reason = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem));
