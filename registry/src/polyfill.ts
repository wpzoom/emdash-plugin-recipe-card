/** Functions of the shared recipe code that EmDash's sandbox on a Node site does not have. Import this first. */
URL.canParse ??= (url: string | URL, base?: string | URL) => {
	try {
		new URL(url, base);
		return true;
	} catch {
		return false;
	}
};
export {};
