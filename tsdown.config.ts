import { defineConfig } from "tsdown";

export default defineConfig({
	entry: { index: "src/index.ts", plugin: "src/plugin.ts", admin: "src/admin/index.tsx" },
	format: "esm",
	dts: true,
	clean: true,
	external: ["astro:assets"],
	// The previews in the admin are drawn with the card's own CSS.
	loader: { ".css": "text", ".webp": "dataurl" },
});
