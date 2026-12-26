const seen = new WeakSet<Request>();
/** Whether this is the first card on the page that is being drawn. The "Jump to recipe" links go there. */
export function firstOnPage(request: Request) {
	if (seen.has(request)) return false;
	seen.add(request);
	return true;
}
