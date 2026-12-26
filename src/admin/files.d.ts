/** The build puts these files into the script, as text and as a data address. */
declare module "*.css" {
	const text: string;
	export default text;
}
declare module "*.webp" {
	const address: string;
	export default address;
}
